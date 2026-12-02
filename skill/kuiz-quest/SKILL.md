---
name: kuiz-quest
description: Jana kuiz permainan jelajah peta (Kuiz Quest) sebagai fail JSON dengan soalan baharu, tema peta dan seed rawak setiap kali. Guna bila Kynn minta buat kuiz game, kuiz main peta, Kuiz Quest, atau kuiz live untuk kelas daripada topik atau fail nota/slaid.
---

# Kuiz Quest: penjana fail kuiz

Kuiz Quest ialah game kuiz live gaya ZEP QUIZ milik Kynn. Pelajar gerakkan avatar atas peta, cari stesen soalan, jawab untuk kumpul mata. Game engine sudah dihoskan di:

- Host (pensyarah): https://nursyique.github.io/kuiz-quest/host.html
- Repo: https://github.com/nursyique/kuiz-quest

Tugas skill ini: hasilkan **satu fail `.json`** yang Kynn muat naik di halaman host. Peta dijana daripada `theme` + `seed`, jadi seed baharu = peta baharu.

## Langkah

1. **Kenal pasti sumber soalan.**
   - Topik yang ditaip: guna pengetahuan sendiri, cari web jika topik terkini atau khusus.
   - Fail nota/slaid/PDF dilampirkan: baca fail itu dulu. Soalan MESTI berdasarkan kandungan fail sahaja. Isi `source` (contoh `"Slaid 12"`) untuk setiap soalan.
2. **Semak maklumat yang tiada.** Jika tidak dinyatakan, tanya sekali sahaja dalam satu soalan ringkas (guna AskUserQuestion jika ada). Jika Kynn kata "ikut default", terus guna default:
   - Bilangan soalan: default 12 (had 4 hingga 40)
   - Bahasa: default Bahasa Melayu (ikut DBP), istilah teknikal boleh kekal Inggeris dalam kurungan
   - Kumpulan pelajar: default pelajar ijazah sarjana muda kejuruteraan kimia / sains makanan
   - Masa main: default 50 saat × bilangan soalan, dibundarkan ke minit
   - Tema: default "auto" (dipilih ikut topik, lihat jadual tema)
3. **Tulis soalan** ikut piawaian di bawah.
4. **Simpan** sebagai `kuiz-<slug-topik>-<YYYYMMDD>.json` dalam direktori kerja.
5. **Sahkan** dengan skrip validator dari repo (muat turun jika belum ada dalam direktori kerja):
   ```bash
   [ -f validate_quiz.py ] || curl -fsSL https://raw.githubusercontent.com/nursyique/kuiz-quest/main/skill/kuiz-quest/scripts/validate_quiz.py -o validate_quiz.py \
     || (git clone -q --depth 1 https://github.com/nursyique/kuiz-quest /tmp/kq && cp /tmp/kq/skill/kuiz-quest/scripts/validate_quiz.py .)
   python3 validate_quiz.py kuiz-xxx.json --new-map --balance
   ```
   `--new-map` beri seed baharu (peta berbeza), `--balance` agih jawapan betul rata antara A-D. Baiki semua RALAT. Baiki AMARAN yang munasabah (contoh jawapan betul paling panjang) dan jalankan semula.
6. **Hantar fail** kepada Kynn (SendUserFile) dengan ringkasan 3 baris: bilangan soalan, tema + seed, agihan Bloom. Ingatkan: buka halaman host, tekan "Pilih fail kuiz". Jangan senaraikan semua soalan dalam balasan kecuali diminta.

## Piawaian soalan (pelajar universiti)

- **Agihan Bloom:** kira-kira 30% remember/understand, 50% apply/analyze, 20% evaluate. Isi medan `bloom`.
- **Jenis:** ~80% `mcq` (4 pilihan), ~20% `tf` (pilihan `["Betul", "Salah"]`).
- **Soalan apply/analyze** guna senario sebenar atau pengiraan ringkas yang boleh dibuat dalam 30 saat tanpa kalkulator rumit. Contoh: kilang, produk, data eksperimen kecil.
- **Pengganggu** mesti munasabah dan datang dari salah faham biasa pelajar. Elak "Semua di atas", "Tiada di atas", pilihan lucu, atau pengganggu yang jelas salah.
- **Panjang pilihan seimbang.** Jawapan betul tidak boleh sentiasa paling panjang atau paling spesifik.
- **Ringkas untuk skrin telefon:** soalan ≤ 200 aksara, pilihan ≤ 80 aksara.
- **Penerangan** 1 hingga 2 ayat: kenapa jawapan betul, dan jika relevan kenapa pengganggu utama salah. Ini dipaparkan sebaik pelajar menjawab, jadi ia alat pembelajaran.
- Satu konsep satu soalan. Jangan ulang konsep yang sama dua kali.
- Semak fakta dan nombor sendiri sebelum simpan. Untuk pengiraan, kira semula.

## Jadual tema

| `theme` | Nama | Sesuai untuk |
|---|---|---|
| `kilang` | Kilang Makanan | pemprosesan, pengawetan, keselamatan makanan, operasi unit |
| `makmal` | Makmal Sains | kimia, mikrobiologi, analisis, kaedah eksperimen |
| `hutan` | Hutan Rimba | biologi, alam sekitar, umum |
| `kampung` | Kampung Ceria | budaya, makanan tradisional, pertanian |
| `pantai` | Pulau Tropika | marin, akuakultur, umum |
| `angkasa` | Stesen Angkasa | fizik, teknologi, AI |
| `gurun` | Gurun Misteri | pengeringan, termodinamik, umum |
| `salji` | Kutub Salji | penyejukan, pembekuan, rantaian sejuk |

Jika Kynn guna topik sama berulang kali, tukar tema supaya pelajar tidak bosan. Jika diminta "rawak", tetapkan `"theme": "auto"` dan biar skrip pilih.

## Format fail

```json
{
  "title": "Rantaian Sejuk & Pembekuan",
  "subject": "Food Preservation Technology",
  "language": "ms",
  "theme": "salji",
  "seed": 0,
  "durationSec": 600,
  "questions": [
    {
      "id": "q1",
      "type": "mcq",
      "question": "Teks soalan",
      "options": ["A", "B", "C", "D"],
      "answer": 2,
      "explanation": "Kenapa C betul.",
      "bloom": "apply",
      "source": "Slaid 7",
      "points": 100
    }
  ]
}
```

- `answer` ialah indeks bermula 0.
- `seed` boleh diletak 0, skrip akan isi seed rawak.
- `points` default 100. Naikkan ke 150 atau 200 untuk soalan evaluate jika Kynn mahu.
- Pemain pertama yang jawab betul sesuatu soalan dapat bonus +50 secara automatik.

## Variasi permintaan

- **"Main lagi kuiz semalam dengan peta lain"**: jalankan semula skrip dengan `--new-map` pada fail lama, hantar semula. Atau beritahu Kynn tekan butang 🎲 di halaman host.
- **"Tambah soalan"**: baca fail sedia ada, tambah soalan dengan id baharu, sahkan semula.
- **"Versi Inggeris"**: terjemah soalan, pilihan dan penerangan; kekalkan `answer` dan id; tukar `language` ke `"en"`.
