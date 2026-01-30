"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import PageIntro from "../components/PageIntro";
import { useProjectEnv } from "../context/ProjectEnvContext";

interface Replay {
  id: number;
  project_id: number;
  source_trace_id: number;
  target_endpoint: string | null;
  new_config: Record<string, unknown>;
  status: string;
  replayed_trace_id: number | null;
  metric_deltas: Record<string, unknown> | null;
  error_message: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
}

export default function ReplayListPage() {
  const { projectId } = useProjectEnv();
  const [replays, setReplays] = useState<Replay[]>([]);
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
    const url = `${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/replays${projectId != null ? `?project_id=${projectId}` : ""}`;
    fetch(url, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          const msg = typeof body?.detail === "string" ? body.detail : "Failed to load replays";
          throw new Error(msg);
        }
        return res.json();
      })
      .then((data: Replay[]) => {
        setReplays(data);
        setLoading(false);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to load replays");
        setLoading(false);
      });
  }, [projectId]);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-white">Replays</h1>
      <PageIntro
        description="Replays re-run a trace against a new endpoint or config. Compare latency and cost before vs after."
      />
      <div className="flex items-center justify-between">
        <div />
        <Link
          href="/app/replay/new"
          className="rounded-md bg-indigo-500 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-400"
        >
          Create Replay
        </Link>
      </div>
      {loading && <p className="text-sm text-slate-300">Loading replays…</p>}
      {error && <p className="text-sm text-red-400">{error}</p>}
      {!loading && !error && projectId == null && (
        <p className="text-sm text-slate-400">Select a project in the header to view replays.</p>
      )}
      {!loading && !error && projectId != null && replays.length === 0 && (
        <p className="text-sm text-slate-400">No replays yet. Create a replay from a trace to re-run it with new config.</p>
      )}
      {replays.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950/40">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-900/60 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-2">ID</th>
                <th className="px-4 py-2">Source trace</th>
                <th className="px-4 py-2">Target</th>
                <th className="px-4 py-2">Status</th>
                <th className="px-4 py-2">Replayed</th>
                <th className="px-4 py-2">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {replays.map((r) => (
                <tr key={r.id} className="hover:bg-slate-900/60">
                  <td className="px-4 py-2">
                    <Link
                      href={`/app/replay/${r.id}`}
                      className="text-xs font-medium text-indigo-300 hover:text-indigo-200"
                    >
                      {r.id}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-xs text-slate-200">
                    <Link href={`/app/traces/${r.source_trace_id}`} className="text-indigo-300 hover:text-indigo-200">
                      {r.source_trace_id}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-xs text-slate-200 truncate max-w-[160px]" title={r.target_endpoint || ""}>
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
                  <td className="px-4 py-2 text-xs text-slate-200">
                    {r.replayed_trace_id != null ? (
                      <Link href={`/app/traces/${r.replayed_trace_id}`} className="text-indigo-300 hover:text-indigo-200">
                        {r.replayed_trace_id}
                      </Link>
                    ) : (
                      "—"
                    )}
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
