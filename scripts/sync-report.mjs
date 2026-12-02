import { createHash } from 'node:crypto';
import { mkdir, writeFile, rename } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { driveFileId, downloadDrivePdf } from './cms-google.mjs';

export const maxReportBytes = 50 * 1024 * 1024;

export async function syncReport({
  env = process.env,
  loadPdf = downloadDrivePdf,
  destination = new URL('../public/report-downloads/', import.meta.url),
  manifest = new URL('../data/report-downloads.json', import.meta.url),
} = {}) {
  const urls = { pl: env.REPORT_PL_DRIVE_URL?.trim(), en: env.REPORT_EN_DRIVE_URL?.trim() };
  const production = env.NEXT_PUBLIC_SITE_ENV === 'production';
  if (!urls.pl && !urls.en && !production) {
    console.log('Report PDFs are not connected yet; keeping the saved download state.');
    return;
  }
  if (!production && env.NEXT_PUBLIC_SITE_ENV !== 'staging') throw new Error('Report PDF imports require a staging or production build');
  if (!urls.pl || !urls.en) throw new Error('Configure both the PL and EN report PDF links before enabling downloads');
  const ids = {};
  for (const language of ['pl', 'en']) {
    try { ids[language] = driveFileId(urls[language]); } catch { /* Report-specific error below. */ }
    if (!ids[language]) throw new Error(`The ${language.toUpperCase()} report needs a Google Drive file sharing link`);
  }
  if (ids.pl === ids.en) throw new Error('PL and EN must refer to two different report files');

  const downloads = {};
  // Validate both files before changing the manifest or publishing any link.
  for (const language of ['pl', 'en']) {
    let bytes;
    try { bytes = await loadPdf(ids[language], { maxBytes: maxReportBytes }); }
    catch (error) { throw new Error(`${language.toUpperCase()} report: ${error.message}`); }
    if (!Buffer.isBuffer(bytes) || bytes.length < 8 || bytes.length > maxReportBytes || bytes.subarray(0, 5).toString('ascii') !== '%PDF-') throw new Error(`${language.toUpperCase()} report is not a valid PDF download`);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    downloads[language] = { bytes, sha256 };
  }
  await mkdir(destination, { recursive: true });
  const result = {};
  for (const language of ['pl', 'en']) {
    const { bytes, sha256 } = downloads[language];
    const filename = `femtech-poland-2026-${language}-${sha256.slice(0, 16)}.pdf`;
    await writeFile(new URL(filename, destination), bytes);
    result[language] = { path: `/report-downloads/${filename}`, sha256, bytes: bytes.length };
  }
  const temporary = new URL(manifest.href + '.tmp');
  await writeFile(temporary, JSON.stringify(result, null, 2) + '\n');
  await rename(temporary, manifest);
  const publicManifest = new URL('manifest.json', destination);
  const publicTemporary = new URL('manifest.json.tmp', destination);
  await writeFile(publicTemporary, JSON.stringify({ report_id: 'polish-femtech-report-2026', downloads: result }, null, 2) + '\n');
  await rename(publicTemporary, publicManifest);
  console.log(`Report import completed: PL ${result.pl.bytes} bytes, EN ${result.en.bytes} bytes. Original PDF bytes preserved.`);
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) syncReport().catch(error => { console.error(error.message); process.exitCode = 1; });
