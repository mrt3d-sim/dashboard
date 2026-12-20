/**
 * What a live run works on. Nothing has a default: a forgotten variable must never lead to the stack that somebody
 * works with (decision 278).
 */
export function liveEnv(env: Record<string, string | undefined>) {
  const step = env['LIVE_STEP'] ?? '';
  const needed = ['DASHBOARD_URL', 'API_BASE_URL', 'AUTH_URL', 'DEMO_BEARER', ...(['timeout', 'reconnect'].includes(step) ? ['COMPOSE_PROJECT_NAME'] : [])];
  const missing = needed.filter((name) => !env[name]);
  if (missing.length > 0) throw new Error(`Live tests refuse to run without ${missing.join(', ')} (SETUP.md, Live acceptance)`);
  return { dashboard: env['DASHBOARD_URL']!, api: env['API_BASE_URL']!, auth: env['AUTH_URL']!, bearer: env['DEMO_BEARER']!, step };
}
