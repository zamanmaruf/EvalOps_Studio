const RETRIES = 12;
const DELAY_MS = 2500;

async function check(url: string): Promise<boolean> {
  for (let i = 0; i < RETRIES; i++) {
    try {
      const r = await fetch(url, { method: "GET", signal: AbortSignal.timeout(5000) });
      if (r.ok) return true;
    } catch {
      /* ignore */
    }
    await new Promise((r) => setTimeout(r, DELAY_MS));
  }
  return false;
}

async function globalSetup(): Promise<void> {
  if (!(await check("http://localhost:3000"))) {
    throw new Error(
      'E2E requires the web app at http://localhost:3000. Run "make dev" (or docker compose up), then "make e2e".'
    );
  }
  if (!(await check("http://localhost:8000/healthz"))) {
    throw new Error(
      'E2E requires the API at http://localhost:8000. Run "make dev", then "make e2e".'
    );
  }
}

export default globalSetup;
