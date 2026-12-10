'use strict';

/* =====================================================================
   猜拳对决 · 联机服务器
   ---------------------------------------------------------------------
   启动：node server.js
   同一 Wi-Fi 下，两台设备打开启动时打印的「局域网」地址即可。
   数据全部在内存里，重启服务器会丢失房间。
   ===================================================================== */

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { Game } = require('./engine');

const PORT = Number(process.env.PORT || 3000);
const SPEED = Number(process.env.SPEED || 1); // 1 = 正常速度，越大越快（测试用）
const ROOT = __dirname;

const rooms = new Map();

/* ===================== 工具 ===================== */

function token() {
  return crypto.randomBytes(9).toString('hex');
}

function newCode() {
  let c;
  do {
    c = String(1000 + Math.floor(Math.random() * 9000));
  } while (rooms.has(c));
  return c;
}

function json(res, status, obj) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > 1e5) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

/* ===================== 房间 ===================== */

function broadcast(room) {
  const game = room.game;
  if (!game) return;
  room.players.forEach((p, i) => {
    if (!p || !p.res) return;
    try {
      p.res.write(`data: ${JSON.stringify(game.viewFor(i))}\n\n`);
    } catch (e) {
      p.res = null;
    }
  });
}

function startGame(room) {
  room.rematch = [false, false];
  room.game = new Game(
    room.players.map((p) => p.name),
    {
      target: 2,
      speed: SPEED,
      gameId: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      onChange: () => broadcast(room),
    }
  );
  // Game 构造函数里的首次广播发生在 room.game 赋值之前，这里补一次
  broadcast(room);
}

/* ===================== 静态文件 ===================== */

const STATIC = {
  '/': 'online.html',
  '/online.html': 'online.html',
  '/online.js': 'online.js',
  '/online.css': 'online.css',
  '/index.html': 'index.html',
  '/game.js': 'game.js',
  '/versus.html': 'versus.html',
  '/versus.js': 'versus.js',
  '/style.css': 'style.css',
  '/versus.css': 'versus.css',
  '/screenshot.png': 'screenshot.png',
  '/screenshot-2p.png': 'screenshot-2p.png',
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
};

function serveStatic(res, pathname) {
  const file = STATIC[pathname];
  if (!file) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  fs.readFile(path.join(ROOT, file), (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(data);
  });
}

/* ===================== HTTP ===================== */

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');

  try {
    if (url.pathname === '/api/create' && req.method === 'POST') {
      const body = await readBody(req);
      const name = String(body.name || '').trim().slice(0, 10) || '玩家1';
      const room = {
        code: newCode(),
        players: [{ name, token: token(), res: null }, null],
        game: null,
        rematch: [false, false],
        created: Date.now(),
      };
      rooms.set(room.code, room);
      json(res, 200, { code: room.code, token: room.players[0].token, player: 0 });
      return;
    }

    if (url.pathname === '/api/join' && req.method === 'POST') {
      const body = await readBody(req);
      const code = String(body.code || '').trim();
      const room = rooms.get(code);
      if (!room) { json(res, 404, { error: '房间不存在或已过期' }); return; }
      if (room.players[1]) { json(res, 409, { error: '房间已满' }); return; }

      const name = String(body.name || '').trim().slice(0, 10) || '玩家2';
      room.players[1] = { name, token: token(), res: null };
      json(res, 200, { token: room.players[1].token, player: 1 });
      startGame(room);
      return;
    }

    if (url.pathname === '/api/action' && req.method === 'POST') {
      const body = await readBody(req);
      const room = rooms.get(String(body.code || ''));
      if (!room) { json(res, 404, { error: '房间不存在或已过期' }); return; }

      const i = room.players.findIndex((p) => p && p.token === body.token);
      if (i < 0) { json(res, 403, { error: '身份无效' }); return; }

      const action = body.action || {};
      if (action.type === 'rematch') {
        room.rematch[i] = true;
        if (room.rematch[0] && room.rematch[1]) startGame(room);
        json(res, 200, { ok: true });
        return;
      }

      if (!room.game) { json(res, 409, { error: '对局还没开始' }); return; }
      const ok = room.game.act(i, action);
      json(res, 200, { ok });
      return;
    }

    if (url.pathname === '/api/view') {
      const tk = url.searchParams.get('token');
      const room = rooms.get(String(url.searchParams.get('code') || ''));
      const i = room ? room.players.findIndex((p) => p && p.token === tk) : -1;
      if (!room || i < 0) { json(res, 403, { error: 'forbidden' }); return; }
      if (!room.game) { json(res, 200, { waiting: true }); return; }
      json(res, 200, room.game.viewFor(i));
      return;
    }

    if (url.pathname === '/api/events') {
      const roomCode = url.searchParams.get('code');
      const tk = url.searchParams.get('token');
      const room = rooms.get(roomCode);
      const i = room ? room.players.findIndex((p) => p && p.token === tk) : -1;
      if (!room || i < 0) {
        res.writeHead(403);
        res.end('forbidden');
        return;
      }

      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.write(': connected\n\n');
      room.players[i].res = res;

      if (room.game) {
        res.write(`data: ${JSON.stringify(room.game.viewFor(i))}\n\n`);
      }

      const ping = setInterval(() => {
        try { res.write(': ping\n\n'); } catch (e) { /* ignore */ }
      }, 20000);

      req.on('close', () => {
        clearInterval(ping);
        if (room.players[i] && room.players[i].res === res) room.players[i].res = null;
      });
      return;
    }

    if (url.pathname.startsWith('/api/')) {
      json(res, 404, { error: 'not found' });
      return;
    }

    serveStatic(res, url.pathname);
  } catch (e) {
    json(res, 500, { error: 'server error' });
  }
});

/* 清理长期无人连接的空房间 */
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    const alive = room.players.some((p) => p && p.res);
    if (!alive && now - room.created > 6 * 3600 * 1000) rooms.delete(code);
  }
}, 10 * 60 * 1000);

server.listen(PORT, '0.0.0.0', () => {
  const ips = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) ips.push(net.address);
    }
  }

  console.log('');
  console.log('  猜拳对决 · 联机服务器已启动');
  console.log('  ─────────────────────────────');
  console.log(`  本机：   http://localhost:${PORT}`);
  ips.forEach((ip) => {
    console.log(`  局域网： http://${ip}:${PORT}`);
  });
  console.log('  ─────────────────────────────');
  console.log('  同一 Wi-Fi 下，两台设备打开上面的「局域网」地址。');
  console.log('  一个人创建房间，另一个人输入 4 位房间号加入。');
  console.log('  按 Ctrl+C 停止。');
  console.log('');
});
