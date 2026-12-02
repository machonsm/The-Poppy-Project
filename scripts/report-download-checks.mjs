import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

// Unlike the queued-event checks, this lets Chromium finish real PDF downloads.
// External Analytics requests remain mocked by the shared browser harness.
export async function checkReportDownloads({ send, evaluate, navigate, until, socket }) {
  const directory = await mkdtemp(path.join(tmpdir(), 'poppy-report-downloads-'));
  const downloads = new Map();
  const record = event => {
    const message = JSON.parse(event.data);
    if (message.method === 'Browser.downloadWillBegin') downloads.set(message.params.guid, { ...message.params });
    if (message.method === 'Browser.downloadProgress') Object.assign(downloads.get(message.params.guid) || {}, message.params);
  };
  socket.addEventListener('message', record);
  try {
    await send('Browser.setDownloadBehavior', { behavior: 'allowAndName', downloadPath: directory, eventsEnabled: true });
    for (const language of ['pl', 'en']) {
      if (await evaluate("location.origin !== 'null'")) await evaluate("localStorage.removeItem('poppy-language')");
      await navigate(language === 'pl' ? '/' : '/en/');
      await evaluate("document.querySelector('.poppy-cookie button')?.click()");
      assert(await evaluate("!window.gtag"), 'Rejected Analytics must stay disabled during native report downloads');
      const links = await evaluate("Array.from(document.querySelectorAll('#raport a[download]')).map(a => ({href:a.href,filename:a.download,language:a.dataset.documentLanguage,kind:a.dataset.downloadKind,id:a.dataset.downloadId,placement:a.dataset.downloadPlacement}))");
      assert.equal(links.length, 2, 'Report button and cover must both download the connected PDF');
      assert(links.every(link => link.language === language && link.kind === 'report' && link.id === 'polish-femtech-report-2026'));
      assert.equal(links[0].href, links[1].href);
      const expectedName = language === 'pl' ? 'FemTech-w-Polsce-2026-PL.pdf' : 'FemTech-in-Poland-2026-EN.pdf';
      assert(links.every(link => link.filename === expectedName));
      const target = new URL(links[0].href);
      let hash = target.pathname.match(new RegExp(`femtech-poland-2026-${language}-([a-f0-9]{16})\\.pdf$`))?.[1];
      if (target.origin === 'https://poppy-report-counter-staging.joinpoppypl.workers.dev') {
        assert.equal(target.pathname, `/download/${language}`);
        const source = await evaluate("fetch(new URL('report-downloads/manifest.json', document.querySelector('.pp-brand').href.replace(/\\/en\\/$/, '/'))).then(response=>response.json())");
        assert.equal(source.report_id, 'polish-femtech-report-2026');
        hash = source.downloads[language].sha256.slice(0, 16);
      }
      assert(hash, 'Language-specific, immutable PDF URL missing');
      for (const placement of ['featured-button', 'featured-cover']) {
        const before = new Set(downloads.keys());
        await evaluate(`document.querySelector('#raport a[data-download-placement=${placement}]').click()`);
        let downloaded;
        await until(async () => {
          downloaded = Array.from(downloads.values()).find(item => !before.has(item.guid) && item.state === 'completed');
          return downloaded;
        }, 'Browser did not finish the PDF download');
        assert.equal(downloaded.suggestedFilename, expectedName, 'Browser used the wrong download filename');
        const bytes = await readFile(path.join(directory, downloaded.guid));
        assert.equal(bytes.subarray(0, 5).toString('ascii'), '%PDF-');
        assert.equal(createHash('sha256').update(bytes).digest('hex').slice(0, 16), hash, 'Downloaded PDF does not match its source hash');
        console.log(`PASS: ${language} ${placement} completed a real ${bytes.length}-byte PDF download with the correct filename/hash`);
      }
    }
  } finally {
    socket.removeEventListener('message', record);
    if (path.resolve(directory).startsWith(path.resolve(tmpdir()) + path.sep) && path.basename(directory).startsWith('poppy-report-downloads-')) await rm(directory, { recursive: true, force: true });
  }
}
