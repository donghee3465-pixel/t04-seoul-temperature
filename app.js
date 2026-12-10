'use strict';
const adapter = window.t04Adapter;
const { fixtures, captured } = JSON.parse(document.querySelector('#app-data').textContent);
const fixtureById = Object.fromEntries(fixtures.map(item => [item.fixture_id, item]));
const prefix = 'T04-';
const storageKey = 't04-seoul-temperature-v1';
const $ = id => document.getElementById(id);
const formatTime = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'medium'
});
const errorText = {
  timeout: ['응답 시간 초과', '잠시 기다렸다가 다시 시도하세요.'],
  auth: ['외부 원천 접근 거부', '공급자의 접근 정책을 확인한 뒤 다시 시도하세요.'],
  rate_limit: ['외부 원천 호출 제한', '대기 시간이 지난 뒤 다시 시도하세요.'],
  offline: ['외부 원천 연결 실패', '인터넷 연결이나 공급자 상태를 확인하세요.'],
  schema_error: ['외부 응답 형식 변경', '공급자 응답 형식과 변환 규칙을 확인하세요.']
};

function getLocalRecords() {
  try {
    return JSON.parse(localStorage.getItem(storageKey) ?? '{}');
  } catch {
    return {};
  }
}

function combineRecords(packaged, local) {
  const records = { ...local };
  for (const item of packaged) records[item.reading.record_date] = item;
  return records;
}

let liveRecords = combineRecords(captured, getLocalRecords());
let live = Object.values(liveRecords).sort((a,b) => a.reading.fetched_at.localeCompare(b.reading.fetched_at))
  .reduce((state, item) => adapter.applySuccessfulReading(state, item.reading), adapter.resetEvaluationState());
let demo = adapter.resetEvaluationState();
let mode = 'live';
let busy = false;
let storageWarning = false;
let lastRequestError = null;
let attemptUntil = 0;

function time(value) {
  return value ? formatTime.format(new Date(value)) + ' KST' : '—';
}

function cell(row, value) {
  const item = row.insertCell();
  item.textContent = value;
  return item;
}

function render() {
  const synthetic = mode === 'demo';
  const state = synthetic ? demo : live;
  const reading = state.current_reading;
  const { freshness, error_code: code } = state.status ?? {};
  $('tab-live').setAttribute('aria-selected', String(!synthetic));
  $('tab-demo').setAttribute('aria-selected', String(synthetic));
  $('demo-actions').hidden = !synthetic;
  $('live-actions').hidden = synthetic;
  $('update').disabled = busy || attemptUntil > Date.now();
  $('update').textContent = busy ? '조회 중…' : lastRequestError ? '다시 시도' : '지금 조회';
  $('title').textContent = synthetic ? '합성 데이터 재현' : '서울 현재 기온';
  $('description').textContent = synthetic ? '과제 4에 제공된 fixture와 합성 시계' : 'Open-Meteo가 제공하는 모델 기반 현재 기온';
  $('reading').textContent = reading?.normalized_value ?? '—';
  $('unit').textContent = reading?.unit ?? (synthetic ? 'pt' : '°C');
  $('source').textContent = reading?.source_name ?? (synthetic ? 'ALEPH fixture' : 'Open-Meteo');
  $('source').href = synthetic ? '#demo-actions' : SOURCE_URL;
  $('observed').textContent = time(reading?.source_time);
  $('fetched').textContent = time(reading?.fetched_at);
  $('status').dataset.state = freshness ?? 'idle';
  $('status').textContent = freshness === 'stale' ? (reading ? '오래된 값 · stale' : '조회 실패') :
    freshness === 'fresh' ? '정상 · fresh' : '조회 대기';
  $('detail').textContent = code && code !== 'none' ? code : freshness === 'fresh' ? 'none' : '';
  $('notice').hidden = !errorText[code] && (synthetic || !storageWarning);
  const retrySeconds = state.last_run?.retry_after_seconds;
  $('notice').textContent = errorText[code] ? errorText[code].join(' · ') +
    (code === 'rate_limit' && retrySeconds !== null ? ' 권장 대기 ' + retrySeconds + '초.' : '') :
    '이 브라우저에서 기록을 영구 저장할 수 없습니다. 화면을 닫기 전에 저장값을 확인하세요.';
  $('recover').hidden = freshness !== 'stale';
  $('trace').textContent = synthetic && state.last_run?.fixture_id ? state.last_run.fixture_id : '';
  $('count').textContent = state.daily_readings.length + '건';
  $('download-csv').disabled = state.daily_readings.length === 0;
  const comparison = state.last_comparison;
  const preceding = state.daily_readings.filter(row => row.record_date < reading?.record_date).at(-1);
  const comparable = comparison.state === 'comparable' && preceding;
  const current = state.daily_readings.find(row => row.record_date === reading?.record_date)?.normalized_value;
  const difference = comparable ? Number((current - preceding.normalized_value).toFixed(6)) : null;
  $('delta').textContent = difference === null ? '—' : (difference > 0 ? '+' : '') + difference + ' ' + comparison.unit;
  $('basis').textContent = difference === null ? '서로 다른 KST 날짜의 기록 2건이 필요합니다.' :
    reading.record_date + ' − ' + preceding.record_date + ' · ' + current + ' − ' + preceding.normalized_value;
  const rows = $('records');
  rows.replaceChildren();
  for (const item of [...state.daily_readings].reverse()) {
    const row = rows.insertRow();
    cell(row, item.record_date);
    cell(row, item.normalized_value + ' ' + item.unit);
    cell(row, time(item.reading.source_time));
    cell(row, time(item.reading.fetched_at));
    const origin = cell(row, '');
    if (synthetic) origin.textContent = item.reading.source_name;
    else {
      const link = document.createElement('a');
      link.href = item.reading.source_url;
      link.textContent = item.reading.source_name;
      origin.append(link);
    }
  }
  $('empty').hidden = !!state.daily_readings.length;
  const raw = synthetic ? fixtureById[state.last_run?.fixture_id]?.payload :
    liveRecords[reading?.record_date]?.raw;
  $('raw').textContent = raw ? JSON.stringify(raw, null, 2) : '표시할 원본 응답이 없습니다.';
  const recorded = liveRecords[reading?.record_date]?.reading;
  const evidence = recorded && !synthetic ? {
    source_url: recorded.source_url, source_observed_at: recorded.source_time,
    normalized_value: recorded.normalized_value, unit: recorded.unit
  } : null;
  $('evidence').textContent = evidence ? JSON.stringify(evidence, null, 2) : '실제 조회에서 확인할 수 있습니다.';
}

async function updateLive() {
  if (busy || attemptUntil > Date.now()) return;
  busy = true;
  render();
  try {
    const item = await fetchWeather(adapter);
    const records = { ...getLocalRecords(), ...liveRecords };
    const key = item.reading.record_date;
    const sealed = captured.find(entry => entry.reading.record_date === key);
    const daily = sealed ?? item;
    records[key] = daily;
    liveRecords = records;
    live = adapter.applySuccessfulReading(live, daily);
    if (sealed) live.current_reading = item.reading;

    $('live-current-raw').textContent = JSON.stringify(item.raw, null, 2);
    $('current-raw-details').hidden = false;
    try {
      localStorage.setItem(storageKey, JSON.stringify(records));
    } catch {
      storageWarning = true;
    }
    lastRequestError = null;
  } catch (error) {
    lastRequestError = error.code ?? 'schema_error';
    live = adapter.applyError(live, lastRequestError, { retry_after_seconds: error.retryAfter });
    if (error.retryAfter > 0) {
      attemptUntil = Date.now() + error.retryAfter * 1000;
      setTimeout(render, Math.min(error.retryAfter * 1000 + 50, 2147483647));
    }
  } finally {
    busy = false;
    render();
  }
}

function replay(...list) {
  for (const name of list) demo = adapter.runFixture(demo, fixtureById[prefix + name]);
  render();
}
function demoBaseline() {
  demo = adapter.resetEvaluationState();
  replay('NORMAL-D1-A', 'NORMAL-D1-B');
}
$('tab-live').onclick = () => { mode = 'live'; render(); };
$('tab-demo').onclick = () => { mode = 'demo'; render(); };
$('download-csv').onclick = () => {
  const state = mode === 'demo' ? demo : live;
  downloadDailyCsv(mode, state.daily_readings);
};
$('update').onclick = updateLive;
$('normal').onclick = () => { demoBaseline(); replay('NORMAL-D2'); };
$('failure').onclick = () => { demoBaseline(); replay($('failure-select').value); };
$('recover').onclick = () => replay('RECOVER-D2');
$('reset').onclick = () => { demo = adapter.resetEvaluationState(); render(); };
$('tab-demo').addEventListener('click', () => { $('current-raw-details').hidden = true; });
$('tab-live').addEventListener('click', () => {
  $('current-raw-details').hidden = !$('live-current-raw').textContent;
});
render();


