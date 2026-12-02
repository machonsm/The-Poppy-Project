# Report counter activation

## Production setup

1. Create a separate D1 database for production, such as `poppy-report-downloads`. Run [schema.sql](schema.sql) in its Console and bind the database to the Worker as `DB`.
2. Create the Worker `poppy-report-counter` on the existing `joinpoppypl.workers.dev` subdomain. In Variables and Secrets, set the text variable `REPORT_COUNTER_ENV` to `production` and add a secret named `STATS_TOKEN` with a strong random password of at least 32 characters. Keep invocation logs disabled.
3. Paste [worker.mjs](worker.mjs) into the Worker's code editor and deploy. Open `/health` and check for `environment: "production"`, `ready: true`, and all three checks set to true. Use `/stats` to see totals for PL and EN.
4. On the main GitHub repository, set the Actions variable `REPORT_COUNTER_URL` to the approved Worker origin and run the production Pages workflow. The workflow checks both PDF attachments before deploying. Without the variable it uses direct PDF links from GitHub Pages.
5. Test the report button after denying optional analytics. Check that the download starts directly and that the correct language total increased. A test download adds to the total.

The Worker reads the live report manifest on `joinpoppy.pl`. Rebuilding with replacement PDFs updates the files it serves while keeping existing PL and EN totals for this report.

## Archived staging setup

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
