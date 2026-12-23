CREATE TABLE IF NOT EXISTS spotlight_submissions (
  member INTEGER NOT NULL REFERENCES members(id),
  topic TEXT NOT NULL CHECK (topic IN ('fitness','arts','impact','passion','other')),
  line TEXT NOT NULL CHECK (length(trim(line)) BETWEEN 1 AND 240),
  updated INTEGER NOT NULL,
  revision TEXT NOT NULL,
  PRIMARY KEY (member,topic)
);
