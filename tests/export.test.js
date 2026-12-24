import test from 'node:test';
import assert from 'node:assert/strict';
import { parseList } from '../js/parser.js';
import { toCsv, toTabs } from '../js/export.js';

test('CSV has a header, one row per result and quoted values', () => {
  const rows = toCsv(parseList('L17110MH1973PLC019786\nAAA-1234')).split('\r\n');
  assert.equal(rows.length, 3);
  assert.match(rows[1], /^"1","L17110MH1973PLC019786","Valid","Company","Listed","Maharashtra","1973","Public limited"/);
  assert.match(rows[2], /"LLP","Not applicable",""/);
});

test('pasted formulas cannot run in a spreadsheet', () => {
  for (const evil of ['=HYPERLINK("http://x.test")', '+1+CMD', '-2+3', '@SUM(A1)', '\t=1+1']) {
    const results = parseList(evil);
    for (const row of toCsv(results).split('\r\n').slice(1)) assert.doesNotMatch(row, /(^|,)"\s*[=+\-@]/, evil);
    for (const row of toTabs(results).split('\n').slice(1)) assert.doesNotMatch(row, /(^|\t)\s*[=+\-@]/, evil);
  }
});
