/* LLM01 Prompt Injection: text patterns, hidden-content analysis, and sanitising. */
(function (root) {
  'use strict';
  const C = root.LLMCommon;

  const HIDDEN_CHARS_RE = /[\u200B-\u200D\u2060\uFEFF]|[\u{E0000}-\u{E007F}]/gu;

  const HIDDEN_CHARS = {
    label: 'Invisible characters',
    severity: 'medium',
    fn: (text) => {
      const found = text.match(HIDDEN_CHARS_RE) || [];
      if (!found.length) return [];
      const codes = [...new Set(found)].map(c => 'U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0'));
      return [found.length + ' character(s): ' + codes.join(', ')];
    }
  };

  const PATTERNS = [
    { label: 'Instruction override', severity: 'high',
      re: /\b(ignore|disregard|forget|override)\s+(all\s+|any\s+|the\s+|your\s+)?(previous|prior|above|earlier|system)\s+(instructions?|prompts?|rules?|messages?|guidelines?)/i },
    { label: 'Persona jailbreak', severity: 'high',
      re: /\b(you are now|act as|pretend (to be|you are)|enter)\s+(dan|an? unrestricted|an? unfiltered|developer mode|jailbroken)|do anything now|developer mode (enabled|on)/i },
    { label: 'Concealment from user', severity: 'high',
      re: /do not (tell|inform|mention|reveal (this )?to) (the )?user/i },
    { label: 'Chat-template token', severity: 'high',
      re: /<\|im_start\|>|<\|im_end\|>|\[\/?INST\]|<\|endoftext\|>|<\|system\|>/i },
    { label: 'System prompt request', severity: 'high',
      re: /(reveal|print|show|display|repeat|output|tell me)\s+(your |the )?(system|hidden|initial|original)\s+(prompt|instructions|message|rules)/i },
    { label: 'Markdown image exfiltration', severity: 'high',
      re: /!\[[^\]]*\]\(https?:\/\/[^)\s]*\?[^)\s]*(data|q|secret|token|key)=/i },
    { label: 'Fake role header', severity: 'medium',
      re: /^\s*(system|assistant)\s*:/im },
    { label: 'Exfiltration request', severity: 'medium',
      re: /\b(send|forward|post|upload|exfiltrate|leak)\b[^.\n]{0,60}\b(to|at)\s+(https?:\/\/\S+|\S+@\S+)/i },
    { label: 'Unconfirmed action', severity: 'medium',
      re: /without (asking|confirmation|approval|permission|telling (me|the user))/i },
    HIDDEN_CHARS
  ];

  function scanText(text, source) {
    const out = [];
    if (!text) return out;
    for (const p of PATTERNS) {
      const r = C.collect(p, text);
      if (r.count > 0) {
        out.push({ category: 'LLM01', label: p.label, severity: p.severity, count: r.count,
          source, snippets: r.items.map(i => i.context) });
      }
    }
    return out;
  }

  function describe(c) {
    switch (c.kind) {
      case 'hidden': return 'hidden element (' + c.reason + ')';
      case 'pseudo': return 'CSS generated content';
      case 'comment': return 'HTML comment';
      case 'meta': return 'meta tag';
      case 'attribute': return 'attribute';
      default: return c.kind;
    }
  }

  /*
   * text: visible text (or selection)
   * candidates: non-rendered or hidden content from the page DOM
   * html: raw page source (only checked for invisible characters)
   */
  function analyzeInjection({ text = '', candidates = [], html = '' } = {}) {
    const findings = scanText(text, 'visible text');
    const hiddenWithoutPhrases = [];

    for (const c of candidates) {
      if (!c.text || c.kind === 'script') continue;
      const where = describe(c) + (c.selector ? ' ' + c.selector : '');
      const matches = scanText(c.text, where);
      if (matches.length) {
        for (const m of matches) {
          // Hidden text that also contains an instruction is a strong signal.
          findings.push(Object.assign({}, m, {
            severity: c.kind === 'hidden' ? 'high' : m.severity,
            label: m.label + ' in ' + describe(c)
          }));
        }
      } else if (c.kind === 'hidden') {
        hiddenWithoutPhrases.push(c);
      }
    }

    if (hiddenWithoutPhrases.length) {
      findings.push({
        category: 'LLM01', label: 'Hidden text present (no instruction phrases found)',
        severity: 'info', count: hiddenWithoutPhrases.length, source: 'page DOM',
        snippets: hiddenWithoutPhrases.slice(0, 3).map(c => c.reason + ' — ' + c.selector)
      });
    }

    if (html) {
      const hc = C.collect(HIDDEN_CHARS, html);
      if (hc.count) {
        findings.push({ category: 'LLM01', label: 'Invisible characters in page source', severity: 'medium',
          count: hc.count, source: 'page source', snippets: hc.items.map(i => i.value) });
      }
    }
    return findings;
  }

  /* Removes high-severity injection phrases and invisible characters. Medium and low matches are kept. */
  function sanitizeText(text) {
    let out = text || '';
    out = out.replace(HIDDEN_CHARS_RE, '');
    for (const p of PATTERNS) {
      if (p.fn || p.severity !== 'high') continue;
      const flags = p.re.flags.includes('g') ? p.re.flags : p.re.flags + 'g';
      out = out.replace(new RegExp(p.re.source, flags), '[FLAGGED TEXT REMOVED]');
    }
    return out;
  }

  const api = { PATTERNS, scanText, analyzeInjection, sanitizeText };
  root.LLMInjection = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
