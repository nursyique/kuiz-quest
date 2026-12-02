import { $, esc, validateQuiz, answerHash, randomPin, fmtTime, colorFor, download } from './common.js';
import { getBackend, isDemo } from './backend.js';
import { THEMES, THEME_KEYS, generateMap, prerender, drawStation, drawAvatar } from './map.js';

const be = await getBackend();
if (isDemo()) $('#demoBanner').classList.remove('hidden');

let quiz = null, pin = null, meta = null, map = null, mapImg = null;
let players = {}, pos = {}, drawPos = {};
const subs = [];
const show = id => ['sSetup', 'sLobby', 'sGame', 'sResults'].forEach(s => $('#' + s).classList.toggle('hidden', s !== id));
const room = p => `rooms/${pin}${p ? '/' + p : ''}`;

// ---------- SETUP ----------
THEME_KEYS.forEach(k => $('#theme').insertAdjacentHTML('beforeend', `<option value="${k}">${THEMES[k].name}</option>`));
const newSeed = () => Math.floor(Math.random() * 1e9);

function loadQuiz(obj) {
  const v = validateQuiz(obj);
  if (!v.ok) { $('#loadErr').textContent = 'Fail kuiz ada masalah:\n' + v.errors.join('\n'); return; }
  $('#loadErr').textContent = '';
  quiz = obj;
  quiz.questions.forEach((q, i) => { q.id = q.id || `q${i + 1}`; });
  $('#qTitle').textContent = quiz.title;
  $('#qInfo').textContent = `${quiz.questions.length} soalan${quiz.subject ? ' · ' + quiz.subject : ''}`;
  $('#theme').value = THEMES[quiz.theme] ? quiz.theme : THEME_KEYS[Math.floor(Math.random() * THEME_KEYS.length)];
  $('#seed').value = Number.isInteger(quiz.seed) ? quiz.seed : newSeed();
  $('#dur').value = Math.round((quiz.durationSec || 600) / 60);
  $('#cfg').classList.remove('hidden');
  drawPreview();
}

$('#file').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try { loadQuiz(JSON.parse(await f.text())); } catch (err) { $('#loadErr').textContent = 'Bukan JSON yang sah: ' + err.message; }
  e.target.value = '';
};
$('#sample').onclick = async () => loadQuiz(await (await fetch('quizzes/contoh-pengawetan-makanan.json')).json());
$('#togglePaste').onclick = () => { $('#paste').classList.toggle('hidden'); $('#loadPaste').classList.toggle('hidden'); };
$('#loadPaste').onclick = () => {
  try { loadQuiz(JSON.parse($('#paste').value)); } catch (err) { $('#loadErr').textContent = 'Bukan JSON yang sah: ' + err.message; }
};
$('#theme').onchange = drawPreview;
$('#seed').onchange = drawPreview;
$('#reroll').onclick = () => { $('#seed').value = newSeed(); drawPreview(); };

function fitDraw(canvas, img, extra) {
  const r = canvas.getBoundingClientRect(), dpr = devicePixelRatio || 1;
  canvas.width = r.width * dpr; canvas.height = r.height * dpr;
  const g = canvas.getContext('2d');
  const s = Math.min(canvas.width / img.width, canvas.height / img.height);
  g.setTransform(s, 0, 0, s, (canvas.width - img.width * s) / 2, (canvas.height - img.height * s) / 2);
  g.drawImage(img, 0, 0);
  extra?.(g, s);
}

function drawPreview() {
  const m = generateMap(+$('#seed').value, $('#theme').value, quiz.questions.length);
  const img = prerender(m);
  fitDraw($('#preview'), img, g => m.stations.forEach(s => drawStation(g, s, m.theme.station, 'idle', 0)));
}

$('#create').onclick = async () => {
  $('#create').disabled = true;
  try {
    do { pin = randomPin(); } while (await be.get(`rooms/${pin}/meta`));
    const qs = [];
    for (const q of quiz.questions) {
      qs.push({ id: q.id, type: q.type || 'mcq', q: q.question, o: q.options, h: await answerHash(pin, q.id, q.answer), x: q.explanation || '', p: q.points || 100 });
    }
    meta = { title: quiz.title, theme: $('#theme').value, seed: +$('#seed').value, durationSec: Math.max(1, +$('#dur').value) * 60,
      status: 'lobby', createdAt: be.now(), nq: qs.length, startAt: 0, endAt: 0 };
    await be.set(room(), { meta, questions: qs });
    localStorage.setItem('qq-host', JSON.stringify({ pin, quiz }));
    enterLobby();
  } catch (err) {
    alert('Gagal cipta bilik: ' + err.message);
  } finally { $('#create').disabled = false; }
};

// ---------- LOBBY ----------
function joinLink() { return new URL(`play.html?pin=${pin}${isDemo() ? '&demo' : ''}`, location.href).href; }

function enterLobby() {
  show('sLobby');
  const url = joinLink();
  $('#joinUrl').textContent = url.replace(/^https?:\/\//, '').replace(/\?.*$/, '');
  $('#pinBig').textContent = pin;
  try {
    const qr = qrcode(0, 'M'); qr.addData(url); qr.make();
    $('#qr').innerHTML = qr.createImgTag(6, 8);
  } catch { $('#qr').textContent = ''; }
  listen();
}

function listen() {
  subs.splice(0).forEach(u => u());
  subs.push(be.on(room('players'), v => { players = v || {}; onPlayers(); }));
  subs.push(be.on(room('pos'), v => { pos = v || {}; }));
  subs.push(be.on(room('meta'), v => { if (v) meta = v; }));
}

function onPlayers() {
  const list = Object.entries(players);
  $('#nPlayers').textContent = list.length;
  $('#chips').innerHTML = list.map(([id, p]) => `<span class="chip" style="border:3px solid ${colorFor(id)}">${esc(p.avatar)} ${esc(p.name)}</span>`).join('');
  $('#start').disabled = list.length === 0;
  if (!$('#sGame').classList.contains('hidden')) renderLeaderboard();
}

$('#cancel').onclick = async () => { await be.remove(room()); localStorage.removeItem('qq-host'); subs.splice(0).forEach(u => u()); show('sSetup'); };

$('#start').onclick = async () => {
  const startAt = be.now() + 4000;
  meta = { ...meta, status: 'playing', startAt, endAt: startAt + meta.durationSec * 1000 };
  await be.update(room('meta'), { status: 'playing', startAt: meta.startAt, endAt: meta.endAt });
  enterGame();
};

// ---------- GAME ----------
let raf = 0, ending = false;
function enterGame() {
  show('sGame');
  $('#pinSmall').textContent = pin;
  map = generateMap(meta.seed, meta.theme, meta.nq);
  mapImg = prerender(map);
  renderLeaderboard();
  cancelAnimationFrame(raf);
  const loop = t => { drawHost(t); tick(); raf = requestAnimationFrame(loop); };
  raf = requestAnimationFrame(loop);
}

function tick() {
  const now = be.now();
  const left = now < meta.startAt ? meta.durationSec * 1000 : meta.endAt - now;
  $('#timer').textContent = now < meta.startAt ? `Mula dalam ${Math.ceil((meta.startAt - now) / 1000)}` : fmtTime(left);
  $('#timer').style.color = left < 30000 && now >= meta.startAt ? 'var(--bad)' : '';
  if (meta.status === 'playing' && now >= meta.endAt) endGame();
}

function drawHost(t) {
  const c = $('#hostMap');
  fitDraw(c, mapImg, g => {
    map.stations.forEach(s => drawStation(g, s, map.theme.station, 'idle', t));
    for (const [id, p] of Object.entries(players)) {
      const target = pos[id]; if (!target) continue;
      const d = drawPos[id] || (drawPos[id] = { x: target[0], y: target[1] });
      d.x += (target[0] - d.x) * 0.2; d.y += (target[1] - d.y) * 0.2;
      drawAvatar(g, d.x, d.y, p.avatar, colorFor(id), p.name, { size: 1.15, dim: p.online === false });
    }
  });
}

function ranked() {
  return Object.entries(players).map(([id, p]) => ({ id, ...p }))
    .sort((a, b) => (b.score || 0) - (a.score || 0) || (a.last || 9e15) - (b.last || 9e15));
}

function renderLeaderboard() {
  $('#lb').innerHTML = ranked().map((p, i) => `<li><span class="rk">${i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</span>
    <span>${esc(p.avatar)}</span><span class="grow"><div>${esc(p.name)}</div><div class="bar"><i style="width:${Math.round(100 * (p.done || 0) / meta.nq)}%"></i></div></span>
    <span class="sc">${p.score || 0}</span></li>`).join('');
}

$('#end').onclick = () => { if (confirm('Tamatkan permainan sekarang?')) endGame(); };

async function endGame() {
  if (ending) return; ending = true;
  meta.status = 'ended';
  await be.update(room('meta'), { status: 'ended', endedAt: be.now() });
  cancelAnimationFrame(raf);
  await showResults();
  ending = false;
}

// ---------- RESULTS ----------
let lastAnswers = {};
async function showResults() {
  show('sResults');
  players = (await be.get(room('players'))) || {};
  lastAnswers = (await be.get(room('answers'))) || {};
  const r = ranked();
  const order = [1, 0, 2], heights = [150, 110, 80], colors = ['#f5b301', '#a0a7b8', '#cd7f32'];
  $('#podium').innerHTML = order.map(i => r[i] ? `<div><div class="av">${esc(r[i].avatar)}</div><b>${esc(r[i].name)}</b><div class="muted">${r[i].score || 0} mata</div>
    <div class="stand" style="height:${heights[i]}px;background:${colors[i]}">${i + 1}</div></div>` : '').join('');

  const qs = quiz.questions;
  $('#qstats').innerHTML = `<table><tr><th>#</th><th>Soalan</th><th>Jawapan betul</th><th>Dijawab</th><th>% betul</th></tr>${qs.map((q, i) => {
    let n = 0, ok = 0;
    for (const a of Object.values(lastAnswers)) if (a?.[q.id]) { n++; if (a[q.id].ok) ok++; }
    const pct = n ? Math.round(100 * ok / n) : 0;
    return `<tr><td>${i + 1}</td><td>${esc(q.question)}</td><td>${esc(q.options[q.answer])}</td><td>${n}</td>
      <td style="font-weight:700;color:${n && pct < 50 ? 'var(--bad)' : 'var(--ok)'}">${n ? pct + '%' : '-'}</td></tr>`;
  }).join('')}</table>`;

  $('#allPlayers').innerHTML = `<table><tr><th>Kedudukan</th><th>Nama</th><th>Skor</th><th>Betul</th><th>Dijawab</th></tr>${r.map((p, i) =>
    `<tr><td>${i + 1}</td><td>${esc(p.avatar)} ${esc(p.name)}</td><td>${p.score || 0}</td><td>${p.correct || 0}/${meta.nq}</td><td>${p.done || 0}</td></tr>`).join('')}</table>`;
}

$('#csv').onclick = () => {
  const qs = quiz.questions, r = ranked();
  const cell = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['Kedudukan', 'Nama', 'Skor', 'Betul', 'Dijawab', ...qs.map((_, i) => `S${i + 1}`)];
  const rows = r.map((p, i) => [i + 1, p.name, p.score || 0, p.correct || 0, p.done || 0,
    ...qs.map(q => { const a = lastAnswers[p.id]?.[q.id]; return a ? (a.ok ? 1 : 0) : ''; })]);
  const csv = '﻿' + [head, ...rows].map(row => row.map(cell).join(',')).join('\r\n');
  const safe = quiz.title.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 40) || 'kuiz';
  download(`keputusan-${safe}-${pin}.csv`, csv);
};

$('#again').onclick = () => { subs.splice(0).forEach(u => u()); players = {}; pos = {}; drawPos = {}; show('sSetup'); $('#seed').value = newSeed(); drawPreview(); };
$('#newQuiz').onclick = () => { subs.splice(0).forEach(u => u()); players = {}; pos = {}; drawPos = {}; quiz = null; $('#cfg').classList.add('hidden'); show('sSetup'); };
$('#wipe').onclick = async () => {
  if (!confirm('Padam semua data bilik ini dari pangkalan data? Muat turun CSV dulu jika perlu.')) return;
  await be.remove(room()); localStorage.removeItem('qq-host');
  $('#wipe').disabled = true; $('#wipe').textContent = 'Data dipadam';
};

// ---------- SAMBUNG SEMULA selepas refresh ----------
(async () => {
  const saved = JSON.parse(localStorage.getItem('qq-host') || 'null');
  if (!saved?.pin) return;
  const m = await be.get(`rooms/${saved.pin}/meta`);
  if (!m) { localStorage.removeItem('qq-host'); return; }
  const label = { lobby: 'menunggu pemain', playing: 'sedang dimainkan', ended: 'sudah tamat' }[m.status];
  $('#resume').innerHTML = `Bilik <b>${esc(saved.pin)}</b> (${esc(m.title)}) ${label}. <button class="btn ghost" id="resumeBtn">Sambung</button>`;
  $('#resume').classList.remove('hidden');
  $('#resumeBtn').onclick = async () => {
    quiz = saved.quiz; pin = saved.pin; meta = m;
    $('#resume').classList.add('hidden');
    listen();
    if (m.status === 'lobby') enterLobby();
    else if (m.status === 'playing') enterGame();
    else showResults();
  };
})();

addEventListener('resize', () => { if (quiz && !$('#cfg').classList.contains('hidden') && !$('#sSetup').classList.contains('hidden')) drawPreview(); });
