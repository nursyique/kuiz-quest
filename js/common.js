// Utiliti kongsi untuk host dan pemain
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// RNG bersenih (seeded) supaya peta sama di semua peranti
export function mulberry32(a) {
  a = a >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashStr(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export async function sha256(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
}

export const answerHash = (pin, qid, idx) => sha256(`${pin}|${qid}|${idx}`);

export function randomPin() { return String(Math.floor(100000 + Math.random() * 900000)); }
export function genId() { return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4); }

export const AVATARS = ['🐱', '🐶', '🦊', '🐼', '🐸', '🐵', '🐯', '🐰', '🐨', '🐷', '🦁', '🐮', '🐧', '🦄', '🐙', '🐢'];
export const COLORS = ['#ef476f', '#f78c1f', '#ffd166', '#06d6a0', '#118ab2', '#7b5cff', '#ff70a6', '#3bceac', '#ee6055', '#4cc9f0', '#9b5de5', '#f15bb5'];
export const colorFor = id => COLORS[hashStr(id) % COLORS.length];

export const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

export function fmtTime(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// Semak format fail kuiz; pulangkan {ok, errors, quiz}
export function validateQuiz(q) {
  const errors = [];
  if (!q || typeof q !== 'object') return { ok: false, errors: ['Fail bukan JSON objek'] };
  if (!q.title) errors.push('Tiada "title"');
  if (!Array.isArray(q.questions) || q.questions.length === 0) errors.push('Tiada "questions"');
  const ids = new Set();
  (q.questions || []).forEach((x, i) => {
    const n = `Soalan ${i + 1}`;
    if (!x.question) errors.push(`${n}: tiada teks soalan`);
    if (!Array.isArray(x.options) || x.options.length < 2 || x.options.length > 4) errors.push(`${n}: perlu 2 hingga 4 pilihan`);
    if (!Number.isInteger(x.answer) || x.answer < 0 || x.answer >= (x.options || []).length) errors.push(`${n}: "answer" mesti indeks pilihan (mula 0)`);
    const id = x.id || `q${i + 1}`;
    if (ids.has(id)) errors.push(`${n}: id berulang "${id}"`);
    ids.add(id);
  });
  if ((q.questions || []).length > 40) errors.push('Maksimum 40 soalan');
  return { ok: errors.length === 0, errors, quiz: q };
}

export function download(name, text, type = 'text/csv') {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
