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
