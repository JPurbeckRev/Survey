-- Survey results storage.
--
-- One row per completed survey, plus one row per recording. Audio lives in
-- bytea: at roughly a megabyte per take this is comfortably within what
-- Postgres handles well, and it means the recordings are covered by the same
-- backups as everything else rather than needing their own story.

CREATE TABLE IF NOT EXISTS takes (
    id            TEXT PRIMARY KEY,
    student       TEXT        NOT NULL,
    taken_on      DATE        NOT NULL,
    tutor         TEXT        NOT NULL DEFAULT '',
    completion    INTEGER     NOT NULL DEFAULT 0,
    answers       JSONB       NOT NULL,
    summary_md    TEXT        NOT NULL DEFAULT '',
    vocabulary_md TEXT        NOT NULL DEFAULT '',
    submitted_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS clips (
    id       BIGSERIAL PRIMARY KEY,
    take_id  TEXT   NOT NULL REFERENCES takes(id) ON DELETE CASCADE,
    item_id  TEXT   NOT NULL,
    filename TEXT   NOT NULL,
    mime     TEXT   NOT NULL DEFAULT 'audio/webm',
    seconds  REAL,
    bytes    BYTEA  NOT NULL,
    UNIQUE (take_id, item_id)
);

-- The archive exists to be read student-by-student, newest first.
CREATE INDEX IF NOT EXISTS takes_student_date ON takes (student, taken_on DESC);

-- Live position, for a tutor watching from a second device while the
-- student takes the survey. Deliberately thin: only the current section id
-- and a display label cross the network while the survey is in progress.
-- Answers and recordings still travel only at submission, exactly as
-- before -- this table never sees them.
CREATE TABLE IF NOT EXISTS live_sessions (
    code         TEXT PRIMARY KEY,
    student      TEXT NOT NULL DEFAULT '',
    section_id   TEXT NOT NULL,
    section_short TEXT NOT NULL,
    section_index INTEGER NOT NULL DEFAULT 0,
    section_total INTEGER NOT NULL DEFAULT 0,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
