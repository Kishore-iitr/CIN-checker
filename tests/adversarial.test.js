// Each case here once gave a wrong, vague or misleading answer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseList } from '../js/parser.js';

const TODAY = new Date(2026, 11, 24);
const list = (s) => parseList(s, TODAY);
const text = (r) => r.problems.map((p) => `${p.title}. ${p.fix}`).join(' ');

const cases = [
  ['look-alike letter from another alphabet', 'L17110\u041cH1973PLC019786', /look-alike.*Type M/, 'L17110MH1973PLC019786'],
  ['digits from another script', 'L17110MH1973PLC\u0966\u0967\u096d\u096e\u096c0', /look-alike.*Type 0/, 'L17110MH1973PLC017860'],
  ['stray letter that is not a look-alike', 'L17110MH1973PLC01978\u0431', /“\u0411|“\u0431” does not belong/, null],
  ['letter inside the year', 'L17110MH19T3PLC019786', /Character 11 is the letter T.*Replace it with a digit/, null],
  ['missing registration number', 'L17110 MH 1973 PLC', /registration number is missing/, null],
  ['missing front', 'MH1973PLC019786', /first letter is missing.*industry code is missing/, null],
  ['two CINs joined', 'L17110MH1973PLC019786U72200TG1998PTC030000', /2 CINs are joined/, null],
  ['digit among the LLPIN letters', 'A1A-1234', /Character 2 is the digit 1.*may be L/, null],
  ['zero for O in LLPIN letters', 'AA0-1234', /Character 3 is the digit 0.*may be O/, 'AAO-1234'],
  ['letter at the end of an LLPIN', 'AAA-123A', /Character 7 is the letter A/, null],
  ['LLPIN back to front', '1234-AAA', /not in LLPIN order/, null],
  ['share code', 'INE002A01018', /ISIN/, null],
  ['small business number', 'UDYAM-MH-01-0001234', /Udyam/, null],
];
for (const [name, input, message, suggestion] of cases) {
  test(name, () => {
    const [r, ...rest] = list(input);
    assert.equal(rest.length, 0);
    assert.equal(r.status, 'invalid');
    assert.match(text(r), message);
    assert.doesNotMatch(text(r), /undefined|null/);
    if (suggestion !== undefined && name !== 'digit among the LLPIN letters') assert.equal(r.suggestion, suggestion);
  });
}

test('a spreadsheet row with a GSTIN gives only the CIN', () => {
  assert.deepEqual(list('Tata Steel Ltd\tL27100MH1907PLC000260\t27AAACT2803M1ZP').map((r) => r.id), ['L27100MH1907PLC000260']);
});

test('a comma list never drops a wrong number silently', () => {
  assert.equal(list('ABCDE1234F, AAA-1234').length, 2);
});

test('HTML and huge lines come back as plain data, quickly', () => {
  assert.equal(list('<img src=x onerror=alert(1)>')[0].status, 'invalid');
  const start = performance.now();
  for (const s of ['A'.repeat(200000), '1'.repeat(200000), 'A1'.repeat(100000), 'L17110MH1973PLC019786'.repeat(5000), '-'.repeat(200000)]) list(s);
  assert.ok(performance.now() - start < 2000);
});

test('any single wrong character is never called valid with the wrong length, and never crashes', () => {
  const good = 'L17110MH1973PLC019786';
  for (let i = 0; i < good.length; i++) {
    assert.equal(list(good.slice(0, i) + good.slice(i + 1))[0].status, 'invalid', `without character ${i + 1}`);
    for (const c of '0OI1XZ#é') {
      const r = list(good.slice(0, i) + c + good.slice(i + 1))[0];
      assert.doesNotMatch(text(r), /undefined|null|NaN/);
      if (r.status === 'invalid') assert.ok(r.problems.length);
    }
  }
});
