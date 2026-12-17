"""Build app/data/words.json from the NGSL Project CSVs (CC BY-SA 4.0).

Output: {"ngsl": [...], "spoken": [...], "bsl": [...]} - lemmas in frequency order.
Run: python tools/build_words.py
"""
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "materials" / "wordlists"
OUT = ROOT / "app" / "data" / "words.json"


def ranked(name, word_col, rank_col):
    rows = []
    with open(SRC / name, encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            w = (r.get(word_col) or "").strip()
            k = (r.get(rank_col) or "").strip()
            if w and k.isdigit():
                rows.append((int(k), w))
    rows.sort()
    seen, out = set(), []
    for _, w in rows:
        if w.lower() not in seen:
            seen.add(w.lower())
            out.append(w)
    return out


data = {
    "source": "NGSL Project (Browne, Culligan, Phillips), newgeneralservicelist.com, CC BY-SA 4.0",
    "ngsl": ranked("NGSL_12_stats.csv", "Lemma", "SFI Rank"),
    "spoken": ranked("NGSL-Spoken_12_stats.csv", "Lemma", "Rank"),
    "bsl": ranked("BSL_120_stats.csv", "Word", "BSL Rank"),
}
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print({k: len(v) for k, v in data.items() if isinstance(v, list)}, OUT.stat().st_size, "bytes")
