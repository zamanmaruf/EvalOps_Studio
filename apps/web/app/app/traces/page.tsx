"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import PageIntro from "../components/PageIntro";
import StatCard from "../components/StatCard";
import { useProjectEnv } from "../context/ProjectEnvContext";

interface Trace {
  id: number;
  external_trace_id?: string | null;
  project_id: number;
  environment: string;
  started_at: string;
  duration_ms?: number | null;
  cost_usd?: number | null;
  status: string;
  model?: string | null;
  summary_preview?: string | null;
}

export default function TracesPage() {
  const { projectId, environment } = useProjectEnv();
  const [traces, setTraces] = useState<Trace[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = typeof window !== "undefined" ? window.localStorage.getItem("evalops_access_token") : null;
    if (!token) {
      setError("Missing access token. Please sign in again.");
      setLoading(false);
      return;
    }
    if (projectId == null || !environment) {
      setTraces([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const url = `${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/traces?project_id=${projectId}&environment=${encodeURIComponent(environment)}`;
    fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`
      }
    })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          const errorMsg = Array.isArray(body?.detail)
            ? body.detail.map((e: any) => `${e.loc?.join(".") || ""}: ${e.msg || ""}`).join(", ")
            : typeof body?.detail === "string"
            ? body.detail
            : "Failed to load traces";
          throw new Error(errorMsg);
        }
        return res.json();
      })
      .then((data: Trace[]) => {
        setTraces(data);
        setLoading(false);
      })
      .catch((err: unknown) => {
        const errorMsg = err instanceof Error ? err.message : typeof err === "string" ? err : "Failed to load traces";
        setError(errorMsg);
        setLoading(false);
      });
  }, [projectId, environment]);

  const totalCost = traces.reduce((a, t) => a + (t.cost_usd ?? 0), 0);
  const tracesWithLatency = traces.filter((t) => t.duration_ms != null);
  const avgLatency =
    tracesWithLatency.length > 0
      ? tracesWithLatency.reduce((a, t) => a + (t.duration_ms ?? 0), 0) /
        tracesWithLatency.length
      : 0;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-white">Traces</h1>
      <PageIntro
        description="Traces are LLM call logs from your app. Each trace has spans (e.g., retrieval, model, tool) that show the execution flow."
      />
      {loading && <p className="text-sm text-slate-300">Loading traces…</p>}
      {error && <p className="text-sm text-red-400">{typeof error === "string" ? error : String(error)}</p>}
      {!loading && !error && (projectId == null || !environment) && (
        <p className="text-sm text-slate-400">
          Select a project and environment in the header to view traces.
        </p>
      )}
      {!loading && !error && projectId != null && environment && traces.length === 0 && (
        <p className="text-sm text-slate-400">
          No traces yet. Ingest traces via <code className="font-mono text-xs">POST /v1/ingest</code> with your API key. See API docs for the JSON format.
        </p>
      )}
      {traces.length > 0 && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label="Total traces" value={traces.length} />
            <StatCard
              label="Avg latency"
              value={avgLatency > 0 ? `${avgLatency.toFixed(0)} ms` : "—"}
            />
            <StatCard
              label="Total cost"
              value={`$${totalCost.toFixed(4)}`}
            />
          </div>
        <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950/40">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-900/60 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-2">Started</th>
                <th className="px-4 py-2">Status</th>
                <th className="px-4 py-2">Model</th>
                <th className="px-4 py-2">Env</th>
                <th className="px-4 py-2">Summary</th>
                <th className="px-4 py-2 text-right">Latency (ms)</th>
                <th className="px-4 py-2 text-right">Cost (USD)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {traces.map((t) => (
                <tr key={t.id} className="hover:bg-slate-900/60">
                  <td className="px-4 py-2">
                    <Link
                      href={`/app/traces/${t.id}`}
                      className="text-xs font-medium text-indigo-300 hover:text-indigo-200"
                    >
                      {new Date(t.started_at).toLocaleString()}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-xs">
                    <span
                      className={
                        "rounded px-2 py-0.5 text-xs font-medium " +
                        (t.status === "ok"
                          ? "bg-emerald-900/50 text-emerald-300"
                          : "bg-red-900/40 text-red-300")
                      }
                    >
                      {t.status}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-xs text-slate-200">{t.model ?? "—"}</td>
                  <td className="px-4 py-2 text-xs text-slate-200">{t.environment}</td>
                  <td className="max-w-[200px] truncate px-4 py-2 text-xs text-slate-400" title={t.summary_preview ?? ""}>
                    {t.summary_preview ?? "—"}
                  </td>
                  <td className="px-4 py-2 text-right text-xs text-slate-200">
                    {t.duration_ms != null ? t.duration_ms.toFixed(0) : "—"}
                  </td>
                  <td className="px-4 py-2 text-right text-xs text-slate-200">
                    {t.cost_usd != null ? t.cost_usd.toFixed(4) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  );
}

