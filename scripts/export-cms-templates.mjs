import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import ts from 'typescript';
import { eventHeaders, resourceHeaders } from './sync-content.mjs';
import { writeCsv } from './cms-csv.mjs';

// Export existing editorial content, including stable IDs and filter metadata,
// so the editors can import filled CSV tabs instead of retyping the website.
async function readData(filename) {
  const absolute = path.resolve(filename);
  const require = createRequire(absolute);
  const code = ts.transpileModule(await readFile(absolute, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
  const evaluated = { exports: {} };
  const localRequire = name => name === '@/lib/site-path' ? { sitePath: value => value } : require(name);
  new Function('require', 'module', 'exports', code)(localRequire, evaluated, evaluated.exports);
  return evaluated.exports;
}

const { events } = await readData('data/events.ts');
const { resources } = await readData('data/resources.ts');
const { getResourceFilterMetadata } = await readData('data/resource-filters.ts');
const { englishLocations } = await readData('data/event-locations.ts');
const companies = JSON.parse(await readFile('data/femtech-directory.json', 'utf8'));
const destination = path.resolve('cms-templates');
await mkdir(destination, { recursive: true });
const eventRows = events.map((event, i) => ({
  id: event.id || `event-${String(i + 1).padStart(3, '0')}`, status: 'published',
  title_pl: event.title, title_en: event.titleEn || event.title, date: event.date,
  end_date: event.endDate || '', ongoing: event.ongoing ? 'TRUE' : 'FALSE',
  location_pl: event.location, location_en: event.locationEn || englishLocations[event.location] || event.location,
  region: event.region, category_pl: event.category, category_en: event.categoryEn || event.category,
  description_pl: event.description, description_en: event.descriptionEn || event.description,
  url: event.url, image_url: event.image || '', image_alt_pl: event.imageAlt || event.title,
  image_alt_en: event.imageAltEn || event.imageAlt || event.title, image_fit: event.imageFit || 'cover'
}));
const resourceRows = resources.map(resource => {
  const metadata = getResourceFilterMetadata(resource.id);
  return {
    id: resource.id, status: resource.hidden ? 'archived' : 'published', title_pl: resource.title.pl, title_en: resource.title.en,
    publisher: resource.publisher, years: metadata.years.join(';'), topics: metadata.topics.join(';'),
    document_language: metadata.documentLanguage, geography: metadata.geography,
    url_pl: resource.href.pl, url_en: resource.href.en, description_pl: resource.description.pl, description_en: resource.description.en,
    image_url: resource.cover.src, image_alt_pl: resource.cover.alt?.pl || resource.title.pl, image_alt_en: resource.cover.alt?.en || resource.title.en,
    image_fit: resource.cover.fit || 'cover', image_position: resource.cover.position || '', image_background: resource.cover.background || ''
  };
});
const companyRows = companies.companies.map(company => ({
  Startup: company.name, Group: 'FemTech in PL', Location: company.assumedLocation ? '' : company.location?.pl || '', Website: company.website || '',
  Category: companies.categories.find(item => item.id === company.categoryId)?.label.pl || '',
  'Sub-Category': companies.sectors.find(item => item.id === company.sectorId)?.label.pl || ''
}));
await writeFile(path.join(destination, 'Events.csv'), writeCsv(eventHeaders, eventRows));
await writeFile(path.join(destination, 'Resources.csv'), writeCsv(resourceHeaders, resourceRows));
await writeFile(path.join(destination, 'Companies.csv'), writeCsv(['Startup','Group','Category','Sub-Category','Location','Website'], companyRows));
console.log(`Exported ${eventRows.length} events, ${resourceRows.length} resources and ${companyRows.length} companies to cms-templates/.`);
