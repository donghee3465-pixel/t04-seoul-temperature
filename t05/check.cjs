'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const contract = require('./contract.json');
const read = name => readFileSync(join(__dirname, '..', name), 'utf8');
const makeDailyCsv = vm.runInNewContext(read('t05/csv.js') + '\nmakeDailyCsv');
const page = read('index.html');
const appData = page.match(/id="app-data">([^]*?)<\/script>/)[1];
const script = page.match(/<script>([^]*?)<\/script>/)[1];

function openDashboard() {
  const downloads = [];
  let pendingBlob;
  const makeElement = () => ({
    dataset: {}, setAttribute() {}, addEventListener() {}, replaceChildren() {},
    insertRow: () => ({ insertCell: makeElement }), append() {}, remove() {}
  });
  const elements = new Map([...page.matchAll(/\bid="([^"]+)"/g)]
    .map(([, id]) => [id, makeElement()]));
  const element = id => elements.get(id);
  element('app-data').textContent = appData;
  element('failure-select').value = 'TIMEOUT';
  const document = {
    querySelector: selector => element(selector.slice(1)),
    getElementById: element,
    body: makeElement(),
    createElement() {
      return {
        ...makeElement(),
        click() { downloads.push({ name: this.download, blob: pendingBlob }); }
      };
    }
  };
  vm.runInNewContext(script, {
    document, Blob, window: {}, localStorage: { getItem: () => null },
    URL: class extends URL {
      static createObjectURL(blob) { pendingBlob = blob; return 'blob:fixture'; }
      static revokeObjectURL() {}
    },
    setTimeout() {}
  });
  function click(id) {
    const control = element(id);
    assert.ok(control, '대시보드에 #' + id + ' 버튼이 있어야 합니다.');
    if (!control.disabled) {
      assert.equal(typeof control.onclick, 'function', '#' + id + ' 클릭 동작');
      control.onclick();
    }
  }
  async function download() {
    const previous = downloads.length;
    click('download-csv');
    assert.equal(downloads.length, previous + 1, '다운로드 1건');
    const { name, blob } = downloads.at(-1);
    const bytes = Buffer.from(await blob.arrayBuffer());
    const csv = bytes.toString('utf8');
    const records = csv.split('\r\n').slice(1, -1).map(row => row.split(','));
    return { name, bytes, csv, records };
  }
  return { click, download, downloads, element };
}

function demo(action) {
  const dashboard = openDashboard();
  dashboard.click('tab-demo');
  dashboard.click(action);
  return dashboard;
}

function sample(normalized_value, overrides = {}) {
  return {
    record_date: '2026-12-09',
    normalized_value,
    unit: '°C',
    reading: {
      source_time: '2026-12-08T15:00:00Z',
      fetched_at: '2026-12-08T15:01:00Z',
      source_name: 'Open-Meteo',
      source_url: 'https://open-meteo.com/',
      ...overrides
    }
  };
}

function assertMode(file, mode, unit) {
  assert.equal(file.name, 'seoul-temperature-' + mode + '.csv');
  assert.ok(file.records.length > 0);
  assert.ok(file.records.every(row => row[2] === unit));
}

const checks = {
  'CSV-01': async () => assertMode(await openDashboard().download(), 'live', '°C'),
  'CSV-02': async () => {
    const file = await demo('normal').download();
    assertMode(file, 'demo', 'pt');
    assert.deepEqual(file.records.map(row => row[1]), ['120', '105']);
  },
  'CSV-03': () => {
    const dashboard = demo('reset');
    assert.equal(dashboard.element('download-csv')?.disabled, true);
    dashboard.click('download-csv');
    assert.equal(dashboard.downloads.length, 0);
  },
  'CSV-04': async () => {
    const file = await demo('failure').download();
    assert.deepEqual(file.records.map(row => row.slice(1, 3)), [['105', 'pt']]);
  },
  'CSV-05': async () => {
    const dashboard = demo('failure');
    dashboard.click('recover');
    const { records } = await dashboard.download();
    assert.equal(records.length, 2);
    assert.ok(records[0][0] > records[1][0]);
    assert.deepEqual(records.map(row => row[1]), ['120', '105']);
  },
  'CSV-06': async () => {
    const { bytes, csv } = await openDashboard().download();
    assert.equal(bytes.subarray(0, 3).toString('hex'), 'efbbbf');
    assert.ok(csv.endsWith('\r\n'));
    assert.doesNotMatch(csv.replaceAll('\r\n', ''), /[\r\n]/);
    assert.equal(csv.split('\r\n')[0], '\uFEFF' + contract.header.join(','));
  },
  'CSV-07': () => {
    const csv = makeDailyCsv([sample(-3.25), { ...sample(0), record_date: '2026-12-08' }]);
    assert.match(csv, /2026-12-09,-3\.25,°C,/);
    assert.match(csv, /2026-12-08,0,°C,/);
  },
  'CSV-08': () => {
    const csv = makeDailyCsv([sample(1, { source_name: '기상, "서울"\n관측' })]);
    assert.ok(csv.includes('"기상, ""서울""\n관측"'));
  },
  'CSV-09': () => {
    const row = makeDailyCsv([sample(1)]).split('\r\n')[1].split(',');
    assert.equal(row[0], '2026-12-09');
    assert.equal(row[3], '2026-12-08T15:00:00Z');
    assert.equal(row[4], '2026-12-08T15:01:00Z');
  },
  'CSV-10': async () => {
    const dashboard = demo('normal');
    const synthetic = await dashboard.download();
    dashboard.click('tab-live');
    const actual = await dashboard.download();
    assertMode(synthetic, 'demo', 'pt');
    assertMode(actual, 'live', '°C');
  }
};

async function main() {
  assert.equal(contract.checks.length, 10);
  assert.deepEqual(Object.keys(checks), contract.checks.map(check => check.id));
  const results = [];
  for (const { id } of contract.checks) {
    try {
      await checks[id]();
      results.push({ id, pass: true });
    } catch (error) {
      results.push({ id, pass: false, reason: error.message });
    }
  }
  const passed = results.filter(check => check.pass).length;
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({ passed, total: results.length, results }, null, 2));
  } else {
    for (const { id, pass, reason } of results) {
      console.log((pass ? 'PASS' : 'FAIL') + ' ' + id + (reason ? ' · ' + reason : ''));
    }
    console.log(passed + '/' + results.length + ' PASS');
  }
  if (passed !== results.length) process.exitCode = 1;
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
