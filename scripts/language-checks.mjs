import assert from 'node:assert/strict';

export async function checkLanguages({ send, evaluate, navigate, until, delay, basePath = '' }) {
  const routes = [
    ['/', '/en/'], ['/materialy/', '/en/resources/'], ['/artykuly/', '/en/articles/'],
    ['/podcast/', '/en/podcast/'], ['/o-nas/', '/en/about/'], ['/polityka-prywatnosci/', '/en/privacy-policy/']
  ];
  const ready = async (route, language) => {
    const expected = basePath + route;
    await until(()=>evaluate(`location.pathname.split('/').filter(Boolean).join('/') === ${JSON.stringify(expected.split('/').filter(Boolean).join('/'))} && document.querySelector('.pp-language-toggle [lang=${language}]')?.getAttribute('aria-checked') === 'true' && document.documentElement.lang === ${JSON.stringify(language)} && !!document.querySelector('h1')`), `Language switch failed: ${expected}`);
    assert.equal(await evaluate("document.querySelector('h1').textContent === '404'"),false);
    assert.equal(await evaluate("document.documentElement.lang"),language);
    await delay(300);
  };
  await navigate('/');
  await evaluate("document.querySelector('.poppy-cookie button')?.click()");
  for (const [polish, english] of routes) {
    await evaluate("localStorage.removeItem('poppy-language')");
    await navigate(polish);
    await evaluate("document.querySelector('.pp-language-toggle button[lang=en]').click()");
    await ready(english,'en');
    assert.equal(await evaluate("localStorage.getItem('poppy-language')"),'en');
    await evaluate("document.querySelector('.pp-language-toggle button[lang=pl]').click()");
    await ready(polish,'pl');
    console.log(`PASS: PL/EN toggle ${basePath}${polish} ↔ ${basePath}${english}`);
  }

  // A saved preference takes the replace path rather than the toggle's push.
  // Slow responses expose cancellation by the library's filter URL update.
  await send('Network.enable');
  await send('Network.emulateNetworkConditions',{offline:false,latency:100,downloadThroughput:-1,uploadThroughput:-1});
  await evaluate("localStorage.setItem('poppy-language','en')");
  await send('Page.navigate',{url:await evaluate(`location.origin + ${JSON.stringify(basePath + '/materialy/?years=2026#biblioteka')}`)});
  await ready('/en/resources/','en');
  assert.equal(await evaluate('location.search'),'?years=2026');
  assert.equal(await evaluate('location.hash'),'#biblioteka');
  await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  await evaluate("document.querySelector('.pp-language-toggle button[lang=pl]').click()");
  await ready('/materialy/','pl');
  assert.equal(await evaluate('location.search'),'?years=2026');
  assert.equal(await evaluate('location.hash'),'#biblioteka');
  await evaluate("localStorage.removeItem('poppy-language')");
  await navigate('/');
  await evaluate("document.querySelector('.pp-language-toggle button[lang=en]').focus()");
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'End',code:'End'});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:'End',code:'End'});
  await ready('/en/','en');
  console.log('PASS: saved-language redirect, query/hash preservation and keyboard language selection');

  // A shared homepage link can arrive without its fragment from another app.
  await navigate('/');
  await ready('/', 'pl');
  assert.equal(await evaluate("localStorage.getItem('poppy-language')"), 'pl');
  await navigate('/en/');
  await ready('/en/', 'en');
  assert.equal(await evaluate("localStorage.getItem('poppy-language')"), 'en');
}
