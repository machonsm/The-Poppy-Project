import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { syncReport } from './sync-report.mjs';
import { downloadPublicDrivePdf } from './cms-google.mjs';

const env = {
  NEXT_PUBLIC_SITE_ENV: 'staging',
  REPORT_PL_DRIVE_URL: 'https://drive.google.com/file/d/report_polish_123/view?usp=sharing',
  REPORT_EN_DRIVE_URL: 'https://drive.google.com/file/d/report_english_123/view?usp=sharing',
};

test('Public mock PDF downloads preserve bytes and reject login pages, access errors and oversized responses', async () => {
  const bytes = Buffer.from('%PDF-1.7\nPublic mock\n%%EOF');
  const result = await downloadPublicDrivePdf('public_mock_123', { maxBytes: 100, request: async url => {
    assert.equal(new URL(url).hostname, 'drive.google.com');
    assert.equal(new URL(url).searchParams.get('id'), 'public_mock_123');
    return new Response(bytes);
  } });
  assert.deepEqual(result, bytes);
  await assert.rejects(downloadPublicDrivePdf('public_mock_123', { maxBytes: 100, request: async () => new Response('<html>Sign in</html>') }), /instead of a PDF/);
  await assert.rejects(downloadPublicDrivePdf('public_mock_123', { maxBytes: 100, request: async () => new Response('', { status: 403 }) }), /HTTP 403/);
  await assert.rejects(downloadPublicDrivePdf('public_mock_123', { maxBytes: 4, request: async () => new Response(bytes) }), /size limit/);
});

async function workspace(run) {
  const folder = await mkdtemp(path.join(tmpdir(), 'poppy-report-test-'));
  const manifest = pathToFileURL(path.join(folder, 'downloads.json'));
  const destination = pathToFileURL(path.join(folder, 'pdfs') + path.sep);
  const saved = JSON.stringify({ pl: null, en: null });
  await writeFile(manifest, saved);
  try { await run({ manifest, destination, saved }); }
  finally { await rm(folder, { recursive: true, force: true }); }
}

test('Unconfigured staging leaves downloads pending and production requires both source links', async () => {
  await workspace(async options => {
    const loadPdf = async () => { throw new Error('Must not request a file'); };
    await syncReport({ ...options, env: {}, loadPdf });
    for (const invalid of [
      { ...env, REPORT_EN_DRIVE_URL: '' },
      { NEXT_PUBLIC_SITE_ENV: 'production' },
      { ...env, NEXT_PUBLIC_SITE_ENV: 'local' },
      { ...env, REPORT_EN_DRIVE_URL: env.REPORT_PL_DRIVE_URL },
      { ...env, REPORT_PL_DRIVE_URL: 'https://example.com/report.pdf' },
      { ...env, REPORT_PL_DRIVE_URL: 'https://drive.google.com/drive/folders/report_polish_123' },
    ]) await assert.rejects(syncReport({ ...options, env: invalid, loadPdf }), /Configure both|require a staging or production|two different|sharing link/);
    assert.equal(await readFile(options.manifest, 'utf8'), options.saved);
  });
});

test('Failed EN download or an HTML login page cannot publish partial PL/EN links', async () => {
  await workspace(async options => {
    for (const fail of [async () => { throw new Error('HTTP 403'); }, async () => Buffer.from('<html>Sign in</html>')]) {
      const loadPdf = async id => id.includes('polish') ? Buffer.from('%PDF-1.7\nPolish fixture\n%%EOF') : fail();
      await assert.rejects(syncReport({ ...options, env, loadPdf }), /EN report/);
      assert.equal(await readFile(options.manifest, 'utf8'), options.saved);
      await assert.rejects(readdir(options.destination), /ENOENT/);
    }
  });
});

test('Both language downloads preserve the original bytes and use separate immutable local PDF URLs', async () => {
  await workspace(async options => {
    const files = {
      report_polish_123: Buffer.from('%PDF-1.7\nPolish fixture\n%%EOF'),
      report_english_123: Buffer.from('%PDF-1.7\nEnglish fixture\n%%EOF'),
    };
    const result = await syncReport({ ...options, env: { ...env, NEXT_PUBLIC_SITE_ENV: 'production' }, loadPdf: async id => files[id] });
    assert.deepEqual(JSON.parse(await readFile(options.manifest, 'utf8')), result);
    const publicManifest = JSON.parse(await readFile(new URL('manifest.json', options.destination), 'utf8'));
    assert.deepEqual(publicManifest, { report_id: 'polish-femtech-report-2026', downloads: result });
    assert(!JSON.stringify(publicManifest).includes('drive.google.com'));
    for (const language of ['pl', 'en']) {
      const entry = result[language];
      assert.match(entry.path, new RegExp(`^/report-downloads/femtech-poland-2026-${language}-[a-f0-9]{16}\\.pdf$`));
      assert.match(entry.sha256, /^[a-f0-9]{64}$/);
      const expected = files[language === 'pl' ? 'report_polish_123' : 'report_english_123'];
      assert.equal(entry.bytes, expected.length);
      assert.deepEqual(await readFile(new URL(path.basename(entry.path), options.destination)), expected);
    }
    assert.notEqual(result.pl.path, result.en.path);
    assert(!JSON.stringify(result).includes('drive.google.com'));
  });
});

test('Two explicitly selected mock file IDs can share content while keeping separate language URLs', async () => {
  await workspace(async options => {
    const bytes = Buffer.from('%PDF-1.7\nShared mock fixture\n%%EOF');
    const result = await syncReport({ ...options, env, loadPdf: async () => bytes });
    assert.equal(result.pl.sha256, result.en.sha256);
    assert.notEqual(result.pl.path, result.en.path);
  });
});
