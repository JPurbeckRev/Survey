/* ============================================================
   Senior Year Survey — app engine
   Vanilla JS, no dependencies, works from file://
   ============================================================ */

(function () {
"use strict";

/* ---------- tiny helpers ---------- */

const $  = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));

function el(tag, attrs, kids) {
  const n = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    if (k === "class") n.className = attrs[k];
    else if (k === "html") n.innerHTML = attrs[k];
    else if (k === "text") n.textContent = attrs[k];
    else if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), attrs[k]);
    else if (attrs[k] !== null && attrs[k] !== undefined && attrs[k] !== false) n.setAttribute(k, attrs[k]);
  }
  (kids || []).forEach(c => { if (c) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
  return n;
}

function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function pad2(n) { return (n < 10 ? "0" : "") + n; }
function mmss(sec) { const t = Math.max(0, Math.round(sec)); return pad2(Math.floor(t / 60)) + ":" + pad2(t % 60); }

/* ---------- inline markup ----------
   [[word]] / [[key|shown]]  → glossed span
   **bold**  *italic*
   blank line → paragraph (block mode only)
------------------------------------- */

const seenWords = new Set();

function inlineFmt(src) {
  let s = esc(src == null ? "" : src);
  s = s.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, function (_m, key, shown) {
    const k = key.trim();
    const entry = GLOSSARY[k.toLowerCase()] || GLOSSARY[k];
    const text = (shown != null ? shown : k);
    if (!entry) return text;
    seenWords.add(k.toLowerCase());
    return '<button type="button" class="gloss" data-gloss="' + esc(k.toLowerCase()) + '">' + text + "</button>";
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[\s(—])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  return s;
}

function blockFmt(src) {
  return String(src || "").split(/\n\n+/).map(p => "<p>" + inlineFmt(p).replace(/\n/g, "<br>") + "</p>").join("");
}

/* ---------- state ---------- */

const LS_KEY = "esl-senior-survey-v1";

const state = {
  step: 0,
  answers: {},
  meta: { student: "", tutor: "", date: new Date().toISOString().slice(0, 10) },
  notes: {},          // tutor notes, per section id
  prep: {},           // pre-speaking notes, per speak item id
  overrides: {},      // speak items marked done without a recording
  tutorOn: false
};

const audio = {};     // itemId -> { blob, url, mime, ext, dur, at }

const ITEM_INDEX = {};
SECTIONS.forEach(sec => (sec.items || []).forEach(it => { if (it.id) ITEM_INDEX[it.id] = { item: it, section: sec }; }));

const STEPS = SECTIONS.concat([{ id: "results", short: "Results", isResults: true }]);

function save() {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify({
      step: state.step, answers: state.answers, meta: state.meta,
      notes: state.notes, prep: state.prep, overrides: state.overrides,
      words: Array.from(seenWords), savedAt: new Date().toISOString()
    }));
    flashSaved();
  } catch (e) { /* storage may be blocked; the session still works in memory */ }
}

function load() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    Object.assign(state.answers, d.answers || {});
    Object.assign(state.meta, d.meta || {});
    Object.assign(state.notes, d.notes || {});
    Object.assign(state.prep, d.prep || {});
    Object.assign(state.overrides, d.overrides || {});
    (d.words || []).forEach(w => seenWords.add(w));
    if (typeof d.step === "number") state.step = Math.min(d.step, STEPS.length - 1);
  } catch (e) { /* ignore corrupt state */ }
}

let flashTimer = null;
function toast(msg, ms) {
  const f = $("#saveFlash");
  if (!f) return;
  f.textContent = msg;
  f.classList.add("show");
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => f.classList.remove("show"), ms || 1100);
}
function flashSaved() { toast("Saved"); }

/* ---------- audio storage (IndexedDB) ---------- */

const DB_NAME = "esl-senior-survey-audio";
let dbPromise = null;

function db() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((res, rej) => {
    if (!window.indexedDB) return rej(new Error("no idb"));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore("clips"); };
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  }).catch(() => null);
  return dbPromise;
}

async function idbPut(id, rec) {
  const d = await db(); if (!d) return;
  await new Promise((res) => {
    const tx = d.transaction("clips", "readwrite");
    tx.objectStore("clips").put(rec, id);
    tx.oncomplete = res; tx.onerror = res; tx.onabort = res;
  });
}

async function idbAll() {
  const d = await db(); if (!d) return {};
  return new Promise((res) => {
    const out = {};
    const tx = d.transaction("clips", "readonly");
    const st = tx.objectStore("clips");
    const cur = st.openCursor();
    cur.onsuccess = e => {
      const c = e.target.result;
      if (c) { out[c.key] = c.value; c.continue(); } else res(out);
    };
    cur.onerror = () => res(out);
  });
}

async function restoreAudio() {
  const all = await idbAll();
  Object.keys(all).forEach(id => {
    const r = all[id];
    if (!r || !r.blob) return;
    audio[id] = { blob: r.blob, url: URL.createObjectURL(r.blob), mime: r.mime, ext: r.ext, dur: r.dur, at: r.at };
  });
}

/* Wipe this browser and hand the survey to the next person.

   Also switches the tutor panel off. It used to survive a reset, so a tutor
   who took the survey themselves, cleared it, and passed the laptop over
   would seat the student in front of notes discussing his own shyness in the
   third person. Pressing T brings it back, so being wrong in this direction
   costs one keystroke. */

function resetAll() {
  if (!confirm("Delete every answer and recording from this browser, and switch the tutor panel off?\n\n" +
               "Export or send first if you haven\u2019t \u2014 this cannot be undone.")) return;
  localStorage.removeItem(LS_KEY);
  try { localStorage.setItem("esl-survey-tutor", "0"); } catch (e) {}
  try { localStorage.removeItem(LIVE_KEY); } catch (e) {}
  db().then(d => { if (d) d.transaction("clips", "readwrite").objectStore("clips").clear(); })
      .then(() => location.reload(), () => location.reload());
}

/* ---------- answer accessors ---------- */

/* Whether to show the Chinese gloss. content.js sets the starting position;
   the vocabulary panel can override it and the choice sticks. Every place a
   translation could appear -- tooltip, panel, study list, summary -- reads
   this one function, so the survey and its exports never disagree. */

const L1_KEY = "esl-survey-l1";

function l1On() {
  try {
    const v = localStorage.getItem(L1_KEY);
    if (v === "0") return false;
    if (v === "1") return true;
  } catch (e) {}
  return typeof SHOW_L1_DEFAULT === "undefined" ? true : !!SHOW_L1_DEFAULT;
}

function setL1(on) {
  try { localStorage.setItem(L1_KEY, on ? "1" : "0"); } catch (e) {}
}

function getA(id, dflt) {
  return state.answers[id] === undefined ? dflt : state.answers[id];
}
function setA(id, v) { state.answers[id] = v; save(); }

/* ============================================================
   ITEM RENDERERS
   ============================================================ */

const renderers = {};

renderers.prose = function (it) {
  return el("div", { class: "item plain", html: blockFmt(it.html) });
};

renderers.passage = function (it) {
  return el("div", { class: "passage", html: blockFmt(it.html) });
};

function head(it, n) {
  const bits = [];
  const q = el("div", { class: "q" });
  if (n) q.appendChild(el("span", { class: "num", text: n + "." }));
  q.insertAdjacentHTML("beforeend", inlineFmt(it.prompt));
  bits.push(q);
  if (it.help) bits.push(el("div", { class: "help", html: inlineFmt(it.help) }));
  return bits;
}

function wrap(it, n, body) {
  const box = el("div", { class: "item", "data-item": it.id || "" });
  head(it, n).forEach(b => box.appendChild(b));
  (Array.isArray(body) ? body : [body]).forEach(b => b && box.appendChild(b));
  return box;
}

renderers.text = function (it, n) {
  const ta = el("textarea", {
    rows: it.rows || 4,
    placeholder: it.placeholder || "",
    "aria-label": String(it.prompt).replace(/\[\[|\]\]/g, "")
  });
  ta.value = getA(it.id, "");
  const counter = el("div", { class: "counter" });
  const upd = () => {
    const w = ta.value.trim() ? ta.value.trim().split(/\s+/).length : 0;
    counter.textContent = w + (w === 1 ? " word" : " words");
  };
  upd();
  ta.addEventListener("input", () => { setA(it.id, ta.value); upd(); updateProgress(); });
  return wrap(it, n, [ta, counter]);
};

renderers.lines = function (it, n) {
  const vals = getA(it.id, []) || [];
  const box = el("div", { class: "lines" });
  for (let i = 0; i < (it.count || 3); i++) {
    const inp = el("textarea", {
      class: "short", rows: 1,
      placeholder: (it.placeholders && it.placeholders[i]) || "",
      "aria-label": "Item " + (i + 1)
    });
    inp.value = vals[i] || "";
    inp.addEventListener("input", () => {
      const cur = (getA(it.id, []) || []).slice();
      cur[i] = inp.value;
      setA(it.id, cur);
      updateProgress();
    });
    box.appendChild(el("div", { class: "line-row" }, [
      el("span", { class: "bullet", text: String(i + 1) }), inp
    ]));
  }
  return wrap(it, n, box);
};

renderers.single = function (it, n) {
  const box = el("div", { class: "choices" });
  (it.options || []).forEach(o => {
    const inp = el("input", { type: "radio", name: it.id, value: o.v });
    if (getA(it.id) === o.v) inp.checked = true;
    inp.addEventListener("change", () => { setA(it.id, o.v); updateProgress(); });
    const body = el("div", { class: "choice-body" }, [
      el("span", { class: "choice-label", html: inlineFmt(o.label) })
    ]);
    if (o.note) body.appendChild(el("span", { class: "choice-note", html: inlineFmt(o.note) }));
    box.appendChild(el("label", { class: "choice" }, [inp, body]));
  });
  return wrap(it, n, box);
};

renderers.multi = function (it, n) {
  const box = el("div", { class: "choices" });
  const note = el("div", { class: "limit-note" });
  const sel = () => getA(it.id, []) || [];
  const updNote = () => {
    const c = sel().length;
    if (it.max) {
      note.textContent = c + " of " + it.max + " chosen";
      note.classList.toggle("over", c > it.max);
    } else {
      note.textContent = c ? c + " chosen" : "";
    }
  };
  (it.options || []).forEach(o => {
    const inp = el("input", { type: "checkbox", value: o.v });
    if (sel().indexOf(o.v) >= 0) inp.checked = true;
    inp.addEventListener("change", () => {
      let cur = sel().slice();
      if (inp.checked) { if (cur.indexOf(o.v) < 0) cur.push(o.v); }
      else cur = cur.filter(x => x !== o.v);
      setA(it.id, cur); updNote(); updateProgress();
    });
    const body = el("div", { class: "choice-body" }, [
      el("span", { class: "choice-label", html: inlineFmt(o.label) })
    ]);
    if (o.note) body.appendChild(el("span", { class: "choice-note", html: inlineFmt(o.note) }));
    box.appendChild(el("label", { class: "choice" }, [inp, body]));
  });
  updNote();
  return wrap(it, n, [box, note]);
};

renderers.grid = function (it, n) {
  const cur = () => getA(it.id, {}) || {};
  const setRow = (rv, sv) => { const c = Object.assign({}, cur()); c[rv] = sv; setA(it.id, c); updateProgress(); };

  /* wide: table */
  const table = el("table", { class: "grid" });
  const thead = el("thead");
  const hr = el("tr", {}, [el("th", { class: "rowlabel" })]);
  it.scale.forEach(s => hr.appendChild(el("th", { html: inlineFmt(s.label) })));
  thead.appendChild(hr); table.appendChild(thead);
  const tbody = el("tbody");
  it.rows.forEach(r => {
    const tr = el("tr", {}, [el("th", { class: "rowlabel", scope: "row", html: inlineFmt(r.label) })]);
    it.scale.forEach(s => {
      const inp = el("input", {
        type: "radio", name: it.id + "__" + r.v, value: s.v,
        "aria-label": String(r.label) + " — " + String(s.label)
      });
      if (cur()[r.v] === s.v) inp.checked = true;
      inp.addEventListener("change", () => { setRow(r.v, s.v); syncGrid(); });
      tr.appendChild(el("td", {}, [inp]));
    });
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);

  /* narrow: stacked cards */
  const cards = el("div", { class: "grid-cards" });
  it.rows.forEach(r => {
    const ch = el("div", { class: "choices" });
    it.scale.forEach(s => {
      const inp = el("input", { type: "radio", name: it.id + "__m__" + r.v, value: s.v });
      if (cur()[r.v] === s.v) inp.checked = true;
      inp.addEventListener("change", () => { setRow(r.v, s.v); syncGrid(); });
      ch.appendChild(el("label", { class: "choice" }, [inp,
        el("div", { class: "choice-body" }, [el("span", { class: "choice-label", html: inlineFmt(s.label) })])]));
    });
    cards.appendChild(el("div", { class: "grid-card" }, [
      el("div", { class: "grid-card-label", html: inlineFmt(r.label) }), ch
    ]));
  });

  function syncGrid() {
    const c = cur();
    it.rows.forEach(r => {
      $$('input[name="' + it.id + "__" + r.v + '"]').forEach(i => { i.checked = (i.value === c[r.v]); });
      $$('input[name="' + it.id + "__m__" + r.v + '"]').forEach(i => { i.checked = (i.value === c[r.v]); });
    });
  }

  return wrap(it, n, [el("div", { class: "grid-wrap" }, [table]), cards]);
};

renderers.rank = function (it, n) {
  const box = el("div", { class: "rank-list" });
  const pick = it.pick || 3;
  const order = () => (getA(it.id, []) || []).slice();

  function draw() {
    const ord = order();
    $$(".rank-item", box).forEach(b => {
      const v = b.getAttribute("data-v");
      const i = ord.indexOf(v);
      const badge = $(".rank-badge", b);
      b.classList.toggle("picked", i >= 0);
      badge.textContent = i >= 0 ? String(i + 1) : "";
      b.setAttribute("aria-pressed", i >= 0 ? "true" : "false");
    });
    hint.textContent = ord.length
      ? ord.length + " of " + pick + " ranked" + (ord.length >= pick ? " — click a ranked item to remove it" : "")
      : "Click your first choice.";
  }

  (it.options || []).forEach(o => {
    const b = el("button", { type: "button", class: "rank-item", "data-v": o.v, "aria-pressed": "false" }, [
      el("span", { class: "rank-badge" }),
      el("span", { class: "rank-body" }, [
        el("span", { class: "rank-title", html: inlineFmt(o.title) }),
        o.note ? el("span", { class: "rank-note", html: inlineFmt(o.note) }) : null
      ])
    ]);
    b.addEventListener("click", () => {
      let ord = order();
      const i = ord.indexOf(o.v);
      if (i >= 0) ord.splice(i, 1);
      else if (ord.length < pick) ord.push(o.v);
      else { ord.shift(); ord.push(o.v); }
      setA(it.id, ord); draw(); updateProgress();
    });
    box.appendChild(b);
  });

  const hint = el("div", { class: "limit-note" });
  draw();
  return wrap(it, n, [box, hint]);
};

renderers.sliders = function (it, n) {
  const total = it.total || 100;
  const cur = () => {
    const v = getA(it.id);
    if (v) return v;
    const even = Math.round(total / it.rows.length);
    const o = {}; it.rows.forEach(r => o[r.v] = even); return o;
  };
  const box = el("div");
  const totalEl = el("div", { class: "slider-total" });
  const vals = cur();

  function upd() {
    let sum = 0; it.rows.forEach(r => sum += Number(vals[r.v] || 0));
    totalEl.textContent = "Total: " + sum + (sum === total ? " ✓" : " — aim for " + total);
    totalEl.style.color = sum === total ? "var(--ok)" : "";
    setA(it.id, Object.assign({}, vals));
  }

  it.rows.forEach(r => {
    const out = el("output", { text: (vals[r.v] || 0) + "%" });
    const rng = el("input", { type: "range", min: "0", max: String(total), step: "5", value: String(vals[r.v] || 0), "aria-label": r.label });
    rng.addEventListener("input", () => {
      vals[r.v] = Number(rng.value);
      out.textContent = rng.value + "%";
      upd(); updateProgress();
    });
    box.appendChild(el("div", { class: "slider-row" }, [
      el("label", { html: inlineFmt(r.label) }), rng, out
    ]));
  });
  upd();
  return wrap(it, n, [box, totalEl]);
};

/* ---------- recorder ---------- */

function pickMime() {
  const opts = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus", ""];
  for (const m of opts) {
    if (!m) return { mime: "", ext: "webm" };
    if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) {
      return { mime: m, ext: m.indexOf("mp4") >= 0 ? "m4a" : (m.indexOf("ogg") >= 0 ? "ogg" : "webm") };
    }
  }
  return { mime: "", ext: "webm" };
}

renderers.speak = function (it, n) {
  const box = el("div", { class: "rec" });
  const btn = el("button", { type: "button", class: "rec-btn" }, [
    el("span", { class: "rec-dot" }), el("span", { class: "rec-label", text: "Record" })
  ]);
  const time = el("div", { class: "rec-time", text: "00:00" });
  const target = el("div", { class: "rec-target", text: "Aim for about " + (it.seconds || 60) + " seconds" });
  const meter = el("div", { class: "meter" }, [el("i")]);
  const meterBar = $("i", meter);
  const playback = el("div", { class: "rec-playback" });
  const status = el("div", { class: "rec-status" });

  let rec = null, stream = null, chunks = [], ticker = null, t0 = 0, actx = null, raf = 0;

  function renderPlayback() {
    playback.innerHTML = "";
    const a = audio[it.id];
    if (!a) return;
    const player = el("audio", { controls: "controls", src: a.url });
    const again = el("button", { type: "button", class: "btn-sm" }, [document.createTextNode("Record again")]);
    again.addEventListener("click", () => start());
    const dl = mkBtn("Download", "btn-sm", () => saveBlob(audio[it.id].blob, fileNameFor(it.id, audio[it.id].ext)));
    playback.appendChild(player); playback.appendChild(again); playback.appendChild(dl);
    status.className = "rec-status rec-done";
    status.textContent = "Recorded " + mmss(a.dur || 0) + ". Play it back if you want — then move on.";
  }

  function setBtn(recording) {
    btn.classList.toggle("recording", recording);
    $(".rec-label", btn).textContent = recording ? "Stop" : (audio[it.id] ? "Record again" : "Record");
  }

  function cleanup() {
    clearInterval(ticker); ticker = null;
    cancelAnimationFrame(raf);
    meterBar.style.width = "0%";
    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
    if (actx) { try { actx.close(); } catch (e) {} actx = null; }
  }

  async function start() {
    if (rec && rec.state === "recording") { rec.stop(); return; }
    status.className = "rec-status";
    status.textContent = "Asking for the microphone…";
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
    } catch (err) {
      status.className = "rec-status err";
      status.innerHTML = "Microphone unavailable (" + esc(err && err.name ? err.name : "error") +
        "). Check the browser’s microphone permission — on some hosted pages recording is blocked and you’ll need to open this file locally.";
      if (!$(".rec-override", box)) {
        const ov = el("button", { type: "button", class: "btn-sm rec-override" },
          [document.createTextNode("Answer this one out loud instead, and continue")]);
        ov.addEventListener("click", () => {
          state.overrides[it.id] = true; save(); updateProgress();
          status.className = "rec-status";
          status.textContent = "Marked as answered out loud. Nothing recorded.";
          ov.remove();
        });
        box.appendChild(ov);
      }
      return;
    }

    /* level meter */
    try {
      actx = new (window.AudioContext || window.webkitAudioContext)();
      const src = actx.createMediaStreamSource(stream);
      const an = actx.createAnalyser(); an.fftSize = 512;
      src.connect(an);
      const buf = new Uint8Array(an.frequencyBinCount);
      (function loop() {
        an.getByteTimeDomainData(buf);
        let peak = 0;
        for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i] - 128));
        meterBar.style.width = Math.min(100, (peak / 90) * 100) + "%";
        raf = requestAnimationFrame(loop);
      })();
    } catch (e) { /* meter is cosmetic */ }

    const { mime, ext } = pickMime();
    chunks = [];
    try {
      rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    } catch (e) {
      rec = new MediaRecorder(stream);
    }
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = async () => {
      const dur = (Date.now() - t0) / 1000;
      cleanup(); setBtn(false);
      const blob = new Blob(chunks, { type: rec.mimeType || mime || "audio/webm" });
      if (audio[it.id] && audio[it.id].url) URL.revokeObjectURL(audio[it.id].url);
      const realExt = (rec.mimeType || mime || "").indexOf("mp4") >= 0 ? "m4a" : ext;
      const at = new Date().toISOString();
      audio[it.id] = { blob, url: URL.createObjectURL(blob), mime: blob.type, ext: realExt, dur, at };
      await idbPut(it.id, { blob, mime: blob.type, ext: realExt, dur, at });
      delete state.overrides[it.id];
      renderPlayback(); updateProgress(); save();
    };
    rec.start();
    t0 = Date.now();
    setBtn(true);
    status.className = "rec-status";
    status.textContent = "Recording. Press stop when you’re finished.";
    ticker = setInterval(() => {
      const s = (Date.now() - t0) / 1000;
      time.textContent = mmss(s);
      if (s > 300) rec.stop();     // hard ceiling, five minutes
    }, 200);
  }

  btn.addEventListener("click", start);

  box.appendChild(el("div", { class: "rec-head" }, [btn, time, target]));
  box.appendChild(meter);
  box.appendChild(playback);
  box.appendChild(status);
  if (audio[it.id]) { renderPlayback(); setBtn(false); time.textContent = mmss(audio[it.id].dur || 0); }
  else if (state.overrides[it.id]) { status.textContent = "Marked as answered out loud."; }

  const parts = [];
  if (it.prep) {
    const ta = el("textarea", { class: "short", rows: 3, placeholder: it.prep.placeholder || "" });
    ta.value = state.prep[it.id] || "";
    ta.addEventListener("input", () => { state.prep[it.id] = ta.value; save(); });
    const det = el("details", { class: "prep-box" }, [
      el("summary", { text: it.prep.label || "Notes first (optional)" }),
      el("div", { class: "prep-inner" }, [ta])
    ]);
    if (ta.value) det.setAttribute("open", "open");
    parts.push(det);
  }
  parts.push(box);
  return wrap(it, n, parts);
};

function fileNameFor(id, ext) {
  const who = (state.meta.student || "student").trim().replace(/[^\w-]+/g, "-").toLowerCase();
  return who + "_" + id + "_" + state.meta.date + "." + (ext || "webm");
}

/* ============================================================
   COMPLETION / PROGRESS
   ============================================================ */

function isAnswered(it) {
  if (!it.id) return true;
  if (it.type === "speak") return !!audio[it.id] || !!state.overrides[it.id];
  const v = state.answers[it.id];
  if (v === undefined || v === null) return false;
  if (typeof v === "string") return v.trim().length > 0;
  if (Array.isArray(v)) return v.filter(x => x && String(x).trim()).length > 0;
  if (typeof v === "object") return Object.keys(v).length > 0;
  return true;
}

function sectionStats(sec) {
  const qs = (sec.items || []).filter(i => i.id && !i.optional);
  const done = qs.filter(isAnswered).length;
  return { total: qs.length, done: done, complete: qs.length > 0 && done === qs.length };
}

function missingRequired(sec) {
  return (sec.items || []).filter(i => i.type === "speak" && i.required && !isAnswered(i));
}

function overallProgress() {
  let t = 0, d = 0;
  SECTIONS.forEach(s => { const st = sectionStats(s); t += st.total; d += st.done; });
  return t ? d / t : 0;
}

function updateProgress() {
  $("#progressFill").style.width = Math.round(overallProgress() * 100) + "%";
  const sec = STEPS[state.step];
  const navStep = $("#navStep");
  if (navStep) {
    const pct = Math.round(overallProgress() * 100) + "% complete";
    navStep.textContent = sec.isResults ? "Results"
      : (state.step === 0 ? "Start · " + pct
                          : "Section " + state.step + " of " + (STEPS.length - 2) + " · " + pct);
  }
  buildToc();
}

/* ============================================================
   RENDER
   ============================================================ */

function renderStep() {
  const app = $("#app");
  app.innerHTML = "";
  const sec = STEPS[state.step];

  if (sec.isResults) { renderResults(app); }
  else {
    const wrapEl = el("div", { class: "step" });
    if (sec.eyebrow) wrapEl.appendChild(el("div", { class: "eyebrow", text: sec.eyebrow }));
    wrapEl.appendChild(el("h1", { html: inlineFmt(sec.title) }));
    if (sec.lede) wrapEl.appendChild(el("p", { class: "lede", html: inlineFmt(sec.lede) }));

    if (state.step === 0) wrapEl.appendChild(metaBlock());

    let n = 0;
    (sec.items || []).forEach(it => {
      const r = renderers[it.type];
      if (!r) return;
      if (it.id) n++;
      wrapEl.appendChild(r(it, it.id ? n : 0));
    });

    if (sec.tutor) wrapEl.appendChild(tutorBlock(sec));
    app.appendChild(wrapEl);
  }

  $("#btnBack").disabled = state.step === 0;
  $("#btnNext").textContent = state.step === STEPS.length - 2 ? "Finish →" : (STEPS[state.step].isResults ? "Done" : "Next →");
  $("#btnNext").style.display = STEPS[state.step].isResults ? "none" : "";
  updateProgress();
  window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
  save();
  beatLive();
}

function metaBlock() {
  const box = el("div", { class: "item" });
  box.appendChild(el("div", { class: "q", text: "Before we begin" }));
  const g = el("div", { class: "meta-grid" });
  [["student", "Student name"], ["tutor", "Tutor"], ["date", "Date"]].forEach(([k, label]) => {
    const inp = el("input", { type: k === "date" ? "date" : "text", value: state.meta[k] || "", "aria-label": label });
    inp.addEventListener("input", () => { state.meta[k] = inp.value; save(); if (k === "student") beatLive(); });
    g.appendChild(el("div", {}, [el("label", { text: label }), inp]));
  });
  box.appendChild(g);
  if (backend) {
    box.appendChild(el("div", { class: "help watch-hint", html:
      "Tutor watching from another device? Give them this code: <strong>" + esc(getLiveCode()) + "</strong>" +
      " \u2014 no answers cross over, just which section you\u2019re on." }));
  }
  return box;
}

function tutorBlock(sec) {
  const t = sec.tutor;
  const box = el("div", { class: "tutor" });
  box.appendChild(el("h4", { text: "Tutor panel — " + sec.short }));
  if (t.measuring) box.appendChild(el("p", { html: "<strong>Measuring:</strong> " + inlineFmt(t.measuring) }));
  if (t.listenFor && t.listenFor.length) {
    box.appendChild(el("p", { html: "<strong>Listen for:</strong>" }));
    box.appendChild(el("ul", {}, t.listenFor.map(x => el("li", { html: inlineFmt(x) }))));
  }
  if (t.probes && t.probes.length) {
    box.appendChild(el("p", { html: "<strong>Probe live:</strong>" }));
    box.appendChild(el("ul", { class: "probe" }, t.probes.map(x => el("li", { html: "“" + inlineFmt(x) + "”" }))));
  }
  const ta = el("textarea", { placeholder: "Your notes on this section…", "aria-label": "Tutor notes" });
  ta.value = state.notes[sec.id] || "";
  ta.addEventListener("input", () => { state.notes[sec.id] = ta.value; save(); });
  box.appendChild(ta);

  const reqs = (sec.items || []).filter(i => i.type === "speak" && i.required);
  if (reqs.length) {
    const row = el("div", { style: "margin-top:.6rem" });
    reqs.forEach((i, ix) => {
      const on = !!state.overrides[i.id];
      const which = reqs.length > 1 ? " " + (ix + 1) : "";
      const b = el("button", { type: "button", class: "btn-sm" },
        [document.createTextNode((on ? "✓ " : "") + "Spoken task" + which + ": answered in person")]);
      b.addEventListener("click", () => {
        if (state.overrides[i.id]) delete state.overrides[i.id]; else state.overrides[i.id] = true;
        save(); renderStep();
      });
      row.appendChild(b);
    });
    box.appendChild(row);
  }
  return box;
}

/* ---------- navigation ---------- */

function go(delta) {
  const sec = STEPS[state.step];
  if (delta > 0 && !sec.isResults) {
    const missing = missingRequired(sec);
    if (missing.length) {
      const first = $('[data-item="' + missing[0].id + '"]');
      if (first) {
        first.classList.add("missing");
        setTimeout(() => first.classList.remove("missing"), 2400);
        first.scrollIntoView({ behavior: "smooth", block: "center" });
        let flag = $(".required-flag", first);
        if (!flag) {
          flag = el("div", { class: "required-flag", text: "This one needs a recording before you go on. If the microphone won’t work, use the button in the tutor panel." });
          first.appendChild(flag);
          setTimeout(() => flag.remove(), 6000);
        }
      }
      return;
    }
  }
  state.step = Math.max(0, Math.min(STEPS.length - 1, state.step + delta));
  renderStep();
}

/* ============================================================
   RESULTS
   ============================================================ */

function labelFor(item, v) {
  if (!item.options) return v;
  const o = item.options.filter(o => o.v === v)[0];
  if (!o) return v;
  return stripMarkup(o.label || o.title || v);
}
function stripMarkup(s) {
  return String(s == null ? "" : s)
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, a, b) => (b != null ? b : a))
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1");
}

function answerText(it) {
  const v = state.answers[it.id];
  switch (it.type) {
    case "text":
      return (v || "").trim();
    case "lines":
      return (v || []).filter(x => x && x.trim()).map((x, i) => (i + 1) + ". " + x.trim()).join("\n");
    case "single":
      return v ? labelFor(it, v) : "";
    case "multi":
      return (v || []).map(x => "• " + labelFor(it, x)).join("\n");
    case "rank":
      return (v || []).map((x, i) => (i + 1) + ". " + labelFor(it, x)).join("\n");
    case "grid":
      if (!v) return "";
      return it.rows.filter(r => v[r.v]).map(r => {
        const s = it.scale.filter(s => s.v === v[r.v])[0];
        return stripMarkup(r.label) + " — " + (s ? stripMarkup(s.label) : v[r.v]);
      }).join("\n");
    case "sliders":
      if (!v) return "";
      return it.rows.map(r => stripMarkup(r.label) + ": " + (v[r.v] || 0) + "%").join("\n");
    case "speak": {
      const a = audio[it.id];
      if (a) return "[recording · " + mmss(a.dur || 0) + " · " + fileNameFor(it.id, a.ext) + "]";
      if (state.overrides[it.id]) return "[answered out loud, not recorded]";
      return "";
    }
    default: return v == null ? "" : String(v);
  }
}

function headline() {
  const out = [];
  const r = state.answers["u_rank"];
  const ri = ITEM_INDEX["u_rank"];
  if (r && r.length && ri) out.push({ h: "What makes speaking hard, in his order", list: r.map(v => labelFor(ri.item, v)) });
  const d = state.answers["d_rank"];
  const di = ITEM_INDEX["d_rank"];
  if (d && d.length && di) out.push({ h: "Priorities for the year", list: d.map(v => labelFor(di.item, v)) });
  return out;
}

function renderResults(app) {
  const w = el("div", { class: "step" });
  w.appendChild(el("div", { class: "eyebrow", text: "Done" }));
  w.appendChild(el("h1", { text: "The year, on one page" }));
  w.appendChild(el("p", { class: "lede", text: "Everything below is yours. Export it, and we build session one from it." }));

  headline().forEach(h => {
    const b = el("div", { class: "summary-block" });
    b.appendChild(el("h3", { text: h.h }));
    b.appendChild(el("div", { class: "pill-row" }, h.list.map((x, i) => el("span", { class: "pill", text: (i + 1) + ". " + x }))));
    w.appendChild(b);
  });

  const succ = (state.answers["d_success"] || "").trim();
  if (succ) {
    w.appendChild(el("div", { class: "note", html: "<strong>June test:</strong> " + esc(succ) }));
  }

  /* audio */
  const clips = Object.keys(audio);
  if (clips.length) {
    const b = el("div", { class: "summary-block" });
    b.appendChild(el("h3", { text: "Recordings (" + clips.length + ")" }));
    const list = el("div", { class: "audio-list" });
    clips.forEach(id => {
      const it = ITEM_INDEX[id];
      const a = audio[id];
      list.appendChild(el("div", { class: "audio-row" }, [
        el("span", { class: "al", text: it ? stripMarkup(it.item.prompt).slice(0, 60) : id }),
        el("audio", { controls: "controls", src: a.url }),
        mkBtn("Save", "btn-sm", () => saveBlob(audio[id].blob, fileNameFor(id, audio[id].ext)))
      ]));
    });
    b.appendChild(list);
    w.appendChild(b);
  }

  /* exports */
  const ex = el("div", { class: "export-row" });
  const canSend = !!(backend && backend.canSubmit);
  if (canSend) {
    const send = mkBtn("Send to your tutor", "btn-primary", () => submitToTutor(send));
    ex.appendChild(send);
  }
  if (!HOSTED) ex.appendChild(mkBtn("Download everything (.zip)", canSend ? "" : "btn-primary", downloadZip));
  ex.appendChild(mkBtn("Summary (.md)", (HOSTED && !canSend) ? "btn-primary" : "", () => saveBlob(new Blob([toMarkdown()], { type: "text/markdown" }), baseName() + "-summary.md")));
  ex.appendChild(mkBtn("Raw answers (.json)", "", () => saveBlob(new Blob([toJSON()], { type: "application/json" }), baseName() + "-answers.json")));
  ex.appendChild(mkBtn("Vocabulary list (.md)", "", () => saveBlob(new Blob([vocabMd()], { type: "text/markdown" }), baseName() + "-vocabulary.md")));
  ex.appendChild(mkBtn("Print / PDF", "", () => window.print()));
  w.appendChild(ex);
  if (HOSTED) w.appendChild(el("div", { class: "help", html:
    "Saving one file at a time here, because this viewer confirms each download and doesn’t accept <code>.zip</code>. " +
    "Open the survey from its own file to get everything, audio included, in a single bundle." }));

  w.appendChild(el("hr", { class: "rule" }));

  /* full transcript */
  SECTIONS.forEach(sec => {
    const qs = (sec.items || []).filter(i => i.id);
    if (!qs.length) return;
    const b = el("div", { class: "summary-block" });
    b.appendChild(el("h3", { text: sec.short }));
    qs.forEach(it => {
      const a = answerText(it);
      const qa = el("div", { class: "qa" });
      qa.appendChild(el("div", { class: "qa-q", text: stripMarkup(it.prompt) }));
      qa.appendChild(el("div", { class: "qa-a" + (a ? "" : " empty"), text: a || "— not answered —" }));
      b.appendChild(qa);
    });
    if (state.notes[sec.id]) {
      const t = el("div", { class: "tutor" });
      t.appendChild(el("h4", { text: "Tutor notes" }));
      t.appendChild(el("p", { text: state.notes[sec.id] }));
      b.appendChild(t);
    }
    w.appendChild(b);
  });

  w.appendChild(el("div", { style: "margin-top:2rem" }, [
    mkBtn("Clear everything and start over", "", resetAll)
  ]));

  app.appendChild(w);
}

function mkBtn(text, cls, fn) {
  const b = el("button", { type: "button", class: cls || "" }, [document.createTextNode(text)]);
  b.addEventListener("click", fn);
  return b;
}

/* ---------- exports ---------- */

function baseName() {
  const who = (state.meta.student || "student").trim().replace(/[^\w-]+/g, "-").toLowerCase();
  return who + "-senior-survey-" + state.meta.date;
}

function toMarkdown() {
  const L = [];
  L.push("# Senior year survey — " + (state.meta.student || "student"));
  L.push("");
  L.push("- **Date:** " + state.meta.date);
  if (state.meta.tutor) L.push("- **Tutor:** " + state.meta.tutor);
  L.push("- **Completed:** " + Math.round(overallProgress() * 100) + "% of questions");
  L.push("");

  const hs = headline();
  if (hs.length) {
    L.push("## Headlines");
    L.push("");
    hs.forEach(h => {
      L.push("**" + h.h + "**");
      L.push("");
      h.list.forEach((x, i) => L.push((i + 1) + ". " + x));
      L.push("");
    });
  }
  const succ = (state.answers["d_success"] || "").trim();
  if (succ) { L.push("> **June test:** " + succ); L.push(""); }

  const clips = Object.keys(audio);
  if (clips.length) {
    L.push("## Recordings");
    L.push("");
    clips.forEach(id => {
      const it = ITEM_INDEX[id];
      L.push("- `" + fileNameFor(id, audio[id].ext) + "` — " + (it ? stripMarkup(it.item.prompt) : id) +
        " (" + mmss(audio[id].dur || 0) + ")");
    });
    L.push("");
  }

  SECTIONS.forEach(sec => {
    const qs = (sec.items || []).filter(i => i.id);
    if (!qs.length && !state.notes[sec.id]) return;
    L.push("## " + sec.short);
    L.push("");
    qs.forEach(it => {
      L.push("**" + stripMarkup(it.prompt) + "**");
      L.push("");
      const a = answerText(it);
      L.push(a ? a.split("\n").join("  \n") : "_(not answered)_");
      L.push("");
      if (it.type === "speak" && state.prep[it.id]) {
        L.push("_Planning notes:_ " + state.prep[it.id].replace(/\n/g, " / "));
        L.push("");
      }
    });
    if (state.notes[sec.id]) {
      L.push("> **Tutor notes.** " + state.notes[sec.id].replace(/\n/g, "\n> "));
      L.push("");
    }
  });

  L.push("## Words glossed during the survey");
  L.push("");
  vocabList().forEach(v => L.push("- **" + v.w + "** _(" + v.pos + ")_ — " + v.def +
    (v.zh && l1On() ? "  ·  " + v.zh : "")));
  L.push("");
  return L.join("\n");
}

function vocabList() {
  return Array.from(seenWords).sort().map(w => {
    const g = GLOSSARY[w] || {};
    return { w: w, pos: g.pos || "", def: g.def || "", zh: g.zh || "" };
  });
}

function vocabMd() {
  const L = ["# Vocabulary from the senior-year survey", "",
    "Words that appeared with a definition in the survey. Cover the right-hand side and test yourself.", ""];
  vocabList().forEach(v => {
    L.push("### " + v.w + (v.pos ? "  _(" + v.pos + ")_" : ""));
    L.push(v.def);
    if (v.zh && l1On()) { L.push(""); L.push("*" + v.zh + "*"); }
    L.push("");
  });
  return L.join("\n");
}

function toJSON() {
  const clips = {};
  Object.keys(audio).forEach(id => {
    clips[id] = { file: fileNameFor(id, audio[id].ext), seconds: Math.round(audio[id].dur || 0), recordedAt: audio[id].at };
  });
  return JSON.stringify({
    meta: state.meta,
    exportedAt: new Date().toISOString(),
    completion: Math.round(overallProgress() * 100),
    answers: state.answers,
    planningNotes: state.prep,
    tutorNotes: state.notes,
    spokenInPerson: Object.keys(state.overrides),
    recordings: clips,
    glossedWords: Array.from(seenWords).sort()
  }, null, 2);
}

/* Saving works two ways. Opened from a file or a normal server, an anchor
   does it. Inside a host that mediates downloads (the claude.ai artifact
   viewer), the page must ask, and the viewer confirms each file. */

const HOSTED = !!(window.claude && typeof window.claude.use === "function");
let downloadsNs;

/* An optional backend. When the survey is served by server/app.py and a tutor
   is signed in on this browser, the results page grows a "Send to your tutor"
   button. Everywhere else -- the standalone file, a plain static host, the
   artifact viewer -- this lookup fails, `backend` stays null, and the page
   behaves exactly as it always has. The export is never the fallback plan;
   it is the plan, and sending is the convenience on top. */

let backend = null;

async function checkBackend() {
  /* A file:// page cannot fetch at all, and trying logs a console error that
     looks like a fault when it is just the offline copy doing its job. */
  if (location.protocol !== "http:" && location.protocol !== "https:") return null;
  try {
    /* A dropped connection does not always fail fast -- wifi can stay
       associated with no route out, and a plain fetch just hangs. Bound it,
       so a bad network at boot cannot stall the survey opening at all. */
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    const r = await fetch("api/config", { credentials: "same-origin", signal: ctrl.signal });
    clearTimeout(timer);
    if (!r.ok) return null;
    const ct = r.headers.get("content-type") || "";
    if (ct.indexOf("json") < 0) return null;   // a 200 HTML page is not our API
    backend = await r.json();
  } catch (e) {
    backend = null;                            // file://, offline, no server, or timed out
  }
  return backend;
}

/* A short pairing code so a tutor on a second device can watch which
   section is current, without any answer or recording ever crossing the
   network before submission. Generated once per "taking session" and
   cleared by resetAll() along with everything else. */

const LIVE_KEY = "esl-survey-livecode";
const LIVE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";   // no 0/O/1/I/L

function genLiveCode(len) {
  let out = "";
  for (let i = 0; i < (len || 5); i++) out += LIVE_ALPHABET[Math.floor(Math.random() * LIVE_ALPHABET.length)];
  return out;
}

function getLiveCode() {
  try {
    let c = localStorage.getItem(LIVE_KEY);
    if (!c) { c = genLiveCode(); localStorage.setItem(LIVE_KEY, c); }
    return c;
  } catch (e) { return genLiveCode(); }
}

function beatLive() {
  if (!backend) return;
  const sec = STEPS[state.step];
  fetch("api/live/beat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      code: getLiveCode(), sectionId: sec.id, sectionShort: sec.short,
      student: state.meta.student || "", index: state.step + 1, total: STEPS.length
    })
  }).catch(() => {});   // a missed beat is invisible; the next one covers it
}

async function submitToTutor(btn) {
  const original = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Sending\u2026";
  try {
    const payload = JSON.parse(toJSON());
    payload.summaryMd = toMarkdown();
    payload.vocabularyMd = vocabMd();
    payload.clipSeconds = {};

    const fd = new FormData();
    Object.keys(audio).forEach(id => {
      payload.clipSeconds[id] = Math.round(audio[id].dur || 0);
      fd.append("clip:" + id, audio[id].blob, fileNameFor(id, audio[id].ext));
    });
    fd.append("payload", JSON.stringify(payload));

    const r = await fetch("api/submit", { method: "POST", body: fd, credentials: "same-origin" });
    if (r.status === 401) {
      toast("Sign in as tutor first, then press send again.", 4500);
      btn.disabled = false; btn.textContent = original;
      return;
    }
    if (!r.ok) throw new Error("HTTP " + r.status);
    const j = await r.json();
    btn.textContent = "Sent \u2713";
    toast("Sent \u2014 " + j.clips + " recording" + (j.clips === 1 ? "" : "s") + " stored.", 4500);
  } catch (err) {
    btn.disabled = false;
    btn.textContent = original;
    toast("Couldn\u2019t send (" + (err.message || "error") + "). Download the .zip instead.", 6000);
  }
}

async function downloads() {
  if (downloadsNs !== undefined) return downloadsNs;
  try { downloadsNs = HOSTED ? await window.claude.use("downloads") : null; }
  catch (e) { downloadsNs = null; }
  return downloadsNs;
}

async function saveBlob(blob, name) {
  const ns = await downloads();
  if (ns) {
    try {
      await ns.save({ filename: name, data: blob });
      toast("Saved " + name, 2200);
    } catch (err) {
      const code = err && err.code;
      if (code === "declined") return;
      toast(code === "rejected_extension" || code === "extension_not_enabled"
        ? "This viewer won’t accept a " + name.split(".").pop() + " file — open the survey locally to save it."
        : "Couldn’t save that file (" + (code || "error") + ").", 4200);
    }
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ---------- minimal ZIP (store, no compression) ---------- */

const CRC_TABLE = (function () {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(u8) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function dosTime(d) {
  return ((d.getHours() << 11) | (d.getMinutes() << 5) | (Math.floor(d.getSeconds() / 2))) & 0xFFFF;
}
function dosDate(d) {
  return (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
}

function zipStore(files) {
  // files: [{name, data: Uint8Array}]
  const now = new Date();
  const tm = dosTime(now), dt = dosDate(now);
  const chunks = [], central = [];
  let offset = 0;
  const enc = new TextEncoder();

  files.forEach(f => {
    const nameBytes = enc.encode(f.name);
    const crc = crc32(f.data);
    const size = f.data.length;

    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, 0x0800, true);        // UTF-8 filenames
    lh.setUint16(8, 0, true);             // stored
    lh.setUint16(10, tm, true);
    lh.setUint16(12, dt, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, size, true);
    lh.setUint32(22, size, true);
    lh.setUint16(26, nameBytes.length, true);
    lh.setUint16(28, 0, true);
    chunks.push(new Uint8Array(lh.buffer), nameBytes, f.data);

    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x0800, true);
    ch.setUint16(10, 0, true);
    ch.setUint16(12, tm, true);
    ch.setUint16(14, dt, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, size, true);
    ch.setUint32(24, size, true);
    ch.setUint16(28, nameBytes.length, true);
    ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), nameBytes);

    offset += 30 + nameBytes.length + size;
  });

  let centralSize = 0;
  central.forEach(c => centralSize += c.length);

  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);

  return new Blob(chunks.concat(central, [new Uint8Array(end.buffer)]), { type: "application/zip" });
}

async function downloadZip() {
  const enc = new TextEncoder();
  const folder = baseName() + "/";
  const files = [
    { name: folder + "summary.md",     data: enc.encode(toMarkdown()) },
    { name: folder + "answers.json",   data: enc.encode(toJSON()) },
    { name: folder + "vocabulary.md",  data: enc.encode(vocabMd()) }
  ];
  const ids = Object.keys(audio);
  for (const id of ids) {
    const buf = await audio[id].blob.arrayBuffer();
    files.push({ name: folder + "audio/" + fileNameFor(id, audio[id].ext), data: new Uint8Array(buf) });
  }
  saveBlob(zipStore(files), baseName() + ".zip");
}

/* ============================================================
   GLOSSARY POPUP + DRAWERS
   ============================================================ */

function initGloss() {
  const pop = $("#glossPop");
  let open = null;

  function show(btn) {
    const key = btn.getAttribute("data-gloss");
    const g = GLOSSARY[key];
    if (!g) return;
    pop.innerHTML = '<span class="gw">' + esc(key) + '</span><span class="gp">' + esc(g.pos || "") + "</span>" +
      '<div class="gd">' + esc(g.def) + "</div>" +
      (g.zh && l1On() ? '<div class="gz">' + esc(g.zh) + "</div>" : "");
    pop.classList.add("show");
    const r = btn.getBoundingClientRect();
    const pw = pop.offsetWidth, ph = pop.offsetHeight;
    let left = Math.min(Math.max(8, r.left), window.innerWidth - pw - 8);
    let top = r.bottom + 8;
    if (top + ph > window.innerHeight - 8) top = Math.max(8, r.top - ph - 8);
    pop.style.left = left + "px";
    pop.style.top = top + "px";
    open = btn;
  }
  function hide() { pop.classList.remove("show"); open = null; }

  document.addEventListener("click", e => {
    const b = e.target.closest ? e.target.closest(".gloss") : null;
    if (b) { e.preventDefault(); (open === b) ? hide() : show(b); }
    else if (!e.target.closest || !e.target.closest("#glossPop")) hide();
  });
  document.addEventListener("mouseover", e => {
    const b = e.target.closest ? e.target.closest(".gloss") : null;
    if (b && b !== open) show(b);
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape") hide(); });
  window.addEventListener("scroll", () => { if (open) hide(); }, true);
}

function openDrawer(which) {
  $("#drawerScrim").classList.add("show");
  $("#drawer").classList.add("show");
  $("#drawerTitle").textContent = which === "vocab" ? "Words you looked up" : "Sections";
  const body = $("#drawerBody");
  body.innerHTML = "";
  if (which === "vocab") {
    const list = vocabList();
    const cb = el("input", { type: "checkbox" });
    cb.checked = l1On();
    cb.addEventListener("change", () => { setL1(cb.checked); openDrawer("vocab"); });
    body.appendChild(el("label", { class: "l1-toggle" }, [
      cb, el("span", { text: "Show Chinese" })
    ]));
    if (!list.length) {
      body.appendChild(el("p", { text: "Nothing yet. Tap any dotted word as you read and it collects here." }));
    } else {
      list.forEach(v => body.appendChild(el("div", { class: "vocab-entry" }, [
        el("div", {}, [el("span", { class: "vw", text: v.w }), el("span", { class: "vp", text: v.pos })]),
        el("div", { class: "vd", text: v.def }),
        v.zh && l1On() ? el("div", { class: "vz", text: v.zh }) : null
      ])));
      body.appendChild(el("div", { style: "margin-top:1rem" }, [
        mkBtn("Export as study list", "btn-sm",
          () => saveBlob(new Blob([vocabMd()], { type: "text/markdown" }), baseName() + "-vocabulary.md"))
      ]));
    }
  } else {
    body.appendChild(tocList());
  }
}
function closeDrawer() {
  $("#drawerScrim").classList.remove("show");
  $("#drawer").classList.remove("show");
}

function tocList() {
  const box = el("div");
  STEPS.forEach((s, i) => {
    const st = s.isResults ? null : sectionStats(s);
    const b = el("button", { type: "button", class: "toc-item" + (i === state.step ? " current" : "") }, [
      el("span", { class: "tn", text: s.isResults ? "★" : String(i) }),
      el("span", { text: s.short }),
      st && st.complete ? el("span", { class: "tick", text: "✓" })
        : (st && st.done ? el("span", { class: "tick", text: st.done + "/" + st.total }) : null)
    ]);
    b.addEventListener("click", () => { state.step = i; closeDrawer(); renderStep(); });
    box.appendChild(b);
  });

  /* Reaching the end is not a precondition for starting over: a tutor who has
     taken the survey themselves needs this before handing the laptop across,
     from wherever they happen to have stopped. */
  const foot = el("div", { class: "drawer-foot" });
  if (backend) {
    foot.appendChild(el("div", { class: "watch-hint", html: "Watch code: <strong>" + esc(getLiveCode()) + "</strong>" }));
  }
  if (backend && backend.signedIn) {
    foot.appendChild(el("a", { class: "btn btn-sm", href: "tutor" },
      [document.createTextNode("Open the tutor archive")]));
  }
  foot.appendChild(mkBtn("Start over", "btn-sm", resetAll));
  box.appendChild(foot);
  return box;
}

function buildToc() {
  const body = $("#drawerBody");
  if (!body || !$("#drawer").classList.contains("show")) return;
  if ($("#drawerTitle").textContent !== "Sections") return;
  body.innerHTML = "";
  body.appendChild(tocList());
}

/* ============================================================
   BOOT
   ============================================================ */

function applyTheme(t) {
  if (t) document.documentElement.setAttribute("data-theme", t);
  else document.documentElement.removeAttribute("data-theme");
  try { localStorage.setItem("esl-survey-theme", t || ""); } catch (e) {}
}

async function boot() {
  load();
  await restoreAudio();

  try {
    const t = localStorage.getItem("esl-survey-theme");
    if (t) applyTheme(t);
  } catch (e) {}

  $("#btnBack").addEventListener("click", () => go(-1));
  $("#btnNext").addEventListener("click", () => go(1));
  $("#btnToc").addEventListener("click", () => openDrawer("toc"));
  $("#btnVocab").addEventListener("click", () => openDrawer("vocab"));
  $("#drawerScrim").addEventListener("click", closeDrawer);
  $("#drawerClose").addEventListener("click", closeDrawer);

  const tb = $("#btnTutor");
  const setTutor = on => {
    state.tutorOn = on;
    document.body.classList.toggle("tutor-on", on);
    tb.setAttribute("aria-pressed", on ? "true" : "false");
    try { localStorage.setItem("esl-survey-tutor", on ? "1" : "0"); } catch (e) {}
  };
  tb.addEventListener("click", () => setTutor(!state.tutorOn));
  try { setTutor(localStorage.getItem("esl-survey-tutor") === "1"); } catch (e) { setTutor(false); }

  $("#btnTheme").addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme");
    applyTheme(cur === "dark" ? "light" : (cur === "light" ? "" : "dark"));
  });

  document.addEventListener("keydown", e => {
    if (e.target.matches && e.target.matches("input, textarea, select")) return;
    if (e.key === "ArrowRight") go(1);
    if (e.key === "ArrowLeft") go(-1);
    if (e.key.toLowerCase() === "t" && (e.metaKey || e.ctrlKey) === false) setTutor(!state.tutorOn);
  });

  initGloss();
  await checkBackend();
  renderStep();
  setInterval(beatLive, 15000);   // keeps the watch view's "moments ago" honest between navigations
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
else boot();

})();
