-- One immutable launch per section. The trigger and the first insert commit together.
-- A repeated submit cannot reach the reset after the primary key has been claimed.
CREATE TABLE IF NOT EXISTS reunion_launch (
  section TEXT PRIMARY KEY NOT NULL CHECK(section IN ('spotlight','poty')),
  actor INTEGER NOT NULL REFERENCES members(id),
  launched_at INTEGER NOT NULL,
  open_nominations INTEGER NOT NULL CHECK(open_nominations IN (0,1))
);
CREATE TRIGGER IF NOT EXISTS spotlight_first_launch
AFTER INSERT ON reunion_launch WHEN NEW.section='spotlight'
BEGIN
  DELETE FROM spotlight_submissions;
END;
CREATE TRIGGER IF NOT EXISTS poty_first_launch
AFTER INSERT ON reunion_launch WHEN NEW.section='poty'
BEGIN
  DELETE FROM poty_votes;
  DELETE FROM poty_nominations;
  UPDATE poty_awards SET version=version+1,updated=NEW.launched_at,finalists='[]',
    phase=CASE WHEN phase='archived' THEN 'archived'
               WHEN NEW.open_nominations=1 AND kind IN ('single','pair') THEN 'nominations'
               ELSE 'draft' END;
END;
