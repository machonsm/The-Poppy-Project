const REPORT = 'polish-femtech-report-2026';
const MANIFESTS = {
  staging: 'https://machonsm.github.io/poppy-staging/report-downloads/manifest.json',
  production: 'https://joinpoppy.pl/report-downloads/manifest.json',
};
const FILENAMES = { pl: 'FemTech-w-Polsce-2026-PL.pdf', en: 'FemTech-in-Poland-2026-EN.pdf' };
const BASE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
};

function json(value, status = 200) {
  return Response.json(value, { status, headers: BASE_HEADERS });
}

function warsawDay(date) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en', {
    timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

async function authorized(request, secret) {
  if (typeof secret !== 'string' || secret.length < 32) return false;
  const header = request.headers.get('Authorization') || '';
  if (!header.startsWith('Bearer ') || header.length > 512) return false;
  const encode = value => new TextEncoder().encode(value);
  const [provided, expected] = await Promise.all([
    crypto.subtle.digest('SHA-256', encode(header.slice(7))),
    crypto.subtle.digest('SHA-256', encode(secret)),
  ]);
  const a = new Uint8Array(provided), b = new Uint8Array(expected);
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  return difference === 0;
}

async function loadManifest(requestSource, manifestUrl) {
  const response = await requestSource(manifestUrl, { redirect: 'manual', signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error('Report source unavailable');
  const value = await response.json();
  if (value.report_id !== REPORT) throw new Error('Unexpected report');
  for (const language of ['pl', 'en']) {
    const file = value.downloads?.[language];
    if (!file || !new RegExp(`^/report-downloads/femtech-poland-2026-${language}-[a-f0-9]{16}\\.pdf$`).test(file.path) ||
      !/^[a-f0-9]{64}$/.test(file.sha256) || !file.path.endsWith(`${file.sha256.slice(0, 16)}.pdf`) ||
      !Number.isSafeInteger(file.bytes) || file.bytes < 8 || file.bytes > 50 * 1024 * 1024) throw new Error('Invalid report source');
  }
  return value;
}

const statsPanel = environment => `<!doctype html><html lang="pl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Poppy — pobrania raportu</title>
<style>body{font:17px/1.6 system-ui,sans-serif;background:#f5ede0;color:#1a0a0a;max-width:760px;margin:50px auto;padding:24px}h1{color:#8b1a1a}input,button{font:inherit;padding:12px;border:1px solid #8b1a1a}button{background:#8b1a1a;color:white;cursor:pointer}table{border-collapse:collapse;width:100%;margin-top:20px}td,th{text-align:left;border-bottom:1px solid #ccc;padding:9px}label{display:block}input{max-width:90%;width:320px}p{overflow-wrap:anywhere}</style>
<h1>Pobrania raportu — ${environment === 'production' ? 'joinpoppy.pl' : 'staging'}</h1><p>Dzienne sumy żądań pobrania, czas Europe/Warsaw. Licznik uwzględnia także testowe i powtórne żądania.</p>
<form id="login"><label for="password">Hasło do statystyk</label><input id="password" type="password" autocomplete="current-password" required><button>Wyświetl / odśwież</button></form><p id="status" role="status"></p><div id="results"></div>
<script>document.querySelector('#login').addEventListener('submit',async event=>{event.preventDefault();const status=document.querySelector('#status'),results=document.querySelector('#results');results.replaceChildren();status.textContent='Ładowanie…';try{const response=await fetch('/api/stats',{headers:{Authorization:'Bearer '+document.querySelector('#password').value},credentials:'omit',cache:'no-store'});if(!response.ok)throw new Error(response.status===401?'Nieprawidłowe hasło.':'Statystyki są chwilowo niedostępne.');const data=await response.json();status.textContent='PL: '+data.totals.pl+' · EN: '+data.totals.en+' · Razem: '+(data.totals.pl+data.totals.en);const table=document.createElement('table');for(const cells of [['Dzień','Język','Żądania pobrania'],...data.daily.map(row=>[row.day,row.language.toUpperCase(),row.downloads])]){const row=document.createElement('tr');for(const value of cells){const cell=document.createElement('td');cell.textContent=value;row.append(cell)}table.append(row)}results.append(table)}catch(error){status.textContent=error.message}});</script></html>`;

// No cookies, IP addresses, referrers, user agents or client IDs are read into
// counter rows. Platform-level processing is covered separately in the policy.
// Dependency injection lets tests exercise actual SQL without Cloudflare login.
export function createCounter({ requestSource = fetch, now = () => new Date() } = {}) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      if (url.search) return json({ error: 'Query parameters are not supported' }, 400);
      if (!['GET', 'HEAD'].includes(request.method)) return json({ error: 'Method not allowed' }, 405);
      const environment = env.REPORT_COUNTER_ENV || 'staging';
      if (!Object.hasOwn(MANIFESTS, environment)) return json({ error: 'Counter configuration unavailable' }, 503);
      const manifestUrl = MANIFESTS[environment];

      if (url.pathname === '/' || url.pathname === '/stats') {
        return new Response(request.method === 'HEAD' ? null : statsPanel(environment), { headers: {
          ...BASE_HEADERS, 'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
        } });
      }

      if (url.pathname === '/health') {
        const checks = { database: false, sources: false, statsPassword: typeof env.STATS_TOKEN === 'string' && env.STATS_TOKEN.length >= 32 };
        try { await env.DB.prepare('SELECT report_id, language, day, downloads FROM report_download_counts LIMIT 1').first(); checks.database = true; } catch { /* No private errors in public health output. */ }
        try { await loadManifest(requestSource, manifestUrl); checks.sources = true; } catch { /* Keep source errors private. */ }
        const ready = Object.values(checks).every(Boolean);
        return json({ service: 'poppy-report-counter/v1', environment, report_id: REPORT, ready, checks }, ready ? 200 : 503);
      }

      if (url.pathname === '/api/stats') {
        if (!await authorized(request, env.STATS_TOKEN)) return json({ error: 'Unauthorized' }, 401);
        try {
          const { results } = await env.DB.prepare('SELECT day, language, downloads FROM report_download_counts WHERE report_id = ?1 ORDER BY day DESC, language').bind(REPORT).all();
          const totals = { pl: 0, en: 0 };
          for (const row of results) totals[row.language] += row.downloads;
          return json({ report_id: REPORT, timezone: 'Europe/Warsaw', totals, daily: results });
        } catch { return json({ error: 'Statistics unavailable' }, 503); }
      }

      const language = url.pathname.match(/^\/download\/(pl|en)$/)?.[1];
      if (!language) return json({ error: 'Not found' }, 404);
      try {
        const manifest = await loadManifest(requestSource, manifestUrl);
        const file = manifest.downloads[language];
        const upstreamHeaders = {};
        const range = request.headers.get('Range');
        if (range) upstreamHeaders.Range = range;
        const upstream = await requestSource(new URL(file.path.slice(1), new URL('../', manifestUrl)).href, {
          method: request.method, headers: upstreamHeaders, redirect: 'manual', signal: AbortSignal.timeout(30000),
        });
        if (![200, 206].includes(upstream.status)) return json({ error: 'PDF temporarily unavailable' }, 502);
        const mime = upstream.headers.get('Content-Type')?.split(';')[0].toLowerCase();
        const size = upstream.headers.get('Content-Length');
        if (!['application/pdf', 'application/octet-stream'].includes(mime) ||
          (upstream.status === 200 && size && Number(size) !== file.bytes)) {
          await upstream.body?.cancel();
          return json({ error: 'PDF temporarily unavailable' }, 502);
        }
        const headers = new Headers({
          ...BASE_HEADERS, 'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${FILENAMES[language]}"`,
        });
        for (const name of ['Content-Length', 'Content-Range', 'Accept-Ranges']) {
          if (upstream.headers.has(name)) headers.set(name, upstream.headers.get(name));
        }
        const purpose = `${request.headers.get('Purpose') || ''} ${request.headers.get('Sec-Purpose') || ''}`;
        const shouldCount = request.method === 'GET' && upstream.status === 200 && !range && !/prefetch|prerender/i.test(purpose);
        if (shouldCount) {
          // Atomic SQL increment; no per-person deduplication or fingerprinting.
          try {
            const result = await env.DB.prepare('INSERT INTO report_download_counts (report_id, language, day, downloads) VALUES (?1, ?2, ?3, 1) ON CONFLICT(report_id, language, day) DO UPDATE SET downloads = downloads + 1').bind(REPORT, language, warsawDay(now())).run();
            if (result.success !== true) throw new Error('Counter write failed');
            headers.set('X-Poppy-Counter', 'counted');
          } catch {
            // Never block access to a publication because the counter failed.
            headers.set('X-Poppy-Counter', 'unavailable');
          }
        } else headers.set('X-Poppy-Counter', 'not-counted');
        return new Response(request.method === 'HEAD' ? null : upstream.body, { status: upstream.status, headers });
      } catch { return json({ error: 'PDF temporarily unavailable' }, 502); }
    },
  };
}

export default createCounter();
