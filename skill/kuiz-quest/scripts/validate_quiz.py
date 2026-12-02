#!/usr/bin/env python3
"""Semak dan kemas kini fail kuiz Kuiz Quest.

Guna:
  python validate_quiz.py kuiz.json                 # semak sahaja
  python validate_quiz.py kuiz.json --new-map       # seed baharu (+ tema rawak jika theme = "auto")
  python validate_quiz.py kuiz.json --new-map --theme kilang
  python validate_quiz.py kuiz.json --balance       # agihkan semula kedudukan jawapan betul
"""
import argparse, json, random, sys
from collections import Counter

THEMES = ["hutan", "pantai", "kampung", "makmal", "kilang", "angkasa", "gurun", "salji"]
BLOOM = {"remember", "understand", "apply", "analyze", "evaluate", "create"}


def balance_answers(questions, rng):
    """Kocok pilihan MCQ supaya jawapan betul tersebar rata antara A-D."""
    mcq = [q for q in questions if q.get("type", "mcq") == "mcq" and len(q["options"]) == 4]
    targets = [i % 4 for i in range(len(mcq))]
    rng.shuffle(targets)
    for q, t in zip(mcq, targets):
        opts = q["options"]
        right = opts[q["answer"]]
        others = [o for i, o in enumerate(opts) if i != q["answer"]]
        rng.shuffle(others)
        others.insert(t, right)
        q["options"], q["answer"] = others, t


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("path")
    ap.add_argument("--new-map", action="store_true")
    ap.add_argument("--theme")
    ap.add_argument("--balance", action="store_true")
    a = ap.parse_args()

    with open(a.path, encoding="utf-8") as f:
        quiz = json.load(f)

    errors, warns = [], []
    rng = random.SystemRandom()
    qs = quiz.get("questions") or []
    if not quiz.get("title"):
        errors.append('Tiada "title"')
    if not 1 <= len(qs) <= 40:
        errors.append(f"Bilangan soalan mesti 1 hingga 40 (sekarang {len(qs)})")

    seen = set()
    for i, q in enumerate(qs, 1):
        n = f"S{i}"
        q.setdefault("id", f"q{i}")
        if q["id"] in seen:
            q["id"] = f"q{i}"
        seen.add(q["id"])
        q.setdefault("type", "tf" if len(q.get("options", [])) == 2 else "mcq")
        q.setdefault("points", 100)
        opts = q.get("options") or []
        if not q.get("question"):
            errors.append(f"{n}: tiada teks soalan")
        if not 2 <= len(opts) <= 4:
            errors.append(f"{n}: perlu 2 hingga 4 pilihan")
        if len(set(o.strip().lower() for o in opts)) != len(opts):
            errors.append(f"{n}: ada pilihan berulang")
        if not isinstance(q.get("answer"), int) or not 0 <= q["answer"] < len(opts):
            errors.append(f'{n}: "answer" mesti indeks pilihan bermula 0')
        if len(q.get("question", "")) > 220:
            warns.append(f"{n}: soalan panjang ({len(q['question'])} aksara), susah dibaca di telefon")
        for o in opts:
            if len(o) > 90:
                warns.append(f"{n}: pilihan terlalu panjang ({len(o)} aksara)")
            if o.strip().lower() in {"semua di atas", "all of the above", "tiada di atas", "none of the above"}:
                warns.append(f'{n}: elakkan pilihan "{o}"')
        if q.get("type") == "mcq" and len(opts) == 4 and isinstance(q.get("answer"), int):
            lens = [len(o) for o in opts]
            if lens[q["answer"]] == max(lens) and lens[q["answer"]] > 1.6 * sorted(lens)[-2]:
                warns.append(f"{n}: jawapan betul jauh lebih panjang dari pengganggu (petunjuk tak sengaja)")
        if not q.get("explanation"):
            warns.append(f"{n}: tiada penerangan")
        if q.get("bloom") and q["bloom"] not in BLOOM:
            warns.append(f"{n}: tahap bloom tidak dikenali ({q['bloom']})")

    if errors:
        print("RALAT:\n  " + "\n  ".join(errors))
        sys.exit(1)

    if a.balance:
        balance_answers(qs, rng)

    if a.theme:
        if a.theme not in THEMES:
            print(f"Tema tidak sah. Pilih: {', '.join(THEMES)}"); sys.exit(1)
        quiz["theme"] = a.theme
    if quiz.get("theme") not in THEMES:
        quiz["theme"] = rng.choice(THEMES)
    if a.new_map or not isinstance(quiz.get("seed"), int):
        quiz["seed"] = rng.randrange(1, 10**9)
    quiz.setdefault("durationSec", max(300, min(1800, len(qs) * 50)))

    with open(a.path, "w", encoding="utf-8") as f:
        json.dump(quiz, f, ensure_ascii=False, indent=2)

    pos = Counter("ABCD"[q["answer"]] for q in qs if q["type"] == "mcq")
    blooms = Counter(q.get("bloom", "-") for q in qs)
    print(f"OK: {quiz['title']}")
    print(f"  {len(qs)} soalan | tema {quiz['theme']} | seed {quiz['seed']} | masa {quiz['durationSec'] // 60} min")
    print(f"  Kedudukan jawapan MCQ: {dict(sorted(pos.items()))}")
    print(f"  Tahap Bloom: {dict(blooms)}")
    if pos and max(pos.values()) > 0.45 * sum(pos.values()) and sum(pos.values()) >= 6:
        print("  AMARAN: jawapan betul tertumpu pada satu huruf. Jalankan semula dengan --balance.")
    for w in warns:
        print("  AMARAN:", w)


if __name__ == "__main__":
    main()
