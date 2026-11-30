import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { GoogleAuth } from 'google-auth-library';
import { writeCsv } from './cms-csv.mjs';

let auth;
async function getAuth() {
  if (auth) return auth;
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON || (process.env.CMS_GOOGLE_CREDENTIALS_FILE ? await readFile(process.env.CMS_GOOGLE_CREDENTIALS_FILE, 'utf8') : null);
  if (!raw) return null;
  let credentials;
  try { credentials = JSON.parse(raw); } catch { throw new Error('Google credentials must be valid JSON; keep them in a GitHub secret, not the spreadsheet'); }
  if (!credentials.client_email || !credentials.private_key) throw new Error('Google service account credentials are incomplete');
  auth = new GoogleAuth({ credentials, scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly', 'https://www.googleapis.com/auth/drive.readonly'] });
  return auth;
}

async function googleRequest(url) {
  const client = await getAuth();
  if (!client) throw new Error('Private Google Sheets and Drive files need GOOGLE_SERVICE_ACCOUNT_JSON (or CMS_GOOGLE_CREDENTIALS_FILE locally)');
  let headers;
  try { headers = await client.getRequestHeaders(url); } catch { throw new Error('Google sign-in failed; check the service account secret and enabled APIs'); }
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`Google API returned HTTP ${response.status}; check sharing and read permissions`);
  return response;
}

export function sheetCoordinates(value) {
  const url = new URL(value);
  const id = url.hostname === 'docs.google.com' && url.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/)?.[1];
  if (url.protocol !== 'https:' || !id) throw new Error('Use a Google Sheets spreadsheet link');
  const gid = url.searchParams.get('gid') || new URLSearchParams(url.hash.slice(1)).get('gid') || '0';
  if (!/^\d+$/.test(gid)) throw new Error('Invalid spreadsheet tab ID (gid)');
  return { id, gid };
}

export async function readSheetCsv(value) {
  const { id, gid } = sheetCoordinates(value);
  if (!(await getAuth())) {
    const url = `https://docs.google.com/spreadsheets/d/${id}/export?format=csv&gid=${gid}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(`Google Sheets returned HTTP ${response.status}; share the test sheet with the build's Google service account`);
    return response.text();
  }
  const base = `https://sheets.googleapis.com/v4/spreadsheets/${id}`;
  const metadata = await (await googleRequest(`${base}?fields=sheets.properties`)).json();
  const tab = metadata.sheets?.find(sheet => String(sheet.properties.sheetId) === gid)?.properties.title;
  if (!tab) throw new Error(`Spreadsheet tab ${gid} not found`);
  const range = encodeURIComponent(`'${tab.replaceAll("'", "''")}'`);
  const data = await (await googleRequest(`${base}/values/${range}`)).json();
  if (!data.values?.length) throw new Error(`Spreadsheet tab ${gid} is empty`);
  const [headers, ...rows] = data.values;
  return writeCsv(headers, rows.map(row => Object.fromEntries(headers.map((header, i) => [header, row[i] ?? '']))));
}

export function driveFileId(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || !['drive.google.com', 'docs.google.com'].includes(url.hostname)) return null;
  const id = url.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/)?.[1] || url.searchParams.get('id');
  if (!id || !/^[a-zA-Z0-9_-]{10,}$/.test(id)) throw new Error('Use the sharing link for an image file, not a Drive folder or document');
  return id;
}

export async function downloadDriveImage(fileId, { maxBytes }) {
  const folder = process.env.CMS_DRIVE_FOLDER_ID;
  if (!folder || !/^[a-zA-Z0-9_-]{10,}$/.test(folder)) throw new Error('Set CMS_DRIVE_FOLDER_ID to the shared test covers folder ID');
  const base = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`;
  const metadata = await (await googleRequest(`${base}?fields=mimeType,size,parents,trashed&supportsAllDrives=true`)).json();
  if (metadata.trashed || !metadata.parents?.includes(folder)) throw new Error('Image is not directly inside the configured covers folder');
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(metadata.mimeType)) throw new Error('Drive cover must be a JPG, PNG, WebP or AVIF image');
  if (!Number.isFinite(Number(metadata.size)) || Number(metadata.size) > maxBytes) throw new Error('Drive cover exceeds the size limit');
  return readLimited(await googleRequest(`${base}?alt=media&supportsAllDrives=true`), maxBytes);
}

// Only the two explicitly configured report IDs are fetched. No folder listing
// or browser-side credentials are needed for visitors to download the PDFs.
export async function downloadDrivePdf(fileId, { maxBytes }) {
  if (!(await getAuth())) return downloadPublicDrivePdf(fileId, { maxBytes });
  const base = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`;
  let response;
  try { response = await googleRequest(`${base}?fields=mimeType,size,trashed,md5Checksum,capabilities.canDownload&supportsAllDrives=true`); }
  catch (error) {
    if (!/HTTP (403|404)\b/.test(error.message)) throw error;
    // This only succeeds for an already-public, explicitly selected file. It
    // never changes sharing permissions or sends credentials to a public URL.
    console.log('Authenticated Drive report access unavailable; trying its public download link.');
    return downloadPublicDrivePdf(fileId, { maxBytes });
  }
  const metadata = await response.json();
  if (metadata.trashed || metadata.mimeType !== 'application/pdf') throw new Error('Report must be an uploaded PDF file on Google Drive');
  if (metadata.capabilities?.canDownload === false) throw new Error('Google Drive does not allow this report to be downloaded');
  const size = Number(metadata.size);
  if (!Number.isSafeInteger(size) || size < 1 || size > maxBytes) throw new Error('Report exceeds the PDF size limit or is empty');
  const bytes = await readLimited(await googleRequest(`${base}?alt=media&supportsAllDrives=true`), maxBytes);
  if (bytes.length !== size || (metadata.md5Checksum && createHash('md5').update(bytes).digest('hex') !== metadata.md5Checksum)) throw new Error('Report changed during download; try the build again');
  return bytes;
}

export async function downloadPublicDrivePdf(fileId, { maxBytes, request = fetch }) {
  const url = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
  const response = await request(url, { signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error(`Public PDF download returned HTTP ${response.status}; check Drive API access or the file's sharing settings`);
  const bytes = await readLimited(response, maxBytes);
  if (bytes.subarray(0, 5).toString('ascii') !== '%PDF-') throw new Error('Drive returned a login/confirmation page instead of a PDF; enable Google Drive API and grant the service account Viewer access');
  return bytes;
}

export async function readLimited(response, maxBytes) {
  const size = Number(response.headers.get('content-length'));
  if (size > maxBytes) throw new Error('Image exceeds the size limit');
  const chunks = []; let total = 0;
  for await (const chunk of response.body) {
    total += chunk.length;
    if (total > maxBytes) throw new Error('Image exceeds the size limit');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
