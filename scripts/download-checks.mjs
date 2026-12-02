import assert from "node:assert/strict";

// Real analytics requests stay mocked by test-privacy.mjs. Check queued events,
// consent and native PDF links without sending production statistics.
export async function checkDownloads({ send, evaluate, navigate, until, delay }) {
  await send("Browser.setDownloadBehavior", { behavior: "deny" });
  const recorded = () => evaluate("Array.from(window.dataLayer || []).map(args => Array.from(args)).filter(args => args[0] === 'event' && /^(map|report)_download$/.test(args[1]))");
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  for (const language of ["pl", "en"]) {
    if (await evaluate("location.origin !== 'null'")) await evaluate("localStorage.removeItem('poppy-language')");
    await navigate(language === "pl" ? "/" : "/en/");
    await evaluate("localStorage.removeItem('poppy-cookie-consent-v3')");
    await navigate(language === "pl" ? "/" : "/en/");
    await until(() => evaluate("!!document.querySelector('.poppy-cookie')"), "Consent banner missing");
    const publication = await evaluate("(() => { const button = document.querySelector('.pp-map [data-download-placement=featured-button]'); return { id: button.dataset.downloadId, kind: button.dataset.downloadKind, pending: button.disabled === true }; })()");
    if (publication.pending) {
      assert.equal(publication.kind, "report");
      assert.equal(await evaluate("document.querySelectorAll('.pp-map a[download]').length"), 0, "Pending report must not link to the old map");
      await click(".pp-map button[disabled]");
      assert.equal((await recorded()).length, 0, "Pending report click recorded a download");
      // Test-only stand-ins exercise the real tracking attributes prepared for
      // future PL/EN files. Never publish a placeholder as an available report.
      await evaluate(`(() => {
        const button = document.querySelector('.pp-map button[disabled]');
        const cover = document.querySelector('.pp-map .pp-map-art');
        for (const [element, placement] of [[button, 'featured-button'], [cover, 'featured-cover']]) {
          const link = document.createElement('a');
          link.href = new URL('mapa-polskiego-femtechu-2025.pdf?token=test#cover', location.href).href;
          link.download = 'test.pdf'; link.className = element.className;
          Object.assign(link.dataset, button.dataset, { downloadPlacement: placement });
          link.innerHTML = element.innerHTML; element.replaceWith(link);
        }
      })()`);
    }
    await click(".pp-map a[data-download-placement=featured-button]");
    assert.equal((await recorded()).length, 0, "Download tracked before consent");
    await evaluate("document.querySelector('.poppy-cookie button').click()");
    await until(() => evaluate("!document.querySelector('.poppy-cookie')"), "Refusal did not close banner");
    await click(".pp-map a[data-download-placement=featured-cover]");
    assert.equal((await recorded()).length, 0, "Download tracked after refusal");

    await click(".poppy-cookie-settings");
    await until(() => evaluate("!!document.querySelector('.poppy-cookie')"), "Settings did not open");
    await evaluate("Array.from(document.querySelectorAll('.poppy-cookie button')).find(b => /Akceptuj|Accept/.test(b.textContent)).click()");
    await until(() => evaluate("typeof window.gtag === 'function'"), "Analytics not initialized");
    await click(".pp-map a[data-download-placement=featured-button]");
    await click(".pp-map a[data-download-placement=featured-cover] img");
    const publicationEvents = await recorded();
    assert.equal(publicationEvents.length, 2, "Each download action must queue one event");
    assert(publicationEvents.every(event => event[1] === `${publication.kind}_download` && event[2].document_language === language && event[2].resource_id === publication.id));
    assert.deepEqual(publicationEvents.map(event => event[2].download_placement), ["featured-button", "featured-cover"]);
    const debugExpected = await evaluate("Array.from(window.dataLayer || []).map(args=>Array.from(args)).find(args=>args[0]==='config')?.[2]?.debug_mode === true");
    assert(publicationEvents.every(event => debugExpected ? event[2].debug_mode === true : !Object.hasOwn(event[2], 'debug_mode')), 'Download debug flag must be explicit on staging and absent on production');

    // An unpublished, test-only link verifies the future report contract and
    // confirms that file language is independent from the interface language.
    const documentLanguage = language === "pl" ? "en" : "pl";
    await evaluate(`(() => {
      const a = document.createElement('a');
      a.id = 'test-report-download'; a.href = document.querySelector('.pp-map a[download]').href + '?token=test#cover'; a.download = 'test.pdf';
      a.dataset.downloadId = 'test-report'; a.dataset.downloadKind = 'report'; a.dataset.documentLanguage = ${JSON.stringify(documentLanguage)}; a.dataset.downloadPlacement = 'test-only';
      document.body.append(a);
      // Stop this synthetic navigation after the real document-level tracker
      // observes it; production counter URLs deliberately reject query strings.
      document.addEventListener('click', event => { if (event.target === a) event.preventDefault(); });
      a.click();
    })()`);
    const reportEvents = (await recorded()).filter(event => event[1] === "report_download" && event[2].resource_id === "test-report");
    assert.equal(reportEvents.length, 1);
    assert.equal(reportEvents[0][2].document_language, documentLanguage);
    assert.equal(reportEvents[0][2].resource_id, "test-report");
    assert(!/[?#]/.test(reportEvents[0][2].link_url), "Query or fragment leaked into analytics");

    await evaluate("const record = JSON.parse(localStorage.getItem('poppy-cookie-consent-v3')); record.at = 0; localStorage.setItem('poppy-cookie-consent-v3', JSON.stringify(record)); document.querySelector('#test-report-download').click()");
    await delay(100);
    assert.equal((await recorded()).length, 3, "Expired consent allowed download tracking");
    assert.equal(await evaluate("document.querySelectorAll('.pp-map a[download]').length"), 2, "Native download links missing");
    console.log(`PASS: ${language} download clicks, consent/refusal/expiry, distinct map/report events, explicit PDF language, query removal`);
  }
}
