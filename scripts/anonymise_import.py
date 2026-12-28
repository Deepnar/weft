"""Replace the people in the import data with invented ones.

The college's published timetables name real teachers. The repository only
needs the *shape* of that data, so ``info/import/`` ships with invented names
that keep each person's initials (the grids refer to teachers by initials) and
their title. The original files stay in ``info/private/``, which git ignores.

Usage:
    uv run python -m scripts.anonymise_import [--source info/private/import]

Run it after ``scripts/generate_tcet_import.py``. To import the original data
instead, point ``TCET_IMPORT_DIR`` at the private folder.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import pathlib
import re

TARGET = pathlib.Path("info/import")

_WOMEN = """Aarti Bhavna Charu Deepa Esha Farah Gauri Harsha Ila Jaya Kirti Leela Maya Nandini
Ojaswi Payal Qamar Radha Sarita Tara Uma Varsha Wafa Xena Yamini Zoya""".split()
_MEN = """Ajay Bharat Chetan Dinesh Eknath Firoz Girish Hemant Ishaan Jatin Kunal Lalit Manoj
Naveen Omkar Pranav Qadir Rajeev Sameer Tushar Umesh Vivek Wasim Xavier Yash Zubin""".split()
_LAST = """Apte Anand Bapat Bose Chitre Chopra Dalvi Dutta Edwin Elavia Fadnis Furtado Gokhale
Ghosh Hazare Hora Inamdar Irani Jadhav Jain Kelkar Khanna Lele Lobo Menon Malik Nadkarni Nanda
Oak Oza Parekh Phadke Qureshi Quadros Ranade Roy Sathe Sen Tambe Thomas Upadhye Ullal Vaidya
Varma Wagle Walia Xalxo Xess Yadgiri Yelve Zaveri Zope""".split()

_TITLE = r"(?:Lt\.? )?(?:Cdr|Dr|Prof|Mrs|Mr|Ms)\.? ?"
_WORD = r"[A-Z][A-Za-z.']*"
_TITLED = re.compile(rf"\b({_TITLE})({_WORD}(?: {_WORD})*)")

# Some MBA courses carry the teacher in brackets: "HR Analytics (A Name)".
_NAME = r"[A-Z][a-z]{3,}(?: [A-Z][a-z]*)*"
_BRACKETED = re.compile(rf"\(({_NAME}(?:/{_NAME})*)\)")
_NOT_PEOPLE = {"Cyber Security"}


def _pick(pool: list[str], letter: str, seed: int) -> str:
    options = [w for w in pool if w[0] == letter.upper()] or pool
    return options[seed % len(options)]


class Renamer:
    """Maps each real name to one invented name, the same one every time."""

    def __init__(self):
        self.given: dict[str, str] = {}
        self.taken: set[str] = set()

    def __call__(self, name: str, title: str = "") -> str:
        key = re.sub(r"[^a-z]", "", name.lower())
        if key not in self.given:
            letters = re.findall(r"[A-Z]", name) or ["A"]
            first, *middle, last = letters if len(letters) > 1 else letters * 2
            seed = int(hashlib.sha256(key.encode()).hexdigest(), 16)
            first_names = (_MEN if "Mr." in title or "Lt" in title or "Cdr" in title
                           else _WOMEN if "Ms" in title or "Mrs" in title
                           else _WOMEN + _MEN)
            for step in range(1000):
                parts = [_pick(first_names, first, seed + step),
                         *(f"{m}." for m in middle[:2]),
                         _pick(_LAST, last, seed // 97 + step // 2)]
                if step >= 6:  # the pool for these initials is used up
                    parts.insert(1, f"{chr(65 + step % 26)}.")
                fake = " ".join(parts)
                if fake not in self.taken:
                    break
            self.taken.add(fake)
            self.given[key] = fake
        return self.given[key]


def rename_text(text: str, renamer: Renamer, untitled=(), brackets=False) -> str:
    """Rename every titled name in the text, and the listed untitled ones.

    ``brackets`` also renames what stands in brackets, for the course titles.
    """
    for name in sorted(untitled, key=len, reverse=True):
        text = re.sub(rf"(?<![\w.]){re.escape(name)}(?!\w)",
                      lambda _m, n=name: renamer(n), text)
    if brackets:
        text = _BRACKETED.sub(
            lambda m: m[0] if m[1] in _NOT_PEOPLE
            else "(" + "/".join(map(renamer, m[1].split("/"))) + ")", text)
    return _TITLED.sub(lambda m: m[1] + renamer(m[2].rstrip("."), m[1]), text)


def _strings(value, change):
    if isinstance(value, dict):
        return {k: _strings(v, change) for k, v in value.items()}
    if isinstance(value, list):
        return [_strings(v, change) for v in value]
    return change(value) if isinstance(value, str) else value


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", default="info/private/import")
    source = pathlib.Path(parser.parse_args().source)
    renamer = Renamer()

    # Teachers listed without a title.
    faculty = json.loads((source / "faculty.json").read_text())["faculty"]
    branches = json.loads((source / "synthetic_branches.json").read_text())
    untitled = {r["name"] for r in faculty + branches.get("faculty", []) if r.get("name")
                and not re.match(_TITLE, r["name"])}
    for path in sorted(source.glob("*.json")):
        original = path.read_text()
        courses = path.name in {"subjects.json", "timetables.json", "assignments.json"}
        renamed = _strings(json.loads(original), lambda s: rename_text(
            s, renamer, untitled, brackets=courses))
        # Keep the file's own indentation so only the names show up in a diff.
        indent = len(re.match(r"{\n( +)", original)[1])
        (TARGET / path.name).write_text(
            json.dumps(renamed, ensure_ascii=False, indent=indent))
    print(f"{len(renamer.given)} people renamed")


if __name__ == "__main__":
    main()
