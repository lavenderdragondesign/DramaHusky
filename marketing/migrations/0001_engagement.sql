-- 0001_engagement.sql — D1 schema for the engagement table.
-- Preserves the existing table exactly (same columns, same composite
-- primary key). Apply against the EXISTING analytics database that holds
-- engagement history; IF NOT EXISTS keeps the migration idempotent and
-- must never drop or recreate the table.
--
-- Metric semantics (do not relabel):
--   favorite counts are NET add-minus-remove event actions, NOT unique
--   people. share counts recorded share clicks/intent, NOT confirmed
--   posts. See marketing/src/events.js.

CREATE TABLE IF NOT EXISTS engagement (
  day TEXT NOT NULL,
  product TEXT NOT NULL,
  kind TEXT NOT NULL,
  platform TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (day, product, kind, platform)
);
