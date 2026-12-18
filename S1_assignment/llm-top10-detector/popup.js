/* Popup controller. The two collect* functions run inside the page, so they must be self-contained. */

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

async function run(mode) {
  setStatus('Scanning…');
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) throw new Error('no active tab');
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: mode === 'page' ? collectPageData : collectSelection
    });
    const data = injection && injection.result;
    if (!data) throw new Error('the page returned no data');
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

$('scanPage').addEventListener('click', () => run('page'));
$('scanSel').addEventListener('click', () => run('selection'));
$('copy').addEventListener('click', async () => {
  await navigator.clipboard.writeText($('cleaned').value);
  setStatus('Cleaned text copied.');
});
