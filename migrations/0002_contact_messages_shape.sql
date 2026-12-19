-- The owner's inbox reads shipsite_contact_messages as
-- (id "msg_" + 16 hex, path, payload JSON with name, email and message,
-- created_at). The launch table stored flat columns instead; keep every
-- message already stored and fold it into the payload shape.
ALTER TABLE shipsite_contact_messages RENAME TO shipsite_contact_messages_old;
CREATE TABLE shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO shipsite_contact_messages (id, path, payload, created_at)
SELECT 'msg_' || lower(hex(randomblob(8))),
       NULL,
       json_object('name', '', 'email', email, 'message', message),
       created_at
FROM shipsite_contact_messages_old;
DROP TABLE shipsite_contact_messages_old;
