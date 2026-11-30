import assert from "node:assert/strict";

// Real analytics requests stay mocked by test-privacy.mjs. Check queued events,
// consent and native PDF links without sending production statistics.
export async function checkDownloads({ send, evaluate, navigate, until, delay }) {
  await send("Browser.setDownloadBehavior", { behavior: "deny" });
  const recorded = () => evaluate("Array.from(window.dataLayer || []).map(args => Array.from(args)).filter(args => args[0] === 'event' && /^(map|report)_download$/.test(args[1]))");
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  for (const language of ["pl", "en"]) {
    await navigate(language === "pl" ? "/" : "/en/");
    await evaluate("localStorage.removeItem('poppy-cookie-consent-v3')");
    await navigate(language === "pl" ? "/" : "/en/");
    await until(() => evaluate("!!document.querySelector('.poppy-cookie')"), "Consent banner missing");
    await click("#mapa a[data-download-placement=featured-button]");
    assert.equal((await recorded()).length, 0, "Download tracked before consent");
    await evaluate("document.querySelector('.poppy-cookie button').click()");
    await until(() => evaluate("!document.querySelector('.poppy-cookie')"), "Refusal did not close banner");
    await click("#mapa a[data-download-placement=featured-cover]");
    assert.equal((await recorded()).length, 0, "Download tracked after refusal");

    await click(".poppy-cookie-settings");
    await until(() => evaluate("!!document.querySelector('.poppy-cookie')"), "Settings did not open");
    await evaluate("Array.from(document.querySelectorAll('.poppy-cookie button')).find(b => /Akceptuj|Accept/.test(b.textContent)).click()");
    await until(() => evaluate("typeof window.gtag === 'function'"), "Analytics not initialized");
    await click("#mapa a[data-download-placement=featured-button]");
    await click("#mapa a[data-download-placement=featured-cover] img");
    const mapEvents = await recorded();
    assert.equal(mapEvents.length, 2, "Each download action must queue one event");
    assert(mapEvents.every(event => event[1] === "map_download" && event[2].document_language === language && event[2].resource_id === "polish-femtech-map-2025"));
    assert.deepEqual(mapEvents.map(event => event[2].download_placement), ["featured-button", "featured-cover"]);

    // An unpublished, test-only link verifies the future report contract and
    // confirms that file language is independent from the interface language.
    const documentLanguage = language === "pl" ? "en" : "pl";
    await evaluate(`(() => {
      const a = document.createElement('a');
      a.id = 'test-report-download'; a.href = document.querySelector('#mapa a[download]').href + '?token=test#cover'; a.download = 'test.pdf';
      a.dataset.downloadId = 'test-report'; a.dataset.downloadKind = 'report'; a.dataset.documentLanguage = ${JSON.stringify(documentLanguage)}; a.dataset.downloadPlacement = 'test-only';
      document.body.append(a); a.click();
    })()`);
    const reportEvents = (await recorded()).filter(event => event[1] === "report_download");
    assert.equal(reportEvents.length, 1);
    assert.equal(reportEvents[0][2].document_language, documentLanguage);
    assert.equal(reportEvents[0][2].resource_id, "test-report");
    assert(!/[?#]/.test(reportEvents[0][2].link_url), "Query or fragment leaked into analytics");

    await evaluate("const record = JSON.parse(localStorage.getItem('poppy-cookie-consent-v3')); record.at = 0; localStorage.setItem('poppy-cookie-consent-v3', JSON.stringify(record)); document.querySelector('#test-report-download').click()");
    await delay(100);
    assert.equal((await recorded()).length, 3, "Expired consent allowed download tracking");
    assert.equal(await evaluate("document.querySelectorAll('#mapa a[download]').length"), 2, "Native download links missing");
    console.log(`PASS: ${language} download clicks, consent/refusal/expiry, distinct map/report events, explicit PDF language, query removal`);
  }
}
