-- Common Data Set (CDS) explorer: tables in the DATA_DB (novara-data) D1 database.
-- Nobody has to run this file: app/cds-store.ts runs it on first use and fills the tables from app/cds-data.
--
-- The free D1 plan allows 100,000 written rows a day. One row per answer would be about 74,000 rows plus
-- indexes, too many for one load. So each file's answers are stored together as JSON (one row for a college
-- page), and only the numbers used for filters, sorting and comparisons get their own rows.

-- Which data files are loaded, and in which version. A new version is loaded over the old one.
CREATE TABLE IF NOT EXISTS cds_parts (
  name     TEXT PRIMARY KEY,
  version  TEXT NOT NULL,
  started  INTEGER NOT NULL DEFAULT 0,      -- when a load began (seconds), so two visitors do not load at once
  loaded   INTEGER NOT NULL DEFAULT 0       -- 1 when all rows are in
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS cds_colleges (
  id          INTEGER PRIMARY KEY,          -- College Scorecard / IPEDS ID, same as /colleges/<id>
  name        TEXT NOT NULL,
  short_name  TEXT NOT NULL,
  aliases     TEXT NOT NULL DEFAULT '',     -- other names people search for, e.g. 'UPenn Penn'
  city        TEXT NOT NULL,
  state       TEXT NOT NULL,
  ownership   INTEGER NOT NULL CHECK (ownership IN (1, 2))   -- 1 public, 2 private nonprofit
);

-- Data dictionary: every question of the official template (code 'C.101'), plus a few values worked out
-- from them (code 'X....').
CREATE TABLE IF NOT EXISTS cds_items (
  code        TEXT PRIMARY KEY,
  section     TEXT NOT NULL CHECK (section IN ('A','B','C','D','E','F','G','H','I','J','X')),
  topic       TEXT NOT NULL,                -- e.g. 'Applications'
  question    TEXT NOT NULL,                -- wording of the template
  detail      TEXT NOT NULL DEFAULT '',     -- who it is about, e.g. 'First-time, first-year · Nonresidents'
  value_type  TEXT NOT NULL CHECK (value_type IN ('number','percent','money','yesno','choice','text','month','day')),
  is_key      INTEGER NOT NULL DEFAULT 0 CHECK (is_key IN (0, 1)),   -- 1 = also in cds_key_values
  sort_order  INTEGER NOT NULL
) WITHOUT ROWID;

-- One row per CDS file.
CREATE TABLE IF NOT EXISTS cds_documents (
  id            INTEGER PRIMARY KEY,        -- college_id * 10000 + first year, e.g. 1239612025
  college_id    INTEGER NOT NULL REFERENCES cds_colleges(id) ON DELETE CASCADE,
  cds_year      TEXT NOT NULL CHECK (cds_year GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9][0-9][0-9]'),
  file_format   TEXT NOT NULL CHECK (file_format IN ('xlsx', 'pdf_form', 'pdf_text', 'web_page')),
  page_url      TEXT,                       -- the college's own page with its CDS files
  file_url      TEXT,                       -- the file for this year, when the link is known
  price_year    TEXT,                       -- academic year of the prices in section G, when the file says it
  retrieved_on  TEXT NOT NULL,              -- YYYY-MM-DD
  remark        TEXT,                       -- set when only a part of the file could be read
  UNIQUE (college_id, cds_year)
);

-- All answers of one file: {"C.101": [value, page, status], ...}
-- status: e = read from a form field or Excel cell, v = read from the page and the totals add up,
-- p = read from the page, u = not sure (or the file itself does not add up), c = calculated
CREATE TABLE IF NOT EXISTS cds_answers (
  document_id  INTEGER PRIMARY KEY REFERENCES cds_documents(id) ON DELETE CASCADE,
  answers      TEXT NOT NULL CHECK (json_valid(answers))
);

-- The values used for filters, sorting and comparisons: one row per item per college, from its newest file.
-- The primary key already sorts by item, so no other index is needed.
CREATE TABLE IF NOT EXISTS cds_key_values (
  item_code    TEXT NOT NULL REFERENCES cds_items(code) ON DELETE CASCADE,
  college_id   INTEGER NOT NULL REFERENCES cds_colleges(id) ON DELETE CASCADE,
  document_id  INTEGER NOT NULL REFERENCES cds_documents(id) ON DELETE CASCADE,
  value_num    REAL,                        -- numbers, percents (0-100) and money (USD)
  value_text   TEXT,                        -- yes/no answers and choices
  source_page  INTEGER,                     -- page of the PDF; NULL for Excel
  status       TEXT NOT NULL CHECK (status IN ('exact','verified','parsed','uncertain','calculated')),
  PRIMARY KEY (item_code, college_id),
  CHECK (value_num IS NOT NULL OR value_text IS NOT NULL)
) WITHOUT ROWID;

-- Mistakes found in the official files themselves, shown next to the answers.
CREATE TABLE IF NOT EXISTS cds_notes (
  college_id  INTEGER NOT NULL REFERENCES cds_colleges(id) ON DELETE CASCADE,
  question    TEXT NOT NULL,                -- official question number, e.g. 'C9'
  file_says   TEXT NOT NULL,
  problem     TEXT NOT NULL
);
