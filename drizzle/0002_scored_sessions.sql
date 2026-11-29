CREATE TABLE scored_sessions (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT REFERENCES member_profiles(id),
  exam TEXT NOT NULL,
  level INTEGER NOT NULL CONSTRAINT scored_level CHECK (level BETWEEN 1 AND 6),
  started_at INTEGER NOT NULL,
  deck TEXT NOT NULL,
  answers TEXT NOT NULL DEFAULT '[]',
  revision INTEGER NOT NULL DEFAULT 0,
  finalized_at INTEGER,
  settlement TEXT
);
--> statement-breakpoint
CREATE INDEX scored_by_member ON scored_sessions(user_id, finalized_at);
