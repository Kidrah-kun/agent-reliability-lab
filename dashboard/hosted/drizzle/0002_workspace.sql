CREATE TABLE developer_keys (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 owner TEXT NOT NULL, label TEXT NOT NULL, scope TEXT NOT NULL,
 digest TEXT NOT NULL UNIQUE, prefix TEXT NOT NULL, expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX keys_by_owner ON developer_keys(owner,expires);
--> statement-breakpoint
CREATE TABLE shared_reports (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 owner TEXT NOT NULL, run INTEGER NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
 digest TEXT NOT NULL UNIQUE, expires INTEGER NOT NULL, UNIQUE(owner,run)
);
--> statement-breakpoint
CREATE TABLE schedules (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 owner TEXT NOT NULL, agent INTEGER NOT NULL, suite TEXT NOT NULL, repeats INTEGER NOT NULL,
 period INTEGER NOT NULL, next_at INTEGER NOT NULL, outcome TEXT NOT NULL DEFAULT 'Waiting',
 FOREIGN KEY(owner,agent) REFERENCES agents(owner,id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX due_schedules ON schedules(next_at);
--> statement-breakpoint
CREATE INDEX owner_schedules ON schedules(owner);
