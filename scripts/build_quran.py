#!/usr/bin/env python3
"""Build the Quran word-tag files the app ships with.

Only the Quranic Arabic Corpus tags are bundled (see public/content/ar/NOTICE.txt).
English meanings and translations are not ours to republish, so the app downloads
them on the phone (src/lib/sources.ts). This script only records which words to
take each meaning from.

Usage: build_quran.py MORPHOLOGY_TXT QURAN_JSON_EN OUT_DIR
(the second file is read for surah names only)
"""
import collections
import json
import os
import re
import sys

morph_path, names_path, out = sys.argv[1:4]

morph = collections.OrderedDict()
for line in open(morph_path, encoding="utf-8"):
    loc, form, pos, feats = line.rstrip("\n").split("\t")
    s, a, w, _ = (int(x) for x in loc.split(":"))
    morph.setdefault((s, a), collections.OrderedDict()).setdefault(w, []).append([form, pos, feats])

names = {c["id"]: c for c in json.load(open(names_path, encoding="utf-8"))}


def tags(feats):
    return feats.split("|")


def value(feats, key):
    for t in tags(feats):
        if t.startswith(key + ":"):
            return t[len(key) + 1:]
    return ""


lemma_count = collections.Counter()
lemma_info = {}
clean_refs = collections.defaultdict(list)
any_refs = collections.defaultdict(list)

forms = collections.defaultdict(collections.Counter)
examples = collections.defaultdict(list)


def spellings(form):
    """Plain-letter spellings of a Quran form, both with and without the small (dagger) alif."""
    f = re.sub("[\u06d6-\u06ed\u0653-\u0655\u0640]", "", form).replace("\u0671", "ا")
    f = f.replace("ءَا", "آ").replace("ىٰ", "ى")
    out = set()
    for g in (f.replace("\u0670", "ا"), f.replace("\u0670", "")):
        out.add(re.sub("[\u064b-\u0652]", "", g))
    return out


surahs = collections.defaultdict(list)
for (s, a), ws in morph.items():
    verse_words = []
    for wi, segs in ws.items():
        verse_words.append(segs)
        stems = [x for x in segs if "PREF" not in tags(x[2]) and "SUFF" not in tags(x[2])]
        for form, pos, feats in stems:
            lemma = value(feats, "LEM")
            if not lemma:
                continue
            lemma_count[lemma] += 1
            for sp in spellings(form):
                forms[sp][lemma] += 1
            examples[lemma].append((len(ws), s, a, wi))
            t = tags(feats)
            kind = "verb" if pos == "V" else "particle" if pos == "P" else "noun"
            if "PN" in t:
                kind = "name"
            elif "ADJ" in t:
                kind = "adjective"
            elif "PRON" in t:
                kind = "pronoun"
            info = lemma_info.setdefault(lemma, {"r": value(feats, "ROOT"), "p": kind, "f": ""})
            if value(feats, "VF") and pos == "V":
                info["f"] = value(feats, "VF")
            # Words with nothing attached give the cleanest meaning.
            refs = clean_refs if len(segs) == len(stems) else any_refs
            if len(refs[lemma]) < 7:
                refs[lemma].append([s, a, wi])
    surahs[s].append(verse_words)

os.makedirs(os.path.join(out, "quran"), exist_ok=True)
index = []
for s in sorted(surahs):
    meta = names[s]
    index.append({"n": s, "ar": meta["name"], "en": meta["transliteration"], "verses": len(surahs[s])})
    with open(os.path.join(out, "quran", "%d.json" % s), "w", encoding="utf-8") as f:
        json.dump(surahs[s], f, ensure_ascii=False, separators=(",", ":"))
with open(os.path.join(out, "quran", "index.json"), "w", encoding="utf-8") as f:
    json.dump(index, f, ensure_ascii=False, separators=(",", ":"))

lemmas = []
for lemma, n in lemma_count.most_common():
    info = lemma_info[lemma]
    # The two shortest verses with at least four words make the clearest examples.
    ex = sorted(examples[lemma], key=lambda e: (e[0] < 4, e[0], e[1], e[2]))
    refs = []
    for _, s, a, wi in ex:
        if all(r[0] != s or r[1] != a for r in refs):
            refs.append([s, a, wi])
        if len(refs) == 2:
            break
    lemmas.append([lemma, "", info["r"], info["p"], n, info["f"], refs, clean_refs[lemma] or any_refs[lemma]])
with open(os.path.join(out, "quran_lemmas.json"), "w", encoding="utf-8") as f:
    json.dump(lemmas, f, ensure_ascii=False, separators=(",", ":"))
order = {l[0]: i for i, l in enumerate(lemmas)}
with open(os.path.join(out, "quran_forms.json"), "w", encoding="utf-8") as f:
    json.dump({k: [order[l] for l, _ in c.most_common(3)] for k, c in sorted(forms.items()) if k},
              f, ensure_ascii=False, separators=(",", ":"))
print("surahs", len(index), "lemmas", len(lemmas), "words", sum(len(v) for s in surahs.values() for v in s))
