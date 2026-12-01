import assert from "node:assert/strict";

export async function checkMapScrollStability({ send, evaluate, navigate, until, delay }) {
  const geometry = () => evaluate(`(() => {
    const workspace = document.querySelector('.pfe-workspace').getBoundingClientRect();
    const map = document.querySelector('.pfe-map').getBoundingClientRect();
    return { offset: map.top - workspace.top, width: map.width, height: map.height, pageY: scrollY };
  })()`);
  for (const motion of ["no-preference", "reduce"]) {
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: motion }] });
    for (const screen of [
      { width: 390, height: 844 },
      { width: 1280, height: 720 },
      { width: 1440, height: 1000 },
      { width: 2560, height: 1440 },
    ]) {
      await send("Emulation.setDeviceMetricsOverride", { ...screen, deviceScaleFactor: 1, mobile: false });
      for (const language of ["pl", "en"]) {
        if (await evaluate("location.origin !== 'null'")) await evaluate("localStorage.removeItem('poppy-language')");
        await navigate(language === "pl" ? "/" : "/en/");
        await evaluate("document.querySelector('.poppy-cookie button')?.click()");
        await evaluate("document.fonts.ready.then(() => true)");
        await evaluate("document.querySelector('.pp-nav a[href$=\"#firmy\"]').click()");
        await until(() => evaluate("Math.abs(document.querySelector('#firmy').getBoundingClientRect().top - document.querySelector('.pp-header').getBoundingClientRect().bottom) < 3"), "Map navigation did not align with the header");
        // Do not race native test scrolls against the anchor's smooth animation.
        await until(() => evaluate("!document.documentElement.classList.contains('lenis-scrolling')"), "Map anchor scrolling did not finish");
        await delay(350);
        const base = await evaluate("document.querySelector('.pfe-workspace').getBoundingClientRect().top + scrollY - 220");
        const samples = [];
        for (const distance of [0, 80, 160, 240, 160, 80, 0]) {
          await evaluate(`window.scrollTo({ top: ${base + distance}, behavior: 'instant' })`);
          await delay(80);
          samples.push(await geometry());
        }
        assert(samples.at(3).pageY - samples[0].pageY > 200, "The page did not actually scroll through the map");
        assert(Math.max(...samples.map(item => item.offset)) - Math.min(...samples.map(item => item.offset)) < 1, "Map jumps within its workspace when changing scroll direction");
        assert(samples.every(item => Math.abs(item.width - samples[0].width) < 1 && Math.abs(item.height - samples[0].height) < 1), "Map size changes while scrolling");

        if (screen.width > 900) {
          const point = await evaluate(`(() => {
            const list = document.querySelector('.pfe-company-list');
            list.scrollTop = 0;
            const rect = list.getBoundingClientRect();
            return { x: rect.left + rect.width / 2, y: Math.min(rect.top + 100, innerHeight - 40), pageY: scrollY };
          })()`);
          await send("Input.dispatchMouseEvent", { type: "mouseWheel", x: point.x, y: point.y, deltaX: 0, deltaY: 200 });
          await until(() => evaluate("document.querySelector('.pfe-company-list').scrollTop > 100"), "Company list no longer scrolls independently");
          assert(Math.abs((await geometry()).pageY - point.pageY) < 2, "Scrolling the company list unexpectedly moves the page");
          const beforeWheel = await geometry();
          const mapPoint = await evaluate("(() => { const r = document.querySelector('.pfe-map').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()");
          await send("Input.dispatchMouseEvent", { type: "mouseWheel", ...mapPoint, deltaX: 0, deltaY: 200 });
          await until(async () => (await geometry()).pageY > beforeWheel.pageY + 100, "Wheel input over the map traps page scrolling");
          assert(Math.abs((await geometry()).offset - beforeWheel.offset) < 1, "Wheel scrolling shifts the map within its panel");
        }
        assert(await evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "Map layout overflows horizontally");
        console.log(`PASS: ${language} ${screen.width}x${screen.height} ${motion}: map stays anchored while scrolling down/up; desktop list and page wheel input remain independent`);
      }
    }
  }
}
