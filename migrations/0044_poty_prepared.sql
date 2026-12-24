-- The host's slate is configuration. Sample votes and trial shortlists are separate.
ALTER TABLE poty_awards ADD COLUMN prepared TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(prepared));
-- Also protects preloaded drafts when the one-time launch opens other nominations.
CREATE TRIGGER IF NOT EXISTS poty_keep_prepared_private
AFTER UPDATE OF phase ON poty_awards
WHEN NEW.phase='nominations' AND NEW.prepared!='[]'
BEGIN
  UPDATE poty_awards SET phase='draft' WHERE id=NEW.id;
END;
