export function readCsv(text) {
  const records = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') { if (quoted && text[i + 1] === '"') { cell += '"'; i++; } else quoted = !quoted; }
    else if (!quoted && (c === ',' || c === '\n')) {
      row.push(cell.trim()); cell = '';
      if (c === '\n') { records.push(row); row = []; }
    } else cell += c;
  }
  if (quoted) throw new Error('Incomplete CSV: an opening quote has no closing quote');
  if (cell || row.length) { row.push(cell.trim()); records.push(row); }
  const headers = records.shift()?.map(value => value.replace(/^\uFEFF/, '')) ?? [];
  if (!headers.length || headers.some(value => !value) || new Set(headers).size !== headers.length) throw new Error('CSV column names must be non-empty and unique');
  return {
    headers,
    rows: records.filter(record => record.some(Boolean)).map((record, i) => {
      if (record.length > headers.length) throw new Error(`Row ${i + 2}: too many cells; quote text containing commas`);
      return Object.fromEntries(headers.map((header, j) => [header, record[j] ?? '']));
    })
  };
}

export function writeCsv(headers, rows) {
  const cell = value => '"' + String(value ?? '').replaceAll('"', '""') + '"';
  return '\uFEFF' + [headers, ...rows.map(row => headers.map(header => row[header] ?? ''))].map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
