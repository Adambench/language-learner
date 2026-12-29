#!/usr/bin/env python3
"""Build conjugation tables with libqutrub (GPL) for every verb the app knows.

Verbs come from the Quran lemmas and from public/content/ar/vocab.tsv.
The present-tense middle vowel of a form I verb is taken from the vocabulary
file when it is there, and otherwise from whichever libqutrub dictionary entry
produces the most present-tense forms that really occur in the Quran.
"""
import collections
import json
import os
import re
import sys

import libqutrub.conjugator as conjugator
from libqutrub.triverbtable import TriVerbTable

out = sys.argv[1]
src = out

MARKS = re.compile("[\u064b-\u0652\u0670\u06d6-\u06ed\u0653-\u0655\u0640]")
FATHA, DAMMA, KASRA, SUKUN = "\u064e", "\u064f", "\u0650", "\u0652"
NAMES = {FATHA: "فتحة", DAMMA: "ضمة", KASRA: "كسرة"}
PRONOUNS = ["هو", "هي", "هما", "هما مؤ", "هم", "هن", "أنت", "أنتِ", "أنتما", "أنتم", "أنتن", "أنا", "نحن"]
TENSES = [("past", "الماضي المعلوم"), ("pres", "المضارع المعلوم"), ("subj", "المضارع المنصوب"),
          ("jus", "المضارع المجزوم"), ("imp", "الأمر"), ("pastPass", "الماضي المجهول"),
          ("presPass", "المضارع المجهول")]


def bare(w):
    w = MARKS.sub("", w)
    return w.replace("ٱ", "ا")


def loose(w):
    return re.sub("[أإآءؤئ]", "ء", bare(w))


def middle_vowel(present):
    """The vowel on the second root letter of a form I present tense verb."""
    letters = re.findall("[\u0621-\u064a][\u064b-\u0652]*", present)
    if len(letters) < 3:
        return ""
    if "\u0651" in letters[-1]:  # doubled: يَمُدُّ has the vowel on the first letter
        marks = letters[-2]
    else:
        marks = letters[-2]
    for v in (FATHA, DAMMA, KASRA):
        if v in marks:
            return v
    # hollow and defective verbs carry the vowel in the long letter
    if letters[-2][0] == "و":
        return DAMMA
    if letters[-2][0] == "ي":
        return KASRA
    if letters[-2][0] == "ا":
        return FATHA
    if letters[-1][0] == "ى":
        return FATHA
    return ""


def conjugate(verb, haraka):
    r = conjugator.conjugate(verb, haraka, alltense=True, transitive=True, display_format="DICT")
    if not isinstance(r, dict):
        return None
    table = {}
    for key, name in TENSES:
        d = r.get(name) or {}
        row = [d.get(p, "") for p in PRONOUNS]
        if any(row):
            table[key] = row
    return table if "past" in table and "pres" in table else None


def root_key(r):
    return re.sub("[أإآؤئ]", "ء", r)


dictionary = collections.defaultdict(list)
by_root = collections.defaultdict(list)
for entry in TriVerbTable.values():
    dictionary[loose(entry["verb"])].append(entry)
    by_root[root_key(entry["root"])].append(entry)

# Present-tense forms that occur in the Quran, per lemma, without vowel marks.
attested = collections.defaultdict(set)
quran = os.path.join(out, "quran")
for s in range(1, 115):
    for words in json.load(open(os.path.join(quran, "%d.json" % s), encoding="utf-8")):
        for segs in words:
            for form, pos, feats in segs:
                t = feats.split("|")
                if pos == "V" and "IMPF" in t:
                    lem = next((x[4:] for x in t if x.startswith("LEM:")), "")
                    attested[lem].add(loose(form))

verbs = {}


def add(key, verb, haraka, form, root):
    table = conjugate(verb, haraka)
    if table:
        verbs[key] = {"r": root, "f": form, "t": table}
    return table is not None


vocab_verbs = []
for line in open(os.path.join(src, "vocab.tsv"), encoding="utf-8"):
    if line.startswith("#") or not line.strip():
        continue
    word, meaning, kind, root, present, topic = (line.rstrip("\n").split("|") + [""] * 6)[:6]
    if kind == "verb" and present:
        vocab_verbs.append((word, root, present))

for word, root, present in vocab_verbs:
    augmented = not (len(bare(word)) == 3 and len(root) == 3)
    haraka = NAMES.get(middle_vowel(present), "فتحة")
    add(word, word, haraka, "" if augmented else "1", root)

lemmas = json.load(open(os.path.join(out, "quran_lemmas.json"), encoding="utf-8"))
have = {bare(k) for k in verbs}
skipped = 0
for lemma, _, root, kind, _, form, *_ in lemmas:
    if kind != "verb" or lemma in verbs:
        continue
    if bare(lemma) in have and (form or "1") == "1":
        verbs[lemma] = next(v for k, v in verbs.items() if bare(k) == bare(lemma))
        continue
    verb = lemma
    if verb.endswith(DAMMA) or verb.endswith(SUKUN):
        verb = verb[:-1] + FATHA
    if (form or "1") == "1":
        # Lemmas can be listed in another tense or person, so match on the root too.
        entries = by_root.get(root_key(root)) or dictionary.get(loose(verb), [])
        best, best_score = None, 0
        for entry in entries:
            table = conjugate(entry["verb"], entry["haraka"])
            if not table:
                continue
            forms = {loose(x) for row in table.values() for x in row if x}
            score = len(attested[lemma] & forms) * 10
            score += 5 if bare(entry["verb"]) == bare(lemma) else 0
            score += 1 if loose(lemma) in forms else 0
            if score > best_score:
                best, best_score = table, score
        if best:
            verbs[lemma] = {"r": root, "f": "1", "t": best}
        else:
            skipped += 1
    elif lemma.startswith(("ي", "ت" + DAMMA, "ن")) or not add(lemma, verb, "فتحة", form, root):
        skipped += 1

# ليس has only a past-tense shape, so it is written out here.
laysa = ["لَيْسَ", "لَيْسَتْ", "لَيْسَا", "لَيْسَتَا", "لَيْسُوا", "لَسْنَ", "لَسْتَ", "لَسْتِ", "لَسْتُمَا", "لَسْتُمْ",
         "لَسْتُنَّ", "لَسْتُ", "لَسْنَا"]
for key in ["لَيْسَ"] + [l[0] for l in lemmas if bare(l[0]) == "ليس"]:
    verbs[key] = {"r": "ليس", "f": "1", "t": {"past": laysa}}

with open(os.path.join(out, "verbs.json"), "w", encoding="utf-8") as f:
    json.dump(verbs, f, ensure_ascii=False, separators=(",", ":"))
print("verbs", len(verbs), "skipped", skipped)
