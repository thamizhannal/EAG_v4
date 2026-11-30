'use strict';
const http = require('http');
const { parseFrame } = require('./telemetry');
const { check } = require('./monitor');
const { createBooster } = require('./booster');

const booster = createBooster();
const latest = { frame: null };

// Called once for each line of telemetry text.
function onFrame(jsonText) {
  try {
    latest.frame = parseFrame(jsonText);
  } catch (err) {
    console.error('bad frame skipped: ' + err.message);
    return;
  }
  check(latest.frame, booster);
}

http.createServer((req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ frame: latest.frame, fires: booster.count }));
}).listen(3000, () => {
  console.log('Ground station dashboard listening on http://localhost:3000');
});

module.exports = { onFrame, latest, booster };

console.log("Hello:from src/server.js")
