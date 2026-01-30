"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import PageIntro from "../components/PageIntro";

interface EvalRun {
  id: number;
  suite_id: number;
  target: string;
  status: string;
  summary_metrics?: Record<string, unknown> | null;
  started_at?: string | null;
  finished_at?: string | null;
  error_message?: string | null;
}

function EvalRunsContent() {
  const searchParams = useSearchParams();
  const suiteId = searchParams?.get("suite_id");
  const [runs, setRuns] = useState<EvalRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = typeof window !== "undefined" ? window.localStorage.getItem("evalops_access_token") : null;
    if (!token) {
      setError("Missing access token. Please sign in again.");
      setLoading(false);
      return;
    }
    const url = `${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/eval-runs${suiteId ? `?suite_id=${suiteId}` : ""}`;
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
            : "Failed to load eval runs";
          throw new Error(errorMsg);
        }
        return res.json();
      })
      .then((data: EvalRun[]) => {
        setRuns(data);
        setLoading(false);
      })
      .catch((err: unknown) => {
        const errorMsg = err instanceof Error ? err.message : typeof err === "string" ? err : "Failed to load eval runs";
        setError(errorMsg);
        setLoading(false);
      });
  }, [suiteId]);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-white">Eval Runs</h1>
      <PageIntro
        description="Eval runs execute a suite against traces. Baseline and candidate runs let you compare model versions."
      />
      {loading && <p className="text-sm text-slate-300">Loading eval runs…</p>}
      {error && <p className="text-sm text-red-400">{typeof error === "string" ? error : String(error)}</p>}
      {!loading && !error && runs.length === 0 && (
        <p className="text-sm text-slate-400">
          No eval runs yet. Run a suite from the Suites page to start an evaluation.
        </p>
      )}
      {runs.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950/40">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-900/60 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-2">ID</th>
                <th className="px-4 py-2">Suite</th>
                <th className="px-4 py-2">Target</th>
                <th className="px-4 py-2">Status</th>
                <th className="px-4 py-2">Score</th>
                <th className="px-4 py-2">Started</th>
                <th className="px-4 py-2">Finished</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {runs.map((r) => {
                const avgScore = r.summary_metrics
                  ? (r.summary_metrics.avg_overall_score as number | undefined)
                  : undefined;
                const scorePct = avgScore != null ? avgScore * 100 : 0;
                const scoreBadgeClass =
                  scorePct >= 80
                    ? "bg-emerald-900/50 text-emerald-300"
                    : scorePct >= 50
                      ? "bg-yellow-900/50 text-yellow-300"
                      : scorePct > 0
                        ? "bg-red-900/40 text-red-300"
                        : "bg-slate-700 text-slate-400";
                return (
                  <tr key={r.id} className="hover:bg-slate-900/60">
                    <td className="px-4 py-2">
                      <Link
                        href={`/app/evals/${r.id}`}
                        className="text-xs font-medium text-indigo-300 hover:text-indigo-200"
                      >
                        #{r.id}
                      </Link>
                    </td>
                    <td className="px-4 py-2 text-xs text-slate-200">
                      <Link
                        href={`/app/evals?suite_id=${r.suite_id}`}
                        className="text-indigo-400 hover:text-indigo-300"
                      >
                        #{r.suite_id}
                      </Link>
                    </td>
                    <td className="px-4 py-2 text-xs text-slate-200">
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-xs font-medium">
                        {r.target}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-xs">
                      <span
                        className={
                          "rounded px-2 py-0.5 text-xs font-medium " +
                          (r.status === "completed"
                            ? "bg-emerald-900/50 text-emerald-300"
                            : r.status === "failed"
                            ? "bg-red-900/40 text-red-300"
                            : r.status === "running"
                            ? "bg-blue-900/50 text-blue-300"
                            : "bg-slate-800 text-slate-300")
                        }
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-2">
                      <span
                        className={`rounded px-2 py-0.5 text-xs font-medium ${scoreBadgeClass}`}
                      >
                        {avgScore != null ? (avgScore * 100).toFixed(1) + "%" : "—"}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-xs text-slate-200">
                      {r.started_at ? new Date(r.started_at).toLocaleString() : "—"}
                    </td>
                    <td className="px-4 py-2 text-xs text-slate-200">
                      {r.finished_at ? new Date(r.finished_at).toLocaleString() : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function EvalRunsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-slate-400">Loading…</p>}>
      <EvalRunsContent />
    </Suspense>
  );
}
