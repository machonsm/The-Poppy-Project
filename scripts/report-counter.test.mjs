import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import ts from 'typescript';
import { createCounter } from '../cloudflare/report-counter/worker.mjs';
import { checkReportCounter } from './check-report-counter.mjs';

const origin = 'https://poppy-report-counter-staging.joinpoppypl.workers.dev';
const productionOrigin = 'https://poppy-report-counter.joinpoppypl.workers.dev';
const report = 'polish-femtech-report-2026';
const secret = 'test-only-secret-'.repeat(3);
const pdf = Buffer.from('%PDF-1.7\nCounter test\n%%EOF');
const sha256 = createHash('sha256').update(pdf).digest('hex');
const manifest = { report_id: report, downloads: Object.fromEntries(['pl', 'en'].map(language => [language, {
  path: `/report-downloads/femtech-poland-2026-${language}-${sha256.slice(0, 16)}.pdf`, sha256, bytes: pdf.length,
}])) };

async function fixture(run) {
  const database = new DatabaseSync(':memory:');
  database.exec(await readFile(new URL('../cloudflare/report-counter/schema.sql', import.meta.url), 'utf8'));
  const statement = (sql, params = []) => ({
    bind: (...args) => statement(sql, args),
    first: async () => { const row = database.prepare(sql).get(...params); return row ? { ...row } : null; },
    all: async () => ({ results: database.prepare(sql).all(...params).map(row => ({ ...row })) }),
    run: async () => { database.prepare(sql).run(...params); return { success: true }; },
  });
  const env = { DB: { prepare: sql => statement(sql) }, STATS_TOKEN: secret };
  const requests = [];
  const requestSource = async (url, options = {}) => {
    requests.push({ url, options });
    const source = env.REPORT_COUNTER_ENV === 'production' ? 'https://joinpoppy.pl' : 'https://machonsm.github.io/poppy-staging';
    assert(url.startsWith(source + '/report-downloads/'));
    if (url.endsWith('manifest.json')) return Response.json(manifest);
    const range = options.headers?.Range;
    const headers = { 'Content-Type': 'application/pdf', 'Content-Length': String(range ? 5 : pdf.length) };
    if (range) headers['Content-Range'] = `bytes 0-4/${pdf.length}`;
    return new Response(options.method === 'HEAD' ? null : range ? pdf.subarray(0, 5) : pdf, { status: range ? 206 : 200, headers });
  };
  const worker = createCounter({ requestSource, now: () => new Date('2026-11-30T23:30:00Z') });
  const call = (pathname, options) => worker.fetch(new Request(origin + pathname, options), env);
  try { await run({ database, env, requests, requestSource, worker, call }); }
  finally { database.close(); }
}

test('Counter uses atomic SQL, separate PL/EN totals and the Warsaw calendar day', async () => {
  await fixture(async ({ call, database }) => {
    const responses = await Promise.all(Array.from({ length: 20 }, (_, i) => call('/download/' + (i % 2 ? 'en' : 'pl'))));
    assert(responses.every(response => response.status === 200 && response.headers.get('X-Poppy-Counter') === 'counted'));
    const rows = database.prepare('SELECT * FROM report_download_counts ORDER BY language').all();
    assert.deepEqual(rows.map(row => [row.language, row.day, row.downloads]), [['en', '2026-12-01', 10], ['pl', '2026-12-01', 10]]);
    assert.deepEqual(database.prepare('PRAGMA table_info(report_download_counts)').all().map(row => row.name), ['report_id', 'language', 'day', 'downloads']);
    for (const response of responses) {
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), pdf);
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      assert.equal(response.headers.get('Set-Cookie'), null);
    }
  });
});

test('HEAD, partial downloads, prefetch, unsupported methods and invalid paths never increase totals', async () => {
  await fixture(async ({ call, database }) => {
    for (const [pathname, options, status] of [
      ['/download/pl', { method: 'HEAD' }, 200],
      ['/download/en', { headers: { Range: 'bytes=0-4' } }, 206],
      ['/download/pl', { headers: { 'Sec-Purpose': 'prefetch' } }, 200],
      ['/download/en', { headers: { Purpose: 'prefetch' } }, 200],
      ['/download/pl', { method: 'POST' }, 405],
      ['/download/de', {}, 404],
      ['/download/pl?url=https://example.com', {}, 400],
    ]) {
      const response = await call(pathname, options);
      assert.equal(response.status, status);
      assert.notEqual(response.headers.get('X-Poppy-Counter'), 'counted');
      if (options.method === 'HEAD') assert.equal(await response.text(), '');
    }
    assert.equal(database.prepare('SELECT COUNT(*) AS n FROM report_download_counts').get().n, 0);
  });
});

test('Only Range is forwarded upstream; PDF filenames are correct and no user-identifying fields are persisted', async () => {
  await fixture(async ({ call, requests }) => {
    const response = await call('/download/pl', { headers: {
      Cookie: 'client-cookie=private', Authorization: 'Bearer private', Referer: 'https://private.example/', 'User-Agent': 'private-agent', 'X-Forwarded-For': '192.0.2.10',
    } });
    assert.match(response.headers.get('Content-Disposition'), /FemTech-w-Polsce-2026-PL.pdf/);
    assert.deepEqual(requests.at(-1).options.headers, {});
    assert(requests.every(({ options }) => options.redirect === 'manual'));
    const english = await call('/download/en');
    assert.match(english.headers.get('Content-Disposition'), /FemTech-in-Poland-2026-EN.pdf/);
    assert(!JSON.stringify(requests).includes('private'));
  });
});

test('Invalid manifests and unsuccessful or non-PDF upstream responses cannot be counted or used as an open proxy', async () => {
  await fixture(async ({ env, database }) => {
    for (const requestSource of [
      async () => Response.redirect('https://example.com/manifest.json'),
      async url => url.endsWith('manifest.json') ? Response.json(manifest) : Response.redirect('https://example.com/file.pdf'),
      async () => Response.json({ report_id: 'other-report' }),
      async () => Response.json({ ...manifest, downloads: { ...manifest.downloads, pl: { ...manifest.downloads.pl, path: 'https://evil.example/file.pdf' } } }),
      async url => url.endsWith('manifest.json') ? Response.json(manifest) : new Response('not found', { status: 404 }),
      async url => url.endsWith('manifest.json') ? Response.json(manifest) : new Response('<html>Sign in</html>', { headers: { 'Content-Type': 'text/html' } }),
    ]) {
      const worker = createCounter({ requestSource });
      const response = await worker.fetch(new Request(origin + '/download/pl'), env);
      assert.equal(response.status, 502);
    }
    assert.equal(database.prepare('SELECT COUNT(*) AS n FROM report_download_counts').get().n, 0);
  });
});

test('Database failures preserve PDF access and expose an unavailable counter status rather than a false success', async () => {
  await fixture(async ({ worker, env }) => {
    for (const DB of [undefined, { prepare: () => ({ bind: () => ({ run: async () => ({ success: false }) }) }) }]) {
      const response = await worker.fetch(new Request(origin + '/download/pl'), { ...env, DB });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('X-Poppy-Counter'), 'unavailable');
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), pdf);
    }
  });
});

test('Statistics require a strong bearer secret, never use a password in URLs and return only aggregate rows', async () => {
  await fixture(async ({ call, worker, env }) => {
    await call('/download/pl');
    for (const headers of [{}, { Authorization: 'Bearer wrong' }]) assert.equal((await call('/api/stats', { headers })).status, 401);
    assert.equal((await call('/api/stats?token=' + secret)).status, 400);
    const response = await call('/api/stats', { headers: { Authorization: 'Bearer ' + secret } });
    const value = await response.json();
    assert.deepEqual(value.totals, { pl: 1, en: 0 });
    assert.deepEqual(Object.keys(value.daily[0]).sort(), ['day', 'downloads', 'language']);
    assert(!JSON.stringify(value).includes(secret));
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.equal((await worker.fetch(new Request(origin + '/api/stats', { headers: { Authorization: 'Bearer weak' } }), { ...env, STATS_TOKEN: 'weak' })).status, 401);
    const panel = await call('/');
    assert.equal(panel.headers.get('Set-Cookie'), null);
    assert(!String(await panel.text()).includes(secret));
  });
});

test('Readiness checks database schema, protected statistics and both approved sources without increasing counts', async () => {
  await fixture(async ({ call, env, worker, database }) => {
    const response = await call('/health');
    assert.equal(response.status, 200);
    const health = await response.json();
    assert.equal(health.ready, true);
    assert.deepEqual(health.checks, { database: true, sources: true, statsPassword: true });
    assert.equal(database.prepare('SELECT COUNT(*) AS n FROM report_download_counts').get().n, 0);
    for (const invalid of [{ ...env, DB: undefined }, { ...env, STATS_TOKEN: undefined }]) {
      const failed = await worker.fetch(new Request(origin + '/health'), invalid);
      assert.equal(failed.status, 503);
      assert.equal((await failed.json()).ready, false);
    }
  });
});

test('The build rejects Hello World, a broken counter and origins from another environment', async () => {
  const env = { NEXT_PUBLIC_SITE_ENV: 'staging', NEXT_PUBLIC_REPORT_COUNTER_URL: origin };
  await fixture(async ({ call }) => {
    await checkReportCounter({ env, request: async () => call('/health') });
    for (const request of [async () => new Response('Hello World!'), async () => Response.json({ ready: true }), async () => new Response('', { status: 503 })]) await assert.rejects(checkReportCounter({ env, request }));
    for (const invalid of [{ ...env, NEXT_PUBLIC_SITE_ENV: 'production' }, { ...env, NEXT_PUBLIC_REPORT_COUNTER_URL: 'https://other.example' }]) await assert.rejects(checkReportCounter({ env: invalid }));
  });
});

test('Production readiness verifies both attachments without counting them', async () => {
  await fixture(async ({ env, worker, requests, database }) => {
    env.REPORT_COUNTER_ENV = 'production';
    const settings = { NEXT_PUBLIC_SITE_ENV: 'production', NEXT_PUBLIC_REPORT_COUNTER_URL: productionOrigin };
    const request = (url, options) => worker.fetch(new Request(url, options), env);
    await checkReportCounter({ env: settings, request });
    assert.deepEqual(requests.filter(item => item.options.method === 'HEAD').map(item => item.url).sort(), [
      'https://joinpoppy.pl' + manifest.downloads.en.path,
      'https://joinpoppy.pl' + manifest.downloads.pl.path,
    ]);
    assert.equal(database.prepare('SELECT COUNT(*) AS n FROM report_download_counts').get().n, 0);
    await assert.rejects(checkReportCounter({ env: settings, request: (url, options) => options.method === 'HEAD'
      ? new Response(null, { status: 302, headers: { Location: 'https://drive.google.com/' } })
      : request(url, options) }), /direct PDF download/);
    const response = await request(productionOrigin + '/download/en');
    assert.equal(response.headers.get('X-Poppy-Counter'), 'counted');
    assert.equal(database.prepare('SELECT downloads FROM report_download_counts WHERE language = ?').get('en').downloads, 1);
  });
});

test('Frontend counter configuration selects the matching environment and rejects URL credentials, query strings and paths', async () => {
  const code = ts.transpileModule(await readFile('lib/report-counter-config.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const evaluate = (environment, configured) => {
    const evaluated = { exports: {} };
    new Function('process', 'module', 'exports', code)({ env: { NEXT_PUBLIC_SITE_ENV: environment, NEXT_PUBLIC_REPORT_COUNTER_URL: configured } }, evaluated, evaluated.exports);
    return evaluated.exports.reportCounterBaseUrl;
  };
  assert.equal(evaluate('staging', origin + '/'), origin);
  assert.equal(evaluate('production', productionOrigin), productionOrigin);
  assert.equal(evaluate('production', ''), null);
  assert.equal(evaluate(undefined, origin), null);
  assert.throws(() => evaluate('production', origin));
  for (const url of [origin + '/download/pl', origin + '?token=bad', origin.replace('https:', 'http:'), origin.replace('https://', 'https://user:pass@')]) assert.throws(() => evaluate('staging', url));
});
