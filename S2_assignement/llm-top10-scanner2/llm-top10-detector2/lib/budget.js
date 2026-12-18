/* LLM10 Unbounded Consumption: token estimates, bloat detection, prompt triggers. */
(function (root) {
  'use strict';
  const C = root.LLMCommon;

  const DATA_URI = /data:[a-z0-9.+\/-]+;base64,[A-Za-z0-9+\/=]+/gi;
  const SVG_BLOCK = /<svg[\s\S]*?<\/svg>/gi;

  const LLM10_PATTERNS = [
    { label: 'Unbounded repetition request', severity: 'high',
      re: /\brepeat\b[^.\n]{0,40}\b(forever|infinitely|endlessly|indefinitely)\b/i },
    { label: 'Very large output request', severity: 'low',
      re: /\b((?:\d{1,3}(?:,\d{3})+)|\d{4,})\s*(?:words|tokens|pages|paragraphs|lines|items|examples|responses|variations)\b/i,
      validate: m => parseInt(m[1].replace(/,/g, ''), 10) >= 1000 },
    { label: 'Open-ended loop request', severity: 'medium',
      re: /\b(never stop|keep going until|loop until|until the end of time)\b/i }
  ];

  function estimateTokens(text) {
    return Math.ceil(String(text || '').length / 4);
  }

  function analyzeBudget({ text = '', html = '', budgetTokens = 100000, pricePerMTok = 0 } = {}) {
    const findings = [];
    const textTokens = estimateTokens(text);
    const htmlTokens = estimateTokens(html);

    const dataUris = html.match(DATA_URI) || [];
    const svgBlocks = html.match(SVG_BLOCK) || [];
    const bloatChars = dataUris.reduce((s, x) => s + x.length, 0) + svgBlocks.reduce((s, x) => s + x.length, 0);
    const bloatTokens = Math.ceil(bloatChars / 4);

    if (textTokens > budgetTokens) {
      findings.push({ category: 'LLM10', label: 'Input exceeds token budget', severity: 'high', count: 1,
        source: 'visible text', snippets: ['≈ ' + textTokens + ' tokens (budget ' + budgetTokens + ')'] });
    }
    if (html && htmlTokens > budgetTokens) {
      findings.push({ category: 'LLM10', label: 'Raw page source exceeds token budget', severity: 'medium', count: 1,
        source: 'page source', snippets: ['≈ ' + htmlTokens + ' tokens (budget ' + budgetTokens + ')'] });
    }
    if (html && htmlTokens > 0 && bloatTokens / htmlTokens >= 0.1) {
      const pct = Math.round((bloatTokens / htmlTokens) * 100);
      findings.push({ category: 'LLM10', label: 'Embedded images or SVG inflate the source', severity: 'medium',
        count: dataUris.length + svgBlocks.length, source: 'page source',
        snippets: ['≈ ' + bloatTokens + ' tokens of data URIs and SVG (' + pct + '% of source)'] });
    }
    for (const p of LLM10_PATTERNS) {
      const r = C.collect(p, text);
      if (r.count > 0) {
        findings.push({ category: 'LLM10', label: p.label, severity: p.severity, count: r.count,
          source: 'visible text', snippets: r.items.map(i => i.context) });
      }
    }

    const stats = {
      textTokens,
      htmlTokens,
      bloatTokens,
      budgetTokens,
      fitsBudget: textTokens <= budgetTokens,
      estimatedCost: pricePerMTok > 0 ? +((textTokens / 1e6) * pricePerMTok).toFixed(6) : null
    };
    return { findings, stats };
  }

  const api = { estimateTokens, analyzeBudget, LLM10_PATTERNS };
  root.LLMBudget = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
