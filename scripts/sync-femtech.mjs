import { readFile, writeFile, rename } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { readSheetCsv } from './cms-google.mjs';

export const sheetUrl = process.env.CMS_COMPANIES_SHEET_URL || (process.env.NEXT_PUBLIC_SITE_ENV === 'staging' ? null : 'https://docs.google.com/spreadsheets/d/1MBOANy-mZr0048oues8dcnrys_oxH51uO499BNJtUzQ/export?format=csv&gid=0');
export function parseCsv(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') { if (quoted && text[i + 1] === '"') { cell += '"'; i++; } else quoted = !quoted; }
    else if (!quoted && (c === ',' || c === '\n')) { row.push(cell.trim()); cell = ''; if (c === '\n') { rows.push(row); row = []; } }
    else cell += c;
  }
  if (quoted) throw new Error('Incomplete CSV');
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  const headers = rows.shift()?.map(x => x.replace(/^\uFEFF/, '')) ?? [];
  for (const key of ['Group', 'Category', 'Sub-Category', 'Location', 'Website']) if (!headers.includes(key)) throw new Error(`Missing column: ${key}`);
  if (!headers.includes('Column 1') && !headers.includes('Startup')) throw new Error('Missing company names');
  return rows.filter(r => r.some(Boolean)).map(r => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ''])));
}
const slug = value => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const translations = {
  'Płodność i planowanie rodziny': 'Fertility & family planning',
  'Ciąża, poród i połóg': 'Pregnancy, birth & postpartum',
  'Endometrioza i choroby pokrewne': 'Endometriosis & related conditions',
  'Menopauza': 'Menopause', 'Onkologia': 'Oncology',
  'Zdrowie dna miednicy': 'Pelvic floor health',
  'Zdrowie hormonalne i holistyczne (w tym PCOS i choroby przewlekłe)': 'Hormonal & holistic health (including PCOS & chronic conditions)',
  'Zdrowie menstruacyjne i intymne': 'Menstrual & intimate health',
  'Zdrowie psychiczne i dobrostan': 'Mental health & wellbeing',
  'Biofarmaceutyki: Leki i terapie skierowane do kobiet': 'Biopharmaceuticals: Medicines and therapies for women',
  'Diagnostyka: Narzędzia do wykrywania, monitorowania i diagnozowania': 'Diagnostics: Detection, monitoring and diagnostic tools',
  'Modele hybrydowe: Produkty fizyczne połączone z usługami cyfrowymi lub opieką': 'Hybrid models: Physical products combined with digital services or care',
  'Urządzenia: Medyczne urządzenia i sprzęt diagnostyczny / terapeutyczny': 'Devices: Medical devices and diagnostic / therapeutic equipment',
  'Usługi technologiczne: Cyfrowe rozwiązania zdrowotne i aplikacje': 'Technology services: Digital health solutions and apps',
  'Inne': 'Other'
};
const cities = { warsaw: 'warszawa', warszawa: 'warszawa', olsztyn: 'olsztyn', krakow: 'krakow', poznan: 'poznan', szczecin: 'szczecin', gdansk: 'gdansk', radom: 'radom', wroclaw: 'wroclaw', katowice: 'katowice', pulawy: 'pulawy', wtelno: 'wtelno', ploty: 'ploty' };
export function convert(rows, previous = []) {
  const sectors = new Map(), categories = new Map(), ids = new Set();
  const label = (value, target) => { const pl = value || 'Inne', id = slug(pl); target.set(id, { id, label: { pl, en: translations[pl] ?? pl } }); return id; };
  const companies = rows.filter(r => r.Group === 'FemTech in PL').map(r => {
    const name = (r.Startup || r['Column 1'] || '').trim();
    if (!name) throw new Error('Empty Polish company name');
    const id = previous.find(c => c.name === name)?.id ?? slug(name);
    if (!id || ids.has(id)) throw new Error(`Duplicate company: ${name}`);
    ids.add(id);
    const assumedLocation = !r.Location.trim();
    const location = assumedLocation ? 'Warszawa' : r.Location.replace(/Warsaw/g, 'Warszawa');
    const cityId = cities[slug(location.split(',')[0])] ?? null;
    if (!cityId) console.warn(`Unmapped city for ${name}: ${location}. Company remains in the list.`);
    let website = null;
    if (r.Website.trim()) {
      const raw = r.Website.trim();
      const url = new URL(/^[a-z]+:/i.test(raw) ? raw : `https://${raw}`);
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error(`Invalid website for ${name}`);
      for (const key of [...url.searchParams.keys()]) if (key.startsWith('utm_') || key === 'fbclid') url.searchParams.delete(key);
      website = url.href;
    }
    return { id, name, group: 'poland', cityId, location: { pl: location, en: location.replace(/Warszawa/g, 'Warsaw') }, assumedLocation, sectorId: label(r['Sub-Category'], sectors), categoryId: label(r.Category, categories), website };
  });
  if (!companies.length) throw new Error('No Polish companies found; preserving saved data');
  return { sectors: [...sectors.values()], categories: [...categories.values()], companies };
}
export async function sync() {
  if (!sheetUrl) { console.log('Test company sheet is not connected yet; using the saved company directory.'); return; }
  const target = new URL('../data/femtech-directory.json', import.meta.url);
  const previous = JSON.parse(await readFile(target, 'utf8'));
  const result = convert(parseCsv(await readSheetCsv(sheetUrl)), previous.companies);
  // Only the allowlisted public fields above ever reach the static website.
  const temp = new URL('../data/femtech-directory.json.tmp', import.meta.url);
  await writeFile(temp, JSON.stringify(result, null, 2) + '\n');
  await rename(temp, target);
  console.log(`Updated ${result.companies.length} Polish companies from Google Sheets.`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) sync().catch(error => { console.error(error.message); process.exitCode = 1; });
