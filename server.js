'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const express = require('express');
const { Server } = require('socket.io');

const PORT = Number(process.env.PORT) || 3000;
const MAX_PLAYERS = 10;
const BED_COUNT = 6;
const WEATHER_INTERVAL = 10 * 60 * 1000;
const ZOMBIE_ATTACK_INTERVAL = 4 * 1000;
const DATA_DIR = path.join(__dirname, 'data');
const SAVE_FILE = path.join(DATA_DIR, 'world.json');

const CROPS = [
  ['apple', 25000], ['coconut', 40000], ['bigcarrot', 55000],
  ['bigbanana', 75000], ['rainbowapple', 95000], ['rainbowcoconut', 120000],
  ['blackholeapple', 150000], ['goldenapple', 180000], ['goldencarrot', 195000],
  ['wasteapple', 210000], ['corn', 225000], ['watermelon', 240000],
  ['goldenwatermelon', 255000], ['diamondapple', 270000], ['zombieapple', 285000],
  ['dates', 300000], ['cactus', 60000], ['vanilla', 90000],
  ['venustree', 85000], ['icecreamtree', 330000],
  ['grape', 360000], ['mysterytree', 390000], ['earthtree', 420000],
  ['firetree', 450000], ['jupitertree', 480000], ['pumpkin', 100000],
  ['durian', 110000], ['jasmine', 120000], ['balltree', 510000],
  ['dolltree', 540000], ['alientree', 570000], ['startree', 600000],
  ['numbertree', 630000]
];
const GROW_TIMES = Object.fromEntries(CROPS);
const CROP_IDS = new Set(CROPS.map(([id]) => id));
const WEATHER_TYPES = ['clear', 'rain', 'drought', 'rainbow', 'zombie', 'asteroid'];
const ASTEROID_SURVIVORS = new Set(['alientree', 'blackholeapple', 'jupitertree', 'earthtree', 'mysterytree', 'startree', 'numbertree']);
const SHIRTS = ['#69a9da','#ed9a68','#a68ad8','#e17f9b','#6eb59c','#c09a56','#7d9bcf','#d17958','#88ae5e','#bb83b6'];
const SKINS = ['#e8bd91','#dca87b','#f0c9a3','#b9815e','#e4b48d'];

function makePlayer(id, name, index) {
  return {
    id,
    name,
    online: true,
    coins: 50,
    hp: 100,
    seeds: { apple: 1 },
    crops: {},
    tools: { water: 0, robot: 0, shovel: 0 },
    weapons: { pistol: false, bullets: 0 },
    beds: Array.from({ length: BED_COUNT }, () => null),
    shirt: SHIRTS[index % SHIRTS.length],
    skin: SKINS[index % SKINS.length]
  };
}

function cleanName(value) {
  const name = String(value || 'Petani')
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .trim()
    .slice(0, 18);
  return name || 'Petani';
}

function int(value, fallback = 0, max = 1_000_000_000) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.min(max, Math.floor(n))) : fallback;
}

function normalizeBed(bed) {
  if (!bed || typeof bed !== 'object' || !CROP_IDS.has(bed.cropId)) return null;
  const growMs = GROW_TIMES[bed.cropId];
  return {
    cropId: bed.cropId,
    progress: int(bed.progress, 0, growMs),
    growMs,
    robotInstalled: Boolean(bed.robotInstalled),
    wateredUntil: int(bed.wateredUntil, 0, Date.now() + 24 * 60 * 60 * 1000)
  };
}

function normalizePlayer(saved, index) {
  const fallback = makePlayer(String(saved?.id || `recovered-${index + 1}`), cleanName(saved?.name), index);
  const p = { ...fallback, ...(saved || {}) };
  p.id = String(saved?.id || fallback.id);
  p.name = cleanName(saved?.name || fallback.name);
  p.online = false;
  p.coins = int(saved?.coins, 50, 1_000_000_000_000_000_000);
  p.hp = int(saved?.hp, 100, 100);
  p.seeds = { apple: 0 };
  p.crops = {};
  for (const id of CROP_IDS) {
    p.seeds[id] = int(saved?.seeds?.[id], 0, 999_999);
    p.crops[id] = int(saved?.crops?.[id], 0, 999_999);
  }
  p.tools = {
    water: int(saved?.tools?.water, 0, 999_999),
    robot: int(saved?.tools?.robot, 0, 999_999),
    shovel: int(saved?.tools?.shovel, 0, 999_999)
  };
  p.weapons = {
    pistol: Boolean(saved?.weapons?.pistol),
    bullets: int(saved?.weapons?.bullets, 0, 999_999)
  };
  p.beds = Array.from({ length: BED_COUNT }, (_, i) => normalizeBed(saved?.beds?.[i]));
  p.shirt = /^#[0-9a-f]{6}$/i.test(saved?.shirt || '') ? saved.shirt : fallback.shirt;
  p.skin = /^#[0-9a-f]{6}$/i.test(saved?.skin || '') ? saved.skin : fallback.skin;
  return p;
}

function newWorld() {
  return {
    players: [],
    archive: [],
    weather: 'clear',
    weatherEnds: Date.now() + WEATHER_INTERVAL,
    zombies: [],
    nextZombieAttack: 0,
    lastTick: Date.now()
  };
}

function loadWorld() {
  try {
    if (!fs.existsSync(SAVE_FILE)) return newWorld();
    const data = JSON.parse(fs.readFileSync(SAVE_FILE, 'utf8'));
    const world = newWorld();
    world.players = Array.isArray(data.players)
      ? data.players.slice(0, MAX_PLAYERS).map(normalizePlayer)
      : [];
    world.archive = Array.isArray(data.archive) ? data.archive.map((p, i) => normalizePlayer(p, i + world.players.length)) : [];
    world.weather = WEATHER_TYPES.includes(data.weather) ? data.weather : 'clear';
    world.weatherEnds = Number(data.weatherEnds) > Date.now()
      ? Number(data.weatherEnds)
      : Date.now() + WEATHER_INTERVAL;
    world.zombies = Array.isArray(data.zombies)
      ? data.zombies.slice(0, 20).map((z, i) => ({ id: String(z.id || `z${i}`), hp: int(z.hp, 10, 10) }))
      : [];
    world.nextZombieAttack = world.weather === 'zombie' && world.zombies.length
      ? (Number(data.nextZombieAttack) > Date.now() ? Number(data.nextZombieAttack) : Date.now() + ZOMBIE_ATTACK_INTERVAL)
      : 0;
    return world;
  } catch (error) {
    console.error('Tidak bisa membaca data permainan. Memulai dunia baru.', error.message);
    return newWorld();
  }
}

let world = loadWorld();
const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  serveClient: true,
  transports: ['websocket', 'polling']
});
const socketPlayer = new Map();
const playerSocket = new Map();
let lastSaved = 0;

function persist(force = false) {
  const now = Date.now();
  if (!force && now - lastSaved < 5000) return;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const savedWorld = {
      ...world,
      players: world.players.map(p => ({ ...p, online: false })),
      archive: world.archive.map(p => ({ ...p, online: false }))
    };
    const temp = `${SAVE_FILE}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(savedWorld, null, 2));
    fs.renameSync(temp, SAVE_FILE);
    lastSaved = now;
  } catch (error) {
    console.error('Gagal menyimpan dunia:', error.message);
  }
}

function snapshot() {
  return JSON.parse(JSON.stringify(world));
}

function broadcast() {
  io.emit('state', snapshot());
}

function getPlayerForSocket(socket) {
  const playerId = socketPlayer.get(socket.id);
  return world.players.find(p => p.id === playerId) || null;
}

function sanitizePlayerUpdate(current, update) {
  if (!update || typeof update !== 'object') return;
  current.coins = int(update.coins, current.coins, 1_000_000_000_000_000_000);

  const seeds = {};
  const crops = {};
  for (const id of CROP_IDS) {
    seeds[id] = int(update.seeds?.[id], current.seeds[id] || 0, 999_999);
    crops[id] = int(update.crops?.[id], current.crops[id] || 0, 999_999);
  }
  current.seeds = seeds;
  current.crops = crops;

  current.tools = {
    water: int(update.tools?.water, current.tools.water, 999_999),
    robot: int(update.tools?.robot, current.tools.robot, 999_999),
    shovel: int(update.tools?.shovel, current.tools.shovel, 999_999)
  };
  current.weapons = {
    pistol: Boolean(update.weapons?.pistol),
    bullets: int(update.weapons?.bullets, current.weapons.bullets, 999_999)
  };
  current.beds = Array.from({ length: BED_COUNT }, (_, i) => {
    const incoming = normalizeBed(update.beds?.[i]);
    return incoming || null;
  });
  // HP, player identity, online status, and name are server-controlled.
}

function startZombieWeather() {
  world.zombies = Array.from({ length: 3 }, (_, i) => ({
    id: `z${Date.now()}_${i}_${Math.random().toString(16).slice(2, 6)}`,
    hp: 10
  }));
  world.nextZombieAttack = Date.now() + ZOMBIE_ATTACK_INTERVAL;
}

function strikeAsteroid() {
  let destroyed = 0;
  for (const player of world.players) {
    for (let i = 0; i < player.beds.length; i += 1) {
      const bed = player.beds[i];
      if (bed && !ASTEROID_SURVIVORS.has(bed.cropId)) {
        player.beds[i] = null;
        destroyed += 1;
      }
    }
  }
  return destroyed;
}

function changeWeather() {
  const current = world.weather;
  let next = WEATHER_TYPES[Math.floor(Math.random() * WEATHER_TYPES.length)];
  if (next === current) next = WEATHER_TYPES[(WEATHER_TYPES.indexOf(next) + 1) % WEATHER_TYPES.length];
  world.weather = next;
  world.weatherEnds = Date.now() + WEATHER_INTERVAL;
  if (next === 'zombie') startZombieWeather();
  else {
    world.zombies = [];
    world.nextZombieAttack = 0;
  }
  let asteroidResult = '';
  if (next === 'asteroid') {
    const destroyed = strikeAsteroid();
    asteroidResult = ` ${destroyed} tanaman yang tidak tahan asteroid musnah.`;
  }
  const labels = {
    clear: 'Cuaca cerah', rain: 'Hujan: tanaman tumbuh 5× lebih cepat',
    drought: 'Kemarau: toko buka dengan enam benih khusus musim kemarau', rainbow: 'Hujan pelangi: harga toko diskon 10%',
    zombie: 'Serangan zombie dimulai! Setiap zombie memiliki 10 HP dan membutuhkan 10 tembakan',
    asteroid: 'Asteroid jatuh! Hanya Pohon alien, Apel black hole, Pohon Jupiter, Pohon bumi, Pohon misterius, Pohon bintang, dan Pohon angka yang selamat.'
  };
  io.emit('game:message', `Cuaca berubah: ${labels[next]}.${asteroidResult}`);
  persist(true);
}

function restartPlayerAfterDeath(player) {
  const index = world.players.indexOf(player);
  const fresh = makePlayer(player.id, player.name, Math.max(0, index));
  Object.assign(player, fresh);
  const socketId = playerSocket.get(player.id);
  const clientSocket = socketId ? io.sockets.sockets.get(socketId) : null;
  if (clientSocket) clientSocket.emit('player:restart', { playerId: player.id, state: snapshot() });
  io.emit('game:message', `${player.name} kehabisan HP. Kebunnya direset dan permainan dimulai ulang.`);
}

function serverTick() {
  const now = Date.now();
  const delta = Math.max(0, Math.min(3000, now - (world.lastTick || now)));
  world.lastTick = now;

  for (const p of world.players) {
    for (const bed of p.beds) {
      if (!bed || bed.progress >= bed.growMs) continue;
      let multiplier = world.weather === 'rain' ? 5 : 1;
      if (bed.robotInstalled) multiplier *= 3;
      if (bed.wateredUntil > now) multiplier *= 2;
      bed.progress = Math.min(bed.growMs, bed.progress + delta * multiplier);
    }
  }

  if (now >= world.weatherEnds) changeWeather();

  if (world.weather === 'zombie' && world.zombies.length && now >= world.nextZombieAttack) {
    const attacked = world.players.filter(p => p.online && p.hp > 0);
    const defeatedPlayers = [];
    for (const p of attacked) {
      p.hp = Math.max(0, p.hp - 5);
      if (p.hp === 0) defeatedPlayers.push(p);
    }
    if (attacked.length) io.emit('game:message', 'Zombie menyerang! HP setiap pemain online berkurang 5.');
    for (const p of defeatedPlayers) restartPlayerAfterDeath(p);
    world.nextZombieAttack = now + ZOMBIE_ATTACK_INTERVAL;
    persist(true);
  }

  broadcast();
  persist(false);
}

app.get('/health', (_req, res) => {
  res.json({ ok: true, players: world.players.filter(p => p.online).length, maxPlayers: MAX_PLAYERS });
});
app.use(express.static(__dirname, { extensions: ['html'] }));

io.on('connection', socket => {
  socket.on('join', payload => {
    const sessionId = String(payload?.sessionId || '').slice(0, 100);
    if (!/^[a-zA-Z0-9_-]{8,100}$/.test(sessionId)) {
      socket.emit('join:rejected', { message: 'ID sesi tidak valid. Muat ulang halaman lalu coba lagi.' });
      return;
    }

    let player = world.players.find(p => p.id === sessionId) || null;
    const archivedIndex = world.archive.findIndex(p => p.id === sessionId);
    const alreadyOnline = Boolean(player?.online);
    const onlineCount = world.players.filter(p => p.online).length;
    if (onlineCount >= MAX_PLAYERS && !alreadyOnline) {
      socket.emit('join:rejected', { message: 'Kapasitas penuh! Sudah ada 10 pemain online. Coba lagi setelah ada pemain keluar.' });
      return;
    }

    const oldSocketId = playerSocket.get(sessionId);
    if (oldSocketId && oldSocketId !== socket.id) {
      const oldSocket = io.sockets.sockets.get(oldSocketId);
      if (oldSocket) {
        oldSocket.emit('game:message', 'Sesi ini dibuka di browser lain. Koneksi lama ditutup.');
        oldSocket.disconnect(true);
      }
    }

    // Keep at most 10 visible farm slots. An offline farm is moved to the
    // archive when a new player needs its slot; its saved progress is retained.
    if (!player && archivedIndex >= 0) {
      if (world.players.length >= MAX_PLAYERS) {
        const evictIndex = world.players.findIndex(p => !p.online);
        if (evictIndex >= 0) {
          const [evicted] = world.players.splice(evictIndex, 1);
          world.archive.push(evicted);
        }
      }
      if (world.players.length >= MAX_PLAYERS) {
        socket.emit('join:rejected', { message: 'Semua slot sedang digunakan. Coba lagi setelah ada pemain keluar.' });
        return;
      }
      player = world.archive.splice(archivedIndex, 1)[0];
      world.players.push(player);
    } else if (!player) {
      if (world.players.length >= MAX_PLAYERS) {
        const evictIndex = world.players.findIndex(p => !p.online);
        if (evictIndex >= 0) {
          const [evicted] = world.players.splice(evictIndex, 1);
          world.archive.push(evicted);
        }
      }
      if (world.players.length >= MAX_PLAYERS) {
        socket.emit('join:rejected', { message: 'Kapasitas penuh! Dunia ini sudah memiliki 10 pemain online.' });
        return;
      }
      player = makePlayer(sessionId, cleanName(payload?.name), world.players.length);
      if (payload?.legacyPlayer && typeof payload.legacyPlayer === 'object') {
        sanitizePlayerUpdate(player, payload.legacyPlayer);
        player.hp = int(payload.legacyPlayer.hp, 100, 100);
      }
      world.players.push(player);
    }

    player.name = cleanName(payload?.name || player.name);
    player.online = true;
    socketPlayer.set(socket.id, player.id);
    playerSocket.set(player.id, socket.id);
    socket.emit('joined', { playerId: player.id, state: snapshot() });
    broadcast();
    persist(true);
  });

  socket.on('player:update', update => {
    const player = getPlayerForSocket(socket);
    if (!player) return;
    sanitizePlayerUpdate(player, update);
    persist(true);
    broadcast();
  });

  socket.on('zombie:shoot', zombieId => {
    const player = getPlayerForSocket(socket);
    if (!player || world.weather !== 'zombie') return;
    if (!player.weapons.pistol || player.weapons.bullets <= 0) return;
    const index = world.zombies.findIndex(z => z.id === String(zombieId));
    if (index < 0) return;
    player.weapons.bullets -= 1;
    const zombie = world.zombies[index];
    zombie.hp = Math.max(0, int(zombie.hp, 10, 10) - 1);
    if (zombie.hp <= 0) {
      world.zombies.splice(index, 1);
      io.emit('game:message', `${player.name} mengalahkan satu zombie setelah 10 tembakan!`);
    } else {
      io.emit('game:message', `${player.name} mengenai zombie! Sisa HP zombie: ${zombie.hp}/10.`);
    }
    persist(true);
    broadcast();
  });

  socket.on('disconnect', () => {
    const playerId = socketPlayer.get(socket.id);
    socketPlayer.delete(socket.id);
    if (!playerId) return;
    if (playerSocket.get(playerId) === socket.id) playerSocket.delete(playerId);
    const player = world.players.find(p => p.id === playerId);
    if (player) player.online = false;
    persist(true);
    broadcast();
  });
});

setInterval(serverTick, 1000);

server.listen(PORT, '0.0.0.0', () => {
  console.log('\n🌱 Grow a Garden multiplayer server berjalan!');
  console.log(`   Komputer ini : http://localhost:${PORT}`);
  const addresses = Object.values(os.networkInterfaces()).flat().filter(x => x && x.family === 'IPv4' && !x.internal);
  for (const address of addresses) console.log(`   Perangkat lain: http://${address.address}:${PORT}`);
  console.log(`   Maksimal pemain: ${MAX_PLAYERS}`);
  console.log('   Tutup server dengan Ctrl + C.\n');
});

process.on('SIGINT', () => {
  console.log('\nMenyimpan dunia sebelum server ditutup...');
  for (const p of world.players) p.online = false;
  persist(true);
  process.exit(0);
});
process.on('SIGTERM', () => {
  for (const p of world.players) p.online = false;
  persist(true);
  process.exit(0);
});
