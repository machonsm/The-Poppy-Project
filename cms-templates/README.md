# Poppy content workbook — test setup

These CSVs are filled with the existing website content: **Companies.csv** (41 companies), **Events.csv** (36 events) and **Resources.csv** (45 resources). They contain only fields intended for the website. No founder details or internal company notes are exported.

## Create your test workbook

1. Create a new Google spreadsheet named **Poppy CMS — TEST**.
2. Import each CSV using **File → Import → Upload → Insert new sheet(s)**. Rename the three tabs **Companies**, **Events**, **Resources**.
3. Keep row 1 as the column headers. Do not rename the headers. Sorting rows is fine.
4. Open each tab and copy its URL, including the `gid` parameter. These are three different URLs in the same workbook.
5. Give both founders editing access. Once the Google service account is set up, share the workbook with its email as **Viewer**. The workbook can remain private.

In the test workbook only, add status dropdowns for **draft**, **published**, **archived** in Events and Resources. The staging import can show draft and published entries; archived entries are omitted. A future production import must exclude drafts. Do not put personal notes in the public text columns.

## Events

Each event has a permanent `id`. Keep it when editing. Give new events a unique value, e.g. `event-warsaw-meeting-2027`.

- `title_pl`, `title_en`: the title shown on each language version.
- `date`, `end_date`: use full timestamps including timezone, e.g. `2027-04-10T09:00:00+02:00`. Format these columns as **Plain text** before editing; Google Sheets must not convert them into locale-specific date strings. End date is optional except for ongoing calls.
- `ongoing`: `TRUE` or `FALSE`.
- `location_pl`, `location_en`: city/country or Online.
- `region`: `poland`, `europe`, `world`, `online`.
- `category_pl`, `category_en`, `description_pl`, `description_en`: plain text; HTML is not needed.
- `url`: full registration/organiser link.
- `image_url`: Drive image sharing link, direct public HTTPS image URL, or an existing local path such as `/events/slush-2026.webp`. An event can have no image.
- `image_alt_pl`, `image_alt_en`: short descriptions for accessibility.
- `image_fit`: `cover` (fills/crops the frame) or `contain` (shows the full image).

Existing English translations have been preserved where available. Some old event titles, categories and descriptions were shared across both language versions; the exported English fields repeat those existing values. Review and translate them as needed — the importer does not invent translations.

## Resources

- Keep each existing `id`; the website's filters and links depend on it. New example: `report-menopause-2027`.
- `years`: publication year(s), separated by semicolons, e.g. `2026;2027`.
- `topics`: choose one or more codes from the list below, separated by semicolons.
- `document_language`: `pl`, `en`, `other` describes the actual report, not the translated website text.
- `geography`: `poland` or `global`.
- `url_pl`, `url_en`: destination links. They can be identical if only one report language exists.
- Fill the PL/EN titles and descriptions and the publisher.
- `image_url`: the original cover/screenshot image, using the same options as events. A resource needs a cover.
- Use `image_fit=contain` to show a complete cover. The optional `image_position` (e.g. `50% 0%`) and `image_background` (e.g. `#ffffff`) preserve the existing artwork layout; they can usually be left empty for a new entry.

Topic codes:

`rynek-femtech`; `inwestycje`; `innowacje-badania`; `dane-ai`; `system-opieki`; `profilaktyka-diagnostyka`; `menstruacja`; `menopauza`; `zdrowie-seksualne-reprodukcyjne`; `zdrowie-w-pracy`; `prawa-rownosc`; `edukacja-komunikacja`; `piersi-onkologia`; `choroby-przewlekle`; `zdrowie-psychiczne`.

## Companies

Keep `Startup`, `Group`, `Category`, `Sub-Category`, `Location`, `Website`. Only **FemTech in PL** rows are imported. A missing location defaults to Warsaw and is labelled as a default. A missing website leaves a non-clickable listing. New towns need verified map coordinates before they can receive a pin; the company remains listed in the meantime.

## Covers folder

Create a folder **Poppy CMS — TEST Covers**, shared with both founders as editors and the build service account as Viewer. Upload covers directly into this folder (not nested subfolders). Paste each file's **Share → Copy link** address into `image_url`. The importer verifies that the image is inside this selected folder, reads the original bytes, and bundles a local copy with the website. It does not generate artwork or publish your Drive credentials.

JPG, PNG, WebP and AVIF are supported, up to 15 MB and 40 million pixels. A PDF or a Drive folder link is not a cover image. Existing local-image paths in the templates remain valid without uploading those images again.

## Publishing

Editing Sheets/Drive does not immediately update the preview. In the **poppy-staging** repository, open **Actions → Publish Poppy staging → Run workflow** to rebuild, or wait for the daily scheduled refresh. A failed import/build keeps the previously deployed preview available. Error messages include the tab, row and field where possible.

The staging URL is a public GitHub Pages site. Only use content you are comfortable sharing there; search-engine exclusion is not password protection. The original Google workbook/folder can still stay private. Nothing is automatically copied to the production workbook or the live website.
