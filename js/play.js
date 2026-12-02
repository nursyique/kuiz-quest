import { $, esc, AVATARS, genId, mulberry32, hashStr, shuffle, answerHash, fmtTime, colorFor } from './common.js';
import { getBackend, isDemo } from './backend.js';
import { generateMap, prerender, drawStation, drawAvatar, isBlocked, TILE } from './map.js';

const be = await getBackend();
if (isDemo()) $('#demoBanner').classList.remove('hidden');

const params = new URLSearchParams(location.search);
const saved = JSON.parse(localStorage.getItem('qq-me') || '{}');
let avatar = saved.avatar || AVATARS[Math.floor(Math.random() * AVATARS.length)];
$('#pin').value = params.get('pin') || '';
$('#name').value = saved.name || '';
$('#avgrid').innerHTML = AVATARS.map(a => `<button type="button" data-a="${a}" class="${a === avatar ? 'on' : ''}">${a}</button>`).join('');
$('#avgrid').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  avatar = b.dataset.a;
  [...$('#avgrid').children].forEach(x => x.classList.toggle('on', x === b));
};

let pin, pid, me, meta, questions = [], map, mapImg, stationQ = [], correctIdx = {};
let answered = {}, score = 0, correct = 0, done = 0, last = 0;
let x = 0, y = 0, players = {}, pos = {}, drawPos = {};
let started = false, finished = false, modalOpen = false;
const room = p => `rooms/${pin}${p ? '/' + p : ''}`;
const screen = id => ['sJoin', 'sWait', 'sPlay'].forEach(s => $('#' + s).classList.toggle('hidden', s !== id));

// ---------- MASUK ----------
$('#join').onclick = join;
$('#name').onkeydown = e => { if (e.key === 'Enter') join(); };

async function join() {
  const err = m => { $('#joinErr').textContent = m; $('#join').disabled = false; };
  $('#join').disabled = true;
  pin = $('#pin').value.trim();
  const name = $('#name').value.trim().slice(0, 16);
  if (!/^\d{6}$/.test(pin)) return err('PIN mesti 6 digit.');
  if (!name) return err('Sila masukkan nama.');
  try {
    meta = await be.get(room('meta'));
    if (!meta) return err('PIN tidak dijumpai. Semak semula dengan pensyarah.');
    if (meta.status === 'ended') return err('Permainan ini sudah tamat.');
    questions = (await be.get(room('questions'))) || [];
    if (!Array.isArray(questions)) questions = Object.values(questions);
    // Mod demo: setiap tab pemain berbeza; mod sebenar: ingat pemain walaupun tab ditutup
    const idStore = isDemo() ? sessionStorage : localStorage;
    pid = idStore.getItem(`qq-pid-${pin}`) || genId();
    idStore.setItem(`qq-pid-${pin}`, pid);
    localStorage.setItem('qq-me', JSON.stringify({ name, avatar }));
    const prev = await be.get(room(`players/${pid}`));
    if (prev) ({ score = 0, correct = 0, done = 0, last = 0 } = prev);
    answered = (await be.get(room(`answers/${pid}`))) || {};
    me = { name, avatar };
    await be.set(room(`players/${pid}`), { name, avatar, score, correct, done, last, online: true, joinedAt: prev?.joinedAt || be.now() });
    be.onDisconnectSet(room(`players/${pid}/online`), false);
    // Kira jawapan betul secara tempatan (jawapan disimpan sebagai hash)
    for (const q of questions) {
      for (let i = 0; i < q.o.length; i++) if (await answerHash(pin, q.id, i) === q.h) correctIdx[q.id] = i;
    }
  } catch (e) { return err('Tidak dapat sambung: ' + e.message); }

  $('#waitAv').textContent = avatar;
  $('#waitName').textContent = `Hai ${name}!`;
  screen('sWait');
  be.on(room('players'), v => { players = v || {}; $('#waitCount').textContent = Object.keys(players).length; });
  be.on(room('pos'), v => { pos = v || {}; });
  be.on(room('meta'), v => { if (!v) return; meta = v; onMeta(); });
}

function onMeta() {
  if (meta.status === 'playing' && meta.endAt > 0 && !started) startGame();
  if (meta.status === 'ended') finish('ended');
}

// ---------- MAIN ----------
function startGame() {
  started = true;
  map = generateMap(meta.seed, meta.theme, meta.nq);
  mapImg = prerender(map);
  // Setiap pemain dapat susunan soalan berbeza di stesen
  stationQ = shuffle(questions.map((_, i) => i), mulberry32(hashStr(pid) ^ meta.seed));
  const mine = pos[pid];
  if (mine) [x, y] = mine;
  else { x = map.spawn.x + 0.5 + (Math.random() * 2 - 1); y = map.spawn.y + 0.5 + (Math.random() * 2 - 1); }
  screen('sPlay');
  updateHud();
  if (done >= questions.length) finish('alldone');
  requestAnimationFrame(loop);
}

const keys = new Set();
addEventListener('keydown', e => { keys.add(e.key.toLowerCase()); if (e.key.startsWith('Arrow')) e.preventDefault(); });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
let joy = null;
const canvas = $('#view');
canvas.addEventListener('pointerdown', e => {
  joy = { ox: e.clientX, oy: e.clientY, dx: 0, dy: 0, id: e.pointerId };
  canvas.setPointerCapture(e.pointerId);
  Object.assign($('#joy').style, { left: e.clientX + 'px', top: e.clientY + 'px' });
  $('#joy').classList.remove('hidden');
  $('#hint').classList.add('hidden');
});
canvas.addEventListener('pointermove', e => {
  if (!joy || e.pointerId !== joy.id) return;
  let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
  const l = Math.hypot(dx, dy), max = 50;
  if (l > max) { dx *= max / l; dy *= max / l; }
  joy.dx = dx / max; joy.dy = dy / max;
  $('#joy i').style.transform = `translate(${dx}px, ${dy}px)`;
});
const endJoy = () => { joy = null; $('#joy').classList.add('hidden'); $('#joy i').style.transform = ''; };
canvas.addEventListener('pointerup', endJoy);
canvas.addEventListener('pointercancel', endJoy);

const SPEED = 4.6, R = 0.3;
const free = (px, py) => !isBlocked(map, px - R, py - R) && !isBlocked(map, px + R, py - R) && !isBlocked(map, px - R, py + R) && !isBlocked(map, px + R, py + R);
let prevT = 0, lastSent = 0, sentX = -1, sentY = -1;

function loop(t) {
  const dt = Math.min(0.05, (t - prevT) / 1000 || 0); prevT = t;
  const now = be.now();
  const live = now >= meta.startAt && now < meta.endAt && !finished;

  // Kiraan detik
  const cd = Math.ceil((meta.startAt - now) / 1000);
  $('#countdown').classList.toggle('hidden', !(cd > 0 && cd <= 5));
  if (cd > 0) $('#cdNum').textContent = cd;

  if (live && !modalOpen) {
    let vx = 0, vy = 0;
    if (keys.has('arrowleft') || keys.has('a')) vx -= 1;
    if (keys.has('arrowright') || keys.has('d')) vx += 1;
    if (keys.has('arrowup') || keys.has('w')) vy -= 1;
    if (keys.has('arrowdown') || keys.has('s')) vy += 1;
    if (joy) { vx += joy.dx; vy += joy.dy; }
    const l = Math.hypot(vx, vy);
    if (l > 1) { vx /= l; vy /= l; }
    if (l > 0.05) {
      $('#hint').classList.add('hidden');
      const nx = x + vx * SPEED * dt, ny = y + vy * SPEED * dt;
      if (free(nx, y)) x = nx;
      if (free(x, ny)) y = ny;
    }
    checkStations();
  }
  if (started && !finished && now >= meta.endAt) finish('timeup');

  if (t - lastSent > 300 && (Math.abs(x - sentX) > 0.02 || Math.abs(y - sentY) > 0.02)) {
    lastSent = t; sentX = x; sentY = y;
    be.set(room(`pos/${pid}`), [Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
  }
  $('#hudTime').textContent = finished ? '⏱ Tamat' : '⏱ ' + fmtTime(now < meta.startAt ? meta.durationSec * 1000 : meta.endAt - now);
  draw(t);
  requestAnimationFrame(loop);
}

function draw(t) {
  const dpr = devicePixelRatio || 1;
  const cw = innerWidth * dpr, ch = innerHeight * dpr;
  if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
  const g = canvas.getContext('2d');
  const ppt = Math.max(36, Math.min(64, Math.min(innerWidth, innerHeight) / 9)) * dpr;
  const s = ppt / TILE;
  const mw = map.W * TILE * s, mh = map.H * TILE * s;
  let ox = cw / 2 - x * TILE * s, oy = ch / 2 - y * TILE * s;
  ox = mw <= cw ? (cw - mw) / 2 : Math.min(0, Math.max(cw - mw, ox));
  oy = mh <= ch ? (ch - mh) / 2 : Math.min(0, Math.max(ch - mh, oy));
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = map.theme.block; g.fillRect(0, 0, cw, ch);
  g.setTransform(s, 0, 0, s, ox, oy);
  g.drawImage(mapImg, 0, 0);
  map.stations.forEach((st, i) => {
    const q = questions[stationQ[i]];
    const a = q && answered[q.id];
    drawStation(g, st, map.theme.station, a ? (a.ok ? 'right' : 'wrong') : 'open', t);
  });
  for (const [id, p] of Object.entries(players)) {
    if (id === pid || !pos[id]) continue;
    const tg = pos[id], d = drawPos[id] || (drawPos[id] = { x: tg[0], y: tg[1] });
    d.x += (tg[0] - d.x) * 0.2; d.y += (tg[1] - d.y) * 0.2;
    drawAvatar(g, d.x, d.y, p.avatar, colorFor(id), p.name, { size: 0.85, dim: p.online === false });
  }
  drawAvatar(g, x, y, me.avatar, colorFor(pid), me.name, { me: true });
}

function updateHud() {
  $('#hudProg').textContent = `📍 ${done}/${questions.length}`;
  $('#hudScore').textContent = `⭐ ${score}`;
}

// ---------- SOALAN ----------
function checkStations() {
  for (let i = 0; i < map.stations.length; i++) {
    const st = map.stations[i], q = questions[stationQ[i]];
    if (!q || answered[q.id]) continue;
    if (Math.hypot(x - (st.x + 0.5), y - (st.y + 0.5)) < 0.8) { openQuestion(q); return; }
  }
}

function openQuestion(q) {
  modalOpen = true; keys.clear(); endJoy(); $('#hint').classList.add('hidden');
  $('#qMeta').textContent = `Stesen ${done + 1} daripada ${questions.length} · ${q.p} mata`;
  $('#qText').textContent = q.q;
  $('#qOpts').innerHTML = q.o.map((o, i) => `<button class="opt" data-i="${i}">${esc(o)}</button>`).join('');
  $('#qFb').classList.add('hidden'); $('#qNext').classList.add('hidden');
  $('#qModal').classList.remove('hidden');
  let locked = false;
  $('#qOpts').onclick = async e => {
    const b = e.target.closest('.opt'); if (!b || locked) return;
    locked = true;
    if (be.now() >= meta.endAt) return finish('timeup');
    const choice = +b.dataset.i, right = correctIdx[q.id], ok = choice === right;
    [...$('#qOpts').children].forEach((el, i) => { el.classList.toggle('dim', i !== right); el.classList.toggle('correct', i === right); });
    let pts = 0, bonus = 0;
    if (ok) {
      pts = q.p;
      try {
        const r = await be.transaction(room(`firsts/${q.id}`), cur => (cur ? undefined : pid));
        if (r.committed && r.value === pid) bonus = 50;
      } catch { /* bonus tidak kritikal */ }
    }
    const now = be.now();
    answered[q.id] = { c: choice, ok, t: now, p: pts + bonus };
    score += pts + bonus; done++; if (ok) { correct++; last = now; }
    be.set(room(`answers/${pid}/${q.id}`), answered[q.id]);
    be.update(room(`players/${pid}`), { score, correct, done, last, online: true });
    updateHud();
    const fb = $('#qFb');
    fb.className = 'fb ' + (ok ? 'ok' : 'no');
    fb.innerHTML = (ok ? `✅ Betul! +${pts}${bonus ? ` <b>+${bonus} bonus pertama! 🚀</b>` : ''}` : `❌ Kurang tepat. Jawapan: <b>${esc(q.o[right])}</b>`)
      + (q.x ? `<div class="small" style="margin-top:6px;font-weight:500">${esc(q.x)}</div>` : '');
    $('#qNext').classList.remove('hidden');
    $('#qNext').textContent = done >= questions.length ? 'Lihat keputusan 🏁' : 'Teruskan meneroka ▶';
  };
  $('#qNext').onclick = () => {
    $('#qModal').classList.add('hidden'); modalOpen = false;
    if (done >= questions.length) finish('alldone');
  };
}

async function finish(reason) {
  if (reason !== 'ended' && finished) return;
  finished = true; modalOpen = true;
  $('#qModal').classList.add('hidden');
  $('#countdown').classList.add('hidden');
  const titles = { alldone: ['🏁', 'Semua stesen selesai!', 'Tunggu pensyarah tamatkan permainan untuk kedudukan akhir.'],
    timeup: ['⏰', 'Masa tamat!', 'Tunggu keputusan akhir...'],
    ended: ['🎉', 'Permainan tamat', ''] };
  const [ic, ti, msg] = titles[reason];
  $('#doneIcon').textContent = ic; $('#doneTitle').textContent = ti; $('#doneMsg').textContent = msg;
  $('#doneScore').textContent = `${score} mata`;
  $('#doneRank').textContent = `${correct}/${questions.length} betul`;
  $('#doneModal').classList.remove('hidden');
  if (reason === 'ended') {
    if (!started) screen('sPlay');
    const all = Object.entries((await be.get(room('players'))) || {})
      .sort(([, a], [, b]) => (b.score || 0) - (a.score || 0) || (a.last || 9e15) - (b.last || 9e15));
    const rank = all.findIndex(([id]) => id === pid) + 1;
    if (rank) $('#doneRank').textContent = `${correct}/${questions.length} betul · Kedudukan #${rank} daripada ${all.length}` + (rank <= 3 ? ' 🏆' : '');
  }
}

// Cangkuk ujian (aktif hanya dengan ?debug dalam URL)
if (params.has('debug')) {
  window.__qq = {
    state: () => ({ x, y, score, done, correct, started, finished, modalOpen, stations: map?.stations, stationQ, correctIdx, qids: questions.map(q => q.id) }),
    teleport: (nx, ny) => { x = nx; y = ny; },
  };
}
