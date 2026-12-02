// Penjana peta prosedural + lukisan
import { mulberry32, EMOJI_FONT } from './common.js';

export const TILE = 32;

export const THEMES = {
  hutan:   { name: 'Hutan Rimba',     ground: ['#86c770', '#7dbd68'], block: '#4f8f45', style: 'organic', obstacles: ['🌳', '🌲', '🌳', '🪨'], deco: ['🌼', '🍄', '🌿', '🌸'], station: '📦', dark: false },
  pantai:  { name: 'Pulau Tropika',   ground: ['#f3dfa6', '#ecd593'], block: '#45b0dd', style: 'organic', obstacles: ['🌴', '🌴', '🪨', '🪸'], deco: ['🐚', '🦀', '⭐', '🌺'], station: '💎', dark: false },
  kampung: { name: 'Kampung Ceria',   ground: ['#a5d57f', '#9bcc75'], block: '#6f9e4e', style: 'organic', obstacles: ['🏡', '🌴', '🌳', '🛖'], deco: ['🐔', '🌺', '🐐', '🌾'], station: '🎁', dark: false },
  makmal:  { name: 'Makmal Sains',    ground: ['#e9eff4', '#dfe7ee'], block: '#7f95a8', style: 'walls',   obstacles: ['🧪', '🔬', '🗄️', '🧯'], deco: ['⚗️', '🧫', '📋'], station: '🧬', dark: false },
  kilang:  { name: 'Kilang Makanan',  ground: ['#dcd6c8', '#d1cbbb'], block: '#8c8573', style: 'walls',   obstacles: ['🏭', '📦', '🛢️', '🧺'], deco: ['🥫', '🧃', '🍞', '🧀'], station: '⚙️', dark: false },
  angkasa: { name: 'Stesen Angkasa',  ground: ['#1f2547', '#262d55'], block: '#0b0f24', style: 'organic', obstacles: ['🪐', '☄️', '🌑', '🛰️'], deco: ['✨', '⭐', '💫'], station: '🛸', dark: true },
  gurun:   { name: 'Gurun Misteri',   ground: ['#eccb86', '#e3c078'], block: '#c49a52', style: 'organic', obstacles: ['🌵', '🪨', '🌵', '🏜️'], deco: ['🦂', '🐪', '🦴'], station: '🏺', dark: false },
  salji:   { name: 'Kutub Salji',     ground: ['#eef6fb', '#e2eef7'], block: '#a9c9e0', style: 'organic', obstacles: ['🌲', '⛄', '🧊', '🌲'], deco: ['❄️', '🐧', '🦭'], station: '🎁', dark: false },
};
export const THEME_KEYS = Object.keys(THEMES);
export const themeOf = k => THEMES[k] || THEMES.hutan;

export function generateMap(seed, themeKey, nStations) {
  const theme = themeOf(themeKey);
  const rng = mulberry32(seed);
  const W = Math.min(52, Math.max(30, 22 + Math.round(nStations * 1.1)));
  const H = Math.round(W * 0.64);
  const blocked = new Uint8Array(W * H);
  const idx = (x, y) => y * W + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  for (let x = 0; x < W; x++) { blocked[idx(x, 0)] = 1; blocked[idx(x, H - 1)] = 1; }
  for (let y = 0; y < H; y++) { blocked[idx(0, y)] = 1; blocked[idx(W - 1, y)] = 1; }

  if (theme.style === 'walls') {
    const n = Math.round(W * H / 55);
    for (let i = 0; i < n; i++) {
      const horiz = rng() < 0.5, len = 3 + Math.floor(rng() * 7);
      let x = 2 + Math.floor(rng() * (W - 4)), y = 2 + Math.floor(rng() * (H - 4));
      for (let k = 0; k < len; k++) { if (inb(x, y)) blocked[idx(x, y)] = 1; horiz ? x++ : y++; }
    }
    const crates = Math.round(W * H * 0.02);
    for (let i = 0; i < crates; i++) blocked[idx(1 + Math.floor(rng() * (W - 2)), 1 + Math.floor(rng() * (H - 2)))] = 1;
  } else {
    const blobs = Math.round(W * H * 0.022);
    for (let i = 0; i < blobs; i++) {
      let x = 1 + Math.floor(rng() * (W - 2)), y = 1 + Math.floor(rng() * (H - 2));
      const len = 4 + Math.floor(rng() * 10);
      for (let k = 0; k < len; k++) {
        if (inb(x, y)) blocked[idx(x, y)] = 1;
        const d = Math.floor(rng() * 4);
        x += [1, -1, 0, 0][d]; y += [0, 0, 1, -1][d];
      }
    }
  }

  const spawn = { x: Math.floor(W / 2), y: Math.floor(H / 2) };
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) blocked[idx(spawn.x + dx, spawn.y + dy)] = 0;

  // Flood fill: tutup kawasan yang tak boleh dicapai
  const dist = new Int32Array(W * H).fill(-1);
  const q = [idx(spawn.x, spawn.y)]; dist[q[0]] = 0;
  for (let h = 0; h < q.length; h++) {
    const c = q[h], cx = c % W, cy = (c / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (!inb(nx, ny)) continue;
      const ni = idx(nx, ny);
      if (blocked[ni] || dist[ni] >= 0) continue;
      dist[ni] = dist[c] + 1; q.push(ni);
    }
  }
  for (let i = 0; i < W * H; i++) if (!blocked[i] && dist[i] < 0) blocked[i] = 1;

  // Stesen soalan: tersebar, jauh dari spawn
  const cands = q.filter(i => dist[i] >= 4);
  for (let i = cands.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [cands[i], cands[j]] = [cands[j], cands[i]]; }
  let stations = [];
  for (let minD = 6; minD >= 1 && stations.length < nStations; minD--) {
    stations = [];
    for (const c of cands) {
      const x = c % W, y = (c / W) | 0;
      if (stations.every(s => Math.abs(s.x - x) + Math.abs(s.y - y) >= minD)) stations.push({ x, y });
      if (stations.length === nStations) break;
    }
  }
  const occupied = new Set(stations.map(s => idx(s.x, s.y)));

  const ground = new Uint8Array(W * H), obj = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = idx(x, y);
    ground[i] = rng() < 0.18 ? 1 : 0;
    if (blocked[i]) obj.push({ x, y, e: theme.obstacles[Math.floor(rng() * theme.obstacles.length)], solid: true });
    else if (!occupied.has(i) && dist[i] > 2 && rng() < 0.045) obj.push({ x, y, e: theme.deco[Math.floor(rng() * theme.deco.length)], solid: false });
  }
  return { W, H, blocked, ground, obj, stations, spawn, themeKey, theme };
}

export function isBlocked(map, x, y) {
  const tx = Math.floor(x), ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= map.W || ty >= map.H) return true;
  return map.blocked[ty * map.W + tx] === 1;
}

// Lukis peta statik sekali ke kanvas luar skrin
export function prerender(map) {
  const c = document.createElement('canvas');
  c.width = map.W * TILE; c.height = map.H * TILE;
  const g = c.getContext('2d');
  const t = map.theme;
  for (let y = 0; y < map.H; y++) for (let x = 0; x < map.W; x++) {
    const i = y * map.W + x;
    g.fillStyle = map.blocked[i] ? t.block : t.ground[map.ground[i]];
    g.fillRect(x * TILE, y * TILE, TILE, TILE);
  }
  if (t.style === 'walls') {
    g.strokeStyle = 'rgba(0,0,0,0.05)';
    for (let x = 0; x <= map.W; x++) { g.beginPath(); g.moveTo(x * TILE, 0); g.lineTo(x * TILE, map.H * TILE); g.stroke(); }
    for (let y = 0; y <= map.H; y++) { g.beginPath(); g.moveTo(0, y * TILE); g.lineTo(map.W * TILE, y * TILE); g.stroke(); }
  }
  // Tapak permulaan
  g.fillStyle = t.dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.45)';
  g.beginPath(); g.arc((map.spawn.x + 0.5) * TILE, (map.spawn.y + 0.5) * TILE, TILE * 1.6, 0, Math.PI * 2); g.fill();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const o of map.obj) {
    g.font = `${o.solid ? TILE * 0.9 : TILE * 0.55}px ${EMOJI_FONT}`;
    g.globalAlpha = o.solid ? 1 : 0.75;
    g.fillText(o.e, (o.x + 0.5) * TILE, (o.y + 0.55) * TILE);
  }
  g.globalAlpha = 1;
  return c;
}

export function drawStation(g, s, emoji, state, time, scale = 1) {
  const cx = (s.x + 0.5) * TILE, cy = (s.y + 0.5) * TILE;
  if (state === 'open') {
    const p = 0.5 + 0.5 * Math.sin(time / 250 + s.x);
    g.fillStyle = `rgba(255, 214, 0, ${0.25 + p * 0.3})`;
    g.beginPath(); g.arc(cx, cy, TILE * (0.62 + p * 0.12), 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = state === 'wrong' ? 0.55 : 1;
  g.font = `${TILE * 0.8 * scale}px ${EMOJI_FONT}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(state === 'right' ? '✅' : state === 'wrong' ? '❌' : emoji, cx, cy + 2);
  g.globalAlpha = 1;
}

export function drawAvatar(g, x, y, avatar, color, name, opts = {}) {
  const cx = x * TILE, cy = y * TILE, r = TILE * 0.42 * (opts.size || 1);
  g.globalAlpha = opts.dim ? 0.4 : 1;
  g.fillStyle = 'rgba(0,0,0,0.18)';
  g.beginPath(); g.ellipse(cx, cy + r * 0.9, r * 0.8, r * 0.3, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = color;
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  g.lineWidth = opts.me ? 4 : 2; g.strokeStyle = opts.me ? '#ffd400' : '#fff'; g.stroke();
  g.font = `${r * 1.25}px ${EMOJI_FONT}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(avatar, cx, cy + 1);
  if (name) {
    g.font = `bold ${Math.max(10, r * 0.75)}px system-ui, sans-serif`;
    g.lineWidth = 3; g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,0.65)'; g.fillStyle = '#fff';
    g.strokeText(name, cx, cy - r - 9); g.fillText(name, cx, cy - r - 9);
  }
  g.globalAlpha = 1;
}
