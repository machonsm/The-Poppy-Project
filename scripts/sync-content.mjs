import { readFile, writeFile, rename } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { readCsv } from './cms-csv.mjs';
import { readSheetCsv } from './cms-google.mjs';
import { importImage } from './cms-media.mjs';

export const eventHeaders = ['id','status','title_pl','title_en','date','end_date','ongoing','location_pl','location_en','region','category_pl','category_en','description_pl','description_en','url','image_url','image_alt_pl','image_alt_en','image_fit'];
export const resourceHeaders = ['id','status','title_pl','title_en','publisher','years','topics','document_language','geography','url_pl','url_en','description_pl','description_en','image_url','image_alt_pl','image_alt_en','image_fit','image_position','image_background'];
export const topics = ['rynek-femtech','inwestycje','innowacje-badania','dane-ai','system-opieki','profilaktyka-diagnostyka','menstruacja','menopauza','zdrowie-seksualne-reprodukcyjne','zdrowie-w-pracy','prawa-rownosc','edukacja-komunikacja','piersi-onkologia','choroby-przewlekle','zdrowie-psychiczne'];

function required(row, field) {
  const value = row[field]?.trim();
  if (!value) throw new Error(`missing ${field}`);
  return value;
}
function choice(value, allowed, field) {
  if (!allowed.includes(value)) throw new Error(`${field} must be one of: ${allowed.join(', ')}`);
  return value;
}
function webLink(value, field) {
  let url;
  try { url = new URL(value); } catch { throw new Error(`${field} must be a full http(s) URL`); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error(`${field} must be a full http(s) URL without credentials`);
  return url.href;
}
function date(value, field) {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(Z|[+-]\d{2}:\d{2})$/);
  if (!match || !Number.isFinite(Date.parse(value))) throw new Error(`${field} must include time and timezone, e.g. 2027-04-10T09:00:00+02:00`);
  const [, y, m, d, h, minute, second = '0', zone] = match;
  const calendar = new Date(Date.UTC(+y, +m - 1, +d));
  if (calendar.getUTCFullYear() !== +y || calendar.getUTCMonth() !== +m - 1 || calendar.getUTCDate() !== +d || +h > 23 || +minute > 59 || +second > 59 || (zone !== 'Z' && (+zone.slice(1, 3) > 14 || +zone.slice(4) > 59 || (+zone.slice(1, 3) === 14 && +zone.slice(4) !== 0)))) throw new Error(`${field} is not a real date/time`);
  return value;
}
function boolean(value) {
  if (!value) return false;
  choice(value.toLowerCase(), ['true', 'false'], 'ongoing');
  return value.toLowerCase() === 'true';
}
function list(value) { return value.split(';').map(item => item.trim()).filter(Boolean); }

function selectedRows(csv, expectedHeaders, includeDrafts) {
  const table = readCsv(csv);
  for (const header of expectedHeaders) if (!table.headers.includes(header)) throw new Error(`Missing column: ${header}`);
  if (!table.rows.length) throw new Error('Sheet is empty; saved content is preserved');
  const ids = new Set();
  const selected = table.rows.map((row, i) => {
    try {
      const id = required(row, 'id');
      if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(id)) throw new Error('id must use lowercase letters, numbers and hyphens (maximum 80 characters)');
      if (ids.has(id)) throw new Error(`duplicate id: ${id}`);
      ids.add(id);
      choice(row.status, ['draft', 'published', 'archived'], 'status');
      return { ...row, rowNumber: i + 2 };
    } catch (error) { throw new Error(`Row ${i + 2}: ${error.message}`); }
  }).filter(row => row.status === 'published' || (includeDrafts && row.status === 'draft'));
  if (!selected.length) throw new Error('No publishable rows; saved content is preserved. Keep at least one published entry, or include drafts on staging.');
  return selected;
}

export async function convertEvents(csv, { includeDrafts = false, image = importImage } = {}) {
  const entries = [];
  for (const row of selectedRows(csv, eventHeaders, includeDrafts)) {
    try {
      const start = date(required(row, 'date'), 'date');
      const end = row.end_date ? date(row.end_date, 'end_date') : undefined;
      if (end && Date.parse(end) < Date.parse(start)) throw new Error('end_date is before date');
      const ongoing = boolean(row.ongoing);
      if (ongoing && !end) throw new Error('ongoing entries need end_date');
      const entry = {
        id: row.id, title: required(row, 'title_pl'), titleEn: required(row, 'title_en'), date: start,
        ...(end ? { endDate: end } : {}), ...(ongoing ? { ongoing: true } : {}),
        location: required(row, 'location_pl'), locationEn: required(row, 'location_en'),
        region: choice(row.region, ['poland', 'europe', 'world', 'online'], 'region'),
        category: required(row, 'category_pl'), categoryEn: required(row, 'category_en'),
        description: required(row, 'description_pl'), descriptionEn: required(row, 'description_en'),
        url: webLink(required(row, 'url'), 'url')
      };
      if (row.image_url) {
        const media = await image(row.image_url);
        Object.assign(entry, { image: media.src, imageFit: choice(row.image_fit || 'cover', ['cover', 'contain'], 'image_fit'), imageAlt: row.image_alt_pl || entry.title, imageAltEn: row.image_alt_en || entry.titleEn });
      }
      entries.push(entry);
    } catch (error) { throw new Error(`Events row ${row.rowNumber} (${row.id}): ${error.message}`); }
  }
  return entries;
}

export async function convertResources(csv, { includeDrafts = false, image = importImage } = {}) {
  const resources = [], resourceMetadata = {};
  for (const row of selectedRows(csv, resourceHeaders, includeDrafts)) {
    try {
      const years = [...new Set(list(required(row, 'years')))];
      if (years.some(year => !/^\d{4}$/.test(year) || +year < 1900 || +year > 2200)) throw new Error('years must contain four-digit years separated by semicolons');
      const selectedTopics = [...new Set(list(required(row, 'topics')))];
      selectedTopics.forEach(topic => choice(topic, topics, 'topics'));
      const geography = choice(row.geography, ['poland', 'global'], 'geography');
      const title = { pl: required(row, 'title_pl'), en: required(row, 'title_en') };
      const href = { pl: webLink(required(row, 'url_pl'), 'url_pl'), en: webLink(required(row, 'url_en'), 'url_en') };
      const media = await image(required(row, 'image_url'));
      const fit = choice(row.image_fit || 'contain', ['contain', 'cover'], 'image_fit');
      if (row.image_position && !/^\d{1,3}% \d{1,3}%$/.test(row.image_position)) throw new Error('image_position must contain two percentages, e.g. 50% 0%');
      if (row.image_background && !/^#[a-fA-F0-9]{3}(?:[a-fA-F0-9]{3})?$/.test(row.image_background)) throw new Error('image_background must be a hex colour, e.g. #ffffff');
      resources.push({
        id: row.id, category: geography, publisher: required(row, 'publisher'), title, href,
        description: { pl: required(row, 'description_pl'), en: required(row, 'description_en') },
        cover: { ...media, source: href.pl, ...(fit === 'contain' ? { fit } : {}), ...(row.image_position ? { position: row.image_position } : {}), ...(row.image_background ? { background: row.image_background } : {}), alt: { pl: row.image_alt_pl || title.pl, en: row.image_alt_en || title.en } }
      });
      resourceMetadata[row.id] = { years: years.map(Number), topics: selectedTopics, geography, documentLanguage: choice(row.document_language, ['pl','en','other'], 'document_language') };
    } catch (error) { throw new Error(`Resources row ${row.rowNumber} (${row.id}): ${error.message}`); }
  }
  return { resources, resourceMetadata };
}

export async function syncContent({ env = process.env, loadCsv = readSheetCsv, image = importImage, target = new URL('../data/cms-content.json', import.meta.url) } = {}) {
  const eventsUrl = env.CMS_EVENTS_SHEET_URL, resourcesUrl = env.CMS_RESOURCES_SHEET_URL;
  if (!eventsUrl && !resourcesUrl) { console.log('CMS sheets are not connected yet; using saved website content.'); return; }
  if (env.CMS_INCLUDE_DRAFTS === 'true' && env.NEXT_PUBLIC_SITE_ENV !== 'staging') throw new Error('Draft imports are only allowed on staging');
  const includeDrafts = env.CMS_INCLUDE_DRAFTS === 'true';
  const previous = JSON.parse(await readFile(target, 'utf8'));
  const result = { ...previous };
  // Complete validation/media downloads before replacing either dataset.
  if (eventsUrl) result.events = await convertEvents(await loadCsv(eventsUrl), { includeDrafts, image });
  if (resourcesUrl) Object.assign(result, await convertResources(await loadCsv(resourcesUrl), { includeDrafts, image }));
  const temp = new URL(target.href + '.tmp');
  await writeFile(temp, JSON.stringify(result, null, 2) + '\n');
  await rename(temp, target);
  console.log(`CMS import completed: ${result.events?.length ?? 'saved'} events, ${result.resources?.length ?? 'saved'} resources.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) syncContent().catch(error => { console.error(error.message); process.exitCode = 1; });
