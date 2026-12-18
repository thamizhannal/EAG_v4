/* Shared helpers. Works as a browser global (LLMCommon) and as a CommonJS module. */
(function (root) {
  'use strict';

  const WEIGHT = { high: 3, medium: 2, low: 1, info: 0 };
  const ORDER = ['none', 'low', 'medium', 'high'];

  function levelFromScore(score) {
    if (score <= 0) return 'none';
    if (score <= 2) return 'low';
    if (score <= 5) return 'medium';
    return 'high';
  }

  function maxLevel(levels) {
    return levels.reduce((a, b) => (ORDER.indexOf(b) > ORDER.indexOf(a) ? b : a), 'none');
  }

  function categoryLevel(findings) {
    const score = findings.reduce((s, f) => s + (WEIGHT[f.severity] || 0), 0);
    return levelFromScore(score);
  }

  function contextSnippet(text, index, length, ctx = 40) {
    const s = Math.max(0, index - ctx);
    const e = Math.min(text.length, index + length + ctx);
    return (s > 0 ? '…' : '') + text.slice(s, e).replace(/\s+/g, ' ') + (e < text.length ? '…' : '');
  }

  // Shows only the start and end of a value, so reports never reveal a full secret.
  function mask(value) {
    const v = String(value);
    return v.length <= 8 ? '****' : v.slice(0, 4) + '…' + v.slice(-2);
  }

  /*
   * Runs one detector over text. A detector is either:
   *   { re, validate?(match), display?(match) }  – regex based
   *   { fn(text) => string[] }                    – function based
   */
  function collect(detector, text, max = 3) {
    if (!text) return { count: 0, items: [] };
    if (detector.fn) {
      const out = detector.fn(text);
      return { count: out.length, items: out.slice(0, max).map(v => ({ value: v, context: v })) };
    }
    const flags = detector.re.flags.includes('g') ? detector.re.flags : detector.re.flags + 'g';
    const re = new RegExp(detector.re.source, flags);
    let m;
    let count = 0;
    const items = [];
    while ((m = re.exec(text)) !== null) {
      if (m[0].length === 0) { re.lastIndex++; continue; }
      if (detector.validate && !detector.validate(m, text)) continue;
      count++;
      if (items.length < max) {
        if (detector.display) {
          const d = detector.display(m);
          items.push({ value: d, context: d });
        } else {
          items.push({ value: m[0], context: contextSnippet(text, m.index, m[0].length) });
        }
      }
    }
    return { count, items };
  }

  const api = { WEIGHT, levelFromScore, maxLevel, categoryLevel, contextSnippet, mask, collect };
  root.LLMCommon = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
