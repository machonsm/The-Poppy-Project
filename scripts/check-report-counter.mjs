import { pathToFileURL } from 'node:url';

export async function checkReportCounter({ env = process.env, request = fetch } = {}) {
  const configured = env.NEXT_PUBLIC_REPORT_COUNTER_URL?.trim();
  if (!configured) { console.log('Report counter is not enabled; native PDF links remain active.'); return; }
  const environment = env.NEXT_PUBLIC_SITE_ENV;
  const approvedOrigin = environment === 'production' ? 'https://poppy-report-counter.joinpoppypl.workers.dev' :
    environment === 'staging' ? 'https://poppy-report-counter-staging.joinpoppypl.workers.dev' : null;
  const url = new URL(configured);
  if (url.origin !== approvedOrigin || url.username || url.password || url.search || url.hash || !['', '/'].includes(url.pathname)) throw new Error('Only the approved report counter for this environment can be enabled');
  const response = await request(`${url.origin}/health`, {
    headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (compatible; PoppyReportHealth/1.0)' },
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Report counter is not ready (HTTP ${response.status})`);
  const health = await response.json();
  if (health.service !== 'poppy-report-counter/v1' || health.environment !== environment || health.report_id !== 'polish-femtech-report-2026' || health.ready !== true ||
    !['database', 'sources', 'statsPassword'].every(key => health.checks?.[key] === true)) throw new Error('Report counter health did not confirm its database, PDF sources and protected statistics');
  if (environment === 'production') {
    await Promise.all(['pl', 'en'].map(async language => {
      const pdf = await request(`${url.origin}/download/${language}`, { method: 'HEAD', redirect: 'error', signal: AbortSignal.timeout(20000) });
      if (pdf.status !== 200 || pdf.headers.get('Content-Type') !== 'application/pdf' ||
        !pdf.headers.get('Content-Disposition')?.startsWith('attachment;') ||
        pdf.headers.get('X-Poppy-Counter') !== 'not-counted') throw new Error(`Production ${language.toUpperCase()} response is not a direct PDF download`);
    }));
  }
  console.log(`Report counter (${environment}) is ready: database, source PDFs and protected statistics verified.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) checkReportCounter().catch(error => { console.error(error.message); process.exitCode = 1; });
