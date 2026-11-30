import assert from 'node:assert/strict';
import { checkDownloads } from './download-checks.mjs';

export async function checkStagingAnalytics(context) {
  const expected = process.env.POPPY_TEST_GA_ID;
  assert(expected && /^G-[A-Z0-9]+$/.test(expected) && expected !== 'G-ECRT7MG1R3', 'Supply the separate testing measurement ID');
  await checkDownloads(context);
  const configuration = await context.evaluate("Array.from(window.dataLayer || []).map(args=>Array.from(args)).filter(args=>args[0]==='config')");
  assert.equal(configuration.length,1,'Analytics configured more than once');
  assert.equal(configuration[0][1],expected,'Download tracking is using the wrong GA property');
  assert.equal(configuration[0][2].debug_mode,true,'Staging DebugView mode missing');
  const events = await context.evaluate("Array.from(window.dataLayer || []).map(args=>Array.from(args)).filter(args=>args[0]==='event' && /^(page_view|map_download|report_download)$/.test(args[1]))");
  assert(events.length > 0 && events.every(args => args[2]?.debug_mode === true), 'Staging events must explicitly carry debug_mode; config alone may not propagate it');
  assert(await context.evaluate("!document.querySelector('script[data-goatcounter]')"),'Production GoatCounter loaded on staging');
  assert(await context.evaluate("document.querySelector('.pp-staging-notice')?.textContent.includes('Test Analytics configured')"),'Configured test notice missing');
  console.log(`PASS: consent-gated staging uses ${expected}, debug mode enabled, no production counters`);
}

export async function checkStaging({ evaluate, navigate, until, delay, missingRequests }) {
  await navigate('/');
  assert(await evaluate("document.querySelector('meta[name=robots]')?.content.includes('noindex')"), 'Staging must be marked noindex');
  assert(await evaluate("document.querySelector('.pp-staging-notice')?.textContent.includes('Analytics disabled')"), 'Test website notice missing');
  const robots=await evaluate("fetch(new URL('robots.txt',location.href)).then(r=>r.text())");
  assert(robots.includes('Disallow: /'), 'Staging robots must disallow crawling');
  await until(()=>evaluate("!!document.querySelector('.poppy-cookie')"),'Consent banner missing');
  await evaluate("Array.from(document.querySelectorAll('.poppy-cookie button')).find(b=>/Akceptuj|Accept/.test(b.textContent)).click()");
  await until(()=>evaluate("!document.querySelector('.poppy-cookie')"),'Consent did not save');
  await delay(200);
  assert(await evaluate("!window.gtag && !Array.from(document.scripts).some(script=>/googletagmanager|gc[.]zgo[.]at/.test(script.src))"),'Production counters loaded on unconfigured staging');
  await until(()=>evaluate("document.querySelectorAll('.pfe-company').length===41"),'Company snapshot missing');
  await until(()=>evaluate("document.querySelectorAll('.pp-event').length>0"),'Imported events missing');
  for(const route of ['/materialy/','/en/resources/']) {
    await navigate(route);
    await until(()=>evaluate("document.querySelectorAll('[data-resource-id]').length===45"),'Imported resources missing');
    assert(await evaluate("Array.from(document.querySelectorAll('.pp-resource__cover img')).every(img=>img.getAttribute('src') && Number(img.getAttribute('width'))>0)"),'Cover dimensions or URLs missing');
    assert(await evaluate("Promise.all(Array.from(document.querySelectorAll('.pp-resource__cover img')).map(img=>{img.loading='eager';return img.decode().then(()=>true,()=>false)})).then(results=>results.every(Boolean))"),'An imported cover could not be loaded');
    assert(await evaluate("!window.gtag"),'Production Analytics loaded on a resource page');
  }
  assert.deepEqual(missingRequests, [], 'Staging pages requested missing local files');
  console.log('PASS: staging noindex/notice, counters stay disabled after consent, imported companies/events and all 45 resources in PL/EN');
}
