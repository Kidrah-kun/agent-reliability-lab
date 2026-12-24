CREATE TABLE agents (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 owner TEXT NOT NULL, name TEXT NOT NULL COLLATE NOCASE,
 target TEXT NOT NULL, source TEXT NOT NULL,
 UNIQUE(owner,name), UNIQUE(owner,id)
);
--> statement-breakpoint
CREATE TABLE runs (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 owner TEXT NOT NULL, agent INTEGER NOT NULL,
 state TEXT NOT NULL, repeats INTEGER NOT NULL,
 started INTEGER NOT NULL, reason TEXT,
 done INTEGER NOT NULL DEFAULT 0, passed INTEGER NOT NULL DEFAULT 0,
 evidence TEXT NOT NULL DEFAULT '[]', suite TEXT NOT NULL,
 FOREIGN KEY(owner,agent) REFERENCES agents(owner,id)
);
--> statement-breakpoint
CREATE INDEX runs_owner ON runs(owner,id);
--> statement-breakpoint
CREATE UNIQUE INDEX running_owner ON runs(owner) WHERE state='running';
