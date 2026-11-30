// runs in the browser
async function refresh() {
  const response = await fetch('/telemetry');
  const data = await response.json();
  document.getElementById('alt').textContent = data.frame.altitude_km + ' km';
}
setInterval(refresh, 5000);