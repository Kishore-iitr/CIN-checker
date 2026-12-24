// The page: reads the box, shows results. All number rules live in parser.js.
import { parseList, parseOne } from './parser.js';
import { toCsv, toTabs } from './export.js';

const $ = (id) => document.getElementById(id);
const input = $('input');

const STATUS = {
  valid: { label: 'Valid', icon: 'M3 8.5l3.2 3.2L13 5' },
  check: { label: 'Check this', icon: 'M8 3v6M8 12.2v.3' },
  invalid: { label: 'Not valid', icon: 'M4 4l8 8M12 4l-8 8' },
};

const EXAMPLE = `L17110MH1973PLC019786
U74102TS2023PTC174367
ACA-6176
L1711OMH1973PLC019786
U72200XX2015PTC123456
U62013MH2024PTC41234
L17110MH1973PTC019786`;

const BATCH = 100; // rows drawn at a time, so long lists stay quick

let results = [];
let filter = 'all';
let shownCount = BATCH;

// Builds an element. Text always goes in as text, never as HTML, so pasted code cannot run.
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'class') node.className = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

function icon(path) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(ns, 'path');
  for (const [k, v] of Object.entries({ d: path, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) p.setAttribute(k, v);
  svg.append(p);
  return svg;
}

// ---------- One number ----------

function anatomy(result) {
  return el(
    'div',
    { class: 'anatomy' },
    ...result.segments.map((s) =>
      el(
        'div',
        { class: `part ${s.status}` },
        el('span', { class: 'part-text' }, s.text || '–'),
        el(
          'div',
          { class: 'part-info' },
          el('span', { class: 'part-label' }, s.label),
          el('span', { class: 'part-meaning' }, s.status === 'invalid' ? 'Not valid' : s.meaning),
          s.detail && el('span', { class: 'part-detail' }, s.detail),
        ),
      ),
    ),
  );
}

// The number with its wrong characters marked.
function markedNumber(result) {
  const box = el('span', { class: 'number' });
  const chars = [...result.id.slice(0, 60)];
  let position = 0;
  let last = null;
  for (const c of chars) {
    const counts = /[A-Z0-9]/.test(c) && result.segments.length;
    if (counts) position++;
    const hit = counts && result.problems.filter((p) => p.start && position >= p.start && position <= p.end).sort((a) => (a.level === 'invalid' ? -1 : 1))[0];
    const level = hit ? hit.level : '';
    if (last && last.level === level) last.node.append(c);
    else {
      const node = level ? el('mark', { class: level }, c) : el('span', {}, c);
      box.append(node);
      last = { node, level };
    }
  }
  if (result.id.length > 60) box.append('…');
  return box;
}

function cell(name, value, extra = '') {
  return el('dl', { class: `cell ${extra}` }, el('dt', {}, name), value instanceof Node ? el('dd', {}, value) : el('dd', value ? {} : { class: 'none' }, value || '–'));
}

function resultItem(result) {
  const { label, icon: path } = STATUS[result.status];
  const isLlp = result.entity === 'LLP';
  const item = el('li', { class: `item ${result.status}` });

  const number = markedNumber(result);
  if (result.repeatOf) number.append(el('span', { class: 'repeat' }, `Repeat of line ${result.repeatOf}`));

  const row = el(
    'div',
    { class: 'row' },
    cell('Number', number, 'id'),
    cell('Result', el('span', { class: 'badge' }, icon(path), label), 'result'),
  );
  if (isLlp) {
    row.append(cell('Kind', 'LLP'), cell('Listing, state, year and type', 'Not stored in an LLPIN', 'wide'));
  } else if (result.entity) {
    row.append(cell('Kind', 'Company'), cell('Listing', result.listing), cell('State', result.state), cell('Year', result.year), cell('Type', result.type));
  }
  item.append(row);

  if (result.problems.length) {
    item.append(
      el(
        'div',
        { class: 'problems' },
        el('ul', {}, ...result.problems.map((p) => el('li', {}, el('strong', {}, `${p.title}.`), ` ${p.fix}`))),
        result.suggestion && el('div', { class: 'suggestion' }, el('span', {}, 'Did you mean ', el('span', { class: 'mono' }, result.suggestion), '?'), el('button', { type: 'button', class: 'button quiet', onclick: () => useSuggestion(result) }, 'Use this')),
      ),
    );
  }

  if (result.segments.length) {
    const toggle = el('button', { type: 'button', class: 'toggle', 'aria-expanded': 'false', onclick: () => setOpen(toggle.getAttribute('aria-expanded') !== 'true') }, el('span', { class: 'sr-only' }, 'See each part'), icon('M3.5 6l4.5 4.5L12.5 6'));
    let panel;
    const setOpen = (open) => {
      toggle.setAttribute('aria-expanded', open);
      if (open && !panel) {
        panel = el('div', { class: 'breakdown' }, anatomy(result), ...result.notes.map((n) => el('p', {}, n)));
        item.append(panel);
      }
      if (panel) panel.hidden = !open;
    };
    row.append(toggle);
    if (results.length === 1) setOpen(true);
  }
  return item;
}

function useSuggestion(result) {
  const lines = input.value.split(/\r\n|\r|\n|\u2028|\u2029/);
  lines[result.line - 1] = lines[result.line - 1].replace(result.raw, () => result.suggestion);
  input.value = lines.join('\n');
  check();
  $('results').focus({ preventScroll: true });
}

// ---------- The page ----------

function check() {
  results = parseList(input.value);
  filter = 'all';
  shownCount = BATCH;
  render();
  $('announce').textContent = results.length ? summary() : '';
}

const count = (status) => results.filter((r) => r.status === status).length;
const visible = () => results.filter((r) => filter === 'all' || (filter === 'repeat' ? r.repeatOf : r.status === filter));
const number = (n) => n.toLocaleString('en-IN');

function summary() {
  return `${number(results.length)} checked: ${number(count('valid'))} valid, ${number(count('check'))} to check, ${number(count('invalid'))} not valid.`;
}

function toolbar() {
  const repeats = results.filter((r) => r.repeatOf).length;
  const options = [
    ['all', 'All', results.length],
    ['valid', 'Valid', count('valid')],
    ['check', 'To check', count('check')],
    ['invalid', 'Not valid', count('invalid')],
    ['repeat', 'Repeats', repeats],
  ].filter(([key, , n]) => key === 'all' || n > 0);

  const filters = options.map(([key, label, n]) =>
    el('button', { type: 'button', class: 'filter', 'aria-pressed': String(filter === key), 'data-key': key, onclick: () => setFilter(key) }, label, ' ', el('strong', {}, number(n))),
  );
  return [
    el('div', { class: 'filters', role: 'group', 'aria-label': 'Show' }, ...filters),
    el('div', { class: 'exports' }, el('button', { type: 'button', class: 'link', onclick: copy }, 'Copy table'), el('button', { type: 'button', class: 'link', onclick: download }, 'Download CSV')),
  ];
}

function setFilter(key) {
  filter = key;
  shownCount = BATCH;
  render();
  $('toolbar').querySelector(`[data-key="${key}"]`)?.focus({ preventScroll: true });
}

async function copy(event) {
  const button = event.currentTarget;
  let message = 'Copied';
  try {
    await navigator.clipboard.writeText(toTabs(visible()));
  } catch {
    message = 'Copy blocked. Use CSV';
  }
  button.textContent = message;
  $('announce').textContent = message;
  setTimeout(() => (button.textContent = 'Copy table'), 2000);
}

function download() {
  const url = URL.createObjectURL(new Blob([toCsv(visible())], { type: 'text/csv;charset=utf-8' }));
  const link = el('a', { href: url, download: 'cin-check.csv' });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function render() {
  const any = results.length > 0;
  $('results').hidden = !any;
  $('guide').hidden = any;
  $('clear').hidden = !input.value;
  $('message').hidden = true;
  if (!any) return;

  const rows = visible();
  $('toolbar').replaceChildren(...toolbar());
  $('rows').replaceChildren(...rows.slice(0, shownCount).map(resultItem));
  updateMore(rows.length);
}

function updateMore(total) {
  const left = total - shownCount;
  $('more').hidden = left <= 0;
  $('more').textContent = `Show ${number(Math.min(left, BATCH))} more of ${number(left)}`;
}

$('more').addEventListener('click', () => {
  const rows = visible();
  const added = rows.slice(shownCount, shownCount + BATCH).map(resultItem);
  $('rows').append(...added);
  shownCount += BATCH;
  updateMore(rows.length);
  added[0]?.querySelector('button')?.focus({ preventScroll: true });
});

let timer;
input.addEventListener('input', (event) => {
  $('message').hidden = true;
  clearTimeout(timer);
  // Check a paste at once. While someone is typing, wait for the button, or for a pause once results are showing.
  if (event.inputType === 'insertFromPaste' || !input.value) check();
  else if (results.length) timer = setTimeout(check, 500);
  else $('clear').hidden = false;
});

input.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) $('form').requestSubmit();
});

$('form').addEventListener('submit', (event) => {
  event.preventDefault();
  clearTimeout(timer);
  check();
  if (results.length) return showResults();
  $('message').textContent = 'Paste at least one CIN or LLPIN first.';
  $('message').hidden = false;
  input.focus();
});

function showResults() {
  $('results').scrollIntoView();
  $('results').focus({ preventScroll: true });
}

$('example').addEventListener('click', () => {
  input.value = EXAMPLE;
  check();
  showResults();
});

$('clear').addEventListener('click', () => {
  input.value = '';
  check();
  input.focus();
});

$('anatomy').append(anatomy(parseOne('L17110MH1973PLC019786')));
check(); // the browser may restore earlier text on reload
