'use strict';
const SOURCE_URL = 'https://api.open-meteo.com/v1/forecast?latitude=37.5665&longitude=126.9780&current=temperature_2m&timezone=UTC';

class ReadingError extends Error {
  constructor(code, retryAfter = null) {
    super(code);
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

function normalizeWeather(raw, fetchedAt, adapter) {
  const value = raw?.current?.temperature_2m;
  const time = raw?.current?.time;
  const unit = raw?.current_units?.temperature_2m;
  if (!Number.isFinite(value) || unit !== '°C' || raw.utc_offset_seconds !== 0 ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(time ?? '') ||
      !Number.isFinite(Date.parse(time + ':00Z'))) {
    throw new ReadingError('schema_error');
  }
  const reading = {
    signal_id: 'seoul-temperature',
    normalized_value: value,
    unit,
    source_name: 'Open-Meteo',
    source_url: SOURCE_URL,
    source_time: time + ':00Z',
    fetched_at: fetchedAt,
    record_timezone: 'Asia/Seoul',
    record_date: adapter.kstDate(fetchedAt)
  };
  adapter.validateNormalizedReading(reading);
  return reading;
}

async function fetchWeather(adapter) {
  const signal = AbortSignal.timeout(8000);
  let res;
  let raw;
  try {
    res = await fetch(SOURCE_URL, { signal, cache: 'no-store' });
    if (res.ok) raw = await res.json();
  } catch (error) {
    if (signal.aborted) throw new ReadingError('timeout');
    throw new ReadingError(error instanceof SyntaxError ? 'schema_error' : 'offline');
  }
  if (res.status === 401 || res.status === 403) throw new ReadingError('auth');
  if (res.status === 429) {
    const header = res.headers.get('retry-after');
    const seconds = /^\d+$/.test(header ?? '') ? Number(header) :
      Math.ceil((Date.parse(header) - Date.now()) / 1000);
    throw new ReadingError('rate_limit', Number.isFinite(seconds) ? Math.max(seconds, 0) : null);
  }
  if (!res.ok) throw new ReadingError('offline');
  return { raw, reading: normalizeWeather(raw, new Date().toISOString(), adapter) };
}

