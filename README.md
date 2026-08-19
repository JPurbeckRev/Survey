# Senior Year Survey

A start-of-year survey for a one-on-one ESL student — built so that **taking the
survey is itself a lesson**. It reads at seminar/interview level, glosses its own
vocabulary, and makes the student produce spoken English six times before the end.

Designed for a specific case: a Mandarin-L1 senior, fourth year with the same
tutor, strong writing and spelling, under-practiced and self-conscious speech.
The content is in one editable file, so it retargets easily.

---

## Running it

**Locally (recommended — the microphone always works here):**

```
open index.html            # macOS
xdg-open index.html        # Linux
```

No server, no build, no dependencies. Or serve it:

```
python3 -m http.server 8000     # then http://localhost:8000
```

**As one portable file** — for email, a USB stick, or hosting:

```
python3 build.py                # → survey-standalone.html
python3 build.py --artifact     # → survey-artifact.html (no <html>/<head>/<body>,
                                #    for hosts that supply their own skeleton)
```

`survey-standalone.html` inlines the CSS and JS and behaves identically. Both
outputs are generated and gitignored.

There are no webfonts and no network requests of any kind: the interface is
set in the reader's system UI face, and the only serif is Georgia, used solely
for the read-aloud passage in Section 4 because that text exists to be read
aloud. The palette is near-monochrome by design — color is functional (red
means recording, amber means something needs attention), never decorative.

> **Microphone note.** `getUserMedia` needs `https://`, `localhost`, or a
> `file://` page. Some embedded viewers block it. If recording fails, the app
> says so and offers a "answered in person" override in the tutor panel, so a
> session is never blocked by a permissions problem.

---

## Hosting it

The survey is static — no build, no server, no database — so any static host
serves it as-is from the repository root.

**Serve it over HTTPS.** The recorder uses `getUserMedia`, which browsers only
allow in a secure context: `https://`, `localhost`, or a local `file://` page.
On a plain `http://` host every speaking task fails.

### Render

`render.yaml` in the repo root declares a static site. Either point Render at
the blueprint, or create the service by hand with these settings:

| Setting | Value |
|---|---|
| Type | Static Site |
| Repository | `JPurbeckRev/Survey` |
| Branch | `claude/esl-survey-tool-senior-s868v1` |
| Build command | *(leave empty)* |
| Publish directory | `.` |

Render issues the TLS certificate automatically, so the microphone works on
the deployed URL.

### Anywhere else

The same four answers apply to GitHub Pages, Netlify, Cloudflare Pages or an
S3 bucket: no build, publish the root, serve over HTTPS.

---

## Using it in a session

The survey is written to be taken **with the tutor in the room**. Roughly 40–50
minutes at conversational pace, less if you skip the discussion.

- **Tutor panel** — the `Tutor` button (or press <kbd>T</kbd>) reveals, per
  section: what the section is actually measuring, what to listen for in the
  recordings, live probe questions, and a notes field. Turn it *off* when the
  student is reading the screen.
- **Sections menu** (`☰`) — jump anywhere; ticks show what's complete.
- **Vocabulary** (`A–Z`) — every glossed word the student has tapped, collected
  as a study list, exportable.
- Work is saved to the browser continuously. A refresh or a closed laptop loses
  nothing. Recordings live in IndexedDB, not just memory.

### The six recordings

They're the point. In order:

| # | Item | What it's for |
|---|------|---------------|
| 1 | Cold one-minute monologue | Unrehearsed baseline. Keep this file. |
| 2 | The hardest thing about speaking | Same student, *with* 60 seconds of planning — compare to #1 to price his planning time |
| 3 | Read-aloud passage | Intelligibility. The passage is seeded for L1-Mandarin features (see below) |
| 4 | "What are you most proud of?" | Self-promotion under interview register |
| 5 | Explain your own expertise, 90s | The payoff item — expertise usually unlocks fluency that anxiety blocks |
| 6 | "In June I can…" | Aspiration, in his voice, dated |

Recordings 1, 5 and 6 are worth re-running in June against the originals.

### The read-aloud passage

> Last month I asked my friends whether they thought the tests were worth it.
> Three of them said yes; the rest just laughed. I told them I'd finished six
> practice sets and still felt completely unprepared.
> "Well," said Lin, "what exactly are you afraid of?"
> I didn't have a good answer. I still don't.

Loaded deliberately: final clusters (`asked` /skt/, `laughed`, `finished`,
`months`), `-sts` plus linking in *tests were*, the four th-words, `Lin` for
/l/–/n/ in one syllable, a wh-question contour, and a last line that only means
what it means if contrastive stress lands on `still` or `don't`.

---

## Exports

From the results page:

- **`.zip`** — everything: summary, raw answers, vocabulary list, and every
  audio file, named `student_item_date.ext`
- **`summary.md`** — question-by-question, with your tutor notes folded in
- **`answers.json`** — machine-readable, for comparing against a June re-take
- **`vocabulary.md`** — the words he looked up, as a study list
- **Print / PDF** — prints with the tutor panel visible, recorders hidden

Nothing is uploaded anywhere. There is no server and no analytics.

---

## Editing the content

Everything the student reads is in **`assets/content.js`**. The engine
(`assets/app.js`) knows only about item *shapes*, never wording.

Inline markup available in any prompt, help text or block:

```
[[hedge]]                  glossed word, definition pulled from GLOSSARY
[[small talk|Small talk]]  glossed, but display different text
**bold**   *italic*
```

Item types: `prose`, `passage`, `text`, `lines`, `single`, `multi`, `grid`,
`rank`, `sliders`, `speak`.

```js
{ type: "single", id: "p_repair",
  prompt: "You've missed what someone said. Twice…",
  help: "Conversation [[repair]] is a skill with fixed phrases.",
  options: [
    { v: "pardon", label: "“Sorry — what?”", note: "Third time, this gets a straight repeat." },
    …
  ] }
```

- Every item needs a **unique, stable `id`** — it keys saved answers, audio
  files and exports. Renaming an id orphans previously saved data.
- `optional: true` keeps a conditional follow-up out of the progress count.
- `required: true` on a `speak` item blocks *Next* until it's recorded or
  overridden.
- Sections carry a `tutor` block (`measuring`, `listenFor[]`, `probes[]`).

Adding a word to `GLOSSARY` makes it glossable everywhere immediately.

After editing, re-run `python3 build.py` if you distribute the standalone file.

---

## Retargeting to another student

1. Rewrite `GLOSSARY` — the definitions carry an optional `zh` field; swap or
   drop it for a different L1.
2. Section 4 (`sound`) is the only L1-specific section. Its checklist and
   passage assume Mandarin. Replace both for a different first language.
3. Section 6 (`future`) assumes an undecided senior. Cut the branching if the
   student has decided.
4. Everything else is L1-neutral.

---

## Files

```
index.html              shell — loads content.js then app.js
assets/content.js       ← all survey wording, glossary, tutor notes
assets/app.js           engine: rendering, storage, recorder, exports, zip
assets/styles.css       one stylesheet, light + dark, print rules
build.py                inlines the above → survey-standalone.html
render.yaml             static-site blueprint for Render
```

No build step is required for normal use; `build.py` only produces the
single-file copy.
