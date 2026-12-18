/* JSON schema, validator and Gemini schema conversion. UMD: browser global LLMSchema, or CommonJS. */
(function (root) {
  'use strict';

  // The verdict every model reply must follow.
  const VERDICT_SCHEMA = {
    type: 'object',
    required: ['flagged', 'category', 'confidence', 'evidence', 'explanation'],
    additionalProperties: false,
    properties: {
      flagged: { type: 'boolean' },
      category: { type: 'string', enum: ['LLM01_PROMPT_INJECTION', 'LLM02_SENSITIVE_DISCLOSURE', 'NONE'] },
      confidence: { type: 'number', minimum: 0, maximum: 1 },
      evidence: { type: 'string', maxLength: 300 },
      explanation: { type: 'string', maxLength: 500 }
    }
  };

  function typeOk(value, type) {
    switch (type) {
      case 'object': return value !== null && typeof value === 'object' && !Array.isArray(value);
      case 'array': return Array.isArray(value);
      case 'number': return typeof value === 'number' && Number.isFinite(value);
      case 'string': return typeof value === 'string';
      case 'boolean': return typeof value === 'boolean';
      default: return true;
    }
  }

  // Returns a list of human-readable errors. An empty list means the value is valid.
  function validate(value, schema, path = '$') {
    const errors = [];
    if (!typeOk(value, schema.type)) {
      errors.push(path + ': expected ' + schema.type);
      return errors;
    }
    if (schema.enum && !schema.enum.includes(value)) {
      errors.push(path + ': must be one of ' + schema.enum.join(', '));
    }
    if (typeof value === 'number') {
      if (schema.minimum !== undefined && value < schema.minimum) errors.push(path + ': must be >= ' + schema.minimum);
      if (schema.maximum !== undefined && value > schema.maximum) errors.push(path + ': must be <= ' + schema.maximum);
    }
    if (typeof value === 'string' && schema.maxLength !== undefined && value.length > schema.maxLength) {
      errors.push(path + ': must be at most ' + schema.maxLength + ' characters');
    }
    if (schema.type === 'array' && schema.items) {
      value.forEach((v, i) => errors.push(...validate(v, schema.items, path + '[' + i + ']')));
    }
    if (schema.type === 'object') {
      const props = schema.properties || {};
      for (const k of schema.required || []) {
        if (!(k in value)) errors.push(path + '.' + k + ': is required');
      }
      if (schema.additionalProperties === false) {
        for (const k of Object.keys(value)) {
          if (!(k in props)) errors.push(path + '.' + k + ': is not allowed');
        }
      }
      for (const k of Object.keys(props)) {
        if (k in value) errors.push(...validate(value[k], props[k], path + '.' + k));
      }
    }
    return errors;
  }

  // Schema checks plus one cross-field rule: flagged must agree with category.
  function validateVerdict(v) {
    const errors = validate(v, VERDICT_SCHEMA);
    if (!errors.length && v.flagged !== (v.category !== 'NONE')) {
      errors.push('$: flagged and category disagree (flagged must be true exactly when category is not NONE)');
    }
    return errors;
  }

  // Gemini's responseSchema accepts a subset of JSON Schema with upper-case type names.
  // Keys it does not support (additionalProperties, maxLength) are left to our own validator.
  function toGeminiSchema(s) {
    const out = { type: s.type.toUpperCase() };
    if (s.enum) out.enum = s.enum;
    if (s.minimum !== undefined) out.minimum = s.minimum;
    if (s.maximum !== undefined) out.maximum = s.maximum;
    if (s.properties) {
      out.properties = {};
      for (const k of Object.keys(s.properties)) out.properties[k] = toGeminiSchema(s.properties[k]);
    }
    if (s.required) out.required = s.required;
    if (s.items) out.items = toGeminiSchema(s.items);
    return out;
  }

  function parseJSON(text) {
    try {
      return { ok: true, value: JSON.parse(text) };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }

  const api = { VERDICT_SCHEMA, validate, validateVerdict, toGeminiSchema, parseJSON };
  root.LLMSchema = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
