// CSV Sanitizer and Exporter (TH34, KT38)
// Prevents CSV injection attacks and preserves leading zeros in IDs/phones.

export function sanitizeCsvField(field: unknown): string {
  if (field === null || field === undefined) {
    return '';
  }

  let str = String(field);

  // If starts with formula triggers (=, +, -, @, tab, CR), prepend a single quote to neutralize
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }

  // If field contains comma, quote, or newline, escape internal quotes and wrap in quotes
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    str = `"${str.replace(/"/g, '""')}"`;
  }

  return str;
}

export function exportToCsv<T extends Record<string, unknown>>(
  headers: Array<{ key: keyof T; label: string }>,
  rows: T[]
): string {
  const headerLine = headers.map((h) => sanitizeCsvField(h.label)).join(',');
  const lines = [headerLine];

  for (const row of rows) {
    const line = headers.map((h) => sanitizeCsvField(row[h.key])).join(',');
    lines.push(line);
  }

  return lines.join('\r\n');
}

