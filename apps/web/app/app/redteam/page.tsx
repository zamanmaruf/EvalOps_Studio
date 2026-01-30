"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import PageIntro from "../components/PageIntro";
import { useProjectEnv } from "../context/ProjectEnvContext";

interface RedteamRun {
  id: number;
  project_id: number;
  environment: string;
  template_id: number | null;
  status: string;
  target_endpoint: string | null;
  target_model: string | null;
  started_at: string | null;
  finished_at: string | null;
  error_message: string | null;
  created_at: string;
}

export default function RedteamListPage() {
  const { projectId, environment } = useProjectEnv();
  const [runs, setRuns] = useState<RedteamRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = typeof window !== "undefined" ? window.localStorage.getItem("evalops_access_token") : null;
    if (!token) {
      setError("Missing access token. Please sign in again.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const url = `${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/redteam/runs${projectId != null ? `?project_id=${projectId}` : ""}`;
    fetch(url, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(typeof body?.detail === "string" ? body.detail : "Failed to load red-team runs");
        }
        return res.json();
      })
      .then((data: RedteamRun[]) => {
        setRuns(data);
        setLoading(false);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to load red-team runs");
        setLoading(false);
      });
  }, [projectId]);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-white">Red-team</h1>
      <PageIntro
        description="Red-team runs test your model against adversarial prompts (e.g., prompt injection, jailbreaking). Findings show pass/fail per scenario."
      />
      <div className="flex items-center justify-between">
        <div />
        <Link
          href="/app/redteam/new"
          className="rounded-md bg-indigo-500 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-400"
        >
          Create run
        </Link>
      </div>
      {loading && <p className="text-sm text-slate-300">Loading red-team runs…</p>}
      {error && <p className="text-sm text-red-400">{error}</p>}
      {!loading && !error && projectId == null && (
        <p className="text-sm text-slate-400">Select a project in the header to view red-team runs.</p>
      )}
      {!loading && !error && projectId != null && runs.length === 0 && (
        <p className="text-sm text-slate-400">No red-team runs yet. Create a run and select templates. Point to your model endpoint.</p>
      )}
      {runs.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950/40">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-900/60 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-2">ID</th>
                <th className="px-4 py-2">Env</th>
                <th className="px-4 py-2">Template</th>
                <th className="px-4 py-2">Target</th>
                <th className="px-4 py-2">Status</th>
                <th className="px-4 py-2">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {runs.map((r) => (
                <tr key={r.id} className="hover:bg-slate-900/60">
                  <td className="px-4 py-2">
                    <Link
                      href={`/app/redteam/runs/${r.id}`}
                      className="text-xs font-medium text-indigo-300 hover:text-indigo-200"
                    >
                      {r.id}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-xs text-slate-200">{r.environment}</td>
                  <td className="px-4 py-2 text-xs text-slate-200">{r.template_id ?? "—"}</td>
                  <td className="px-4 py-2 text-xs text-slate-200 truncate max-w-[140px]" title={r.target_endpoint || ""}>
                    {r.target_endpoint || "—"}
                  </td>
                  <td className="px-4 py-2">
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-medium ${
                        r.status === "completed"
                          ? "bg-emerald-900/50 text-emerald-300"
                          : r.status === "failed"
                            ? "bg-red-900/40 text-red-300"
                            : "bg-slate-700 text-slate-300"
                      }`}
                    >
                      {r.status}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-xs text-slate-200">{new Date(r.created_at).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
