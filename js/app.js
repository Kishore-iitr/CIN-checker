// The page: reads the box, shows results. All number rules live in parser.js.
import { parseList, parseOne } from './parser.js';

const $ = (id) => document.getElementById(id);
const input = $('input');

const STATUS = {
  valid: { label: 'Valid', icon: 'M3 8.5l3.2 3.2L13 5' },
  check: { label: 'Check this', icon: 'M8 3v6M8 12.2v.3' },
  invalid: { label: 'Not valid', icon: 'M4 4l8 8M12 4l-8 8' },
};

let results = [];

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
  const chars = [...result.id];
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
  if (result.entity) {
    row.append(
      cell('Kind', result.entity),
      cell('Listing', isLlp ? 'Not applicable' : result.listing),
      cell('State', isLlp ? 'Not in LLPIN' : result.state),
      cell('Year', isLlp ? 'Not in LLPIN' : result.year),
      cell('Type', isLlp ? 'LLP' : result.type),
    );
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
  render();
}

function render() {
  const any = results.length > 0;
  $('results').hidden = !any;
  $('guide').hidden = any;
  $('clear').hidden = !input.value;
  $('rows').replaceChildren(...results.map(resultItem));
}

let timer;
input.addEventListener('input', () => {
  clearTimeout(timer);
  timer = setTimeout(check, 200);
});

$('form').addEventListener('submit', (event) => {
  event.preventDefault();
  clearTimeout(timer);
  check();
  if (results.length) $('results').scrollIntoView();
  else input.focus();
});

$('anatomy').append(anatomy(parseOne('L17110MH1973PLC019786')));
check(); // the browser may restore earlier text on reload
