'use strict';

const csvHeader = [
  'record_date_kst', 'normalized_value', 'unit', 'source_time',
  'fetched_at', 'source_name', 'source_url'
];

function escapeCsvField(value) {
  const field = String(value ?? '');
  return /[",\r\n]/.test(field) ? '"' + field.replaceAll('"', '""') + '"' : field;
}

function makeDailyCsv(dailyReadings) {
  const rows = [...dailyReadings].sort((a, b) => b.record_date.localeCompare(a.record_date));
  const fields = rows.map(({ record_date, normalized_value, unit, reading }) => [
    record_date, normalized_value, unit, reading.source_time,
    reading.fetched_at, reading.source_name, reading.source_url
  ]);
  return '\uFEFF' + [csvHeader, ...fields]
    .map(row => row.map(escapeCsvField).join(','))
    .join('\r\n') + '\r\n';
}

function downloadDailyCsv(mode, dailyReadings) {
  if (!dailyReadings.length) return;
  const blob = new Blob([makeDailyCsv(dailyReadings)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'seoul-temperature-' + mode + '.csv';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
