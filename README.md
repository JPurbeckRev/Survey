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

Two options, and the survey files are identical in both.

**Static only** — no server, no database. Any static host serves it from the
repository root: Render Static Site, GitHub Pages, Netlify, Cloudflare Pages,
an S3 bucket. Build command empty, publish directory `.`. Results come out as
a `.zip` you export at the end.

**With the backend** — a Render web service plus Postgres, so finished surveys
submit themselves and collect at `/tutor`. See [The backend](#the-backend);
`render.yaml` declares it.

**Either way, serve it over HTTPS.** The recorder uses `getUserMedia`, which
browsers only allow in a secure context — `https://`, `localhost`, or a local
`file://` page. On a plain `http://` host every speaking task fails while the
rest of the page looks fine. Render issues the certificate automatically.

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

## Where the answers go

The survey runs two ways, and it is the same files either way.

**Without a backend** — opened from a file, a static host, or the artifact
link — nothing is submitted anywhere. Answers live in the browser's
`localStorage` and recordings in its `IndexedDB`, on the machine it was taken
on, until someone exports the `.zip` from the results page. No server, nothing
to secure, nothing to back up.

**With the backend** (`server/`) — a "Send to your tutor" button appears on the
results page and files the take into Postgres, where `/tutor` lists every
submission with its recordings playable in the browser.

The page detects which situation it is in by asking for `/api/config` once on
load. No backend means no button and no behavior change, so the standalone
file stays a genuine fallback if the service is down mid-session.

Either way:

- **One browser, one survey at a time.** A second person taking it on the same
  browser continues the first person's answers.
- **Clear it between takers.** "Clear everything and start over" on the results
  page wipes answers and recordings and switches the tutor panel off.

### If the connection drops mid-session

Answering and recording need nothing from the network — they write straight
to `localStorage` and `IndexedDB` in that browser, so a dropped connection
mid-survey costs nothing. Keep going; nothing is lost, and there is nothing
to resume because it was never interrupted at the data layer.

Two narrower cases:

- **The tab gets closed or reloaded while genuinely offline.** There is no
  offline page cache (no service worker), so the browser shows its own
  offline error until connectivity returns. Reload once it does — the survey
  reopens exactly where it left off, because that comes from local storage,
  not the network.
- **"Send to your tutor" is clicked and the request drops.** The button
  re-enables itself and a toast points at the exports next to it — download
  the `.zip` — which also works fully offline, since building it is a
  client-side operation too. Retrying the send once the connection returns
  is safe; it only fails to send, it never half-submits.

### Starting over

The **☰ sections panel** has **Start over** at the bottom, reachable from any
point in the survey — you do not have to reach the end to reset. The results
page carries the same control. Either one wipes the answers and the recordings
from this browser and switches the tutor panel off.

When a backend is running and you are signed in, that panel also links
straight to the archive.

### Taking it yourself first

Worth doing, and it needs one piece of hygiene:

1. Take it end to end, tutor panel on if you want to read the notes.
2. Export the zip, or send it, so you have a sample to look at.
3. Hit **Clear everything and start over**.

Step 3 matters. Without it he opens the survey onto your answers, and the
tutor panel — which discusses his shyness in the third person — is still on
screen. Clearing switches the panel off for exactly this reason; press
<kbd>T</kbd> to bring it back once he has started.

---

## The backend

`server/app.py` is a small Flask app serving three things from one Render
service:

| Path | What it is |
|---|---|
| `/` | the survey |
| `/login` | tutor sign-in |
| `/tutor` | every submitted take, audio playable inline, zip per take |
| `/api/submit` | where a finished survey is posted |

### Who can submit

**Submission requires the tutor to be signed in on that browser.** The survey
page is public — anyone with the URL can open and complete it — so any token
shipped to the page would be readable by whoever loaded it. Gating on the
tutor's session cookie is the only thing that actually holds. Since the
student takes the survey in session on your laptop, this costs nothing and
means a stranger cannot put rows in your database.

If you later want him taking it unsupervised at home, this is the piece to
change: issue a signed single-use link per take rather than opening the
endpoint up.

### Deploying it

A Render **Static Site cannot be converted** into a web service, so create a
new one and delete the old:

1. **New → Blueprint**, point it at this repo. `render.yaml` declares the web
   service and a Postgres database together.
2. Render will prompt for **`TUTOR_PASSWORD`** — it is marked `sync: false`
   precisely so it is never committed. `SECRET_KEY` is generated for you.
3. Delete the old static site once the new service answers.

By hand instead of by blueprint: runtime Python, build
`pip install -r server/requirements.txt`, start
`gunicorn --chdir server app:app --bind 0.0.0.0:$PORT`, plus a Postgres
instance with its connection string in `DATABASE_URL`.

The schema applies itself on boot — `CREATE TABLE IF NOT EXISTS` behind a
Postgres advisory lock, so multiple gunicorn workers starting at once cannot
race, with retries for a database still coming up on first deploy.

**Free-tier caveats.** Free Render web services sleep when idle, so the first
request after a quiet spell is slow — an annoyance mid-session, not a blocker.
Free Postgres instances expire; check Render's current terms, because losing
the database loses the archive. Verify all of this on Render's site — I could
not reach it to confirm.

### Running it locally

```
python3 -m venv .venv && .venv/bin/pip install -r server/requirements.txt
createdb surveys
DATABASE_URL=postgresql:///surveys TUTOR_PASSWORD=whatever .venv/bin/python server/app.py
```

Then http://127.0.0.1:5000 — sign in at `/login` first, or the send button
will not appear.

### Watching from a second device

You take it with him on one laptop; you also want the coaching notes on your
own phone, without him seeing them. Sign in on your device, open `/watch`,
and enter the short code shown on his screen (in the meta block on the first
page, and in the ☰ sections panel at any point after).

What crosses over is deliberately thin: only which section he's on, sent as
a heartbeat every time he moves to a new section (and every 15 seconds while
he stays put, so your view doesn't look stale). **Never his answers, his
recordings, or anything he's typed** — those still travel exactly once, at
submission, exactly as they did before this existed. Your device looks up
the same coaching notes the in-survey tutor panel would show, using its own
copy of `content.js` and the section id from the heartbeat — nothing about
the content needs duplicating server-side.

The code expires after 20 minutes of inactivity, and a fresh one is issued
whenever the survey is reset. Your own notes on `/watch` are local to your
browser only — not saved to the archive, not sent anywhere.

Verified end to end with two separate browser profiles standing in for two
devices: the code pairs correctly, position updates propagate within one
poll cycle, an unauthenticated request to the position endpoint 401s, an
unknown or expired code reads as "no one is on that code," and — checked
directly by intercepting the actual request, not assumed — a beacon carrying
deliberately sensitive typed text never included it.

### Storage

Recordings are `bytea` rows. A full take is roughly a megabyte, which
Postgres handles comfortably, and it means the audio is covered by the same
backups as everything else rather than needing its own story.

---

## Keeping a local archive

`intake.py` files an exported `.zip` into a dated folder and rebuilds an index.
Useful with or without the backend — and the way to get results out of a
free-tier database before it expires.

```
python3 intake.py ~/Downloads/kevin-senior-survey-2026-08-19.zip
```

```
results/
  INDEX.md                  every take: date, completion, recordings
  kevin/
    2026-08-19/             summary.md, answers.json, vocabulary.md, audio/
    2027-06-05/             the June retake, filed alongside it
```

`INDEX.md` calls out any student with more than one take, because that
comparison is the measurement the survey exists to produce. Run `python3
intake.py` with no arguments to rebuild the index without filing anything.
Re-filing the same student and date requires `--force`.

**`results/` is gitignored here, and should stay that way** — this repository
is public, and the archive holds a minor's voice recordings and personal
answers. Keep it in a private repository, or point `RESULTS` in `intake.py` at
a synced folder and skip git entirely.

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

### Chinese glosses

Every glossary entry carries a `zh` translation, shown under the English
definition. Whether an advanced student should see L1 at all is a teaching
judgement, so it is a setting rather than a decision baked into the file:

- **`SHOW_L1_DEFAULT`** at the top of `assets/content.js` sets the starting
  position.
- The **vocabulary panel** (the `A–Z` button) has a **Show Chinese** checkbox
  that overrides it and remembers the choice per browser.

One switch drives everything — the hover tooltip, the panel, the exported
study list and the vocabulary section of `summary.md` — so the survey and its
exports never disagree. Turning it off produces an English-only study list,
which is the better shape for testing yourself by covering the definition.

Retargeting to a different first language means rewriting the `zh` values (or
deleting them; entries with no `zh` simply show nothing).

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
intake.py               files an export into results/ and indexes it
server/app.py           Flask backend: submit endpoint + tutor archive
server/schema.sql       Postgres tables
server/requirements.txt pinned server dependencies
render.yaml             Render blueprint: web service + Postgres
```

No build step is required for normal use; `build.py` only produces the
single-file copy.
