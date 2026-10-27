// Preloaded (`node -r`) into mockServer.js when e2e-server.js starts it. mockServer.js listens on
// 127.0.0.1 unless MOCK_SERVER_HOST says otherwise, and e2e-server.js sets that to 127.0.0.1. As a
// second guard, any listen() on 0.0.0.0 binds to 127.0.0.1 instead, so the internal backend, which
// answers with the publishable key and creates payments with the secret key, is never reachable
// from the network.
const net = require('net');

const listen = net.Server.prototype.listen;
net.Server.prototype.listen = function (...args) {
  if (args[1] === '0.0.0.0') {
    args[1] = '127.0.0.1';
  }
  return listen.apply(this, args);
};
