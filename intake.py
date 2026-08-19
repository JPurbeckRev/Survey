#!/usr/bin/env python3
"""File a survey export into the results archive.

    python3 intake.py ~/Downloads/kevin-senior-survey-2026-08-19.zip

Takes the .zip the results page produces, files it as
results/<student>/<date>/, and rebuilds results/INDEX.md so every take is
listed in one place with its date, completion and recording count.

Re-filing the same student and date needs --force, so a second export
never silently overwrites the first.

PRIVACY. These exports contain a student's name, voice recordings, and
answers about their confidence and family. results/ is gitignored here
because this repository is public. If you want the archive under version
control, put it in a SEPARATE PRIVATE repository -- see the README.
"""
import io, json, os, shutil, sys, tempfile, zipfile

ROOT = os.path.dirname(os.path.abspath(__file__))
RESULTS = os.path.join(ROOT, "results")


def slug(text, fallback):
    keep = [c.lower() if c.isalnum() else "-" for c in (text or "").strip()]
    out = "".join(keep).strip("-")
    while "--" in out:
        out = out.replace("--", "-")
    return out or fallback


def find_answers(top):
    for base, _dirs, files in os.walk(top):
        if "answers.json" in files:
            return base
    return None


def take_meta(folder):
    with io.open(os.path.join(folder, "answers.json"), encoding="utf-8") as f:
        data = json.load(f)
    meta = data.get("meta") or {}
    return {
        "student": meta.get("student") or "unknown",
        "tutor": meta.get("tutor") or "",
        "date": meta.get("date") or "undated",
        "completion": data.get("completion", 0),
        "recordings": len(data.get("recordings") or {}),
        "spoken_in_person": len(data.get("spokenInPerson") or []),
        "june": (data.get("answers") or {}).get("d_success", "").strip(),
        "words": len(data.get("glossedWords") or []),
    }


def ingest(zip_path, force=False):
    if not os.path.isfile(zip_path):
        sys.exit("no such file: %s" % zip_path)

    tmp = tempfile.mkdtemp(prefix="intake-")
    try:
        with zipfile.ZipFile(zip_path) as z:
            # refuse absolute or parent-escaping members before extracting
            for name in z.namelist():
                if name.startswith("/") or ".." in name.split("/"):
                    sys.exit("refusing to extract unsafe path: %s" % name)
            z.extractall(tmp)

        src = find_answers(tmp)
        if src is None:
            sys.exit("no answers.json inside %s -- is this a survey export?" % zip_path)

        m = take_meta(src)
        dest = os.path.join(RESULTS, slug(m["student"], "unknown"), slug(m["date"], "undated"))

        if os.path.exists(dest):
            if not force:
                sys.exit("already filed: %s\nre-run with --force to replace it" %
                         os.path.relpath(dest, ROOT))
            shutil.rmtree(dest)

        shutil.copytree(src, dest)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    print("filed  %s" % os.path.relpath(dest, ROOT))
    print("       %s, %s, %d%% complete, %d recordings"
          % (m["student"], m["date"], m["completion"], m["recordings"]))
    return dest


def scan():
    takes = []
    if not os.path.isdir(RESULTS):
        return takes
    for student in sorted(os.listdir(RESULTS)):
        sdir = os.path.join(RESULTS, student)
        if not os.path.isdir(sdir):
            continue
        for date in sorted(os.listdir(sdir)):
            ddir = os.path.join(sdir, date)
            if not os.path.isfile(os.path.join(ddir, "answers.json")):
                continue
            try:
                m = take_meta(ddir)
            except (ValueError, OSError):
                continue
            m["path"] = os.path.relpath(ddir, RESULTS).replace(os.sep, "/")
            takes.append(m)
    return takes


def write_index():
    takes = scan()
    L = ["# Survey results", ""]
    if not takes:
        L += ["Nothing filed yet. Run `python3 intake.py <export.zip>`.", ""]
    else:
        L += ["| Student | Date | Complete | Recordings | Export |",
              "|---|---|---:|---:|---|"]
        for t in takes:
            spoken = (" +%d in person" % t["spoken_in_person"]) if t["spoken_in_person"] else ""
            L.append("| %s | %s | %d%% | %d%s | [summary](%s/summary.md) |"
                     % (t["student"], t["date"], t["completion"],
                        t["recordings"], spoken, t["path"]))
        L.append("")

        # A second take for the same student is the whole point of the archive.
        by_student = {}
        for t in takes:
            by_student.setdefault(t["student"], []).append(t)
        repeats = {k: v for k, v in by_student.items() if len(v) > 1}
        if repeats:
            L += ["## Repeat takes", "",
                  "Play the earlier recordings next to the later ones -- that comparison",
                  "is the measurement.", ""]
            for student, ts in sorted(repeats.items()):
                L.append("- **%s**: %s" % (student, " -> ".join(t["date"] for t in ts)))
            L.append("")

        june = [t for t in takes if t["june"]]
        if june:
            L += ["## What each of them said June would look like", ""]
            for t in june:
                L.append("- **%s** (%s): %s" % (t["student"], t["date"], t["june"]))
            L.append("")

    if not os.path.isdir(RESULTS):
        os.makedirs(RESULTS)
    with io.open(os.path.join(RESULTS, "INDEX.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(L))
    print("index  results/INDEX.md (%d take%s)" % (len(takes), "" if len(takes) == 1 else "s"))


def main():
    args = [a for a in sys.argv[1:] if a != "--force"]
    force = "--force" in sys.argv
    if not args:
        write_index()
        return
    for z in args:
        ingest(z, force=force)
    write_index()


if __name__ == "__main__":
    main()
