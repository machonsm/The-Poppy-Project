import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

export async function checkReportNavigation({ send, evaluate, navigate, until, delay }) {
  const aligned = () => evaluate("(() => { const section = document.querySelector('#raport'); const header = document.querySelector('.pp-header'); return !!section && Math.abs(section.getBoundingClientRect().top - header.getBoundingClientRect().bottom) < 2; })()");
  for (const motion of ["no-preference", "reduce"]) {
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: motion }] });
    for (const width of [390, 1440, 2560]) {
      await send("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false });
      for (const language of ["pl", "en"]) {
        if (await evaluate("location.origin !== 'null'")) await evaluate("localStorage.removeItem('poppy-language')");
        await navigate(language === "pl" ? "/" : "/en/");
        await evaluate("document.querySelector('.poppy-cookie button')?.click()");
        assert.equal(await evaluate("document.querySelector('.pp-hero__map-link').getAttribute('href')"), "#raport");
        await evaluate("document.querySelector('.pp-hero__map-link').click()");
        await until(aligned, "Report button exposed a strip of the previous section");
        await delay(200);
        assert(await aligned(), "Report anchor moved after scrolling settled");

        await navigate(language === "pl" ? "/materialy/" : "/en/resources/");
        const otherLanguage = language === "pl" ? "en" : "pl";
        await evaluate(`localStorage.setItem('poppy-language', '${otherLanguage}')`);
        await evaluate("location.assign(new URL('../#raport', location.href).href)");
        await until(aligned, "Direct report anchor from another page exposed the previous section");
        await evaluate("document.fonts.ready.then(() => true)");
        await delay(300);
        assert(await aligned(), "Report deep link moved after the page settled");
        assert.equal(await evaluate("document.documentElement.lang"), language, "Saved language redirected the shared report link");
        assert.equal(await evaluate("location.hash"), "#raport");
        await evaluate("document.querySelector('#raport a[hreflang]').click()");
        await until(async () => await aligned() && await evaluate(`document.documentElement.lang === '${otherLanguage}' && location.hash === '#raport'`), "Report translation link opened the wrong language");
        await delay(300);
        assert(await aligned(), "Translated report moved after the page settled");
        assert.equal(await evaluate("document.documentElement.lang"), otherLanguage);
        assert.equal(await evaluate("localStorage.getItem('poppy-language')"), otherLanguage);
        console.log(`PASS: ${language} ${width}px ${motion} report button and deep link meet the header without a strip`);
      }
    }
  }
}

export async function checkCompanyMap({ send, evaluate, navigate, until, delay }) {
  const setSearch = value => evaluate(`(() => {
    const input = document.querySelector('.pfe-search input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)});
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  const choose = (selector, value) => evaluate(`(() => {
    const select = document.querySelector(${JSON.stringify(selector)});
    select.value = ${JSON.stringify(value)};
    select.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  const count = () => evaluate("document.querySelectorAll('.pfe-company').length");
  const reset = async () => {
    await evaluate("document.querySelector('.pfe-clear').click()");
    await until(() => evaluate("document.activeElement === document.querySelector('.pfe-search input')"), "Reset did not focus search");
  };
  const circleSizes = () => evaluate(`Array.from(document.querySelectorAll('.pfe-pin')).map(pin => ({
    count: Number(pin.querySelector('.pfe-pin__count').textContent),
    size: parseFloat(getComputedStyle(pin.querySelector('.pfe-pin__count')).width)
  })).sort((a,b) => a.count-b.count)`);

  for (const screen of [
    { width: 320, height: 844 },
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
    { width: 2560, height: 1440 }
  ]) {
    await send("Emulation.setDeviceMetricsOverride", { ...screen, deviceScaleFactor: 1, mobile: false });
    for (const language of ["pl", "en"]) {
      await navigate(language === "pl" ? "/" : "/en/");
      await until(() => evaluate("!!document.querySelector('.poppy-cookie') || !!localStorage.getItem('poppy-cookie-consent-v3')"), "Consent controls not ready");
      await evaluate("Array.from(document.querySelectorAll('.poppy-cookie button')).find(b => /Odrzuć|Reject/.test(b.textContent))?.click()");
      await until(() => evaluate("!document.querySelector('.poppy-cookie')"), "Consent banner did not close");
      await evaluate("document.fonts.ready.then(() => true)");
      await until(async () => (await count()) === 41, "Poland-only 41-company directory missing");
      const total = await count();
      assert.equal(await evaluate("document.querySelectorAll('[data-place=outside], .pfe-select option[value=outside]').length"), 0, "Outside-Poland controls remained visible");
      assert.equal(await evaluate("document.querySelector('[data-company-id=arcana]').tagName"), "DIV", "Missing website was replaced with a link");
      assert.equal(await evaluate("document.querySelectorAll('a.pfe-company').length"), 39);
      assert.equal(await evaluate("document.querySelectorAll('.pfe-company--unlinked').length"), 2);
      assert(await evaluate("Array.from(document.querySelectorAll('a.pfe-company')).every(a => a.href.startsWith('https://') && a.target === '_blank' && a.relList.contains('noopener') && a.relList.contains('noreferrer'))"), "Company website links are invalid");
      const hasReport = await evaluate("!!document.querySelector('#raport [data-download-kind=report]')");
      const mapHash = hasReport ? "#mapa" : "#firmy";
      assert.equal(await evaluate("document.querySelector('.pp-hero__map-link').getAttribute('href')"), hasReport ? "#raport" : "#firmy");
      const openMap = () => evaluate(`(() => { if (getComputedStyle(document.querySelector('.pp-nav')).display === 'none') document.querySelector('.pp-menu-toggle').click(); Array.from(document.querySelectorAll('.pp-nav a')).find(a => a.hash === ${JSON.stringify(mapHash)}).click(); })()`);
      const mapAligned = () => evaluate("Math.abs(document.querySelector('.pfe').getBoundingClientRect().top - document.querySelector('.pp-header').getBoundingClientRect().bottom) < 3");
      await openMap();
      await until(mapAligned, "Map navigation exposed the previous red section below the header");
      await navigate(language === "pl" ? "/materialy/" : "/en/resources/");
      await openMap();
      await until(() => evaluate(`location.hash === ${JSON.stringify(mapHash)} && !!document.querySelector('.pfe')`), "Cross-page map navigation failed");
      await until(mapAligned, "Cross-page map link exposed the previous red section below the header");
      await delay(300);
      if (process.env.POPPY_MAP_SCREENSHOTS && language === "pl") {
        const clip = await evaluate(`(() => { const r = document.querySelector('.pfe-map').getBoundingClientRect(); return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height, scale: 1 }; })()`);
        const shot = await send("Page.captureScreenshot", { format: "png", clip, captureBeyondViewport: true });
        const filename = join(tmpdir(), `poppy-map-reference-${screen.width}.png`);
        await writeFile(filename, Buffer.from(shot.data, "base64"));
        console.log(`Screenshot: ${filename}`);
      }
      const sizes = await circleSizes();
      assert.equal(sizes.reduce((sum, item) => sum + item.count, 0), 41, "Mapped count differs from latest data");
      for (let i = 1; i < sizes.length; i++) {
        if (sizes[i].count > sizes[i - 1].count) assert(sizes[i].size > sizes[i - 1].size, "Larger cities do not have larger circles");
      }
      const overlaps = await evaluate(`(() => {
        const circles = Array.from(document.querySelectorAll('.pfe-pin__count')).map(el => {
          const r = el.getBoundingClientRect();
          return { city: el.parentElement.dataset.city, x: r.x + r.width / 2, y: r.y + r.height / 2, radius: r.width / 2 };
        });
        return circles.flatMap((a, i) => circles.slice(i + 1).filter(b => Math.hypot(a.x - b.x, a.y - b.y) < a.radius + b.radius - 1).map(b => [a, b]));
      })()`);
      assert.deepEqual(overlaps, [], `${language} ${screen.width}px neighboring city circles overlap: ${JSON.stringify(overlaps)}`);
      const warsawCaption = await evaluate(`(() => {
        const pin = document.querySelector('[data-city=warszawa]');
        const label = pin.querySelector('.pfe-pin__label').getBoundingClientRect();
        const ownCircle = pin.querySelector('.pfe-pin__count').getBoundingClientRect();
        const collisions = Array.from(document.querySelectorAll('.pfe-pin:not([data-city=warszawa]) .pfe-pin__count')).filter(el => {
          const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
          const nearestX = Math.max(label.left, Math.min(x, label.right));
          const nearestY = Math.max(label.top, Math.min(y, label.bottom));
          return Math.hypot(x - nearestX, y - nearestY) < r.width / 2;
        }).map(el => el.parentElement.dataset.city);
        return { below: label.top >= ownCircle.bottom, collisions };
      })()`);
      assert(warsawCaption.below, 'Warsaw caption must appear below its circle');
      assert.deepEqual(warsawCaption.collisions, [], `${language} ${screen.width}px Warsaw caption overlaps a city circle`);

      await setSearch("iyoni");
      await until(async () => (await count()) === 1, "Company search failed");
      assert.equal(await evaluate("document.querySelector('.pfe-company').getAttribute('href')"), "https://iyoni.app/");
      await evaluate("document.querySelector('a.pfe-company').addEventListener('click', event => { event.preventDefault(); window.__mapLinkClicked = event.currentTarget.href; }, {once:true}); document.querySelector('a.pfe-company').click()");
      assert.equal(await evaluate("window.__mapLinkClicked"), "https://iyoni.app/");
      assert.equal(await evaluate("document.querySelectorAll('.pfe-profile').length"), 0, "A company click opened an internal profile");
      await reset();
      await until(async () => (await count()) === total, "Clear search failed");

      const cityCount = await evaluate("Number(document.querySelector('[data-city=warszawa] .pfe-pin__count').textContent)");
      assert.equal(cityCount, 22);
      await evaluate("document.querySelector('[data-city=warszawa]').click()");
      await until(async () => (await count()) === cityCount, "City pin did not filter companies");
      await reset();
      await choose(".pfe-select:nth-child(2) select", "menopauza");
      await until(async () => { const n = await count(); return n > 0 && n < total; }, "Health-area filter failed");
      await delay(300);
      const filteredSizes = await circleSizes();
      assert(filteredSizes.at(-1).size < sizes.at(-1).size, "Circles did not shrink with filtered counts");
      await reset();

      await setSearch("ChronicCare");
      await until(async () => (await count()) === 1, "Default Warsaw company missing");
      assert(await evaluate("document.querySelector('.pfe-company__place').textContent.includes('Wars')"));
      await reset();
      await choose(".pfe-select:nth-child(4) select", "diagnostyka-narzedzia-do-wykrywania-monitorowania-i-diagnozowania");
      await until(async () => { const n = await count(); return n > 0 && n < total; }, "Category filter failed");
      await reset();

      await setSearch("pelvicoach");
      await until(async () => (await count()) === 1, "Renamed PelviCoach entry missing");
      assert.equal(await evaluate("document.querySelector('.pfe-company').getAttribute('href')"), "https://pelvicoach.com/");
      await reset();
      await setSearch("no-company-match-12345");
      await until(() => evaluate("!!document.querySelector('.pfe-empty')"), "Empty state missing");
      await evaluate("document.querySelector('.pfe-empty button').click()");
      await until(async () => (await count()) === total, "Empty-state reset failed");
      assert(await evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "Horizontal page overflow");
      assert(await evaluate("!!document.querySelector('.pp-map a[download], #raport button[disabled][data-download-kind=report]')"), "Download or pending report button missing");
      console.log(`PASS: ${language} ${screen.width}px latest CSV, direct links, missing websites, city filters, variable circles, unknown locations and responsive layout`);
    }
  }
}
