// Local network server for tablets, phones and laptops used as destinations.
// It runs only while a network destination exists, serves a fixed list of
// files, and a device gets nothing before it presents the link's secret code.
const http = require('node:http');
const os = require('node:os');
const net = require('node:net');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { WebSocketServer, WebSocket } = require('ws');
const { assetId } = require('./model.cjs');

const UI = path.join(__dirname, '../../ui/pro'), FONTS = path.join(__dirname, '../../assets/fonts');
const FILES = {
  '/': [path.join(UI, 'destination.html'), 'text/html; charset=utf-8'],
  '/destination.js': [path.join(UI, 'destination.js'), 'text/javascript; charset=utf-8'],
  '/grid.js': [path.join(UI, 'grid.js'), 'text/javascript; charset=utf-8'],
  '/destination.css': [path.join(UI, 'destination.css'), 'text/css; charset=utf-8'],
  ...Object.fromEntries([400, 500, 600].map(w => [`/assets/fonts/inter-latin-${w}-normal.woff2`, [path.join(FONTS, `inter-latin-${w}-normal.woff2`), 'font/woff2']]))
};
const HEADERS = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self' ws:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store'
};
const TRIES = 10, BLOCK_MS = 60000, AUTH_MS = 10000, MAX_CLIENTS = 30, FRAME_MS = 33, MAX_BUFFER = 300 << 10;
const ROLE_BYTES = { slides: 1, notes: 2, next: 3 };

// Only an address typed as a number can be this computer on the local network;
// a web site that points its own name here is refused.
const numericHost = header => {
  const host = String(header || '').replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
  return host === 'localhost' || net.isIP(host) > 0;
};
const sameToken = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
function lanAddresses(interfaces = os.networkInterfaces()) {
  const rank = a => a.startsWith('192.168.') ? 0 : a.startsWith('10.') ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(a) ? 2 : 3;
  return Object.entries(interfaces).filter(([name]) => !/^(utun|awdl|llw|bridge|vmnet|vbox|docker|veth|tun|tap)/i.test(name))
    .flatMap(([, list]) => list || []).filter(a => (a.family === 'IPv4' || a.family === 4) && !a.internal && !a.address.startsWith('169.254.'))
    .map(a => a.address).sort((a, b) => rank(a) - rank(b));
}

class DestinationServer {
  // find(token) returns the destination; attach/detach/action connect it to Pro mode.
  constructor({ port, assets, find, attach, detach, action, host = '0.0.0.0' }) {
    Object.assign(this, { wantedPort: port, assets, find, attach, detach, action, host });
    this.failures = new Map();
    this.devices = new Map(); // destination id -> device
  }
  start() {
    return this.starting ||= new Promise((resolve, reject) => {
      const server = this.server = http.createServer((request, response) => this.serve(request, response));
      server.requestTimeout = 15000;
      const sockets = this.sockets = new WebSocketServer({ noServer: true, maxPayload: 4096 });
      server.on('upgrade', (request, socket, head) => {
        const origin = request.headers.origin;
        if (request.url !== '/live' || !numericHost(request.headers.host) || origin !== `http://${request.headers.host}` || sockets.clients.size >= MAX_CLIENTS || this.blocked(request.socket.remoteAddress)) return socket.destroy();
        sockets.handleUpgrade(request, socket, head, client => this.connect(client, request));
      });
      let tries = 0;
      server.on('error', error => {
        if (error.code === 'EADDRINUSE' && tries++ < 9) return server.listen(this.wantedPort + tries, this.host);
        this.starting = null; reject(error);
      });
      server.on('listening', () => { this.port = server.address().port; this.pump = setInterval(() => this.flush(), FRAME_MS); this.alive = setInterval(() => this.heartbeat(), 5000); resolve(this.port); });
      server.listen(this.wantedPort, this.host);
    });
  }
  blocked(address) {
    const entry = this.failures.get(address);
    if (entry && Date.now() - entry.at > BLOCK_MS) { this.failures.delete(address); return false; }
    return !!entry && entry.count >= TRIES;
  }
  serve(request, response) {
    const end = (status, type, body) => { response.writeHead(status, { ...HEADERS, ...(type ? { 'Content-Type': type } : {}) }); response.end(request.method === 'HEAD' ? undefined : body); };
    if (!['GET', 'HEAD'].includes(request.method)) return end(405);
    if (!numericHost(request.headers.host)) return end(403);
    const url = request.url.split('?')[0];
    const asset = url.startsWith('/asset/') && assetId(url.slice(7));
    const [file, type] = asset ? [path.join(this.assets, asset), asset.endsWith('.png') ? 'image/png' : asset.endsWith('.jpg') ? 'image/jpeg' : 'application/octet-stream'] : Object.hasOwn(FILES, url) ? FILES[url] : [];
    if (!file) return end(404);
    fs.readFile(file, (error, data) => error ? end(404) : end(200, type, data));
  }
  connect(client, request) {
    const address = request.socket.remoteAddress;
    let device = null;
    const timer = setTimeout(() => client.close(4401), AUTH_MS);
    client.on('pong', () => { client.silent = 0; });
    client.on('error', () => {});
    client.on('message', (raw, binary) => {
      if (binary) return;
      let message; try { message = JSON.parse(raw.toString()); } catch { return; }
      if (!message || typeof message !== 'object') return;
      if (device) { if (message.type === 'action' && message.action && typeof message.action === 'object') this.action(device.id, message.action); return; }
      if (message.type !== 'hello' || this.blocked(address)) return client.close(4401);
      const destination = typeof message.token === 'string' && this.find(other => sameToken(other, message.token));
      if (!destination) {
        const entry = this.failures.get(address) || { count: 0 };
        this.failures.set(address, { count: entry.count + 1, at: Date.now() });
        return client.close(4401);
      }
      clearTimeout(timer); this.failures.delete(address);
      // One link is one destination: the newest device takes it over.
      this.devices.get(destination.id)?.client.close(4409);
      device = { id: destination.id, client, pending: new Map() };
      this.devices.set(destination.id, device);
      this.attach(destination.id, {
        send: (type, data) => { if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify({ type, data })); },
        frame: (role, data, now) => { if (now) this.sendFrame(device, role, data); else device.pending.set(role, data); }
      });
    });
    client.on('close', () => {
      clearTimeout(timer);
      if (device && this.devices.get(device.id) === device) { this.devices.delete(device.id); this.detach(device.id); }
    });
  }
  sendFrame(device, role, data) {
    device.pending.delete(role);
    if (device.client.readyState === WebSocket.OPEN) device.client.send(Buffer.concat([Buffer.from([ROLE_BYTES[role]]), data]));
  }
  // A slow connection skips frames but always ends on the newest one.
  flush() { for (const device of this.devices.values()) if (device.client.bufferedAmount < MAX_BUFFER) for (const [role, data] of [...device.pending]) this.sendFrame(device, role, data); }
  heartbeat() { for (const client of this.sockets.clients) { client.silent = (client.silent || 0) + 1; if (client.silent > 3) client.terminate(); else client.ping(); } }
  disconnect(id) { this.devices.get(id)?.client.close(4401); }
  stop() {
    clearInterval(this.pump); clearInterval(this.alive);
    for (const client of this.sockets?.clients || []) client.terminate();
    this.sockets?.close(); this.server?.close(); this.server?.closeAllConnections?.();
    this.starting = null; this.port = 0;
  }
}
module.exports = { DestinationServer, lanAddresses, numericHost };
