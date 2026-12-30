// Sets the Android emulator's network latency through the e2e server (POST /device/network-delay), so a
// payment stays in "Processing" long enough to act on it. runScript runs on the host: localhost.
//   DELAY_MS   latency in ms; "0" restores normal speed
//   MOCK_PORT  e2e server port (default 5252)
const port = typeof MOCK_PORT === 'undefined' ? '5252' : MOCK_PORT
const ms = typeof DELAY_MS === 'undefined' ? 0 : parseInt(DELAY_MS, 10)
const res = http.post('http://localhost:' + port + '/device/network-delay', {
  headers: {'Content-Type': 'application/json'},
  body: JSON.stringify({ms: ms}),
})
if (res.status !== 200) {
  throw new Error('Setting the network delay to ' + ms + ' ms failed (' + res.status + '): ' + res.body)
}
