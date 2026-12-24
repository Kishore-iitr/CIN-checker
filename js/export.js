// Turns results into rows for copying (tabs, for spreadsheets) or a CSV file.

const COLUMNS = [
  ['Line', (r) => r.line],
  ['Number', (r) => r.id],
  ['Result', (r) => ({ valid: 'Valid', check: 'Check this', invalid: 'Not valid' })[r.status]],
  ['Company or LLP', (r) => r.entity],
  ['Listing', (r) => (r.entity === 'LLP' ? 'Not applicable' : r.listing)],
  ['State', (r) => r.state],
  ['Year', (r) => r.year],
  ['Type', (r) => r.type],
  ['What to check', (r) => r.problems.map((p) => `${p.title}. ${p.fix}`).join(' ')],
  ['Repeat of line', (r) => r.repeatOf],
];

// Spreadsheets run text that starts with these as a formula. A leading quote makes it plain text.
const safe = (value) => {
  const text = String(value ?? '').replace(/[\t\r\n]+/g, ' ');
  return /^\s*[=+\-@]/.test(text) ? `'${text}` : text;
};

const table = (results) => [COLUMNS.map(([name]) => name), ...results.map((r) => COLUMNS.map(([, get]) => safe(get(r))))];

export const toTabs = (results) => table(results).map((row) => row.join('\t')).join('\n');

// The first character tells Excel that the file is UTF-8.
export const toCsv = (results) => '\ufeff' + table(results).map((row) => row.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\r\n');
