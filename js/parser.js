// Turns pasted text into decoded results. No page code here, so it can be tested alone.
//
//   parseList(text) -> [result]     one result per number found
//   parseOne(text)  -> result
//
// result.status is 'valid', 'check' or 'invalid'.
// result.problems says what is wrong and where; positions count from 1.

import { STATES, DOUBTFUL_STATES, STATE_HINTS, TYPES, TYPE_HINTS } from './codes.js';

const PARTS = [
  { key: 'listing', label: 'Listing', length: 1, kind: 'letter' },
  { key: 'industry', label: 'Industry', length: 5, kind: 'digit' },
  { key: 'state', label: 'State', length: 2, kind: 'letter' },
  { key: 'year', label: 'Year', length: 4, kind: 'digit' },
  { key: 'type', label: 'Type', length: 3, kind: 'letter' },
  { key: 'number', label: 'Registration no.', length: 6, kind: 'digit' },
];

const OLDEST_YEAR = 1850;
const UNKNOWN_YEAR = '9999';

// Characters people mix up when typing or scanning.
const TO_DIGIT = { O: '0', Q: '0', D: '0', I: '1', L: '1', Z: '2', S: '5', G: '6', B: '8' };
const TO_LETTERS = { 0: ['O', 'D'], 1: ['L', 'I'], 2: ['Z'], 5: ['S'], 6: ['G'], 8: ['B'] };

const isDigit = (c) => c >= '0' && c <= '9';
const isLetter = (c) => c >= 'A' && c <= 'Z';
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// ---------- 1. Cleaning ----------

// Same text with invisible characters removed, odd spaces and dashes made plain, and a-z in capitals.
function tidy(text) {
  return text
    .normalize('NFKC')
    .replace(/[\p{Cf}\p{Cc}]/gu, (c) => (c === '\t' ? ' ' : ''))
    .replace(/\p{Pd}/gu, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[a-z]/g, (c) => c.toUpperCase());
}

// Harmless separators and quotes people paste around or inside a number.
const squash = (text) => text.replace(/[\s\-_.,;:/\\'"“”‘’`()[\]]/g, '');

// ---------- 2. Splitting a paste into numbers ----------

const CIN_IN_TEXT = /(?<![A-Z0-9])[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}(?![A-Z0-9])/g;
const LLPIN_IN_TEXT = /(?<![A-Z0-9-])[A-Z]{3}-\d{4}(?![A-Z0-9-])/g;

function numbersInside(text) {
  return [...text.matchAll(CIN_IN_TEXT), ...text.matchAll(LLPIN_IN_TEXT)]
    .sort((a, b) => a.index - b.index)
    .map((m) => m[0]);
}

// A spreadsheet cell or comma-separated piece that could be a number, even a broken one.
function looksLikeNumber(piece) {
  const text = tidy(piece);
  const s = squash(text);
  const digits = s.replace(/\D/g, '').length;
  return s.length >= 6 && s.length <= 26 && digits >= 3 && /[A-Z]/.test(s) && !/[A-Z]{6}/.test(s) && !/[A-Z]{4,} /.test(text);
}

function withoutLabel(text) {
  const listed = text.replace(/^(?:\(?\d{1,4}[.):\]]\s*|\d{1,4}\s+(?=[A-Z])|[*•·>-]+\s*)/, '');
  const unlabelled = listed.replace(/^(?:CIN|LLPIN)(?:\s*(?:NO|NUMBER)\b\.?)?\s*(?:[:#=]|-\s|\s)\s*/, '');
  // "CIN 1234" could be a real LLPIN, so keep it whole.
  return /^\d{4}$/.test(unlabelled) ? listed : unlabelled;
}

function splitLine(line) {
  const pieces = line.split(/[,;|\t]/).filter((p) => p.trim());
  const likely = pieces.filter((p) => looksLikeNumber(p) || numbersInside(tidy(p)).length);
  const kept = pieces.length > 1 && likely.length ? likely : [line];

  return kept.flatMap((piece) => {
    const text = withoutLabel(tidy(piece));
    const found = numbersInside(text);
    const extraWords = found.length && squash(text) !== squash(found[0]);
    return extraWords ? found.map((f) => ({ text: f, raw: f })) : [{ text, raw: piece.trim() }];
  });
}

export function parseList(input, today = new Date()) {
  const results = [];
  const firstSeen = new Map();
  input.split(/\r\n|\r|\n|\u2028|\u2029/).forEach((line, i) => {
    if (!tidy(line)) return;
    for (const piece of splitLine(line)) {
      if (!piece.text) continue;
      const result = { ...parseOne(piece.text, today), raw: piece.raw, line: i + 1 };
      const seen = firstSeen.get(result.id);
      if (seen) result.repeatOf = seen;
      else firstSeen.set(result.id, result.line);
      results.push(result);
    }
  });
  return results;
}

// ---------- 3. Reading one number ----------

export function parseOne(input, today = new Date()) {
  const text = tidy(String(input));
  const squashed = squash(text);
  const id = squashed.replace(/[^A-Z0-9]/g, '');

  const other = otherNumber(id);
  if (other) return failed(text, other);
  if (!/\d/.test(id)) {
    return failed(text, {
      title: 'This has no digits, so it is not a CIN or LLPIN',
      fix: 'If it is a company name, look up its number on the MCA website first.',
    });
  }

  // One letter then five or more digits is a CIN cut short, not an LLPIN.
  const llp = /^[LU]\d{5}/.test(id) ? null : id.match(/^([A-Z]{1,5})([0-9OIL]{2,7})$/);
  const result = llp && id.length <= 10 && /\d/.test(llp[2]) ? readLlpin(llp[1], llp[2]) : readCin(id, today);

  const strange = [...new Set([...squashed].filter((c) => !/[A-Z0-9]/.test(c)))];
  if (strange.length) {
    result.problems.unshift(problem(`Remove ${strange.slice(0, 5).map((c) => `“${c}”`).join(' ')}`, 'Only the letters A to Z and digits belong here.'));
  }
  return finish(result, today);
}

function readCin(id, today) {
  const texts = splitCin(id);
  const result = { id, entity: 'Company', segments: [], problems: [], notes: [] };

  if (!texts) {
    result.entity = null;
    result.problems.push(
      problem(
        id.length === 21 ? 'The letters and digits are not in CIN order' : `This has ${plural(id.length, 'character')}. A CIN has 21 and an LLPIN has 7`,
        'A CIN looks like L17110MH1973PLC019786. An LLPIN looks like AAA-1234.',
      ),
    );
    return result;
  }

  if (id.length !== 21) {
    const gap = Math.abs(21 - id.length);
    result.problems.push(problem(`This has ${plural(id.length, 'character')}. A CIN has 21`, `${plural(gap, 'character')} ${id.length < 21 ? 'missing' : 'too many'}.`));
  }

  let start = 1;
  PARTS.forEach((part, i) => {
    const segment = { ...part, text: texts[i], start, end: start + texts[i].length - 1, meaning: '', detail: '', status: 'valid' };
    start += texts[i].length;
    result.segments.push(segment);
    for (const p of checkSegment(segment, today)) {
      result.problems.push({ ...p, part: part.key, start: segment.start, end: segment.end, ...p.at });
      if (segment.status !== 'invalid') segment.status = p.level;
    }
  });

  const type = TYPES[segmentText(result, 'type')];
  if (segmentText(result, 'listing') === 'L' && type?.unlistable) {
    result.problems.push({
      ...problem(`${type.unlistable} are not normally listed`, 'Check the first letter and the company type against the certificate of incorporation.', 'check'),
      part: 'listing',
      start: 1,
      end: 1,
    });
    result.segments[0].status = 'check';
  }
  return result;
}

const segmentText = (result, key) => result.segments.find((s) => s.key === key)?.text;

// Cuts the text into the six parts, even when some are the wrong length. null if it cannot be lined up.
function splitCin(id) {
  if (id.length === 21) {
    const byPosition = [];
    let at = 0;
    for (const { length } of PARTS) byPosition.push(id.slice(at, (at += length)));
    const mixups = byPosition.every((text, i) => [...text].every((c) => fits(c, PARTS[i].kind) || canFix(c, PARTS[i].kind)));
    if (mixups) return byPosition;
  }
  // Only the last part has the wrong length, possibly with O/0 style mix-ups elsewhere.
  const lastWrong = id.match(/^([A-Z1])([0-9OILSBZG]{5})([A-Z01]{2})([0-9OILSBZG]{4})([A-Z01]{3})([0-9OI]+)$/);
  if (lastWrong && TYPES[fixLetters(lastWrong[5], TYPES) ?? lastWrong[5]]) return lastWrong.slice(1);
  // Otherwise split wherever letters change to digits.
  const runs = id.match(/^([A-Z]*)(\d+)([A-Z]+)(\d+)([A-Z]+)(\d+)$/);
  return runs && id.length >= 12 && id.length <= 30 ? runs.slice(1) : null;
}

const fits = (c, kind) => (kind === 'digit' ? isDigit(c) : isLetter(c));
const canFix = (c, kind) => (kind === 'digit' ? c in TO_DIGIT : c in TO_LETTERS);

// Swaps look-alike digits for letters until the result is a known code.
function fixLetters(text, known) {
  let options = [''];
  for (const c of text) {
    const letters = isLetter(c) ? [c] : TO_LETTERS[c] ?? [];
    options = options.flatMap((o) => letters.map((l) => o + l));
  }
  return options.find((o) => o in known);
}

function checkSegment(segment, today) {
  const { key, label, text, length, kind, start } = segment;
  const unit = kind === 'digit' ? 'digit' : 'letter';
  const name = key === 'number' ? 'registration number' : key === 'type' ? 'company type' : key === 'listing' ? 'listing letter' : `${label.toLowerCase()} code`.replace('year code', 'year');

  if (!text) return [problem('The first letter is missing', 'A CIN starts with L (listed) or U (unlisted).')];

  if (text.length !== length) {
    const zero = key === 'number' && text.length < length ? ' A zero may be missing at the front.' : '';
    return [problem(`The ${name} has ${plural(text.length, unit)}. It needs ${length}`, `Check “${text}” against the original.${zero}`)];
  }

  const wrong = [...text].findIndex((c) => !fits(c, kind));
  if (wrong >= 0) {
    const known = { listing: { L: 1, U: 1 }, state: STATES, type: TYPES }[key];
    const fixed = kind === 'digit' ? [...text].map((c) => (isDigit(c) ? c : TO_DIGIT[c])).join('') : fixLetters(text, known);
    const c = text[wrong];
    const position = start + wrong;
    const found = isDigit(c) ? `the digit ${c}` : `the letter ${c}`;
    return [
      {
        ...problem(`Character ${position} is ${found}. The ${name} uses only ${unit}s`, fixed ? `It is probably ${fixed[wrong]}, not ${c}.` : `Replace it with a ${unit}.`),
        at: { start: position, end: position },
        fixed,
      },
    ];
  }

  return CHECKS[key](text, segment, today);
}

// Each check fills in the meaning and returns any problems.
const CHECKS = {
  listing(text, segment) {
    if (text === 'L' || text === 'U') {
      segment.meaning = text === 'L' ? 'Listed' : 'Unlisted';
      return [];
    }
    return [problem(`A CIN cannot start with ${text}`, 'It starts with L (listed) or U (unlisted).')];
  },
  industry(text, segment) {
    segment.meaning = 'Business category';
    return text === '00000' ? [problem('The industry code is all zeros', 'Check it against the original.', 'check')] : [];
  },
  state(text, segment) {
    if (text in STATES || text in DOUBTFUL_STATES) {
      const [name, detail = ''] = STATES[text] ?? DOUBTFUL_STATES[text];
      segment.meaning = name;
      if (text in STATES) {
        segment.detail = detail;
        return [];
      }
      return [problem(`${text} is an unusual code for ${name}`, detail, 'check')];
    }
    return [problem(`${text} is not a state code`, STATE_HINTS[text] ?? 'Use the two letters on the certificate of incorporation, such as MH for Maharashtra.')];
  },
  year(text, segment, today) {
    if (text === UNKNOWN_YEAR) {
      segment.meaning = 'Not known';
      return [problem('The year is 9999', 'Some very old records use 9999 when the year is not known. Check it on the MCA website.', 'check')];
    }
    if (Number(text) > today.getFullYear()) return [problem(`The year ${text} is in the future`, 'Check the four digits after the state code.')];
    if (Number(text) < OLDEST_YEAR) return [problem(`The year ${text} is too early`, 'The oldest Indian companies we found date from 1863.')];
    segment.meaning = text;
    return [];
  },
  type(text, segment) {
    if (text in TYPES) {
      segment.meaning = TYPES[text].name;
      segment.detail = TYPES[text].detail ?? '';
      return [];
    }
    return [problem(`${text} is not a company type`, TYPE_HINTS[text] ?? 'Common types are PTC (private), PLC (public) and OPC (one person).')];
  },
  number(text, segment) {
    segment.meaning = 'Number at the registrar';
    return text === '000000' ? [problem('The registration number is all zeros', 'Check it against the original.', 'check')] : [];
  },
};

function readLlpin(letters, digits) {
  // "AAAO123" and "AAA-12O4": an O, I or L among the digits is a mix-up.
  if (letters.length > 3 && letters.length + digits.length === 7 && /^[OIL]+$/.test(letters.slice(3))) {
    digits = letters.slice(3) + digits;
    letters = letters.slice(0, 3);
  }
  const fixed = [...digits].map((c) => (isDigit(c) ? c : TO_DIGIT[c])).join('');
  const result = {
    id: `${letters}-${digits}`,
    entity: 'LLP',
    segments: [
      { key: 'series', label: 'Series', text: letters, start: 1, end: letters.length, meaning: 'Letters run in order of registration', detail: '', status: 'valid' },
      { key: 'number', label: 'Number', text: digits, start: letters.length + 1, end: letters.length + digits.length, meaning: 'Number in that series', detail: '', status: 'valid' },
    ],
    problems: [],
    notes: ['An LLPIN does not contain a state, year or type. LLPs have no shares, so they cannot be listed.'],
  };
  const fail = (i, title, fix, extra = {}) => {
    const s = result.segments[i];
    s.status = 'invalid';
    result.problems.push({ ...problem(title, fix), part: s.key, start: s.start, end: s.end, ...extra });
  };
  if (letters.length !== 3) fail(0, `This has ${plural(letters.length, 'letter')}. An LLPIN needs 3`, 'An LLPIN looks like AAA-1234.');
  if (digits.length !== 4) fail(1, `This has ${plural(digits.length, 'digit')}. An LLPIN needs 4`, 'An LLPIN looks like AAA-1234.');
  else if (fixed !== digits) {
    const at = [...digits].findIndex((c) => !isDigit(c));
    fail(1, `“${digits[at]}” is a letter. The last four characters must be digits`, `It is probably ${fixed[at]}, not ${digits[at]}.`, { fixed });
  }
  return result;
}

function otherNumber(id) {
  if (/^[A-Z]{5}\d{4}[A-Z]$/.test(id)) return { title: 'This looks like a PAN', fix: 'A PAN is a tax number. Paste the CIN or LLPIN instead.' };
  if (/^[A-Z]{4}\d{5}[A-Z]$/.test(id)) return { title: 'This looks like a TAN', fix: 'A TAN is a tax deduction number. Paste the CIN or LLPIN instead.' };
  if (/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]{3}$/.test(id)) return { title: 'This looks like a GSTIN', fix: 'A GSTIN is a GST number. Paste the CIN or LLPIN instead.' };
  if (/^F\d{5}$/.test(id)) return { title: 'This looks like an FCRN', fix: 'An FCRN is for a foreign company’s office in India. It is not a CIN or LLPIN.' };
  if (/^\d{8}$/.test(id)) return { title: 'This looks like a DIN', fix: 'A DIN identifies a director, not a company.' };
  if (/^\d{1,6}$/.test(id)) return { title: 'This is only a few digits', fix: 'It may be a registration number. Paste the full 21-character CIN.' };
  return null;
}

// ---------- 4. Results ----------

function problem(title, fix, level = 'invalid') {
  return { level, title, fix };
}

function failed(text, { title, fix }) {
  return finish({ id: text, entity: null, segments: [], problems: [problem(title, fix)], notes: [] });
}

function finish(result, today) {
  const levels = result.problems.map((p) => p.level);
  const status = levels.includes('invalid') ? 'invalid' : levels.includes('check') ? 'check' : 'valid';
  const read = (key) => result.segments.find((s) => s.key === key && s.status !== 'invalid')?.meaning || null;
  const company = result.entity === 'Company';
  return {
    ...result,
    status,
    listing: company ? read('listing') : null,
    state: company ? read('state') : null,
    year: company ? read('year') : null,
    type: company ? read('type') : null,
    suggestion: status === 'invalid' && today ? suggest(result, today) : null,
  };
}

// Offered only when every problem has a clear fix and the fixed number passes. Never applied for the user.
function suggest(result, today) {
  if (!result.segments.length) return null;
  const parts = result.segments.map((s) => result.problems.find((p) => p.part === s.key && p.fixed)?.fixed ?? s.text);
  const candidate = parts.join(result.entity === 'LLP' ? '-' : '');
  const strange = result.problems.some((p) => p.title.startsWith('Remove '));
  if (candidate === result.id && !strange) return null;
  return parseOne(candidate, today).status === 'invalid' ? null : candidate;
}
