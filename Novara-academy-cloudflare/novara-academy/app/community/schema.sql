-- The community in the DATA_DB database. db.ts creates these tables on the first request, and adds columns that came later. Times are seconds since 1970.
-- Comments here hold no semicolons, because the file is cut into statements at them.

-- A person is a chosen name and a code made from the number of the Google account, or from the key of someone who came
-- with a personal link. No email, no real name.
CREATE TABLE IF NOT EXISTS people (
  id TEXT PRIMARY KEY,
  google TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL UNIQUE,
  admin INTEGER NOT NULL DEFAULT 0,
  banned INTEGER NOT NULL DEFAULT 0,
  seen INTEGER NOT NULL,
  created INTEGER NOT NULL
);

-- The browser has the key of a session, the table only a code made from it. mail is a code made from the email, and
-- helps when someone says that they work at a university. It goes with the session.
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  person TEXT NOT NULL,
  mail TEXT NOT NULL,
  expires INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS sessions_person ON sessions (person);

-- Universities that someone wrote about or joined. The last five columns belong to the university itself. pinned is the
-- post on top of its community.
CREATE TABLE IF NOT EXISTS places (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sign TEXT NOT NULL,
  country TEXT NOT NULL,
  website TEXT NOT NULL,
  about TEXT NOT NULL DEFAULT '',
  apply TEXT NOT NULL DEFAULT '',
  contact TEXT NOT NULL DEFAULT '',
  edited INTEGER NOT NULL DEFAULT 0,
  pinned TEXT NOT NULL DEFAULT ''
) WITHOUT ROWID;

-- People who speak for a university. job is shown next to what they write.
CREATE TABLE IF NOT EXISTS officials (
  person TEXT NOT NULL,
  place TEXT NOT NULL,
  job TEXT NOT NULL,
  since INTEGER NOT NULL,
  PRIMARY KEY (person, place)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS officials_place ON officials (place);

-- "I work at this university". status: waiting, yes or no.
CREATE TABLE IF NOT EXISTS claims (
  id TEXT PRIMARY KEY,
  person TEXT NOT NULL,
  place TEXT NOT NULL,
  name TEXT NOT NULL,
  job TEXT NOT NULL,
  email TEXT NOT NULL,
  by_google INTEGER NOT NULL,
  code TEXT NOT NULL,
  status TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS claims_status ON claims (status, created);
CREATE INDEX IF NOT EXISTS claims_person ON claims (person);

-- Personal links for universities. code is a code made from the link, email the office it was sent to. used is when
-- someone turned the light on with it.
CREATE TABLE IF NOT EXISTS invites (
  code TEXT PRIMARY KEY,
  place TEXT NOT NULL,
  email TEXT NOT NULL,
  created INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  person TEXT NOT NULL DEFAULT ''
) WITHOUT ROWID;

-- status: ok, held (reported, waits for a check) or gone. place is '' for studying in general.
CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  place TEXT NOT NULL,
  topic TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  link TEXT NOT NULL DEFAULT '',
  day TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL,
  official INTEGER NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  answers INTEGER NOT NULL DEFAULT 0,
  answered INTEGER NOT NULL DEFAULT 0,
  hot REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'ok',
  created INTEGER NOT NULL,
  edited INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS posts_hot ON posts (status, hot DESC);
CREATE INDEX IF NOT EXISTS posts_new ON posts (status, created DESC);
CREATE INDEX IF NOT EXISTS posts_place ON posts (place, created DESC);
CREATE INDEX IF NOT EXISTS posts_author ON posts (author, created DESC);

-- parent is the answer that this one replies to, or ''. reader is the person who is told about it.
CREATE TABLE IF NOT EXISTS answers (
  id TEXT PRIMARY KEY,
  post TEXT NOT NULL,
  parent TEXT NOT NULL,
  reader TEXT NOT NULL,
  body TEXT NOT NULL,
  author TEXT NOT NULL,
  official INTEGER NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ok',
  created INTEGER NOT NULL,
  edited INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS answers_post ON answers (post, created);
CREATE INDEX IF NOT EXISTS answers_reader ON answers (reader, created DESC);
CREATE INDEX IF NOT EXISTS answers_author ON answers (author);

-- item is a post or an answer, value is 1 (it helps) or -1 (it does not). score of the item is their sum.
CREATE TABLE IF NOT EXISTS votes (
  person TEXT NOT NULL,
  item TEXT NOT NULL,
  value INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (person, item)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS votes_item ON votes (item);

-- The answers to choose from in a poll, as a JSON list. After closes nobody can vote in it.
CREATE TABLE IF NOT EXISTS polls (
  post TEXT PRIMARY KEY,
  options TEXT NOT NULL,
  closes INTEGER NOT NULL
) WITHOUT ROWID;

-- What a person chose in a poll, as its place in the list, from 0. It stays as it is.
CREATE TABLE IF NOT EXISTS ballots (
  person TEXT NOT NULL,
  post TEXT NOT NULL,
  choice INTEGER NOT NULL,
  PRIMARY KEY (person, post)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS ballots_post ON ballots (post, choice);

-- Posts that a person keeps for later.
CREATE TABLE IF NOT EXISTS saves (
  person TEXT NOT NULL,
  post TEXT NOT NULL,
  added INTEGER NOT NULL,
  PRIMARY KEY (person, post)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS reports (
  item TEXT NOT NULL,
  person TEXT NOT NULL,
  reason TEXT NOT NULL,
  created INTEGER NOT NULL,
  PRIMARY KEY (item, person)
) WITHOUT ROWID;

-- My list of people with an account, which is also the communities they joined. page is the page they starred, place its
-- community.
CREATE TABLE IF NOT EXISTS stars (
  person TEXT NOT NULL,
  page TEXT NOT NULL,
  place TEXT NOT NULL,
  added INTEGER NOT NULL,
  PRIMARY KEY (person, page)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS stars_place ON stars (place);

-- "Write to us"
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  body TEXT NOT NULL,
  created INTEGER NOT NULL
);

-- How often a person or a visitor did something today
CREATE TABLE IF NOT EXISTS uses (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  expires INTEGER NOT NULL
) WITHOUT ROWID;
