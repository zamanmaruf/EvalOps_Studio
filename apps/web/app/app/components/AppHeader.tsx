"use client";

import { useProjectEnv } from "../context/ProjectEnvContext";

export default function AppHeader() {
  const {
    projectId,
    environment,
    projects,
    environments,
    setProjectId,
    setEnvironment,
    loading,
    userEmail,
  } = useProjectEnv();

  async function handleLogout() {
    const token = typeof window !== "undefined" ? window.localStorage.getItem("evalops_access_token") : null;
    if (token) {
      try {
        await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/auth/logout`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        /* ignore */
      }
    }
    if (typeof window !== "undefined") {
      window.localStorage.removeItem("evalops_access_token");
      window.localStorage.removeItem("evalops_refresh_token");
      window.dispatchEvent(new CustomEvent("evalops:login"));
    }
    window.location.href = "/app/login";
  }

  return (
    <header className="flex items-center justify-between border-b border-slate-800 bg-slate-950/60 px-4 py-3">
      <div className="flex items-center gap-2 text-xs text-slate-300">
        <span className="hidden text-slate-400 sm:inline">Project</span>
        {loading ? (
          <span className="rounded bg-slate-800 px-2 py-0.5 text-xs font-medium">
            …
          </span>
        ) : (
          <select
            value={projectId ?? ""}
            onChange={(e) => {
              const v = e.target.value;
              setProjectId(v ? parseInt(v, 10) : null);
            }}
            className="rounded bg-slate-800 px-2 py-0.5 text-xs font-medium text-white outline-none focus:ring-1 focus:ring-indigo-500"
          >
            {!projectId && <option value="">—</option>}
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
        <span className="hidden text-slate-400 sm:inline">Env</span>
        {loading ? (
          <span className="rounded bg-slate-800 px-2 py-0.5 text-xs font-medium">
            …
          </span>
        ) : (
          <select
            value={environment ?? ""}
            onChange={(e) => setEnvironment(e.target.value || null)}
            className="rounded bg-slate-800 px-2 py-0.5 text-xs font-medium text-white outline-none focus:ring-1 focus:ring-indigo-500"
          >
            {!environment && <option value="">—</option>}
            {environments.map((e) => (
              <option key={e.id} value={e.name}>
                {e.name}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="flex items-center gap-2 text-xs text-slate-300">
        <span className="rounded bg-slate-800 px-2 py-0.5 text-xs font-medium">
          {userEmail ?? "—"}
        </span>
        <button
          type="button"
          onClick={handleLogout}
          className="rounded bg-slate-800 px-2 py-0.5 text-xs font-medium hover:bg-slate-700"
        >
          Logout
        </button>
      </div>
    </header>
  );
}
