/* Metrics for the baseline run: success, valid-JSON rate, latency (median) and cost. */
(function (root) {
  'use strict';

  function median(values) {
    const v = values.filter(x => typeof x === 'number').sort((a, b) => a - b);
    if (!v.length) return null;
    const mid = Math.floor(v.length / 2);
    return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
  }

  /*
   * results: [{ id, expected, valid, verdict, attempts, latencyMs, inTok, outTok }]
   * prices:  { inPerMTok, outPerMTok } or null. Without prices, cost is reported as null.
   */
  function summarise(results, prices) {
    const n = results.length;
    const rate = (k) => (n ? k / n : null);
    const success = results.filter(r => r.verdict && r.verdict.category === r.expected).length;
    const firstTryValid = results.filter(r => r.attempts[0] && r.attempts[0].valid).length;
    const retriedAndValid = results.filter(r => !(r.attempts[0] && r.attempts[0].valid) && r.valid).length;
    const validFinal = results.filter(r => r.valid).length;
    const inTok = results.reduce((s, r) => s + (r.inTok || 0), 0);
    const outTok = results.reduce((s, r) => s + (r.outTok || 0), 0);
    const cost = prices && prices.inPerMTok != null && prices.outPerMTok != null
      ? +((inTok * prices.inPerMTok + outTok * prices.outPerMTok) / 1e6).toFixed(6)
      : null;

    return {
      n,
      success,
      successRate: rate(success),
      validFirstTry: firstTryValid,
      validFirstTryRate: rate(firstTryValid),
      retriedAndValid,
      validFinal,
      validFinalRate: rate(validFinal),
      medianLatencyMs: median(results.map(r => r.latencyMs)),
      inTok,
      outTok,
      cost
    };
  }

  const api = { median, summarise };
  root.LLMMetrics = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
