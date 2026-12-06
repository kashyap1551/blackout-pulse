// Pure functions that return HTML strings: list, detail panel, legend and messages.
// All visible wording is DRAFT (see the BP-01 report). Text from IODA is always escaped.

import { buildRows, mapStates, signalName, signalExplanation } from './events.js';
import { formatTime } from './time.js';
import { countryPageUrl } from './ioda.js';

export const MESSAGES = {
  loading: 'Asking IODA… this can take up to 30 seconds.',
  empty: 'IODA reports no outages in this window.',
  error: 'IODA did not answer. Try again in a few minutes.',
};

export const STATE_LABELS = {
  outage: 'Outage: 2 or more signals agree',
  'one-signal': 'One signal only',
  none: 'Nothing detected',
};

const SHORT_LABELS = { outage: 'Outage', 'one-signal': 'One signal only' };

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderMessage(kind) {
  const role = kind === 'error' ? 'alert' : 'status';
  return `<p class="message message-${kind}" role="${role}">${escapeHtml(MESSAGES[kind])}</p>`;
}

export function renderLegend() {
  const item = (state) => `<li><span class="swatch swatch-${state}" aria-hidden="true"></span>${escapeHtml(STATE_LABELS[state])}</li>`;
  return `<ul class="legend" aria-label="Map key">${['outage', 'one-signal', 'none'].map(item).join('')}</ul>`;
}

function endText(item, timeZone) {
  return item.ongoing ? 'Ongoing' : formatTime(item.end, timeZone);
}

// In the list a time may wrap only after its comma: "5 Dec," then "17:30 CET".
function listTime(text) {
  const [date, time] = text.split(', ');
  return time ? `${date.replace(' ', '\u00A0')}, ${time.replace(/ /g, '\u00A0')}` : text;
}

function signalList(signals) {
  return signals.map((s) => escapeHtml(signalName(s))).join(', ');
}

export function renderList(rows, timeZone, mapCodes = null) {
  if (!rows.length) return '';
  const body = rows.map((r) => {
    const offMap = mapCodes && !mapCodes.has(r.code) ? ' <span class="muted">(not on the map)</span>' : '';
    return `<tr class="row-${r.state}">` +
      `<th scope="row"><button type="button" class="country-button" data-code="${escapeHtml(r.code)}">${escapeHtml(r.name)}</button>${offMap}</th>` +
      `<td data-label="State"><span class="state state-${r.state}">${escapeHtml(SHORT_LABELS[r.state])}</span></td>` +
      `<td data-label="Signals">${signalList(r.signals)}</td>` +
      `<td data-label="Started">${escapeHtml(listTime(formatTime(r.start, timeZone)))}</td>` +
      `<td data-label="Ended">${escapeHtml(listTime(endText(r, timeZone)))}</td>` +
      '</tr>';
  }).join('');
  return '<table class="list">' +
    '<caption>Countries where IODA detected something, newest start first</caption>' +
    '<thead><tr><th scope="col">Country</th><th scope="col">State</th><th scope="col">Signals</th><th scope="col">Started</th><th scope="col">Ended</th></tr></thead>' +
    `<tbody>${body}</tbody></table>`;
}

function ioDaLink(code) {
  return `<p><a href="${escapeHtml(countryPageUrl(code))}" target="_blank" rel="noopener">Open this country on IODA</a></p>`;
}

export function renderDetail(row, timeZone) {
  const bySignal = new Map();
  for (const e of row.events) {
    if (!bySignal.has(e.signal)) bySignal.set(e.signal, []);
    bySignal.get(e.signal).push(e);
  }
  const items = [...bySignal].map(([signal, events]) => {
    const explain = signalExplanation(signal);
    const spans = events.map((e) => `${escapeHtml(formatTime(e.start, timeZone))} to ${escapeHtml(endText(e, timeZone))}`).join('; ');
    return `<li><b>${escapeHtml(signalName(signal))}</b>${explain ? `: ${escapeHtml(explain)}` : ''}<br><span class="muted">${spans}</span></li>`;
  }).join('');
  const apart = row.state === 'one-signal' && row.signals.length > 1
    ? '<p class="muted">More than one signal dropped, but not at the same time.</p>'
    : '';
  return `<h2 id="detail-title">${escapeHtml(row.name)}</h2>` +
    `<p><span class="state state-${row.state}">${escapeHtml(STATE_LABELS[row.state])}</span></p>` +
    apart +
    (row.state === 'outage'
      ? `<p>Signals agreed from ${escapeHtml(formatTime(row.start, timeZone))}. ${row.ongoing ? 'They still agree: ongoing.' : `They stopped agreeing at ${escapeHtml(formatTime(row.end, timeZone))}.`}</p>`
      : `<p>Started ${escapeHtml(formatTime(row.start, timeZone))}. ${row.ongoing ? 'Ongoing.' : `Ended ${escapeHtml(formatTime(row.end, timeZone))}.`}</p>`) +
    `<h3>Signals that dropped</h3><ul class="signals">${items}</ul>` +
    ioDaLink(row.code);
}

export function renderDetailNothing(code, name) {
  const title = `<h2 id="detail-title">${escapeHtml(name || code || 'Unknown')}</h2>`;
  if (!code) {
    return title + "<p>This shape has no country code, so IODA's data cannot be shown on it. The list has every country IODA reported.</p>";
  }
  return title +
    `<p><span class="state state-none">${escapeHtml(STATE_LABELS.none)}</span></p>` +
    '<p>IODA reports nothing for this country in this window.</p>' +
    ioDaLink(code);
}

export function renderCheckedAt(checkedAt, timeZone) {
  return `Checked at ${escapeHtml(formatTime(checkedAt, timeZone))}. IODA reports times in UTC.`;
}

export function renderSummary(rows, windowLabel) {
  const outages = rows.filter((r) => r.state === 'outage').length;
  const single = rows.length - outages;
  const countries = (n) => `${n} ${n === 1 ? 'country' : 'countries'}`;
  return `${escapeHtml(windowLabel)}: ${countries(outages)} with an outage, ${countries(single)} with one signal only.`;
}

// Everything the page shows for one answer (or failure). Never keeps anything from an earlier answer.
export function buildView({ outcome, events, answerTime, checkedAt, timeZone, mapCodes = new Set(), windowLabel = '' }) {
  const empty = { listHtml: '', states: {}, noShape: [], rows: [], summaryHtml: '', checkedAtHtml: '' };
  if (outcome !== 'ok') return { ...empty, messageHtml: renderMessage('error') };
  const { rows, skipped } = buildRows(events, answerTime);
  const checkedAtHtml = renderCheckedAt(checkedAt, timeZone);
  if (!rows.length) return { ...empty, skipped, checkedAtHtml, messageHtml: renderMessage('empty') };
  return {
    messageHtml: '',
    listHtml: renderList(rows, timeZone, mapCodes),
    states: mapStates(rows),
    noShape: rows.filter((r) => !mapCodes.has(r.code)).map((r) => r.code),
    rows,
    skipped,
    summaryHtml: windowLabel ? renderSummary(rows, windowLabel) : '',
    checkedAtHtml,
  };
}
