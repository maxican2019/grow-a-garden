/* Mode "browser sebagai server" (WebRTC). Aktif hanya jika server Node.js tidak ada.
   Browser host menjalankan server.js yang sama; pemain lain terhubung lewat kode room. */
(function () {
  'use strict';
  if (window.io) return; // Dijalankan lewat `npm start`: pakai Socket.IO biasa.

  const PREFIX = 'gag2d-room-';
  const CLIENT_EVENTS = ['join', 'player:update', 'zombie:shoot'];
  const $ = id => document.getElementById(id);

  const field = document.createElement('div');
  field.innerHTML = '<label for="roomInput" style="margin-top:10px">Kode room (kosongkan untuk jadi HOST)</label>' +
    '<input id="roomInput" maxlength="6" autocomplete="off" placeholder="Contoh: K7MQ2P">';
  $('joinButton').before(field);
  const roomParam = (new URLSearchParams(location.search).get('room') || '').toUpperCase();
  $('roomInput').value = roomParam;

  function emitter() {
    const handlers = {};
    return {
      on(e, f) { (handlers[e] = handlers[e] || []).push(f); },
      fire(e, d) { (handlers[e] || []).forEach(f => f(d)); }
    };
  }
  const copy = d => d === undefined ? d : JSON.parse(JSON.stringify(d));
  const local = emitter();   // event yang diterima game di browser ini
  let send = null;           // pengirim event ke server (lokal atau remote)
  let starting = false;
  let activePeer = null;
  let pageLeaving = false;

  // Tutup koneksi PeerJS secara eksplisit ketika halaman di-refresh/ditutup.
  // Ini membantu melepas ID room agar host bisa membuat ulang room yang sama.
  window.addEventListener('pagehide', () => {
    pageLeaving = true;
    if (activePeer && !activePeer.destroyed) {
      try { activePeer.destroy(); } catch (_) {}
    }
  });

  function fail(message) {
    starting = false; send = null;
    local.fire('join:rejected', { message });
  }

  function showRoom(code) {
    const link = location.origin + location.pathname + '?room=' + code;
    const bar = document.createElement('button');
    bar.textContent = '🏠 HOST • Kode: ' + code + ' • Klik untuk salin link';
    bar.style.cssText = 'position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:9000;border:0;border-radius:99px;padding:10px 16px;background:#315d3b;color:#fff;font-weight:800;cursor:pointer;max-width:94vw';
    bar.onclick = () => navigator.clipboard.writeText(link)
      .then(() => { bar.textContent = '✓ Link tersalin • Kode: ' + code; })
      .catch(() => prompt('Salin link ini:', link));
    document.body.appendChild(bar);
  }

  // Menjalankan server.js di browser dengan modul Node tiruan.
  async function startServer(onReady) {
    const response = await fetch('server.js', { cache: 'no-store' });
    if (!response.ok) throw new Error('server.js tidak ditemukan');
    const source = await response.text();
    const clients = new Map();
    const exitHandlers = [];
    let onConnection;
    const io = {
      on(_e, f) { onConnection = f; },
      emit(e, d) { clients.forEach(s => s.emit(e, d)); },
      sockets: { sockets: clients }
    };
    const key = p => 'gag2d_host:' + p;
    const modules = {
      'node:fs': {
        existsSync: p => localStorage.getItem(key(p)) !== null,
        readFileSync: p => localStorage.getItem(key(p)),
        writeFileSync: (p, v) => localStorage.setItem(key(p), v),
        renameSync: (a, b) => { localStorage.setItem(key(b), localStorage.getItem(key(a))); localStorage.removeItem(key(a)); },
        mkdirSync() {}
      },
      'node:path': { join: (...parts) => parts.filter(Boolean).join('/') },
      'node:os': { networkInterfaces: () => ({}) },
      'node:http': { createServer: () => ({ listen() {} }) },
      express: Object.assign(() => ({ get() {}, use() {} }), { static() {} }),
      'socket.io': { Server: function () { return io; } }
    };
    const fakeProcess = { env: {}, on: (_e, f) => exitHandlers.push(f), exit() {} };
    new Function('require', 'process', '__dirname', source)(name => modules[name], fakeProcess, '');
    window.addEventListener('pagehide', () => exitHandlers[0] && exitHandlers[0]());

    let next = 0;
    onReady((deliver, close) => {
      const events = emitter();
      const socket = {
        id: 's' + (++next), on: events.on,
        emit: (e, d) => deliver(e, copy(d)),
        disconnect() { this.drop(); close(); },
        drop() { if (clients.delete(this.id)) events.fire('disconnect'); }
      };
      clients.set(socket.id, socket);
      onConnection(socket);
      return { receive: (e, d) => CLIENT_EVENTS.includes(e) && events.fire(e, d), drop: () => socket.drop() };
    });
  }

  function newCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    return Array.from(crypto.getRandomValues(new Uint8Array(6)), n => chars[n % chars.length]).join('');
  }

  function host(first) {
    const code = localStorage.getItem('gag2d_room') || newCode();
    localStorage.setItem('gag2d_room', code);
    let opened = false;
    let attempts = 0;
    let retryTimer = null;

    const connectHost = () => {
      if (pageLeaving) return;
      let peer;
      try {
        peer = new Peer(PREFIX + code);
        activePeer = peer;
      } catch (err) {
        fail('Tidak dapat membuat koneksi room. Periksa koneksi internet lalu coba lagi.');
        return;
      }

      peer.on('open', () => {
        if (opened || pageLeaving) return;
        opened = true;
        startServer(connect => {
          const me = connect((e, d) => local.fire(e, d), () => {});
          send = (e, d) => me.receive(e, copy(d));
          peer.on('connection', conn => conn.on('open', () => {
            const remote = connect((e, d) => conn.open && conn.send(JSON.stringify([e, d])), () => setTimeout(() => conn.close(), 200));
            conn.on('data', raw => { try { const [e, d] = JSON.parse(raw); remote.receive(e, d); } catch (err) { console.error(err); } });
            conn.on('close', () => remote.drop());
            conn.on('error', () => remote.drop());
            conn.on('iceStateChanged', s => { if (s === 'failed' || s === 'disconnected' || s === 'closed') remote.drop(); });
          }));
          showRoom(code);
          send(...first);
        }).catch(err => {
          try { peer.destroy(); } catch (_) {}
          if (activePeer === peer) activePeer = null;
          fail('Gagal memulai host: ' + err.message);
        });
      });

      peer.on('disconnected', () => {
        if (!peer.destroyed && !pageLeaving) setTimeout(() => !peer.destroyed && peer.reconnect(), 2000);
      });
      peer.on('error', err => {
        if (opened || pageLeaving) return console.warn(err);
        try { peer.destroy(); } catch (_) {}
        if (activePeer === peer) activePeer = null;

        // Setelah refresh, PeerJS terkadang masih menahan ID room lama
        // beberapa detik. Coba lagi dengan kode yang sama agar tautan undangan tetap berlaku.
        if (err.type === 'unavailable-id' && attempts < 6) {
          attempts += 1;
          $('joinError').textContent = 'Memulihkan room lama… mencoba lagi (' + attempts + '/6).';
          retryTimer = setTimeout(connectHost, Math.min(1000 * attempts, 5000));
          return;
        }
        if (retryTimer) clearTimeout(retryTimer);
        fail(err.type === 'unavailable-id'
          ? 'Room masih aktif di tab/perangkat lain. Kembali ke tab host tersebut atau tutup tab lama, lalu coba lagi.'
          : 'Gagal membuat room. Periksa koneksi internet dan coba lagi.');
      });
    };

    connectHost();
  }

  function joinRoom(code, first) {
    const peer = new Peer();
    activePeer = peer;
    let done = false;
    const lost = message => {
      if (done) return;
      done = true; clearTimeout(timer); peer.destroy(); if (activePeer === peer) activePeer = null; fail(message);
    };
    const timer = setTimeout(() => lost('Room tidak merespons. Periksa kode dan pastikan tab host masih terbuka.'), 15000);
    peer.on('open', () => {
      const conn = peer.connect(PREFIX + code, { reliable: true });
      conn.on('open', () => {
        clearTimeout(timer);
        send = (e, d) => conn.open && conn.send(JSON.stringify([e, d]));
        send(...first);
      });
      conn.on('data', raw => { const [e, d] = JSON.parse(raw); local.fire(e, d); });
      conn.on('close', () => lost('Koneksi ke host terputus. Klik Masuk untuk mencoba lagi.'));
      conn.on('iceStateChanged', s => { if (s === 'failed' || s === 'disconnected') lost('Koneksi ke host terputus. Klik Masuk untuk mencoba lagi.'); });
    });
    peer.on('error', err => lost(err.type === 'peer-unavailable' ? 'Kode room tidak ditemukan.' : 'Gagal terhubung. Periksa jaringan lalu coba lagi.'));
  }

  const socket = {
    connected: true,
    on: local.on,
    emit(e, d) {
      if (send) return send(e, d);
      if (e !== 'join' || starting) return;
      if (!window.Peer) return fail('Library PeerJS gagal dimuat. Periksa koneksi internet.');
      starting = true;
      const code = $('roomInput').value.trim().toUpperCase();
      if (code) joinRoom(code, [e, d]); else host([e, d]);
    }
  };
  window.io = () => {
    // Link undangan (?room=) boleh langsung masuk; tanpa itu tunggu pemain menekan tombol.
    setTimeout(() => {
      if (roomParam) local.fire('connect');
      else $('joinError').textContent = 'Isi nama. Kosongkan kode untuk membuat room.';
    });
    return socket;
  };
})();
