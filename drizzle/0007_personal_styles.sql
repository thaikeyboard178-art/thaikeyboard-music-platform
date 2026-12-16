CREATE TABLE style_limits(owner TEXT PRIMARY KEY, slots INTEGER NOT NULL CHECK(slots>=0));
--> statement-breakpoint
CREATE TABLE style_personal(id TEXT PRIMARY KEY, owner TEXT NOT NULL, head INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE INDEX style_slots ON style_personal(owner,deleted);
--> statement-breakpoint
CREATE TABLE style_versions(id TEXT NOT NULL REFERENCES style_personal(id), rev INTEGER NOT NULL, origin_id TEXT, origin_rev INTEGER, category TEXT NOT NULL REFERENCES style_categories(id), summary TEXT NOT NULL, payload TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(id,rev), FOREIGN KEY(origin_id,origin_rev) REFERENCES style_revisions(style_id,revision));
--> statement-breakpoint
CREATE TABLE style_stars(owner TEXT NOT NULL, id TEXT NOT NULL, PRIMARY KEY(owner,id));
--> statement-breakpoint
CREATE TABLE style_submissions(ticket TEXT PRIMARY KEY,id TEXT NOT NULL,rev INTEGER NOT NULL,submitted INTEGER NOT NULL,consent TEXT NOT NULL,decision TEXT, UNIQUE(id,rev), FOREIGN KEY(id,rev) REFERENCES style_versions(id,rev));
