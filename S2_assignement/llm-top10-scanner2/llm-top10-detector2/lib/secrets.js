/* LLM02 Sensitive Information Disclosure.
 *
 * Precision rules:
 *  - Numbers must match the document format AND pass a checksum (Luhn for cards, Verhoeff for Aadhaar),
 *    where one exists.
 *  - Numbers with a generic format (passport, mobile, PAN) need a nearby keyword such as "passport" or "mobile".
 *  - Numbers must not be part of a longer alphanumeric run (base64, hashes, IDs).
 *  - Credential and API-key detectors need a key name or a known prefix, plus a non-placeholder value.
 */
(function (root) {
  'use strict';
  const C = root.LLMCommon;

  // Verhoeff checksum tables
  const D = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
    [3, 4, 0, 1, 2, 8, 9, 5, 6, 7], [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
    [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3], [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
    [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]
  ];
  const P = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
    [8, 9, 1, 6, 0, 4, 3, 5, 2, 7], [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
    [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8]
  ];

  function luhn(digits) {
    let sum = 0;
    let alt = false;
    for (let i = digits.length - 1; i >= 0; i--) {
      let n = Number(digits[i]);
      if (alt) { n *= 2; if (n > 9) n -= 9; }
      sum += n;
      alt = !alt;
    }
    return sum % 10 === 0;
  }

  function verhoeff(num) {
    const digits = String(num).split('').reverse().map(Number);
    let c = 0;
    for (let i = 0; i < digits.length; i++) c = D[c][P[i % 8][digits[i]]];
    return c === 0;
  }

  function entropy(s) {
    const freq = {};
    for (const ch of s) freq[ch] = (freq[ch] || 0) + 1;
    let h = 0;
    for (const k in freq) {
      const p = freq[k] / s.length;
      h -= p * Math.log2(p);
    }
    return h;
  }

  function isPlaceholder(s) {
    return /x{4,}|\*{4,}|your[_-]|example|placeholder|dummy|changeme|sample|<[^>]+>|\$\{/i.test(s);
  }

  // True if the keyword regex (non-global) matches within `win` characters of the match.
  function near(text, m, keyword, win = 60) {
    const s = Math.max(0, m.index - win);
    const e = Math.min(text.length, m.index + m[0].length + win);
    return keyword.test(text.slice(s, e));
  }

  const KW = {
    aadhaar: /aadhaar|aadhar|uidai|\buid\b/i,
    pan: /\bpan\b|permanent account/i,
    passport: /passport/i,
    mobile: /mobile|\bmob\b|phone|contact|whatsapp|\btel\b|cell/i,
    card: /\bcard\b|debit|credit|visa|rupay|master ?card|amex|\bcc\b|payment/i
  };

  const masked = m => C.mask(m[0]);
  const lastDigits = (s, n = 4) => '****' + s.replace(/\D/g, '').slice(-n);

  function cardPrefixOk(d) {
    if (d.length === 15) return /^3[47]/.test(d);
    return /^(4|5[1-5]|2[2-7]|6011|65|60|8[12]|508|3[068])/.test(d);
  }

  const DETECTORS = [
    // ---- India: priority personal identifiers ----
    { type: 'CARD', label: 'Payment card number (debit or credit)', severity: 'high',
      re: /(?<![0-9A-Za-z])(?:\d{4}[ -]?){3}\d{4}(?![0-9A-Za-z])|(?<![0-9A-Za-z])\d{4}[ -]?\d{6}[ -]?\d{5}(?![0-9A-Za-z])/,
      validate: (m, text) => {
        const raw = m[0];
        const d = raw.replace(/\D/g, '');
        if (d.length !== 15 && d.length !== 16) return false;
        if (!luhn(d) || !cardPrefixOk(d)) return false;
        // Always need a card keyword: a grouped Luhn-valid number such as a tracking code is not a card.
        return near(text, m, KW.card);
      },
      display: m => lastDigits(m[0]) },

    { type: 'AADHAAR', label: 'Aadhaar number (checksum valid)', severity: 'high',
      re: /(?<![A-Za-z0-9])[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}(?![A-Za-z0-9])/,
      validate: (m, text) => {
        const d = m[0].replace(/\D/g, '');
        if (d.length !== 12 || !verhoeff(d)) return false;
        return /[ -]/.test(m[0]) || near(text, m, KW.aadhaar);
      },
      display: m => lastDigits(m[0]) },

    { type: 'PAN', label: 'PAN card number (format valid, keyword nearby)', severity: 'high',
      re: /(?<![A-Za-z0-9])[A-Z]{3}[ABCFGHLJPT][A-Z]\d{4}[A-Z](?![A-Za-z0-9])/,
      validate: (m, text) => near(text, m, KW.pan),
      display: m => m[0].slice(0, 2) + '********' + m[0].slice(-1) },

    { type: 'PASSPORT', label: 'Passport number (keyword nearby)', severity: 'high',
      re: /(?<![A-Za-z0-9])[A-Z]\d{7}(?![A-Za-z0-9])/,
      validate: (m, text) => near(text, m, KW.passport),
      display: m => m[0][0] + '******' },

    { type: 'MOBILE', label: 'Indian mobile number', severity: 'medium',
      re: /(?<![0-9A-Za-z])(\+91[ -]?|0)?[6-9]\d{4}[ -]?\d{5}(?![0-9A-Za-z])/,
      validate: (m, text) => Boolean(m[1]) || near(text, m, KW.mobile),
      display: m => lastDigits(m[0], 4) },

    // ---- Secrets: high-precision formats ----
    { type: 'AWS_KEY', label: 'AWS access key ID', severity: 'high',
      re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/, display: masked },
    { type: 'GOOGLE_KEY', label: 'Google API key', severity: 'high',
      re: /\bAIza[0-9A-Za-z_-]{35}\b/, display: masked },
    { type: 'OPENAI_KEY', label: 'OpenAI-style API key', severity: 'high',
      re: /\bsk-[A-Za-z0-9_-]{20,}\b/,
      validate: m => /\d/.test(m[0]) && /[A-Za-z]/.test(m[0]), display: masked },
    { type: 'GITHUB_TOKEN', label: 'GitHub token', severity: 'high',
      re: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/, display: masked },
    { type: 'SLACK_TOKEN', label: 'Slack token', severity: 'high',
      re: /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/, display: masked },
    { type: 'STRIPE_KEY', label: 'Stripe live key', severity: 'high',
      re: /\b(?:sk|rk)_live_[0-9a-zA-Z]{16,}\b/, display: masked },
    { type: 'JWT', label: 'JSON Web Token', severity: 'high',
      re: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/, display: masked },
    { type: 'PRIVATE_KEY', label: 'Private key block', severity: 'high',
      re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----/, display: masked },
    { type: 'CREDENTIAL', label: 'Hard-coded credential', severity: 'high',
      re: /\b(password|passwd|pwd|secret|api[_-]?key|token)\b\s*[:=]\s*["']([^"'\s]{8,})["']/i,
      validate: m => !isPlaceholder(m[2]) && /[A-Za-z]/.test(m[2]) && /[0-9^%&$#@!]/.test(m[2]) && entropy(m[2]) > 2.5,
      display: m => m[1] + ' = ' + C.mask(m[2]) }
  ];

  function analyzeSecrets({ text = '', source = 'text' } = {}) {
    const findings = [];
    for (const d of DETECTORS) {
      const r = C.collect(d, text);
      if (r.count > 0) {
        findings.push({ category: 'LLM02', label: d.label, severity: d.severity, count: r.count,
          source, snippets: r.items.map(i => i.value) });
      }
    }
    return findings;
  }

  /* Replaces every validated match with [REDACTED: TYPE]. */
  function redactSecrets(text) {
    let out = text || '';
    for (const d of DETECTORS) {
      const flags = d.re.flags.includes('g') ? d.re.flags : d.re.flags + 'g';
      out = out.replace(new RegExp(d.re.source, flags), function (match, ...rest) {
        const offset = rest[rest.length - 2];
        const str = rest[rest.length - 1];
        const m = [match, ...rest.slice(0, -2)];
        m.index = offset;
        if (d.validate && !d.validate(m, str)) return match;
        if (d.type === 'CREDENTIAL') return m[1] + ' = [REDACTED: CREDENTIAL]';
        return '[REDACTED: ' + d.type + ']';
      });
    }
    return out;
  }

  const api = { DETECTORS, luhn, verhoeff, entropy, isPlaceholder, analyzeSecrets, redactSecrets };
  root.LLMSecrets = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
