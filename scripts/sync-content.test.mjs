import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { readCsv, writeCsv } from './cms-csv.mjs';
import { sheetCoordinates, driveFileId } from './cms-google.mjs';
import { importImage, localImagePath } from './cms-media.mjs';
import { convertEvents, convertResources, eventHeaders, resourceHeaders, syncContent } from './sync-content.mjs';
import ts from 'typescript';

const image = async () => ({ src: '/cms-media/example.png', width: 100, height: 150 });
const event = (overrides = {}) => ({ id:'event-test',status:'published',title_pl:'Spotkanie',title_en:'Meeting',date:'2027-04-10T09:00:00+02:00',end_date:'2027-04-11T17:00:00+02:00',ongoing:'FALSE',location_pl:'Warszawa',location_en:'Warsaw',region:'poland',category_pl:'Nauka',category_en:'Science',description_pl:'Opis',description_en:'Description',url:'https://example.com/event',image_url:'',...overrides });
const resource = (overrides = {}) => ({ id:'report-test',status:'published',title_pl:'Raport',title_en:'Report',publisher:'Poppy',years:'2026;2027',topics:'menopauza;zdrowie-w-pracy',document_language:'pl',geography:'poland',url_pl:'https://example.com/pl.pdf',url_en:'https://example.com/en.pdf',description_pl:'Opis',description_en:'Description',image_url:'https://drive.google.com/file/d/abcdefghij123/view',image_fit:'contain',...overrides });
const eventsCsv = rows => writeCsv(eventHeaders, rows);
const resourcesCsv = rows => writeCsv(resourceHeaders, rows);

test('Staging cannot fall back to production Analytics, even with a mistakenly supplied live ID', async () => {
  const code=ts.transpileModule(await readFile('lib/analytics-config.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
  for(const [env,expected] of [
    [{},'G-ECRT7MG1R3'],
    [{NEXT_PUBLIC_SITE_ENV:'staging'},null],
    [{NEXT_PUBLIC_SITE_ENV:'staging',NEXT_PUBLIC_GA_MEASUREMENT_ID:'G-ECRT7MG1R3'},null],
    [{NEXT_PUBLIC_SITE_ENV:'staging',NEXT_PUBLIC_GA_MEASUREMENT_ID:'G-TEST123'},'G-TEST123']
  ]) {
    const evaluated={exports:{}};
    new Function('process','module','exports',code)({env},evaluated,evaluated.exports);
    assert.equal(evaluated.exports.gaMeasurementId,expected);
    assert.equal(evaluated.exports.goatCounterEnabled,env.NEXT_PUBLIC_SITE_ENV!=='staging');
  }
});

test('CSV round trip preserves Polish text, quotes, multiline values and URLs', () => {
  const rows = [{name:'A, "B"',description:'Pierwszy\ndrugi wiersz',url:'https://example.com/?a=1&b=2'}];
  assert.deepEqual(readCsv(writeCsv(['name','description','url'],rows)).rows,rows);
  assert.throws(()=>readCsv('name,name\na,b'),/unique/);
  assert.throws(()=>readCsv('name\n"unfinished'),/Incomplete/);
});

test('Events retain bilingual values, timezone and explicit IDs; same URL is allowed for different events', async () => {
  const entries=await convertEvents(eventsCsv([event(),event({id:'event-second',title_pl:'Druga edycja'})]),{image});
  assert.equal(entries.length,2);
  assert.equal(entries[0].titleEn,'Meeting');
  assert.equal(entries[0].date,'2027-04-10T09:00:00+02:00');
  assert(!entries[0].image);
});

test('Published/draft/archived states obey the requested environment', async () => {
  const csv=eventsCsv([event(),event({id:'draft',status:'draft'}),event({id:'old',status:'archived'})]);
  assert.equal((await convertEvents(csv,{image})).length,1);
  assert.equal((await convertEvents(csv,{image,includeDrafts:true})).length,2);
  await assert.rejects(convertEvents(eventsCsv([event({status:'draft'})]),{image}),/No publishable/);
});

test('Reject malformed dates, missing translations, invalid links and duplicate IDs', async () => {
  for(const fields of [{date:'2027-02-30T09:00:00+02:00'},{date:'2027-04-10T09:00:00'},{end_date:'2026-01-01T00:00:00Z'},{title_en:''},{url:'javascript:alert(1)'},{ongoing:'TRUE',end_date:''}]) {
    await assert.rejects(convertEvents(eventsCsv([event(fields)]),{image}),/Events row 2/);
  }
  await assert.rejects(convertEvents(eventsCsv([event(),event()]),{image}),/duplicate id/);
});

test('Resources preserve PL/EN links, years, topics, document language and original cover fit', async () => {
  const result=await convertResources(resourcesCsv([resource({image_position:'50% 0%',image_background:'#ffffff'})]),{image});
  assert.equal(result.resources[0].href.en,'https://example.com/en.pdf');
  assert.equal(result.resources[0].cover.fit,'contain');
  assert.equal(result.resources[0].cover.position,'50% 0%');
  assert.deepEqual(result.resourceMetadata['report-test'],{years:[2026,2027],topics:['menopauza','zdrowie-w-pracy'],geography:'poland',documentLanguage:'pl'});
  for(const fields of [{topics:'unknown-topic'},{document_language:'de'},{years:'next year'},{image_url:''}]) await assert.rejects(convertResources(resourcesCsv([resource(fields)]),{image}),/Resources row 2/);
});

test('A failed resource/media import never replaces a successful saved event/resource snapshot', async () => {
  const folder=await mkdtemp(path.join(tmpdir(),'poppy-cms-test-'));
  try {
    const target=pathToFileURL(path.join(folder,'content.json'));
    const saved=JSON.stringify({events:[{id:'saved-event'}],resources:[{id:'saved-report'}],resourceMetadata:{}});
    await writeFile(target,saved);
    const env={CMS_EVENTS_SHEET_URL:'events',CMS_RESOURCES_SHEET_URL:'resources'};
    await assert.rejects(syncContent({env,target,loadCsv:async key=>key==='events'?eventsCsv([event()]):resourcesCsv([resource({topics:'invalid'})]),image}),/Resources row/);
    assert.equal(await readFile(target,'utf8'),saved);
    await assert.rejects(syncContent({env:{...env,CMS_INCLUDE_DRAFTS:'true'},target,loadCsv:async()=>'',image}),/only allowed on staging/);
    await syncContent({env:{...env,NEXT_PUBLIC_SITE_ENV:'staging',CMS_INCLUDE_DRAFTS:'true'},target,loadCsv:async key=>key==='events'?eventsCsv([event({status:'draft'})]):resourcesCsv([resource()]),image});
    assert.equal(JSON.parse(await readFile(target,'utf8')).events[0].id,'event-test');
  } finally { await rm(folder,{recursive:true,force:true}); }
});

test('Sheet/Drive sharing links resolve explicitly; folders and path escapes are rejected', () => {
  assert.deepEqual(sheetCoordinates('https://docs.google.com/spreadsheets/d/test_id/edit#gid=321'),{id:'test_id',gid:'321'});
  assert.throws(()=>sheetCoordinates('https://example.com/spreadsheets/d/test_id'),/Google Sheets/);
  assert.equal(driveFileId('https://drive.google.com/file/d/abcdefghij123/view?usp=sharing'),'abcdefghij123');
  assert.equal(driveFileId('https://example.com/cover.png'),null);
  assert.throws(()=>driveFileId('https://drive.google.com/drive/folders/abcdefghij123'),/image file/);
  assert.throws(()=>localImagePath('/../README.md'),/public directory/);
  assert.throws(()=>localImagePath('//example.com/cover.png'),/Local image/);
});

test('Existing original image files can be read without changing their bytes', async () => {
  const original='/resources/covers/report-2.png';
  const before=await readFile(localImagePath(original));
  const result=await importImage(original);
  assert.equal(result.src,original);
  assert(result.width>0&&result.height>0);
  assert.deepEqual(await readFile(localImagePath(original)),before);
  await assert.rejects(importImage('/favicon.svg'),/single JPG/);
});

test('Prefilled event and resource templates pass validation using every existing cover', async () => {
  const events=await convertEvents(await readFile('cms-templates/Events.csv','utf8'));
  const resources=await convertResources(await readFile('cms-templates/Resources.csv','utf8'));
  assert.equal(events.length,36);
  assert.equal(resources.resources.length,45);
  assert.equal(Object.keys(resources.resourceMetadata).length,45);
});
