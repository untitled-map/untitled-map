-- WITHOUT ROWID: an ordinary table would number the marks in the order in which they were placed
CREATE TABLE marks (id TEXT PRIMARY KEY, kind TEXT NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL, cx INTEGER NOT NULL, cy INTEGER NOT NULL, expires INTEGER NOT NULL) WITHOUT ROWID;
CREATE INDEX marks_cell ON marks (cx, cy);
CREATE INDEX marks_expires ON marks (expires);
CREATE TABLE gone (hour INTEGER PRIMARY KEY, n INTEGER NOT NULL);
