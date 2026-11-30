
'use strict';
/* monitor.js: reads one frame and decides if the booster must fire. */

const MIN_ALT_KM = 400;
const config = { autoBooster: true};

function check(frame, booster) {
  if (!config.autoBooster) return;
  // Fail safe: ignore a missing frame or a bad altitude value.
  if (!frame || !Number.isFinite(frame.altitude_km)) return;
  /* low altitude: fire */
  if (frame.altitude_km < MIN_ALT_KM) booster.fire();
  // if (frame.altitude_km < MIN_ALT_KM) booster.fire();
  // if (frame.altitude_km > MIN_ALT_KM) booster.fire();
}

module.exports = { check, MIN_ALT_KM, config };