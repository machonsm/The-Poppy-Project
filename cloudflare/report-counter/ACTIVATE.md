# Activation checklist

Do not enable the GitHub variable until all dashboard setup steps in README.md are complete and the controller has reviewed the described provider/data processing configuration.

1. Check the provided Worker is the staging service and still bound to the dedicated staging D1 database.
2. Run schema.sql, deploy worker.mjs, set a strong STATS_TOKEN secret, and disable automatic application logs. No secret belongs in GitHub frontend variables or URLs.
3. Confirm /health is HTTP 200 with ready=true and all three checks true. Confirm unauthenticated /api/stats is HTTP 401.
4. Open /stats and enter the password privately; note the starting PL/EN totals.
5. Configure only the preview repository variable STAGING_REPORT_COUNTER_URL with the approved Worker origin. Publish the preview; the policy and provider entry activate with it in PL/EN.
6. Reject optional cookies and download through the PL button and cover, then EN. Check the received PDF bytes/filenames, X-Poppy-Counter headers, and exact aggregate increments. Test requests are part of the staging totals.
7. Check HEAD, Range/resume, prefetch, health and stats requests do not increase totals. Verify failed source responses do not increase totals, and database failure keeps the PDF accessible with an unavailable status.
8. After Analytics acceptance, confirm one GA4 report_download per click with explicit PL/EN, alongside the independent server increment. No GA4 event should be emitted after rejection.
9. Keep the production repository, production Worker/database and production consent configuration unchanged.

Counts cover requests through this service, not direct source-PDF URLs or all copies shared elsewhere. They are not unique people or confirmed complete file saves. Bot/repeat traffic and service limits/failures affect totals. Monitor the Worker and D1 limits; no implementation can promise an exact universal download count.
