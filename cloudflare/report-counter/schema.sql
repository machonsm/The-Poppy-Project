CREATE TABLE IF NOT EXISTS report_download_counts (
  report_id TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('pl', 'en')),
  day TEXT NOT NULL,
  downloads INTEGER NOT NULL DEFAULT 0 CHECK (downloads >= 0),
  PRIMARY KEY (report_id, language, day)
);

-- Totals can also be checked in the private D1 console:
-- SELECT language, SUM(downloads) AS downloads
-- FROM report_download_counts GROUP BY language;
