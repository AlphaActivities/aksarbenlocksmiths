export function makeMikeEvidenceBrowser(env, launch) {
  if (env?.ALPHA_V2_MIKE_EVIDENCE_ENABLED !== '1' || env.WORKERS_FREE_CONFIRMED !== '1') throw Error('Private browser execution disabled');
  if (!env.ALPHA_VISUAL_BROWSER || typeof launch !== 'function') throw Error('Private browser binding unavailable');
  return {
    async newContext(options) {
      const browser = await launch(env.ALPHA_VISUAL_BROWSER);
      try {
        const context = await browser.newContext(options);
        return {
          route: (...args) => context.route(...args),
          routeWebSocket: (...args) => context.routeWebSocket(...args),
          newPage: (...args) => context.newPage(...args),
          async close() {
            try { await context.close(); } finally { await browser.close(); }
          }
        };
      } catch (error) {
        await browser.close();
        throw error;
      }
    }
  };
}
