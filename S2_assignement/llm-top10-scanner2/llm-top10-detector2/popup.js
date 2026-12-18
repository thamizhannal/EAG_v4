/* Popup controller. The collect* functions run inside the page, so they must be self-contained. */

// Runs in the page: returns visible text, hidden candidates and raw source.
function collectPageData() {
  const MAX_TEXT = 2000;
  const LIMIT = 5000;
  const trunc = s => String(s).replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);

  const selectorOf = el => {
    if (el.id) return '#' + el.id;
    const parts = [];
    let e = el;
    while (e && e.nodeType === 1 && parts.length < 4) {
      let p = e.tagName.toLowerCase();
      if (e.parentElement) {
        const sibs = Array.from(e.parentElement.children).filter(c => c.tagName === e.tagName);
        if (sibs.length > 1) p += ':nth-of-type(' + (sibs.indexOf(e) + 1) + ')';
      }
      parts.unshift(p);
      e = e.parentElement;
    }
    return parts.join(' > ');
  };

  const hiddenReason = el => {
    let e = el;
    while (e && e.nodeType === 1) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none') return 'display:none';
      if (cs.visibility === 'hidden') return 'visibility:hidden';
      if (parseFloat(cs.opacity) === 0) return 'opacity:0';
      e = e.parentElement;
    }
    if (el.closest('[aria-hidden="true"]')) return 'aria-hidden';
    const cs = getComputedStyle(el);
    if (parseFloat(cs.fontSize) <= 1) return 'font-size ~0';
    const r = el.getBoundingClientRect();
    if (r.right < 0 || r.bottom < 0 || r.left < -5000 || r.top < -5000) return 'off-screen';
    let bg = 'rgba(0, 0, 0, 0)';
    let bgEl = el;
    while (bgEl && bg === 'rgba(0, 0, 0, 0)') {
      bg = getComputedStyle(bgEl).backgroundColor;
      bgEl = bgEl.parentElement;
    }
    if (bg !== 'rgba(0, 0, 0, 0)' && cs.color === bg) return 'text colour matches background';
    return null;
  };

  const out = { visibleText: '', candidates: [], html: '', url: location.href };
  if (!document.body) return out;

  out.visibleText = document.body.innerText || '';
  out.html = document.documentElement.outerHTML || '';

  const all = Array.from(document.body.querySelectorAll('*')).slice(0, LIMIT);
  for (const el of all) {
    if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'].includes(el.tagName)) continue;

    const own = Array.from(el.childNodes).filter(n => n.nodeType === 3).map(n => n.textContent).join(' ').trim();
    if (own) {
      const reason = hiddenReason(el);
      if (reason) out.candidates.push({ kind: 'hidden', reason: reason, text: trunc(own), selector: selectorOf(el) });
    }

    for (const pseudo of ['::before', '::after']) {
      const c = getComputedStyle(el, pseudo).content;
      if (c && c !== 'none' && c !== 'normal') {
        const t = c.replace(/^["']|["']$/g, '').trim();
        if (t) out.candidates.push({ kind: 'pseudo', text: trunc(t), selector: selectorOf(el) });
      }
    }

    for (const a of Array.from(el.attributes)) {
      const interesting = ['alt', 'title', 'aria-label', 'placeholder'].includes(a.name) || a.name.startsWith('data-');
      if (interesting && a.value.length >= 20 && /\s/.test(a.value)) {
        out.candidates.push({ kind: 'attribute', text: trunc(a.name + ': ' + a.value), selector: selectorOf(el) });
      }
    }
  }

  const walker = document.createTreeWalker(document, NodeFilter.SHOW_COMMENT);
  let node;
  while ((node = walker.nextNode())) {
    const t = node.nodeValue.trim();
    if (t) out.candidates.push({ kind: 'comment', text: trunc(t), selector: '<!-- -->' });
  }

  document.querySelectorAll('meta').forEach(m => {
    const v = m.getAttribute('content');
    if (v && v.length >= 20) {
      const key = m.getAttribute('name') || m.getAttribute('property') || 'meta';
      out.candidates.push({ kind: 'meta', text: trunc(key + ': ' + v), selector: 'meta' });
    }
  });

  return out;
}

// Runs in the page: returns the current selection.
function collectSelection() {
  return {
    selectionText: window.getSelection ? window.getSelection().toString() : '',
    url: location.href,
    visibleText: '',
    candidates: [],
    html: ''
  };
}

const $ = id => document.getElementById(id);
let lastReport = null;
const DEFAULT_MODELS = { gemini: 'gemini-3.5-flash-lite', anthropic: 'claude-haiku-5-5' };
const MAX_SEND_CHARS = 8000;

function h(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function setStatus(msg) {
  $('status').textContent = msg;
}

function settings() {
  return {
    budgetTokens: Number($('budget').value) || 100000,
    pricePerMTok: Number($('price').value) || 0
  };
}

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) throw new Error('no active tab');
  return tab;
}

async function readFromPage(func) {
  const tab = await activeTab();
  const [injection] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: func });
  const data = injection && injection.result;
  if (!data) throw new Error('the page returned no data');
  return data;
}

// ---- Rule-based scan ----

function render(report) {
  const box = $('results');
  box.textContent = '';
  box.appendChild(h('div', 'overall level-' + report.overall,
    'Overall risk: ' + report.overall.toUpperCase() + ' (' + report.mode + ' scan)'));

  for (const key of Object.keys(report.categories)) {
    const c = report.categories[key];
    const sec = h('section', 'cat');
    sec.appendChild(h('h3', '', key + ' ' + c.name + ' — ' + c.level));
    if (!c.findings.length) sec.appendChild(h('div', 'ok', 'No findings'));
    for (const f of c.findings) {
      const d = h('div', 'finding sev-' + f.severity);
      d.appendChild(h('strong', '', f.label + ' · ' + f.severity + (f.count > 1 ? ' · ' + f.count + ' matches' : '')));
      d.appendChild(h('div', 'src', 'Source: ' + f.source));
      for (const s of f.snippets) d.appendChild(h('code', 'snip', s));
      sec.appendChild(d);
    }
    box.appendChild(sec);
  }

  const st = report.stats;
  let line = 'Estimated tokens: visible text ≈ ' + st.textTokens;
  if (report.mode === 'page') line += ', raw source ≈ ' + st.htmlTokens;
  line += '; budget ' + st.budgetTokens + ' → ' + (st.fitsBudget ? 'fits' : 'over budget');
  if (st.estimatedCost !== null) line += '; estimated cost ' + st.estimatedCost;
  box.appendChild(h('p', 'stats', line));

  $('cleaned').value = report.cleanedText;
  $('copy').disabled = false;
}

async function runScan(mode) {
  setStatus('Scanning…');
  try {
    const data = await readFromPage(mode === 'page' ? collectPageData : collectSelection);
    if (mode === 'selection' && !data.selectionText.trim()) {
      setStatus('No text is selected on the page.');
      return;
    }
    lastReport = LLMReport.buildReport(Object.assign({ mode: mode }, data), settings());
    render(lastReport);
    setStatus('Scan complete.');
  } catch (e) {
    setStatus('Could not scan: ' + e.message + '. Chrome internal pages and the Web Store cannot be scanned.');
  }
}

// ---- LLM classifier ----

async function loadSettings() {
  const s = await chrome.storage.local.get(['llmProvider', 'llmModel', 'llmKey']);
  $('provider').value = s.llmProvider || 'gemini';
  $('model').value = s.llmModel || DEFAULT_MODELS[$('provider').value];
  $('apikey').value = s.llmKey || '';
}

async function saveSettings() {
  await chrome.storage.local.set({
    llmProvider: $('provider').value,
    llmModel: $('model').value.trim(),
    llmKey: $('apikey').value.trim()
  });
  setStatus('LLM settings saved in this browser profile.');
}

function renderLLMResult(result, provider, model) {
  const box = $('llmResult');
  box.textContent = '';
  const first = result.attempts[0];
  box.appendChild(h('div', 'stats',
    provider + ' ' + model + ' · attempts ' + result.attempts.length +
    ' · first try ' + (first && first.valid ? 'valid' : 'invalid') +
    ' · ' + result.latencyMs + ' ms · tokens in/out ' + result.inTok + '/' + result.outTok));

  if (!result.valid) {
    const last = result.attempts[result.attempts.length - 1];
    box.appendChild(h('div', 'bad', 'Reply failed validation after one retry. Not used.'));
    for (const e of last.errors) box.appendChild(h('code', 'snip', e));
    return;
  }

  const v = result.verdict;
  const card = h('div', 'verdict');
  card.appendChild(h('strong', '', v.category + ' · flagged: ' + (v.flagged ? 'yes' : 'no') + ' · confidence ' + v.confidence));
  card.appendChild(h('div', 'src', 'Evidence: ' + v.evidence));
  card.appendChild(h('div', '', v.explanation));
  box.appendChild(card);
}

async function classify() {
  const input = $('llmInput').value.trim();
  if (!input) { setStatus('Enter or select some text first.'); return; }
  const apiKey = $('apikey').value.trim();
  if (!apiKey) { setStatus('Add an API key and save settings first.'); return; }

  const provider = $('provider').value;
  const model = $('model').value.trim();
  const text = input.slice(0, MAX_SEND_CHARS);
  const truncated = input.length > MAX_SEND_CHARS;
  const ok = window.confirm(
    'Send ' + text.length + ' characters to ' + provider + ' (' + model + ')?' +
    (truncated ? '\n\nText was cut to the first ' + MAX_SEND_CHARS + ' characters.' : '') +
    '\n\nThe text leaves your browser.'
  );
  if (!ok) { setStatus('Cancelled. Nothing was sent.'); return; }

  const stream = $('stream');
  stream.textContent = '';
  $('llmResult').textContent = '';
  $('classify').disabled = true;
  setStatus('Waiting for the model…');
  try {
    const result = await LLMClient.callWithValidation({
      provider, model, apiKey, input: text,
      forceInvalid: $('forceInvalid').checked,
      onText: t => { stream.textContent += t; stream.scrollTop = stream.scrollHeight; }
    });
    renderLLMResult(result, provider, model);
    setStatus(result.valid ? 'Classification complete.' : 'Classification failed validation.');
  } catch (e) {
    setStatus('LLM request failed: ' + e.message);
  } finally {
    $('classify').disabled = false;
  }
}

async function useSelection() {
  try {
    const data = await readFromPage(collectSelection);
    if (!data.selectionText.trim()) { setStatus('No text is selected on the page.'); return; }
    $('llmInput').value = data.selectionText;
    setStatus('Selection copied into the LLM input box.');
  } catch (e) {
    setStatus('Could not read the selection: ' + e.message);
  }
}

// ---- Wiring ----

$('scanPage').addEventListener('click', () => runScan('page'));
$('scanSel').addEventListener('click', () => runScan('selection'));
$('copy').addEventListener('click', async () => {
  await navigator.clipboard.writeText($('cleaned').value);
  setStatus('Cleaned text copied.');
});
$('provider').addEventListener('change', () => { $('model').value = DEFAULT_MODELS[$('provider').value]; });
$('saveKey').addEventListener('click', saveSettings);
$('useSel').addEventListener('click', useSelection);
$('classify').addEventListener('click', classify);

loadSettings();
