# Kuiz Quest 🗺️

Game kuiz live gaya ZEP QUIZ untuk kelas. Pelajar imbas QR, pilih avatar, kemudian jelajah peta untuk mencari stesen soalan. Pensyarah nampak semua avatar bergerak dan papan markah secara live di skrin depan.

- **Peta berubah setiap kali:** peta dijana daripada `theme` + `seed`. 8 tema, seed rawak, jadi tiada dua permainan yang sama.
- **Soalan berubah setiap kali:** fail kuiz `.json` dijana oleh skill `kuiz-quest` daripada topik atau nota/slaid.
- **Anti-tiru:** setiap pelajar dapat susunan soalan berbeza di stesen yang sama. Jawapan disimpan sebagai hash, bukan teks biasa.
- **Selepas permainan:** podium, analisis % betul setiap soalan, dan CSV untuk rekod.

## Cara guna (setiap kelas)

1. Minta Claude: *"Buat Kuiz Quest 15 soalan tentang pembekuan"* atau lampirkan slaid. Skill hasilkan `kuiz-xxx.json`.
2. Buka `host.html`, tekan **Pilih fail kuiz**, pilih tema (atau 🎲 untuk peta lain), tekan **Cipta bilik**.
3. Pelajar imbas QR atau buka `play.html` dan masukkan PIN 6 digit.
4. Tekan **Mula permainan**. Pelajar seret jari pada skrin untuk bergerak.
5. Bila masa tamat (atau tekan **Tamat**), muat turun CSV. Tekan **Padam data bilik** selepas itu.

## Setup sekali sahaja

### A. GitHub Pages
1. Repo ini mesti **Public** (GitHub Pages percuma hanya untuk repo awam).
2. Settings → Pages → Source: *Deploy from a branch* → Branch `main`, folder `/ (root)` → Save.
3. Selepas 1 hingga 2 minit, laman tersedia di `https://<username>.github.io/kuiz-quest/`.

### B. Firebase (server live, percuma)
1. Buka https://console.firebase.google.com → **Create project** → nama `kuiz-quest` (Google Analytics boleh dimatikan).
2. Menu kiri: **Build → Realtime Database → Create database**. Lokasi: **Singapore (asia-southeast1)**. Pilih *Start in locked mode*.
3. Tab **Rules**: padam semua, tampal isi fail `database.rules.json`, tekan **Publish**.
4. ⚙️ **Project settings → General → Your apps → ikon Web `</>`**. Daftar app `kuiz-quest` (tak perlu Firebase Hosting). Salin objek `firebaseConfig`.
5. Tampal nilai-nilai itu ke dalam `js/config.js`. Pastikan `databaseURL` ada (contoh `https://kuiz-quest-default-rtdb.asia-southeast1.firebasedatabase.app`).

Selagi `databaseURL` kosong, game berjalan dalam **mod demo**: hanya tab dalam pelayar yang sama boleh bermain. Berguna untuk cuba sendiri.

> `apiKey` Firebase bukan rahsia; ia memang direka untuk berada dalam kod laman web. Keselamatan dikawal oleh Rules.

## Had pelan percuma Firebase (Spark)
- 100 sambungan serentak: cukup untuk satu kelas hingga ~90 pelajar.
- 10 GB muat turun sebulan: satu permainan 40 pelajar × 10 minit guna anggaran 100 hingga 200 MB.
- Padam data bilik selepas setiap kelas supaya pangkalan data kekal kecil.

## Fail
| Fail | Fungsi |
|---|---|
| `host.html`, `js/host.js` | Skrin pensyarah: setup, lobi + QR, peta live, keputusan |
| `play.html`, `js/play.js` | Skrin pelajar (telefon): masuk, jelajah, jawab |
| `js/map.js` | Penjana peta + 8 tema |
| `js/backend.js` | Firebase atau mod demo |
| `js/config.js` | Konfigurasi Firebase anda |
| `quizzes/` | Contoh fail kuiz |
| `skill/kuiz-quest/` | Skill Claude untuk jana fail kuiz |
| `database.rules.json` | Rules Firebase |

## Format fail kuiz
Lihat `skill/kuiz-quest/SKILL.md`. Ringkasnya: `title`, `theme`, `seed`, `durationSec`, dan `questions[]` dengan `question`, `options` (2 hingga 4), `answer` (indeks bermula 0), `explanation`.

## Had yang perlu tahu
- Hash jawapan hanya menghalang pelajar biasa. Pelajar yang mahir kod boleh mengira jawapan daripada data pelayar. Untuk kuiz formatif ini memadai; jangan guna untuk peperiksaan bermarkah besar.
- Wifi kampus yang menyekat `firebasedatabase.app` akan menghalang sambungan. Uji sekali di bilik kuliah sebelum kelas sebenar, atau minta pelajar guna data telefon.
