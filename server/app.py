#!/usr/bin/env python3
"""Survey backend: receives completed surveys, stores them, shows them to the tutor.

Serves three things from one Render web service:

    /                 the survey itself (the static files in the repo root)
    /tutor            password-protected archive of everything submitted
    /api/submit       where a finished survey is posted

DESIGN NOTE - why submitting requires the tutor to be logged in.

The survey page is public: anyone with the URL can open and complete it.
Submission is therefore gated on the tutor's session cookie rather than on
anything the page itself holds, because any token shipped to the browser
would be readable by whoever loaded the page. The student takes the survey
in session, on the tutor's logged-in laptop, so this costs nothing in
practice and means a stranger cannot put rows in the database.

If you later want the student to take it unsupervised at home, this is the
piece to revisit - issue a signed single-use link per take rather than
opening up the endpoint.

Environment:

    DATABASE_URL      Postgres connection string (Render provides this)
    TUTOR_PASSWORD    required; no default, the app refuses to start without it
    SECRET_KEY        session signing key; generated per boot if unset, which
                      logs the tutor out on every restart
"""
import datetime as dt
import hmac
import io
import json
import os
import secrets
import time
import uuid
import zipfile

import psycopg
from flask import (Flask, Response, abort, g, jsonify, redirect,
                   render_template_string, request, send_from_directory, session)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

DATABASE_URL = os.environ.get("DATABASE_URL", "")
TUTOR_PASSWORD = os.environ.get("TUTOR_PASSWORD", "")

MAX_UPLOAD = 64 * 1024 * 1024      # a full take is ~1 MB; this is slack, not a target
MAX_CLIPS = 24

LIVE_STALE_SECONDS = 20 * 60      # a watch code this old reads as "no one is watching"
LIVE_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"   # no 0/O/1/I/L -- read aloud across a room

app = Flask(__name__, static_folder=None)
app.secret_key = os.environ.get("SECRET_KEY") or secrets.token_hex(32)
app.config["MAX_CONTENT_LENGTH"] = MAX_UPLOAD
app.config.update(SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax")

# Production default. Render terminates TLS, so the session cookie should never
# travel over plain HTTP; running this file directly for local development
# turns it off again at the bottom.
app.config["SESSION_COOKIE_SECURE"] = True

# Fail loudly at boot rather than quietly serving a login nobody can pass.
if not TUTOR_PASSWORD:
    raise SystemExit(
        "TUTOR_PASSWORD is not set. Set it in the Render service's environment "
        "before deploying; without it the tutor archive is unreachable.")


# ---------------------------------------------------------------- database

def db():
    if "db" not in g:
        if not DATABASE_URL:
            abort(503, "DATABASE_URL is not set")
        g.db = psycopg.connect(DATABASE_URL)
    return g.db


@app.teardown_appcontext
def close_db(exc):
    conn = g.pop("db", None)
    if conn is not None:
        if exc is None:
            conn.commit()
        else:
            conn.rollback()
        conn.close()


SCHEMA_LOCK = 8675309          # arbitrary, just has to be stable


def init_db(attempts=4):
    """Apply schema.sql. Safe to call on every boot.

    Two things make this less trivial than it looks. Gunicorn starts several
    workers at once, so concurrent CREATE TABLE IF NOT EXISTS can still
    collide -- an advisory lock serializes them. And on a first deploy the
    database may not be accepting connections yet, so this retries before
    giving up and failing the deploy loudly.
    """
    with io.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "schema.sql"),
                 encoding="utf-8") as f:
        sql = f.read()

    for attempt in range(attempts):
        try:
            with psycopg.connect(DATABASE_URL) as conn:
                conn.execute("SELECT pg_advisory_lock(%s)", (SCHEMA_LOCK,))
                try:
                    conn.execute(sql)
                    conn.commit()
                finally:
                    conn.execute("SELECT pg_advisory_unlock(%s)", (SCHEMA_LOCK,))
            return
        except Exception:
            if attempt == attempts - 1:
                raise
            time.sleep(2 ** attempt)


# Gunicorn imports this module and never runs __main__, so the schema has to
# be applied here for a deployed service to work on its first boot.
if DATABASE_URL:
    init_db()


# ---------------------------------------------------------------- auth

def logged_in():
    return bool(session.get("tutor"))


def require_tutor():
    if not logged_in():
        abort(401)


LOGIN_PAGE = """<!doctype html>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Tutor sign in</title>
<style>
 :root{--page:#f4f4f5;--surface:#fff;--ink:#17181a;--soft:#55575c;--rule:#d2d2d6}
 @media (prefers-color-scheme:dark){:root{--page:#131315;--surface:#1b1b1e;--ink:#ececee;--soft:#a6a8ae;--rule:#37373d}}
 body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--page);color:var(--ink);
      font:16px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
 form{background:var(--surface);border:1px solid var(--rule);border-radius:6px;padding:1.5rem;width:min(22rem,92vw)}
 h1{font-size:1.1rem;margin:0 0 .3rem}
 p{color:var(--soft);font-size:.9rem;margin:0 0 1rem}
 input{width:100%;box-sizing:border-box;font:inherit;padding:.5rem .6rem;border:1px solid var(--rule);
       border-radius:4px;background:var(--page);color:var(--ink)}
 button{margin-top:.8rem;width:100%;font:inherit;font-weight:600;padding:.5rem;border:0;border-radius:4px;
        background:var(--ink);color:var(--page);cursor:pointer}
 .err{color:#b0271f;font-size:.88rem;margin-top:.6rem}
</style>
<form method="post">
  <h1>Tutor sign in</h1>
  <p>Signing in also enables the survey&rsquo;s &ldquo;Send to your tutor&rdquo; button on this browser.</p>
  <input type="password" name="password" placeholder="Password" autofocus autocomplete="current-password">
  <button type="submit">Sign in</button>
  {% if error %}<div class="err">{{ error }}</div>{% endif %}
</form>
"""


@app.route("/login", methods=["GET", "POST"])
def login():
    error = None
    if request.method == "POST":
        supplied = request.form.get("password", "")
        if TUTOR_PASSWORD and hmac.compare_digest(supplied, TUTOR_PASSWORD):
            session["tutor"] = True
            session.permanent = True
            return redirect(request.args.get("next") or "/tutor")
        error = "That password didn't match."
    return render_template_string(LOGIN_PAGE, error=error), (401 if error else 200)


@app.route("/logout", methods=["POST", "GET"])
def logout():
    session.clear()
    return redirect("/login")


# ---------------------------------------------------------------- api

@app.get("/api/config")
def api_config():
    """The survey page asks this on load; a 404 here means no backend and the
    page simply doesn't show the send button."""
    return jsonify({"canSubmit": logged_in(), "signedIn": logged_in()})


@app.post("/api/submit")
def api_submit():
    require_tutor()

    raw = request.form.get("payload")
    if not raw:
        abort(400, "missing payload")
    try:
        payload = json.loads(raw)
    except ValueError:
        abort(400, "payload is not valid JSON")

    meta = payload.get("meta") or {}
    student = (meta.get("student") or "").strip() or "unknown"
    tutor = (meta.get("tutor") or "").strip()
    try:
        taken_on = dt.date.fromisoformat((meta.get("date") or "")[:10])
    except ValueError:
        taken_on = dt.date.today()

    take_id = uuid.uuid4().hex
    conn = db()
    conn.execute(
        "INSERT INTO takes (id, student, taken_on, tutor, completion, answers,"
        " summary_md, vocabulary_md) VALUES (%s,%s,%s,%s,%s,%s,%s,%s)",
        (take_id, student, taken_on, tutor, int(payload.get("completion") or 0),
         json.dumps(payload), payload.get("summaryMd") or "",
         payload.get("vocabularyMd") or ""))

    files = list(request.files.items(multi=True))[:MAX_CLIPS]
    stored = 0
    durations = payload.get("clipSeconds") or {}
    for field, fs in files:
        if not field.startswith("clip:"):
            continue
        item_id = field.split(":", 1)[1]
        data = fs.read()
        if not data:
            continue
        conn.execute(
            "INSERT INTO clips (take_id, item_id, filename, mime, seconds, bytes)"
            " VALUES (%s,%s,%s,%s,%s,%s) ON CONFLICT (take_id, item_id) DO NOTHING",
            (take_id, item_id, fs.filename or (item_id + ".webm"),
             fs.mimetype or "audio/webm", durations.get(item_id), data))
        stored += 1

    return jsonify({"ok": True, "id": take_id, "clips": stored})


# ---------------------------------------------------------------- live position
#
# A tutor on a second device watching a survey in progress. Deliberately
# thin: the beacon below carries only a section id and a display label,
# never an answer, a note, or a recording -- those still travel exactly
# once, at submission, as they always have. The watch page renders the
# same coaching text the in-survey tutor panel shows, looked up from the
# section id on the *tutor's* browser using the same content.js the survey
# itself loads, so nothing about the survey's content needs duplicating
# here in Python.
#
# The beacon write is intentionally unauthenticated: it carries no student
# data worth protecting, and requiring the *student's* browser to hold a
# tutor credential would defeat the point of a second, separate device.
# The read is gated on the tutor session, same as /tutor.

@app.post("/api/live/beat")
def live_beat():
    body = request.get_json(silent=True) or {}
    code = (body.get("code") or "").strip().upper()
    if not code or len(code) > 12:
        abort(400, "bad code")
    section_id = (body.get("sectionId") or "")[:64]
    section_short = (body.get("sectionShort") or "")[:120]
    student = (body.get("student") or "")[:120]
    index = int(body.get("index") or 0)
    total = int(body.get("total") or 0)

    db().execute(
        "INSERT INTO live_sessions (code, student, section_id, section_short,"
        " section_index, section_total, updated_at)"
        " VALUES (%s,%s,%s,%s,%s,%s, now())"
        " ON CONFLICT (code) DO UPDATE SET"
        "   student=EXCLUDED.student, section_id=EXCLUDED.section_id,"
        "   section_short=EXCLUDED.section_short, section_index=EXCLUDED.section_index,"
        "   section_total=EXCLUDED.section_total, updated_at=now()",
        (code, student, section_id, section_short, index, total))
    return jsonify({"ok": True})


@app.get("/api/live/<code>")
def live_get(code):
    require_tutor()
    code = code.strip().upper()
    row = db().execute(
        "SELECT student, section_id, section_short, section_index, section_total,"
        " extract(epoch from (now() - updated_at))::int AS age_seconds"
        " FROM live_sessions WHERE code=%s", (code,)).fetchone()
    if not row or row[5] > LIVE_STALE_SECONDS:
        return jsonify({"found": False}), 404
    return jsonify({
        "found": True, "student": row[0], "sectionId": row[1],
        "sectionShort": row[2], "index": row[3], "total": row[4],
        "ageSeconds": row[5],
    })


WATCH_PAGE = """<!doctype html>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Watching the survey</title>
<style>
 :root{--page:#f4f4f5;--surface:#fff;--sunken:#fafafa;--ink:#17181a;--soft:#55575c;--faint:#8b8d93;--rule:#e3e3e6;--mid:#d2d2d6}
 @media (prefers-color-scheme:dark){:root{--page:#131315;--surface:#1b1b1e;--sunken:#161618;--ink:#ececee;--soft:#a6a8ae;--faint:#75777e;--rule:#2a2a2e;--mid:#37373d}}
 *{box-sizing:border-box}
 body{margin:0;background:var(--page);color:var(--ink);font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
 header{background:var(--surface);border-bottom:1px solid var(--rule);padding:.7rem 1.1rem;display:flex;align-items:center;gap:.8rem}
 header b{font-size:.95rem}
 header a{margin-left:auto;color:var(--soft);font-size:.85rem}
 main{max-width:36rem;margin:0 auto;padding:1.5rem 1.1rem 4rem}
 .pair{background:var(--surface);border:1px solid var(--rule);border-radius:6px;padding:1.1rem}
 .pair p{color:var(--soft);font-size:.9rem;margin:.2rem 0 1rem}
 .pair input{width:100%;box-sizing:border-box;font:inherit;font-size:1.3rem;letter-spacing:.15em;
             text-align:center;text-transform:uppercase;padding:.6rem;border:1px solid var(--mid);
             border-radius:4px;background:var(--page);color:var(--ink)}
 .pair button{margin-top:.7rem;width:100%;font:inherit;font-weight:600;padding:.5rem;border:0;
              border-radius:4px;background:var(--ink);color:var(--page);cursor:pointer}
 .status{font-size:.85rem;color:var(--faint);margin-top:.6rem;min-height:1.2em}
 .status.err{color:#b0271f}
 .live{display:none}
 .live.show{display:block}
 .who{font-weight:650;font-size:1.05rem}
 .pos{color:var(--soft);font-size:.88rem;margin:.2rem 0 1.1rem;font-variant-numeric:tabular-nums}
 .age{color:var(--faint)}
 .tutor{border:1px solid var(--mid);border-left:2px solid var(--faint);background:var(--sunken);
        border-radius:0 6px 6px 0;padding:.85rem .95rem;font-size:.91rem}
 .tutor h4{margin:0 0 .5rem;font-size:.7rem;letter-spacing:.1em;text-transform:uppercase;color:var(--faint)}
 .tutor p{margin:.4rem 0}
 .tutor ul{margin:.3rem 0 .7rem;padding-left:1.1rem}
 .tutor li{margin-bottom:.25rem}
 .tutor .probe{font-style:italic}
 .notes{margin-top:1rem}
 .notes textarea{width:100%;box-sizing:border-box;font:inherit;font-size:.9rem;min-height:5rem;
                  padding:.6rem;border:1px solid var(--mid);border-radius:4px;background:var(--surface);color:var(--ink)}
 .notes label{display:block;font-size:.78rem;color:var(--faint);margin-bottom:.3rem}
</style>
<header>
  <b>Watching the survey</b>
  <a href="/tutor">results archive</a>
  <a href="/logout">sign out</a>
</header>
<main>
  <div class="pair" id="pairBox">
    <p>Enter the code showing on the student's screen.</p>
    <input id="codeInput" maxlength="8" placeholder="CODE" autocomplete="off" autocapitalize="characters">
    <button id="watchBtn">Watch</button>
    <div class="status" id="pairStatus"></div>
  </div>

  <div class="live" id="live">
    <div class="who" id="who"></div>
    <div class="pos" id="pos"></div>
    <div class="tutor" id="tutorBox"></div>
    <div class="notes">
      <label>Your notes (this device only — not shared or saved to the archive)</label>
      <textarea id="myNotes" placeholder="Jot anything here as you watch…"></textarea>
    </div>
  </div>
</main>
<script src="/assets/content.js"></script>
<script>
(function () {
  "use strict";
  var params = new URLSearchParams(location.search);
  var pairBox = document.getElementById("pairBox");
  var live = document.getElementById("live");
  var status = document.getElementById("pairStatus");
  var codeInput = document.getElementById("codeInput");
  var timer = null;

  var SECTION_BY_ID = {};
  /* content.js declares SECTIONS with `const` at top level, which does not
     become a window property the way `var` would -- reference it directly. */
  (typeof SECTIONS !== "undefined" ? SECTIONS : []).forEach(function (s) { SECTION_BY_ID[s.id] = s; });

  function stripMarkup(s) {
    return String(s || "")
      .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, function (_m, a, b) { return b != null ? b : a; })
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/\*([^*\\n]+)\*/g, "$1");
  }

  function renderTutor(sec) {
    var box = document.getElementById("tutorBox");
    if (!sec || !sec.tutor) { box.innerHTML = "<p>No coaching notes for this part of the survey.</p>"; return; }
    var t = sec.tutor, html = "<h4>" + sec.short + "</h4>";
    if (t.measuring) html += "<p><strong>Measuring:</strong> " + stripMarkup(t.measuring) + "</p>";
    if (t.listenFor && t.listenFor.length) {
      html += "<p><strong>Listen for:</strong></p><ul>" +
        t.listenFor.map(function (x) { return "<li>" + stripMarkup(x) + "</li>"; }).join("") + "</ul>";
    }
    if (t.probes && t.probes.length) {
      html += '<p><strong>Probe live:</strong></p><ul class="probe">' +
        t.probes.map(function (x) { return "<li>\u201c" + stripMarkup(x) + "\u201d</li>"; }).join("") + "</ul>";
    }
    box.innerHTML = html;
  }

  function fmtAge(sec) {
    if (sec < 15) return "just now";
    if (sec < 90) return sec + "s ago";
    return Math.round(sec / 60) + " min ago";
  }

  function poll(code) {
    fetch("/api/live/" + encodeURIComponent(code), { credentials: "same-origin" })
      .then(function (r) {
        if (r.status === 401) { location.href = "/login?next=" + encodeURIComponent(location.pathname + location.search); return null; }
        if (!r.ok) { status.textContent = "No one is on that code right now."; status.className = "status err"; return null; }
        return r.json();
      })
      .then(function (d) {
        if (!d || !d.found) {
          if (d) { status.textContent = "That session has gone quiet \u2014 check the code, or he may have finished."; status.className = "status err"; }
          return;
        }
        status.textContent = "";
        pairBox.style.display = "none";
        live.className = "live show";
        document.getElementById("who").textContent = d.student || "Student";
        document.getElementById("pos").innerHTML =
          "Section " + d.index + " of " + d.total + " \u2014 " + (d.sectionShort || d.sectionId) +
          "  \u00b7  " + '<span class="age">' + fmtAge(d.ageSeconds) + "</span>";
        renderTutor(SECTION_BY_ID[d.sectionId]);
      })
      .catch(function () { /* a missed poll is invisible; the next one covers it */ });
  }

  function start(code) {
    code = code.trim().toUpperCase();
    if (!code) return;
    try { history.replaceState(null, "", "?code=" + encodeURIComponent(code)); } catch (e) {}
    clearInterval(timer);
    poll(code);
    timer = setInterval(function () { poll(code); }, 4000);

    var notesKey = "esl-watch-notes-" + code;
    var notes = document.getElementById("myNotes");
    try { notes.value = localStorage.getItem(notesKey) || ""; } catch (e) {}
    notes.oninput = function () { try { localStorage.setItem(notesKey, notes.value); } catch (e) {} };
  }

  document.getElementById("watchBtn").addEventListener("click", function () { start(codeInput.value); });
  codeInput.addEventListener("keydown", function (e) { if (e.key === "Enter") start(codeInput.value); });

  var initial = params.get("code");
  if (initial) { codeInput.value = initial; start(initial); }
})();
</script>
"""


@app.get("/watch")
def watch():
    if not logged_in():
        return redirect("/login?next=" + request.full_path.rstrip("?"))
    return WATCH_PAGE


# ---------------------------------------------------------------- tutor views

TUTOR_PAGE = """<!doctype html>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Survey results</title>
<style>
 :root{--page:#f4f4f5;--surface:#fff;--sunken:#fafafa;--ink:#17181a;--soft:#55575c;--faint:#8b8d93;--rule:#e3e3e6;--mid:#d2d2d6}
 @media (prefers-color-scheme:dark){:root{--page:#131315;--surface:#1b1b1e;--sunken:#161618;--ink:#ececee;--soft:#a6a8ae;--faint:#75777e;--rule:#2a2a2e;--mid:#37373d}}
 *{box-sizing:border-box}
 body{margin:0;background:var(--page);color:var(--ink);
      font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
 header{background:var(--surface);border-bottom:1px solid var(--rule);padding:.7rem 1.1rem;
        display:flex;align-items:center;gap:.8rem}
 header b{font-size:.95rem}
 header a{margin-left:auto;color:var(--soft);font-size:.85rem}
 main{max-width:52rem;margin:0 auto;padding:1.6rem 1.1rem 5rem}
 h1{font-size:1.35rem;margin:0 0 1.2rem;letter-spacing:-.015em}
 .take{background:var(--surface);border:1px solid var(--rule);border-radius:6px;
       padding:1rem 1.05rem;margin-bottom:1rem}
 .hd{display:flex;align-items:baseline;gap:.6rem;flex-wrap:wrap}
 .hd .who{font-weight:650}
 .hd .when{color:var(--faint);font-size:.88rem;font-variant-numeric:tabular-nums}
 .hd .dl{margin-left:auto;font-size:.85rem}
 .facts{color:var(--soft);font-size:.88rem;margin:.3rem 0 .7rem;font-variant-numeric:tabular-nums}
 .june{border-left:2px solid var(--mid);padding-left:.7rem;margin:.6rem 0;color:var(--soft);font-size:.93rem}
 .clip{display:flex;align-items:center;gap:.6rem;flex-wrap:wrap;padding:.35rem 0;border-top:1px solid var(--rule)}
 .clip .nm{font-size:.85rem;color:var(--soft);flex:1 1 11rem}
 .clip audio{height:32px;flex:1 1 15rem;min-width:0}
 details{margin-top:.6rem}
 summary{cursor:pointer;font-size:.87rem;color:var(--soft);font-weight:550}
 pre{white-space:pre-wrap;font:.85rem/1.55 ui-monospace,SFMono-Regular,Menlo,monospace;
     background:var(--sunken);border:1px solid var(--rule);border-radius:4px;padding:.7rem;overflow-x:auto}
 .empty{color:var(--faint)}
 a{color:inherit}
</style>
<header>
  <b>Survey results</b>
  <a href="/">open the survey</a>
  <a href="/logout">sign out</a>
</header>
<main>
<h1>{{ takes|length }} take{{ '' if takes|length == 1 else 's' }}</h1>
{% if not takes %}
  <p class="empty">Nothing submitted yet. Finish a survey and press
  &ldquo;Send to your tutor&rdquo; on the results page.</p>
{% endif %}
{% for t in takes %}
  <div class="take">
    <div class="hd">
      <span class="who">{{ t.student }}</span>
      <span class="when">{{ t.taken_on }}</span>
      <span class="dl"><a href="/tutor/take/{{ t.id }}.zip">download .zip</a></span>
    </div>
    <div class="facts">
      {{ t.completion }}% complete &middot; {{ t.clips|length }} recording{{ '' if t.clips|length == 1 else 's' }}
      {%- if t.tutor %} &middot; tutor: {{ t.tutor }}{% endif %}
      &middot; submitted {{ t.submitted_at.strftime('%Y-%m-%d %H:%M') }}
    </div>
    {% if t.june %}<div class="june"><b>June test:</b> {{ t.june }}</div>{% endif %}
    {% for c in t.clips %}
      <div class="clip">
        <span class="nm">{{ c.item_id }}{% if c.seconds %} &middot; {{ '%d:%02d'|format(c.seconds//60, c.seconds%60) }}{% endif %}</span>
        <audio controls preload="none" src="/tutor/take/{{ t.id }}/audio/{{ c.item_id }}"></audio>
      </div>
    {% endfor %}
    {% if t.summary_md %}
      <details><summary>Full summary</summary><pre>{{ t.summary_md }}</pre></details>
    {% endif %}
  </div>
{% endfor %}
</main>
"""


def take_rows():
    conn = db()
    takes = []
    with conn.cursor() as cur:
        cur.execute("SELECT id, student, taken_on, tutor, completion, answers,"
                    " summary_md, vocabulary_md, submitted_at"
                    " FROM takes ORDER BY submitted_at DESC")
        for r in cur.fetchall():
            answers = r[5] if isinstance(r[5], dict) else json.loads(r[5])
            takes.append({
                "id": r[0], "student": r[1], "taken_on": r[2], "tutor": r[3],
                "completion": r[4], "answers": answers, "summary_md": r[6],
                "vocabulary_md": r[7], "submitted_at": r[8],
                "june": ((answers.get("answers") or {}).get("d_success") or "").strip(),
                "clips": [],
            })
    by_id = {t["id"]: t for t in takes}
    if by_id:
        with conn.cursor() as cur:
            cur.execute("SELECT take_id, item_id, filename, seconds FROM clips"
                        " WHERE take_id = ANY(%s) ORDER BY id", (list(by_id),))
            for take_id, item_id, filename, seconds in cur.fetchall():
                by_id[take_id]["clips"].append(
                    {"item_id": item_id, "filename": filename,
                     "seconds": int(seconds) if seconds else None})
    return takes


@app.get("/tutor")
def tutor():
    if not logged_in():
        return redirect("/login?next=/tutor")
    return render_template_string(TUTOR_PAGE, takes=take_rows())


@app.get("/tutor/take/<take_id>/audio/<item_id>")
def tutor_audio(take_id, item_id):
    require_tutor()
    row = db().execute("SELECT bytes, mime FROM clips WHERE take_id=%s AND item_id=%s",
                       (take_id, item_id)).fetchone()
    if not row:
        abort(404)
    return Response(bytes(row[0]), mimetype=row[1] or "audio/webm")


@app.get("/tutor/take/<take_id>.zip")
def tutor_zip(take_id):
    require_tutor()
    conn = db()
    t = conn.execute("SELECT student, taken_on, answers, summary_md, vocabulary_md"
                     " FROM takes WHERE id=%s", (take_id,)).fetchone()
    if not t:
        abort(404)
    student, taken_on, answers, summary_md, vocabulary_md = t
    if not isinstance(answers, dict):
        answers = json.loads(answers)

    slug = "".join(c.lower() if c.isalnum() else "-" for c in student).strip("-") or "student"
    folder = "%s-senior-survey-%s" % (slug, taken_on)

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr(folder + "/summary.md", summary_md or "")
        z.writestr(folder + "/answers.json", json.dumps(answers, indent=2))
        z.writestr(folder + "/vocabulary.md", vocabulary_md or "")
        with conn.cursor() as cur:
            cur.execute("SELECT filename, bytes FROM clips WHERE take_id=%s ORDER BY id",
                        (take_id,))
            for filename, data in cur.fetchall():
                z.writestr(folder + "/audio/" + filename, bytes(data))
    buf.seek(0)
    return Response(buf.read(), mimetype="application/zip", headers={
        "Content-Disposition": 'attachment; filename="%s.zip"' % folder})


# ---------------------------------------------------------------- static survey

@app.get("/")
def index():
    return send_from_directory(ROOT, "index.html")


@app.get("/assets/<path:filename>")
def assets(filename):
    return send_from_directory(os.path.join(ROOT, "assets"), filename)


@app.errorhandler(401)
def unauthorized(_e):
    if request.path.startswith("/api/"):
        return jsonify({"error": "not signed in", "signIn": "/login"}), 401
    return redirect("/login?next=" + request.path)


if __name__ == "__main__":
    if not DATABASE_URL:
        raise SystemExit("set DATABASE_URL")
    # Local development runs over http://127.0.0.1, where a Secure cookie
    # would never be stored. Production goes through gunicorn, which imports
    # this module without running this block, so the secure default stands.
    app.config["SESSION_COOKIE_SECURE"] = False
    init_db()
    app.run(host="127.0.0.1", port=int(os.environ.get("PORT", 5000)), debug=True)
