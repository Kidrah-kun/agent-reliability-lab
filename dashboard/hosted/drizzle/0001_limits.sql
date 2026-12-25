CREATE TABLE request_limits (
 owner TEXT NOT NULL,
 bucket TEXT NOT NULL,
 start INTEGER NOT NULL,
 hits INTEGER NOT NULL,
 PRIMARY KEY(owner,bucket)
);
--> statement-breakpoint
ALTER TABLE agents ADD COLUMN revision TEXT;
