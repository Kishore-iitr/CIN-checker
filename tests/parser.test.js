import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOne, parseList } from '../js/parser.js';
import { STATES, TYPES } from '../js/codes.js';

const TODAY = new Date(2026, 11, 24);
const one = (s) => parseOne(s, TODAY);
const list = (s) => parseList(s, TODAY);
const text = (r) => r.problems.map((p) => `${p.title} ${p.fix}`).join(' ');

test('the planned table of tricky numbers', async (t) => {
  const cases = [
    ['L17110MH1973PLC019786', 'valid', { listing: 'Listed', state: 'Maharashtra', year: '1973', type: 'Public limited' }],
    ['L1711OMH1973PLC019786', 'invalid', { suggestion: 'L17110MH1973PLC019786' }, /Character 6 is the letter O.*probably 0/],
    ['L17110MH1973PLC19786', 'invalid', { suggestion: null }, /20 characters.*registration number has 5 digits/],
    ['L17110XX1973PLC019786', 'invalid', { state: null, year: '1973' }, /XX is not a state code/],
    ['L17110MH2031PLC019786', 'invalid', { year: null }, /2031 is in the future/],
    ['L17110MH1973PTC019786', 'check', {}, /Private companies are not normally listed/],
    ['U72200TG1998PTC030000', 'valid', { state: 'Telangana', year: '1998' }],
    ['aaa1234', 'valid', { id: 'AAA-1234', entity: 'LLP', state: null, year: null }],
    ['AAA-12345', 'invalid', { entity: 'LLP' }, /5 digits.*needs 4/],
    ['ABCDE1234F', 'invalid', { entity: null }, /looks like a PAN/],
  ];
  for (const [input, status, fields, message] of cases) {
    await t.test(input, () => {
      const r = one(input);
      assert.equal(r.status, status, text(r));
      for (const [k, v] of Object.entries(fields)) assert.equal(r[k], v, k);
      if (message) assert.match(text(r), message);
    });
  }
});

test('real numbers found during research are accepted', async (t) => {
  const real = `L74999KA2017PLC099619 U74999LH2017PTC009832 U15490LH2022PTC011306 U46494DC2026PTC469662 U25990MR2026PTC480161
    U22193ME2026PTC474591 U28219ME2026OPC473512 U82300UW2026PTC251929 U63120WR2026PTC295499 U78300OD2023PTC042990
    U51228OR2000SGC006372 U47711UT2023PTC015440 U65990UR2021PLN012430 U74102TS2023PTC174367 U74999TG2016FTC111204
    U29200PN2010PTC135895 U28939TZ2005PTC011912 U25209DN2020PTC005636 U55101DD2007PTC004658 U24109CT2024PTC016376
    U91110WB1926GAP005483 U74999MH1956GAT010662 U99999MH1958ULL011199 U22130DL2007ULT170188 U99999MH1956NPL009708
    L35301KA1963GOI001622 ACA-6176 ACB-9902`.split(/\s+/);
  for (const n of real) await t.test(n, () => assert.equal(one(n).status, 'valid', text(one(n))));
});

test('every code in the tables decodes', () => {
  for (const s of Object.keys(STATES)) assert.equal(one(`U72200${s}2015PTC123456`).state, STATES[s][0]);
  for (const c of Object.keys(TYPES)) assert.equal(one(`U72200MH2015${c}123456`).type, TYPES[c].name);
});

test('wrong parts are named exactly', async (t) => {
  const cases = [
    ['17110MH1973PLC019786', /first letter is missing/],
    ['X17110MH1973PLC019786', /cannot start with X/],
    ['117110MH1973PLC019786', /Character 1 is the digit 1.*may be L/],
    ['L1711MH1973PLC019786', /industry code has 4 digits/],
    ['L17110MH197PLC019786', /year has 3 digits/],
    ['L17110MH1973PL019786', /company type has 2 letters/],
    ['L17110MH1973PLC0197867', /22 characters.*registration number has 7 digits/],
    ['U7220MH2015PTC1234567', /industry code has 4 digits.*registration number has 7 digits/],
    ['L1711OMH1973PLC19786', /Character 6 is the letter O.*registration number has 5 digits/],
    ['L171100R1973PLC019786', /Character 7 is the digit 0.*may be O/],
    ['L17110MH1973P1C019786', /Character 14 is the digit 1.*may be L/],
    ['L17110MH1973PVT019786', /PVT is not a company type.*PTC/],
    ['L17110LA1973PLC019786', /Ladakh is LH/],
    ['L17110MH1749PLC019786', /too early/],
    ['27ABCDE1234F1Z5', /GSTIN/],
    ['F04662', /FCRN/],
    ['00012345', /DIN/],
    ['019786', /registration number/],
    ['Reliance Industries Limited', /no digits/],
    ['AAA-12O4', /probably 0/],
    ['AA-1234', /2 letters.*needs 3/],
    ['L17110', /character/],
  ];
  for (const [input, message] of cases) {
    await t.test(input, () => {
      assert.equal(one(input).status, 'invalid');
      assert.match(text(one(input)), message);
    });
  }
});

test('doubtful numbers are "check", not "invalid"', () => {
  for (const n of ['U99999MH9999PLC007536', 'U72200CG2015PTC123456', 'U00000MH2015PTC123456', 'U72200MH2015PTC000000']) {
    assert.equal(one(n).status, 'check', n);
  }
});

test('a year equal to today is fine; an old year with a newer type is fine', () => {
  assert.equal(one('U72200MH2026PTC123456').status, 'valid');
  assert.equal(one('U74999DL2009OPC123456').status, 'valid');
});

test('messy formatting is forgiven', () => {
  const good = 'L17110MH1973PLC019786';
  for (const s of ['l17110mh1973plc019786', ' L 17110 MH 1973 PLC 019786 ', 'L-17110-MH-1973-PLC-019786', '\u200bL17110MH\u00ad1973PLC019786\ufeff', '"L17110MH1973PLC019786"', 'Ｌ17110ＭＨ1973PLC019786', 'CIN: L17110MH1973PLC019786', 'CIN No. L17110MH1973PLC019786', '1. L17110MH1973PLC019786', '12) L17110MH1973PLC019786', '• L17110MH1973PLC019786', 'Reliance Industries Ltd (L17110MH1973PLC019786)']) {
    const r = list(s);
    assert.equal(r.length, 1, s);
    assert.equal(r[0].id, good, s);
    assert.equal(r[0].status, 'valid', s);
  }
  assert.equal(one('AAA–1234').id, 'AAA-1234');
  assert.equal(list('CIN-1234')[0].id, 'CIN-1234');
});

test('strange characters are reported, with a suggestion', () => {
  const r = one('L17110MH1973PLC019786😀');
  assert.equal(r.status, 'invalid');
  assert.match(text(r), /“😀” does not belong/);
  assert.equal(r.suggestion, 'L17110MH1973PLC019786');
});

test('lists: blanks, commas, spreadsheet rows and repeats', () => {
  assert.deepEqual(list(''), []);
  assert.deepEqual(list(' \n\t\n\u200b\n'), []);
  assert.equal(list('AAA-1234, AAB-1234; AAC-1234').length, 3);
  assert.equal(list('L17110MH1973PLC019786 U72200TG1998PTC030000').length, 2);
  const row = list('1\tReliance Industries Limited\tL17110MH1973PLC019786\tMumbai');
  assert.deepEqual(row.map((r) => r.id), ['L17110MH1973PLC019786']);
  const repeats = list('AAA-1234\n\naaa1234\r\nAAB-1234');
  assert.deepEqual(repeats.map((r) => [r.line, r.repeatOf]), [[1, undefined], [3, 1], [4, undefined]]);
});

test('5,000 lines are read quickly', () => {
  const input = Array.from({ length: 5000 }, (_, i) => `U72200MH2015PTC${String(i + 1).padStart(6, '0')}`).join('\n');
  const start = performance.now();
  const r = list(input);
  assert.equal(r.length, 5000);
  assert.ok(r.every((x) => x.status === 'valid'));
  assert.ok(performance.now() - start < 1000);
});
