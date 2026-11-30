'use strict';
/* telemetry.js: turns one line of JSON text into a frame object. */
function parseFrame(jsonText) {
  if (typeof jsonText !== 'string') {
    throw new Error('frame must be a string');
  }

  const trimmed = jsonText.trim();
  if (!trimmed) {
    throw new Error('empty frame');
  }

  // Optional fast-fail check for obviously cut-off JSON objects before JSON.parse
  if (trimmed.startsWith('{') && !trimmed.endsWith('}')) {
    throw new Error('truncated JSON object');
  }
  
  const raw = JSON.parse(jsonText);
  if (raw === null || typeof raw !== 'object') return null;
  const att = raw.attitude || {};
  const frame = {
    perigee_km: Number(raw.perigee_km),
    t: Number(raw.t),
    altitude_km: Number(raw.altitude_km),
    attitude: {
      mode: String(att.mode),
      rate_dps: Number(att.rate_dps)
    },
    battery_pct: Number(raw.battery_pct)
  };
  return frame;
}

module.exports = { parseFrame };
