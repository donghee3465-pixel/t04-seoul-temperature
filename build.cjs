'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');
const base = __dirname;
const resolve = name => path.join(base, name);
const read = name => fs.readFileSync(resolve(name), 'utf8');
const json = name => JSON.parse(read(name));
const adapterPath = 'assets/adapter-reset.example.js';
const adapter = require(resolve(adapterPath));
const source = read('source.js');
const { fetchWeather, normalizeWeather } = vm.runInThisContext(
  source + '\n({ fetchWeather, normalizeWeather });'
);

function inspectAssets() {
  const assetManifest = json('assets/asset-manifest.json');
  const contract = json('assets/public-contract.json');
  assert.equal(assetManifest.package_id, contract.package_id);
  for (const entry of assetManifest.files) {
    const bytes = fs.readFileSync(resolve('assets/' + entry.path));
    assert.equal(bytes.length, entry.bytes, entry.path);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sha256, entry.path);
  }
  const fixtures = contract.fixture_contract.fixture_files.map(file => json('assets/' + file));
  const run = (state, id) => {
    const fixture = fixtures.find(item => item.fixture_id === id);
    const result = adapter.runFixture(state, fixture);
    const expected = fixture.expected;
    assert.deepEqual(result.status, { freshness: expected.freshness, error_code: expected.error_code }, id);
    assert.equal(result.daily_readings.length, expected.row_count, id);
    assert.equal(result.current_reading.normalized_value, expected.stored_value, id);
    assert.equal(result.last_delta, expected.delta, id);
    if (expected.record_date) assert.equal(result.current_reading.record_date, expected.record_date, id);
    return result;
  };
  const empty = adapter.resetEvaluationState();
  const [d1a, d1b, d2] = contract.fixture_contract.success_sequence;
  const first = run(empty, d1a);
  const second = run(first, d1b);
  const third = run(second, d1b);
  assert.equal(first.daily_readings[0].record_id, third.daily_readings[0].record_id);
  run(third, d2);
  for (const id of contract.fixture_contract.failure_fixtures) {
    const failed = run(second, id);
    assert.deepEqual(failed.daily_readings, second.daily_readings, id);
    assert.deepEqual(failed.current_reading, second.current_reading, id);
  }
  const recovered = run(run(second, 'T04-TIMEOUT'), 'T04-RECOVER-D2');
  assert.equal(recovered.last_comparison.direction, 'increase');
  assert.equal(adapter.kstDate('2026-08-24T15:00:00Z'), '2026-08-25');
  console.log(assetManifest.package_id + ' | SHA-256 ' + assetManifest.files.length + '/' + assetManifest.files.length);
  console.log('Fixture checks: ' + fixtures.length + '/' + fixtures.length);
  return fixtures;
}

async function main() {
  const fixtures = inspectAssets();
  const recordsPath = resolve('records.json');
  const captured = fs.existsSync(recordsPath) ? json('records.json') : [];
  if (process.argv.includes('--capture')) {
    const item = await fetchWeather(adapter);
    const today = item.reading.record_date;
    if (!captured.some(entry => entry.reading.record_date === today)) {
      captured.push(item);
      fs.writeFileSync(recordsPath, JSON.stringify(captured, null, 2) + '\n');
    }
  }
  for (const item of captured) {
    assert.deepEqual(normalizeWeather(item.raw, item.reading.fetched_at, adapter), item.reading);
    console.log(JSON.stringify(item.reading));
  }
  const code = [
    '(function () { const module = { exports: {} };',
    read(adapterPath),
    'window.t04Adapter = module.exports; })();',
    source,
    read('t05/csv.js'),
    read('app.js')
  ].join('\n');
  const data = JSON.stringify({ fixtures, captured }).replaceAll('<', '\\u003c');
  const output = read('template.html').replace('__APP_DATA__', () => data).replace('__APP_SCRIPT__', () => code);
  fs.writeFileSync(resolve('index.html'), output);
}
main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

