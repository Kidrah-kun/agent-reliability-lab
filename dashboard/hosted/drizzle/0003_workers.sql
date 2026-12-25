CREATE TABLE local_workers (
 id INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT NOT NULL,
 token INTEGER NOT NULL REFERENCES developer_keys(id) ON DELETE CASCADE,
 name TEXT NOT NULL, framework TEXT NOT NULL, tools TEXT NOT NULL,
 session TEXT NOT NULL, seen INTEGER NOT NULL,
 UNIQUE(owner,name), UNIQUE(owner,id)
);
--> statement-breakpoint
CREATE TABLE local_jobs (
 id INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT NOT NULL,
 worker INTEGER NOT NULL, domain TEXT NOT NULL, started INTEGER NOT NULL,
 touched INTEGER NOT NULL, state TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0,
 actions TEXT NOT NULL DEFAULT '[]', results TEXT NOT NULL DEFAULT '[]',
 FOREIGN KEY(owner,worker) REFERENCES local_workers(owner,id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE UNIQUE INDEX one_local_job ON local_jobs(owner) WHERE state='running';
--> statement-breakpoint
CREATE INDEX local_history ON local_jobs(owner,id);
