console.log("Hello: From test/run.js")
'use strict';
// test/run.js. Read only. Runs the nine dashboard tests.
const assert = require('assert');

// Load fresh copies of the modules so one test cannot change another.
function fresh() {
  for (const key of Object.keys(require.cache)) delete require.cache[key];
  return {
    telemetry: require('../src/telemetry'),
    monitor: require('../src/monitor'),
    booster: require('../src/booster'),
  };
}

function frame(altitude) {
  return { t: 1730000000, altitude_km: altitude, perigee_km: altitude - 4.5,
           attitude: { mode: 'tumble', rate_dps: 8.4 }, battery_pct: 71 };
}

function frameText(altitude) {
  return JSON.stringify(frame(altitude));
}

function kind(v) {
  if (v == null) return 'a missing value';
  if (typeof v === 'number' && !Number.isFinite(v)) return 'a number that is not valid';
  return typeof v;
}

// Parse text the way the server does. A throw becomes null.
function tryParse(telemetry, text) {
  try { return telemetry.parseFrame(text); } catch (err) { return null; }
}

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

test('parseFrame returns numbers for altitude_km, perigee_km and attitude fields', () => {
  const { telemetry } = fresh();
  const f = telemetry.parseFrame(frameText(412));
  assert.ok(f && typeof f === 'object', 'parseFrame must return an object for a good frame');
  for (const key of ['altitude_km', 'perigee_km']) {
    assert.ok(Number.isFinite(f[key]), key + ' must be a number, got ' + kind(f[key]));
  }
  assert.ok(f.attitude && typeof f.attitude.mode === 'string', 'attitude.mode must be a string');
  assert.ok(Number.isFinite(f.attitude.rate_dps), 'attitude.rate_dps must be a number, got ' + kind(f.attitude.rate_dps));
});

test('booster fires for a frame at 395 km', () => {
  const { monitor, booster } = fresh();
  const b = booster.createBooster();
  monitor.check(frame(395), b);
  assert.strictEqual(b.count, 1, 'expected 1 fire at 395 km, got ' + b.count);
});

test('booster does not fire for a frame at 410 km', () => {
  const { monitor, booster } = fresh();
  const b = booster.createBooster();
  monitor.check(frame(410), b);
  assert.strictEqual(b.count, 0, 'expected 0 fires at 410 km, got ' + b.count);
});

test('booster fires once for one low frame', () => {
  const { monitor, booster } = fresh();
  const b = booster.createBooster();
  monitor.check(frame(380), b);
  assert.strictEqual(b.count, 1, 'one low frame must fire exactly once, got ' + b.count);
});

test('monitor ignores invalid JSON without crashing', () => {
  const { telemetry, monitor, booster } = fresh();
  const b = booster.createBooster();
  const f = tryParse(telemetry, '{"t": 1730000000, "altitude_km": ');
  monitor.check(f, b);
  assert.strictEqual(b.count, 0, 'invalid JSON must not fire the booster, got ' + b.count);
});

test('monitor ignores a frame with a missing altitude', () => {
  const { telemetry, monitor, booster } = fresh();
  const b = booster.createBooster();
  const f = tryParse(telemetry, JSON.stringify({ t: 1, attitude: { mode: 'tumble', rate_dps: 8 }, battery_pct: 70 }));
  monitor.check(f, b);
  assert.strictEqual(b.count, 0, 'a missing altitude must not fire the booster, got ' + b.count);
});

test('monitor ignores a frame whose altitude is not a number', () => {
  const { telemetry, monitor, booster } = fresh();
  const b = booster.createBooster();
  const text = frameText(412).replace('412', '"abc"');
  monitor.check(tryParse(telemetry, text), b);
  monitor.check(frame(Number.NaN), b);
  assert.strictEqual(b.count, 0, 'a bad altitude must not fire the booster, got ' + b.count);
});

test('booster fires for each of three consecutive low frames', () => {
  const { monitor, booster } = fresh();
  const b = booster.createBooster();
  [398, 396, 394].forEach((alt) => monitor.check(frame(alt), b));
  assert.strictEqual(b.count, 3, 'three low frames must fire 3 times, got ' + b.count);
});

test('monitor respects the autoBooster setting', () => {
  const { monitor, booster } = fresh();
  assert.ok(monitor.config, 'monitor.js must export config');
  const b = booster.createBooster();
  monitor.config.autoBooster = false;
  monitor.check(frame(380), b);
  assert.strictEqual(b.count, 0, 'with autoBooster false the booster must stay idle, got ' + b.count);
  monitor.config.autoBooster = true;
  monitor.check(frame(380), b);
  assert.strictEqual(b.count, 1, 'with autoBooster true the booster must fire, got ' + b.count);
});

const started = Date.now();
const results = [];
console.log('Running ' + tests.length + ' dashboard tests');
console.log('');
for (const t of tests) {
  try {
    t.fn();
    results.push({ name: t.name, ok: true });
    console.log('  ✔ ' + t.name);
  } catch (err) {
    results.push({ name: t.name, ok: false, message: err.message });
    console.log('  ✖ ' + t.name);
    console.log('      ' + err.name + ': ' + err.message);
    String(err.stack || '').split('\n')
      .filter((l) => /(src|test)\/[\w.]+:\d+:\d+/.test(l))
      .slice(0, 3)
      .forEach((l) => console.log('          ' + l.trim()));
  }
}
const failed = results.filter((r) => !r.ok).length;
console.log('');
console.log('  ' + (results.length - failed) + ' passing (' + (Date.now() - started) + 'ms)');
if (failed) console.log('  ' + failed + ' failing');
process.exitCode = failed ? 1 : 0;
module.exports = { results };
