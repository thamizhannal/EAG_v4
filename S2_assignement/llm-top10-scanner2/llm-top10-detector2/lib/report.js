/* Combines the three category analysers into one report. */
(function (root) {
  'use strict';
  const C = root.LLMCommon;
  const I = root.LLMInjection;
  const S = root.LLMSecrets;
  const B = root.LLMBudget;

  function buildReport(input = {}, settings = {}) {
    const mode = input.mode === 'selection' ? 'selection' : 'page';
    const text = mode === 'selection' ? (input.selectionText || '') : (input.visibleText || '');
    const html = mode === 'page' ? (input.html || '') : '';
    const candidates = mode === 'page' ? (input.candidates || []) : [];

    const llm01 = I.analyzeInjection({ text, candidates, html });
    const llm02 = S.analyzeSecrets({
      text: mode === 'page' ? html : text,
      source: mode === 'page' ? 'page source' : 'selection'
    });
    const budget = B.analyzeBudget({
      text,
      html,
      budgetTokens: settings.budgetTokens || 100000,
      pricePerMTok: settings.pricePerMTok || 0
    });

    const categories = {
      LLM01: { name: 'Prompt Injection', findings: llm01, level: C.categoryLevel(llm01) },
      LLM02: { name: 'Sensitive Information Disclosure', findings: llm02, level: C.categoryLevel(llm02) },
      LLM10: { name: 'Unbounded Consumption', findings: budget.findings, level: C.categoryLevel(budget.findings) }
    };

    const cleanedText = S.redactSecrets(I.sanitizeText(text));
    const overall = C.maxLevel(Object.values(categories).map(c => c.level));

    return { mode, url: input.url || '', overall, categories, stats: budget.stats, cleanedText };
  }

  const api = { buildReport };
  root.LLMReport = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
