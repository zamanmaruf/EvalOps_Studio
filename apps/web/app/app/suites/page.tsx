"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import PageIntro from "../components/PageIntro";
import { useProjectEnv } from "../context/ProjectEnvContext";

interface Suite {
  id: number;
  project_id: number;
  name: string;
  description?: string | null;
  config: Record<string, unknown>;
  created_at: string;
}

export default function SuitesPage() {
  const { projectId } = useProjectEnv();
  const [suites, setSuites] = useState<Suite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = typeof window !== "undefined" ? window.localStorage.getItem("evalops_access_token") : null;
    if (!token) {
      setError("Missing access token. Please sign in again.");
      setLoading(false);
      return;
    }
    if (projectId == null) {
      setSuites([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const url = `${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/suites?project_id=${projectId}`;
    fetch(url, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          const errorMsg = Array.isArray(body?.detail)
            ? body.detail.map((e: any) => `${e.loc?.join(".") || ""}: ${e.msg || ""}`).join(", ")
            : typeof body?.detail === "string"
            ? body.detail
            : "Failed to load suites";
          throw new Error(errorMsg);
        }
        return res.json();
      })
      .then((data: Suite[]) => {
        setSuites(data);
        setLoading(false);
      })
      .catch((err: unknown) => {
        const errorMsg = err instanceof Error ? err.message : typeof err === "string" ? err : "Failed to load suites";
        setError(errorMsg);
        setLoading(false);
      });
  }, [projectId]);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-white">Suites</h1>
      <PageIntro
        description="Suites define what to evaluate and how. Each suite selects a dataset and configures metrics (e.g., required_fields, latency_threshold)."
      />
      {loading && <p className="text-sm text-slate-300">Loading suites…</p>}
      {error && <p className="text-sm text-red-400">{typeof error === "string" ? error : String(error)}</p>}
      <div className="flex items-center justify-between">
        <div />
        <Link
          href="/app/suites/new"
          className="rounded-md bg-indigo-500 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-400"
        >
          Create Suite
        </Link>
      </div>
      {!loading && !error && projectId == null && (
        <p className="text-sm text-slate-400">
          Select a project in the header to view suites.
        </p>
      )}
      {!loading && !error && projectId != null && suites.length === 0 && (
        <p className="text-sm text-slate-400">
          No suites yet. Create a suite and select a dataset. Add metrics (e.g., required_fields, latency_threshold).
        </p>
      )}
      {suites.length > 0 && (
        <div className="space-y-2">
          {suites.map((s) => {
            const metrics = ((s.config?.metrics) as Array<{ name: string; weight?: number }> | undefined) || [];
            const maxWeight = Math.max(...metrics.map((m) => m.weight || 1), 1);
            return (
              <div key={s.id} className="rounded-xl border border-slate-800 bg-slate-950/40 p-4">
                <div className="flex items-start justify-between">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-white">{s.name}</h3>
                    {s.description && <p className="mt-1 text-xs text-slate-300">{s.description}</p>}
                    <div className="mt-3 space-y-2">
                      {metrics.map((m, i) => {
                        const w = m.weight ?? 1;
                        const pct = maxWeight > 0 ? (w / maxWeight) * 100 : 0;
                        return (
                          <div key={i} className="flex items-center gap-2">
                            <span className="w-28 shrink-0 text-[11px] text-slate-400">{m.name}</span>
                            <div className="h-2 flex-1 overflow-hidden rounded bg-slate-800">
                              <div
                                className="h-full rounded bg-indigo-500"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="text-[11px] text-slate-500">×{w}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <Link
                    href={`/app/evals?suite_id=${s.id}`}
                    className="rounded bg-indigo-500 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-400"
                  >
                    View Runs
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
