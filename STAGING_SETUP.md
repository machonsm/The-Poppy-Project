# Poppy staging and Sheets/Drive CMS

Prepared on the `staging` branch. The live `main` branch and `joinpoppy.pl` are not changed by local work on this branch.

## Separate preview repository

Use a second GitHub repository named **machonsm/poppy-staging**. It hosts the preview; the original **machonsm/The-Poppy-Project** remains the source repository. The preview URL, after successful deployment, will be:

`https://machonsm.github.io/poppy-staging/`

The two workflows are guarded by repository and branch name:

- `pages.yml` only builds production in **machonsm/The-Poppy-Project**, branch **main**.
- `staging.yml` only builds the preview in **machonsm/poppy-staging**, branch **main**.

Create the second repository empty, then configure **Settings → Pages → Source: GitHub Actions**. Do not add the live custom domain to this repository.

After committing the reviewed staging work locally:

```powershell
git push -u origin staging
git remote add preview https://github.com/machonsm/poppy-staging.git
git push preview staging:main
```

If the `preview` remote already exists, check it with `git remote -v` instead of adding it again. Normal preview updates use `git push preview staging:main`. No force push is needed. The staging source branch is not merged to production until approved.

## Create the test workbook and folder

Follow [cms-templates/README.md](cms-templates/README.md). The filled CSV files preserve 41 companies, 36 events and 45 resources. Existing content stays available if the new source URLs have not yet been configured.

## One-time Google access

To read a private test workbook and covers folder during GitHub builds:

1. Create/select a Google Cloud project and enable **Google Sheets API** and **Google Drive API**.
2. Create a dedicated service account for the CMS build. No domain-wide delegation or Google Cloud project-wide Editor role is needed to read shared files.
3. Share only the test workbook and test covers folder with that service account's email as **Viewer**. Keep the existing production sources unchanged.
4. Create a JSON service-account key for this build and add its contents directly to a GitHub Actions secret named `STAGING_GOOGLE_SERVICE_ACCOUNT_JSON` in **poppy-staging**. Do not send the key in chat, commit it, put it in a Sheet cell, or use a `NEXT_PUBLIC_` variable for it.
5. If your Google organisation blocks service-account keys or external sharing, stop at that step; use an administrator-approved credential method rather than making the folder public to bypass the restriction.

The importer uses Google's official auth library and read-only Sheets/Drive scopes. Folder membership is checked for each Drive image before downloading. Only referenced image files are copied into the build; no Drive credentials or unrelated files are included in the website.

## Secrets in the preview repository

Go to **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Value |
| --- | --- |
| `STAGING_COMPANIES_SHEET_URL` | Link to Companies tab, including its gid |
| `STAGING_EVENTS_SHEET_URL` | Link to Events tab, including its gid |
| `STAGING_RESOURCES_SHEET_URL` | Link to Resources tab, including its gid |
| `STAGING_DRIVE_FOLDER_ID` | ID after `/folders/` in the test covers folder URL |
| `STAGING_GOOGLE_SERVICE_ACCOUNT_JSON` | Service-account JSON credentials |

For Analytics, use **Settings → Secrets and variables → Actions → Variables → New repository variable** and set `STAGING_GA_MEASUREMENT_ID` to the separate testing property's measurement ID. This is a public configuration ID, not a private key. The workflow also supports a secret with that name for compatibility; a variable takes priority. Leave it unset until the testing property exists. Staging disables the production GA ID and GoatCounter. With a valid test ID, Analytics loads only after consent and uses debug mode so you can inspect events in the test property's DebugView. The live `G-ECRT7MG1R3` ID is rejected by staging.

Then open **Actions → Publish Poppy staging → Run workflow**. The build validates content, downloads original cover images, exports the site and publishes the preview. A missing configuration initially uses saved content; a configured but invalid source fails the build before deployment. Daily refreshes run at 06:45 UTC, subject to GitHub scheduling delays.

The tab URLs can be saved before Google access is configured. In **Actions → Variables**, `STAGING_CMS_ENABLED` stays unset/`false` while setup is pending, so scheduled builds continue to use the saved content. After the service account has Viewer access and its credentials have been added, set `STAGING_CMS_ENABLED` to `true` to activate imports, then run the staging workflow. Add the covers folder ID before using Drive image links. Enabling imports with missing permissions makes the build fail rather than publishing partial content.

## Local checks

### Optional independent report counter

The Cloudflare Worker, D1 schema, dashboard instructions and activation checklist are in [cloudflare/report-counter/README.md](cloudflare/report-counter/README.md). The prepared staging service is `https://poppy-report-counter-staging.joinpoppypl.workers.dev`.

Keep `STAGING_REPORT_COUNTER_URL` unset until the Worker has its SQL table, DB binding, protected stats password and verified platform logging settings. A build-time health check rejects Hello World, missing sources/schema/password or an unapproved origin. The public PDF manifest is published regardless of counter activation, so the Worker can verify its source before switching the website links. With the setting enabled, only staging report links use the Worker; PL/EN privacy text and the Cloudflare provider entry activate together. GA4 remains separately consent-gated. Do not reuse staging counts, password or database for production.

### Featured report PDFs

Add the approved Google Drive **file sharing links** as repository secrets `STAGING_REPORT_PL_DRIVE_URL` and `STAGING_REPORT_EN_DRIVE_URL` in **poppy-staging**. For private files, enable Google Drive API and share them with the existing service account as Viewer. Already-public test PDFs can be read anonymously if authenticated access is unavailable (403/404); the importer never changes sharing permissions. Login/confirmation pages are rejected. Only these two explicitly selected IDs are fetched; no report-folder listing is needed.

The staging build downloads both PDFs before enabling their links. It validates PDF format, size (maximum 50 MiB each), Drive size/checksum when authenticated metadata is available, and separate PL/EN file IDs. The original bytes are copied into `public/report-downloads/` with content hashes in the filenames; the generated `data/report-downloads.json` holds local public paths, sizes and SHA-256 hashes. No Drive credentials or private source links are shipped to visitors. A failed import stops deployment and preserves the previous website. Both source links must be present; without either link configured, the report remains pending.

Downloads then use native same-origin links, independent of cookie consent. The `report_download` event still requires Analytics consent and records the PDF language and button/cover placement. Staging sends Analytics only to `G-45Z9GGF5GD`. Run `node --test scripts/sync-report.test.mjs` for import validation and `POPPY_TEST_SCENARIO=staging-analytics` with the browser harness for consent/event checks. Actual PDF retrieval and Google endpoint receipt must be checked separately; an accepted network request is not proof of receipt in the GA account UI.

For local use, set `REPORT_PL_DRIVE_URL`, `REPORT_EN_DRIVE_URL`, `NEXT_PUBLIC_SITE_ENV=staging` and the existing Google credential configuration, then run `node scripts/sync-report.mjs` before building. Do not commit imported PDF files, a generated manifest with unpublished files, or credentials. Production PDF importing is intentionally not enabled by this workflow.

```powershell
npm.cmd ci
node --test --test-isolation=none scripts/sync-content.test.mjs scripts/sync-femtech.test.mjs
```

For a local staging build:

```powershell
$env:NEXT_PUBLIC_SITE_ENV='staging'
$env:NEXT_PUBLIC_GA_MEASUREMENT_ID=''
$env:NEXT_PUBLIC_SITE_URL='http://localhost:3000'
npm.cmd run build
python -m http.server 3000 --bind 127.0.0.1 --directory out
```

Real Google imports need the source URLs and credentials. Set `CMS_GOOGLE_CREDENTIALS_FILE` to an untracked key file outside this repository for local use, or `GOOGLE_SERVICE_ACCOUNT_JSON` in a protected environment. The Node sync script does not automatically read Next.js `.env.local`; load the variables into the shell before running it. `.env.example` lists the supported names.

Run `node scripts/sync-content.mjs` to refresh events/resources, and `node scripts/sync-femtech.mjs` for companies, before building. Run `node scripts/export-cms-templates.mjs` to regenerate the CSV starting templates; this does not edit Google Sheets. Build-generated `data/cms-content.json` contains the selected records: do not commit a draft-filled snapshot or Drive-imported media to the production source branch.

## Production promotion, after approval

Merging code does not copy Sheets edits or Drive files between environments. Keep staging and production source URLs and folders separate. Review/copy approved entries to a production workbook/folder, keep `CMS_INCLUDE_DRAFTS` off, then configure the production import workflow and live Analytics ID. The initial production workflow does not read the new CMS sources automatically; that activation is a separate, reviewed launch change. The preview's noindex settings and disabled production counters are selected by environment, not manually removed before merging.

## References

- [Drive downloads](https://developers.google.com/workspace/drive/api/guides/manage-downloads)
- [Google service-account authentication](https://developers.google.com/identity/protocols/oauth2/service-account)
- [Google Sheets API concepts](https://developers.google.com/workspace/sheets/api/guides/concepts)
- [GitHub Pages custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
