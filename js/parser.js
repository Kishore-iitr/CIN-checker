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

// Cyrillic and Greek capitals that look the same as A-Z.
const LOOKALIKES = Object.fromEntries([...'АВЕКМНОРСТХЅІЈ'].map((c, i) => [c, 'ABEKMHOPCTXSIJ'[i]]).concat([...'ΑΒΕΖΗΙΚΜΝΟΡΤΧ'].map((c, i) => [c, 'ABEZHIKMNOPTX'[i]])));

// The plain character for a look-alike letter or a digit in another script, or undefined.
function plainVersion(c) {
  const upper = c.toUpperCase();
  if (upper in LOOKALIKES) return LOOKALIKES[upper];
  if (!/\p{Nd}/u.test(c)) return undefined;
  let value = 0; // Unicode keeps each script's digits in order from 0 to 9
  while (/\p{Nd}/u.test(String.fromCodePoint(c.codePointAt(0) - value - 1))) value++;
  return String(value % 10);
}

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
  const unlabelled = listed.replace(/^CIN(?=[LU]\d{4})/, '').replace(/^(?:CIN|LLPIN)(?:\s*(?:NO|NUMBER)\b\.?)?\s*(?:[:#=]|-\s|\s)\s*/, '');
  // "CIN 1234" could be a real LLPIN, so keep it whole.
  return /^\d{4}$/.test(unlabelled) ? listed : unlabelled;
}

function splitLine(line) {
  const pieces = line.split(/[,;|\t]/).filter((p) => p.trim());
  let likely = pieces.filter((p) => looksLikeNumber(p) || numbersInside(tidy(p)).length);
  // A spreadsheet row often has a GSTIN or PAN next to the CIN. Skip those, but only when a better cell is there.
  if (line.includes('\t')) {
    const better = likely.filter((p) => !otherNumber(squash(tidy(p))));
    if (better.length) likely = better;
  }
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
  const strange = [...new Set([...squashed].filter((c) => !/[A-Z0-9]/.test(c)))];
  const id = [...squashed].map((c) => (/[A-Z0-9]/.test(c) ? c : plainVersion(c) ?? '')).join('');

  const other = otherNumber(id);
  if (other) return failed(text, other);
  if (!/\d/.test(id)) {
    return failed(text, {
      title: 'This has no digits, so it is not a CIN or LLPIN',
      fix: 'If it is a company name, look up its number on the MCA website first.',
    });
  }

  // One letter then five or more digits is a CIN cut short, not an LLPIN.
  const llp = /^[LU]\d{5}/.test(id) ? null : splitLlpin(id);
  const result = llp ? readLlpin(...llp) : readCin(id, today);

  const lookalikes = strange.filter(plainVersion);
  const strays = strange.filter((c) => !plainVersion(c)).slice(0, 5);
  if (strays.length) {
    const verb = strays.length === 1 ? 'does' : 'do';
    result.problems.unshift(problem(`${strays.map((c) => `“${c}”`).join(' ')} ${verb} not belong here`, 'Use only the letters A to Z and digits.'));
  }
  result.problems.unshift(...lookalikes.slice(0, 5).map((c) => problem(`“${c}” is a look-alike character from another alphabet`, `Type ${plainVersion(c)} instead.`)));
  result.hadStrange = strange.length > 0;
  return finish(result, today);
}

function readCin(id, today) {
  const texts = splitCin(id);
  const result = { id, entity: 'Company', segments: [], problems: [], notes: [] };

  if (!texts) {
    result.entity = null;
    const joined = id.length > 21 && id.length % 21 === 0 && id.match(/.{21}/g).every((part) => part.match(CIN_IN_TEXT));
    if (joined) {
      result.problems.push(problem(`${id.length / 21} CINs are joined together`, 'Put each one on its own line.'));
      return result;
    }
    const order = { 21: 'The letters and digits are not in CIN order', 7: 'The letters and digits are not in LLPIN order' }[id.length];
    result.problems.push(
      problem(
        order ?? `This has ${plural(id.length, 'character')}. A CIN has 21 and an LLPIN has 7`,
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
    // Trust the positions if the odd characters are look-alikes, or there are only one or two.
    const odd = byPosition.flatMap((text, i) => [...text].filter((c) => !fits(c, PARTS[i].kind)).map((c) => canFix(c, PARTS[i].kind)));
    if (odd.length <= 2 || odd.every(Boolean)) return byPosition;
  }
  // Only the last part has the wrong length, possibly with O/0 style mix-ups elsewhere.
  const lastWrong = id.match(/^([A-Z1])([0-9OILSBZG]{5})([A-Z01]{2})([0-9OILSBZG]{4})([A-Z01]{3})([0-9OI]+)$/);
  if (lastWrong && TYPES[fixLetters(lastWrong[5], TYPES) ?? lastWrong[5]]) return lastWrong.slice(1);
  // Otherwise split wherever letters change to digits.
  const runs = id.match(/^([A-Z]*)(\d+)([A-Z]+)(\d+)([A-Z]+)(\d+)$/);
  if (runs && id.length >= 12 && id.length <= 30) return runs.slice(1);
  // The front or the registration number is missing.
  const partial = id.match(/^([LU]?)(\d{5}|)([A-Z]{2})(\d{4})([A-Z]{3})(\d{0,6})$/);
  return partial && partial.slice(1);
}

const fits = (c, kind) => (kind === 'digit' ? isDigit(c) : isLetter(c));
const canFix = (c, kind) => (kind === 'digit' ? c in TO_DIGIT : c in TO_LETTERS);

// Swaps look-alike letters for digits. undefined if any letter has no look-alike.
function fixDigits(text) {
  const digits = [...text].map((c) => (isDigit(c) ? c : TO_DIGIT[c]));
  return digits.every(Boolean) ? digits.join('') : undefined;
}

// Swaps look-alike digits for letters until the result is a known code (or any letters, if no codes are given).
function fixLetters(text, known) {
  let options = [''];
  for (const c of text) {
    const letters = isLetter(c) ? [c] : TO_LETTERS[c] ?? [];
    options = options.flatMap((o) => letters.map((l) => o + l));
  }
  return known ? options.find((o) => o in known) : options[0];
}

function checkSegment(segment, today) {
  const { key, label, text, length, kind, start } = segment;
  const unit = kind === 'digit' ? 'digit' : 'letter';
  const name = key === 'number' ? 'registration number' : key === 'type' ? 'company type' : key === 'listing' ? 'listing letter' : `${label.toLowerCase()} code`.replace('year code', 'year');

  if (!text && key === 'listing') return [problem('The first letter is missing', 'A CIN starts with L (listed) or U (unlisted).')];
  if (!text) return [problem(`The ${name} is missing`, `It has ${plural(length, unit)}.`)];

  if (text.length !== length) {
    const zero = key === 'number' && text.length < length ? ' A zero may be missing at the front.' : '';
    return [problem(`The ${name} has ${plural(text.length, unit)}. It needs ${length}`, `Check “${text}” against the original.${zero}`)];
  }

  const known = { listing: { L: 1, U: 1 }, state: STATES, type: TYPES }[key];
  const wrong = wrongCharacter(text, kind, start, name, known);
  if (wrong) return [wrong];

  return CHECKS[key](text, segment, today);
}

// Names the first character of the wrong kind, and a fix if it is a known mix-up such as O for 0.
function wrongCharacter(text, kind, start, name, known) {
  const i = [...text].findIndex((c) => !fits(c, kind));
  if (i < 0) return null;
  const c = text[i];
  const fixed = kind === 'digit' ? fixDigits(text) : fixLetters(text, known);
  const hint = !fixed ? `Replace it with a ${kind}.` : kind === 'digit' ? `It is probably ${fixed[i]}, not ${c}.` : `It may be ${fixed[i]}.`;
  return {
    ...problem(`Character ${start + i} is the ${isDigit(c) ? 'digit' : 'letter'} ${c}. The ${name} uses only ${kind}s`, hint),
    at: { start: start + i, end: start + i },
    fixed,
  };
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

// Returns [letters, digits], or null if this does not look like an LLPIN.
function splitLlpin(id) {
  if (id.length === 7) {
    const parts = [id.slice(0, 3), id.slice(3)];
    const odd = [...parts[0]].filter((c) => !isLetter(c)).length + [...parts[1]].filter((c) => !isDigit(c)).length;
    if (odd <= 2) return parts;
  }
  const runs = id.length <= 10 && id.match(/^([A-Z]{1,5})(\d{2,7})$/);
  return runs ? runs.slice(1) : null;
}

function readLlpin(letters, digits) {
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
  const odd = [wrongCharacter(letters, 'letter', 1, 'first part'), wrongCharacter(digits, 'digit', letters.length + 1, 'second part')];
  odd.forEach((p, i) => p && fail(i, p.title, p.fix, { ...p.at, fixed: p.fixed }));
  return result;
}

function otherNumber(id) {
  if (/^[A-Z]{5}\d{4}[A-Z]$/.test(id)) return { title: 'This looks like a PAN', fix: 'A PAN is a tax number. Paste the CIN or LLPIN instead.' };
  if (/^[A-Z]{4}\d{5}[A-Z]$/.test(id)) return { title: 'This looks like a TAN', fix: 'A TAN is a tax deduction number. Paste the CIN or LLPIN instead.' };
  if (/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]{3}$/.test(id)) return { title: 'This looks like a GSTIN', fix: 'A GSTIN is a GST number. Paste the CIN or LLPIN instead.' };
  if (/^F\d{5}$/.test(id)) return { title: 'This looks like an FCRN', fix: 'An FCRN is for a foreign company’s office in India. It is not a CIN or LLPIN.' };
  if (/^IN[EF][A-Z0-9]{8}\d$/.test(id)) return { title: 'This looks like an ISIN', fix: 'An ISIN identifies a share or bond. Paste the company’s CIN instead.' };
  if (/^UDYAM[A-Z]{2}\d{9}$/.test(id)) return { title: 'This looks like a Udyam number', fix: 'It is a small-business registration. Paste the CIN or LLPIN instead.' };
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
  if (candidate === result.id && !result.hadStrange) return null;
  return parseOne(candidate, today).status === 'invalid' ? null : candidate;
}
