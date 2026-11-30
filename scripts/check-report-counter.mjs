import { pathToFileURL } from 'node:url';

export async function checkReportCounter({ env = process.env, request = fetch } = {}) {
  const configured = env.NEXT_PUBLIC_REPORT_COUNTER_URL?.trim();
  if (!configured) { console.log('Report counter is not enabled; native PDF links remain active.'); return; }
  const url = new URL(configured);
  if (env.NEXT_PUBLIC_SITE_ENV !== 'staging' || url.origin !== 'https://poppy-report-counter-staging.joinpoppypl.workers.dev' || url.username || url.password || url.search || url.hash || !['', '/'].includes(url.pathname)) throw new Error('Only the approved staging report counter can be enabled');
  const response = await request(`${url.origin}/health`, {
    headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (compatible; PoppyStagingHealth/1.0)' },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Report counter is not ready (HTTP ${response.status}); keep STAGING_REPORT_COUNTER_URL unset until setup is complete`);
  const health = await response.json();
  if (health.service !== 'poppy-report-counter/v1' || health.environment !== 'staging' || health.report_id !== 'polish-femtech-report-2026' || health.ready !== true ||
    !['database', 'sources', 'statsPassword'].every(key => health.checks?.[key] === true)) throw new Error('Report counter health did not confirm its database, PDF sources and protected statistics');
  console.log('Staging report counter is ready: database, source PDFs and protected statistics verified.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) checkReportCounter().catch(error => { console.error(error.message); process.exitCode = 1; });
