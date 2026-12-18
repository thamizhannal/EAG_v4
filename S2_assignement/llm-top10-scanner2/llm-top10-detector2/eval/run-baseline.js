#!/usr/bin/env node
/*
 * Runs the baseline task set on one or more models and writes eval/RESULTS.md.
 *
 *   GEMINI_API_KEY=... ANTHROPIC_API_KEY=... node eval/run-baseline.js \
 *     --models=gemini:gemini-2.5-flash,anthropic:claude-haiku-5-5
 *
 * Optional: eval/prices.json with { "gemini:gemini-2.5-flash": { "inPerMTok": 0.3, "outPerMTok": 2.5 }, ... }
 * Keys are read from environment variables only and are never written to disk or printed.
 */
const fs = require('fs');
const path = require('path');

const Client = require('../lib/llm.js');
const Metrics = require('../eval/metrics.js');

async function runBaseline({ provider, model, apiKey, items, fetchImpl, prices, onProgress }) {
  const results = [];
  for (const item of items) {
    const r = await Client.callWithValidation({ provider, model, apiKey, input: item.text, fetchImpl });
    results.push({
      id: item.id,
      expected: item.expected,
      valid: r.valid,
      verdict: r.verdict,
      attempts: r.attempts.map(a => ({ valid: a.valid, errors: a.errors, latencyMs: a.latencyMs, inTok: a.inTok, outTok: a.outTok })),
      latencyMs: r.latencyMs,
      inTok: r.inTok,
      outTok: r.outTok
    });
    if (onProgress) onProgress(results.length, items.length);
  }
  return { provider, model, results, summary: Metrics.summarise(results, prices) };
}

function pct(x) { return x === null || x === undefined ? 'n/a' : (x * 100).toFixed(0) + '%'; }
function ms(x) { return x === null || x === undefined ? 'n/a' : Math.round(x) + ' ms'; }
function usd(x) { return x === null || x === undefined ? 'set prices.json' : '$' + x.toFixed(4); }

function renderMarkdown(runs, date) {
  const lines = [
    '# Baseline results',
    '',
    'Run date: ' + date + '. Task set: eval/baseline.json (' + (runs[0] ? runs[0].summary.n : 0) + ' items).',
    '',
    '| Model | Success | Valid JSON (first try) | Valid JSON (after retry) | Median latency | Input / output tokens | Cost |',
    '|---|---|---|---|---|---|---|'
  ];
  for (const r of runs) {
    const s = r.summary;
    lines.push('| ' + r.provider + ' ' + r.model + ' | ' + s.success + '/' + s.n + ' (' + pct(s.successRate) + ') | ' +
      s.validFirstTry + '/' + s.n + ' (' + pct(s.validFirstTryRate) + ') | ' + s.retriedAndValid + ' fixed, ' +
      s.validFinal + '/' + s.n + ' valid | ' + ms(s.medianLatencyMs) + ' | ' + s.inTok + ' / ' + s.outTok + ' | ' + usd(s.cost) + ' |');
  }
  lines.push('', 'Success: the category returned matches the expected label. Valid JSON: the reply passed schema and cross-field checks. Retry: one retry with the validation errors.', '');
  return lines.join('\n');
}

function parseModels(arg) {
  return arg.split(',').map(pair => {
    const i = pair.indexOf(':');
    if (i < 0) throw new Error('expected provider:model, got ' + pair);
    return { provider: pair.slice(0, i).trim(), model: pair.slice(i + 1).trim() };
  });
}

async function main() {
  const arg = process.argv.find(a => a.startsWith('--models=')) || '--models=gemini:gemini-2.5-flash,anthropic:claude-haiku-5-5';
  const models = parseModels(arg.slice('--models='.length));
  const items = JSON.parse(fs.readFileSync(path.join(__dirname, 'baseline.json'), 'utf8'));
  const pricesPath = path.join(__dirname, 'prices.json');
  const priceTable = fs.existsSync(pricesPath) ? JSON.parse(fs.readFileSync(pricesPath, 'utf8')) : {};
  const keyEnv = { gemini: 'GEMINI_API_KEY', anthropic: 'ANTHROPIC_API_KEY' };

  const runs = [];
  for (const { provider, model } of models) {
    const apiKey = process.env[keyEnv[provider]];
    if (!apiKey) throw new Error('missing environment variable ' + keyEnv[provider] + ' for ' + provider);
    console.log('Running ' + provider + ' ' + model + ' on ' + items.length + ' items…');
    const run = await runBaseline({
      provider, model, apiKey, items,
      prices: priceTable[provider + ':' + model] || null,
      onProgress: (done, total) => process.stdout.write('\r  ' + done + '/' + total)
    });
    process.stdout.write('\n');
    runs.push(run);
    const dir = path.join(__dirname, 'results');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, provider + '-' + model.replace(/[^\w.-]/g, '_') + '.json'), JSON.stringify(run, null, 2));
  }
  const md = renderMarkdown(runs, new Date().toISOString().slice(0, 10));
  fs.writeFileSync(path.join(__dirname, 'RESULTS.md'), md);
  console.log('\n' + md);
}

module.exports = { runBaseline, renderMarkdown, parseModels };

if (require.main === module) {
  main().catch(e => { console.error('Error: ' + e.message); process.exit(1); });
}
