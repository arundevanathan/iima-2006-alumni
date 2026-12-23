-- The pilot roster is populated separately in D1. No automatic grant, including for site admins.
CREATE TABLE IF NOT EXISTS reunion_event_access (
  member INTEGER PRIMARY KEY REFERENCES members(id),
  host INTEGER NOT NULL DEFAULT 0 CHECK(host IN (0,1))
);
CREATE TABLE IF NOT EXISTS poty_awards (
  id INTEGER PRIMARY KEY,
  category TEXT NOT NULL,
  title TEXT NOT NULL COLLATE NOCASE,
  description TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('single','pair','dorm_count','dorm_pct','section')),
  phase TEXT NOT NULL DEFAULT 'draft' CHECK(phase IN ('draft','nominations','shortlist','voting','closed','revealed','archived')),
  version INTEGER NOT NULL DEFAULT 1,
  finalists TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(finalists)),
  updated INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS poty_one_poll ON poty_awards(phase) WHERE phase='voting';
CREATE UNIQUE INDEX IF NOT EXISTS poty_distinct ON poty_awards(title COLLATE NOCASE) WHERE phase!='archived';
CREATE TABLE IF NOT EXISTS poty_nominations (
  award INTEGER NOT NULL REFERENCES poty_awards(id),
  member INTEGER NOT NULL REFERENCES members(id),
  candidate TEXT NOT NULL,
  reason TEXT NOT NULL CHECK(length(reason)<=160),
  PRIMARY KEY(award,member)
);
CREATE TABLE IF NOT EXISTS poty_votes (
  award INTEGER NOT NULL REFERENCES poty_awards(id),
  member INTEGER NOT NULL REFERENCES members(id),
  candidate TEXT NOT NULL,
  PRIMARY KEY(award,member)
);
CREATE TABLE IF NOT EXISTS poty_state (id INTEGER PRIMARY KEY CHECK(id=1), stamp INTEGER NOT NULL);
INSERT OR IGNORE INTO poty_state VALUES(1,0);
CREATE TRIGGER IF NOT EXISTS poty_phase_update AFTER UPDATE ON poty_awards BEGIN
  UPDATE poty_state SET stamp=stamp+1 WHERE id=1;
END;
CREATE TRIGGER IF NOT EXISTS poty_new_award AFTER INSERT ON poty_awards BEGIN
  UPDATE poty_state SET stamp=stamp+1 WHERE id=1;
END;

-- Editable starting programme. Hosts decide what opens for nominations.
INSERT OR IGNORE INTO poty_awards(id,category,title,description,kind) VALUES
(1,'Communication Ustaads','Sabse Gyaani','Has a view on everything. Occasionally even before the case is distributed.','single'),
(2,'Communication Ustaads','Fevicol ka Jod','The person who kept this batch together across time zones and phone upgrades.','single'),
(3,'Communication Ustaads','Most Likely to Go Viral','One voice note away from a million forwards.','single'),
(4,'Communication Ustaads','Read and Never Whispered','Reads every message. Replies once a leap year.','single'),
(5,'Batch Jodis','Laila Majnu','The duo whose story deserves its own Hindi movie.','pair'),
(6,'Batch Jodis','We Are Still Just Friends','Two people. One running joke. Twenty years of impeccable timing.','pair'),
(7,'The Transformers','Benjamin Button','Somehow looks younger at every reunion.','single'),
(8,'The Transformers','Couch to Coach','From skipping PT to organising the Sunday long run.','single'),
(9,'The Transformers','Silver Fox','Makes the rest of us reconsider the hair dye.','single'),
(10,'The Transformers','Who Is This Person?','The greatest then-and-now double take of the weekend.','single'),
(11,'Trail Blazers','Creative Ustaad','Turns a blank canvas, a mic or a camera into pure magic.','single'),
(12,'Trail Blazers','Social Impact Champion','Spends weekends making someone else’s Monday better.','single'),
(13,'Trail Blazers','Nitish Kumar','Has switched sides more often than the T-Nite judges can keep track of.','single'),
(14,'Trail Blazers','Batch Buddha','The calm voice in a group chat with 247 unread messages.','single'),
(15,'Trail Blazers','Comeback King','Went off the radar. Came back with the best story.','single'),
(16,'Trail Blazers','Peepesh','The batch insider who always knows the story behind the story.','single'),
(17,'Trail Blazers','Reunion Gods','The person who made Jaipur happen while the rest of us were still discussing dates.','single'),
(18,'Dorm/Section Battles','Best Dorm by Turnout','Highest share of the dorm on the confirmed reunion list.','dorm_pct'),
(19,'Dorm/Section Battles','Best Dorm by Headcount','Most confirmed classmates from one dorm. No plus-ones in this count.','dorm_count'),
(20,'Dorm/Section Battles','Asli T-Nite Champions','The winning section, as called by the T-Nite judges.','section');
