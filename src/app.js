// Glue only: fetch, call the pure functions, put HTML on the page.

import { eventsUrl, loadEvents, WINDOWS } from './lib/ioda.js';
import { buildRows } from './lib/events.js';
import { buildView, renderDetail, renderDetailNothing, renderLegend, renderMessage, renderQuietLine } from './lib/render.js';
import { visitorTimeZone } from './lib/time.js';

// An answer from this page load is reused for up to this long (for example the 7-day answer fetched
// for the quiet line, when the visitor then opens the 7-day view). Its own "Checked at" time is shown.
const REUSE_MS = 5 * 60 * 1000;

const timeZone = visitorTimeZone();
const el = {
  map: document.getElementById('map'),
  quiet: document.getElementById('quiet'),
  legend: document.getElementById('legend'),
  message: document.getElementById('message'),
  warning: document.getElementById('warning'),
  summary: document.getElementById('summary'),
  checked: document.getElementById('checked'),
  list: document.getElementById('list'),
  detail: document.getElementById('detail'),
  detailBody: document.getElementById('detail-body'),
  detailClose: document.getElementById('detail-close'),
  windowButtons: [...document.querySelectorAll('.window-button')],
};

let mapCodes = new Set();
let rowsByCode = new Map();
let currentWindow = '24h';
let requestId = 0;
let lastOutcome = null;
const answers = {}; // windowKey -> { result, checkedAt (s), arrivedMs }
const inFlight = {}; // windowKey -> the promise of a call already on its way (never two calls for one window)

el.legend.innerHTML = renderLegend();

function countryPaths() {
  return [...el.map.querySelectorAll('path.country')];
}

function colourMap(states) {
  for (const p of countryPaths()) {
    p.classList.remove('state-outage', 'state-one-signal');
    const state = states[p.dataset.iso2];
    if (state) p.classList.add(`state-${state}`);
  }
}

function selectOnMap(code) {
  for (const p of countryPaths()) p.classList.toggle('selected', Boolean(code) && p.dataset.iso2 === code);
}

function closeDetail() {
  el.detail.hidden = true;
  el.detailBody.innerHTML = '';
  selectOnMap(null);
}

function openDetail(code, name) {
  const row = code ? rowsByCode.get(code) : null;
  el.detailBody.innerHTML = row ? renderDetail(row, timeZone) : renderDetailNothing(code, name);
  el.detail.hidden = false;
  selectOnMap(code);
  el.detail.scrollIntoView({ block: 'nearest' });
}

// Clear everything from the last answer first: old data is never shown as if it were new.
function showLoading() {
  closeDetail();
  rowsByCode = new Map();
  colourMap({});
  for (const node of [el.quiet, el.warning, el.list, el.summary, el.checked]) node.innerHTML = '';
  el.message.innerHTML = renderMessage('loading');
}

// One IODA call for a window, unless this page load already has a recent answer for it,
// or a call for it is already on its way.
function answerFor(windowKey) {
  const saved = answers[windowKey];
  if (saved && Date.now() - saved.arrivedMs < REUSE_MS) return Promise.resolve(saved);
  if (!inFlight[windowKey]) {
    inFlight[windowKey] = loadEvents(eventsUrl(windowKey, Date.now() / 1000)).then((result) => {
      const answer = { result, checkedAt: Math.floor(Date.now() / 1000), arrivedMs: Date.now() };
      if (result.outcome === 'ok') answers[windowKey] = answer; // failures are never reused
      delete inFlight[windowKey];
      return answer;
    });
  }
  return inFlight[windowKey];
}

function show(view) {
  rowsByCode = new Map(view.rows.map((r) => [r.code, r]));
  colourMap(view.states);
  el.message.innerHTML = view.messageHtml;
  el.warning.innerHTML = view.warningHtml;
  el.quiet.innerHTML = view.quietHtml;
  el.list.innerHTML = view.listHtml;
  el.summary.innerHTML = view.summaryHtml; // built by render.js, IODA text already escaped
  el.checked.innerHTML = view.checkedAtHtml;
}

async function load(windowKey, { focusSummary = false } = {}) {
  const id = ++requestId;
  currentWindow = windowKey;
  lastOutcome = 'loading';
  showLoading();
  const { result, checkedAt } = await answerFor(windowKey);
  if (id !== requestId) return; // a newer request was started: ignore this answer
  const base = { ...result, checkedAt, timeZone, mapCodes, windowKey, windowLabel: WINDOWS[windowKey].label };
  const view = buildView({ ...base, sevenDay: { outcome: 'loading', rows: [] } });
  show(view);
  lastOutcome = result.outcome;
  if (focusSummary) (el.summary.textContent ? el.summary : el.message).focus();

  // A quiet 24-hour view: ask for 7 days too, only to count the countries with an outage there.
  const quiet = windowKey === '24h' && result.outcome === 'ok' && !view.rows.some((r) => r.state === 'outage');
  if (!quiet) return;
  const week = await answerFor('7d');
  if (id !== requestId) return;
  const sevenDay = week.result.outcome === 'ok'
    ? { outcome: 'ok', rows: buildRows(week.result.events, week.result.answerTime).rows }
    : { outcome: week.result.outcome, rows: [] };
  el.quiet.innerHTML = renderQuietLine({ windowKey, outcome: result.outcome, rows: view.rows, sevenDay });
}

function selectWindow(key, options) {
  for (const b of el.windowButtons) b.setAttribute('aria-pressed', String(b.dataset.window === key));
  load(key, options);
}

async function loadMap() {
  try {
    const res = await fetch('assets/world.svg');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    el.map.innerHTML = await res.text(); // our own file from this repository
    mapCodes = new Set(countryPaths().map((p) => p.dataset.iso2).filter(Boolean));
  } catch (err) {
    console.error('Could not load the map:', err);
    el.map.textContent = 'The map could not be loaded. The list still shows every country.';
  }
}

el.map.addEventListener('click', (event) => {
  const path = event.target.closest('path.country');
  if (!path) return;
  openDetail(path.dataset.iso2 || null, path.dataset.name);
});

el.list.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-code]');
  if (!button) return;
  openDetail(button.dataset.code, button.textContent);
});

// "Show the last 7 days" in the quiet line does exactly what the "Last 7 days" switch does,
// then moves keyboard focus to the summary line.
el.quiet.addEventListener('click', (event) => {
  if (event.target.closest('button[data-action="show-7d"]')) selectWindow('7d', { focusSummary: true });
});

el.detailClose.addEventListener('click', closeDetail);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !el.detail.hidden) closeDetail();
});

for (const button of el.windowButtons) {
  button.addEventListener('click', () => {
    const key = button.dataset.window;
    // The window already shown is asked again only after a failed answer.
    if (key === currentWindow && lastOutcome !== 'error' && lastOutcome !== 'timeout') return;
    selectWindow(key);
  });
}

await loadMap();
load(currentWindow);
