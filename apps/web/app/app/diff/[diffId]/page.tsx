"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import PageIntro from "../../components/PageIntro";

const DiffChart = dynamic(() => import("./DiffChart"), { ssr: false });

interface DiffDetail {
  id: number;
  baseline_eval_run_id: number;
  candidate_eval_run_id: number;
  overall_score_delta: number | null;
  per_metric_deltas: Record<string, number>;
  regressions_count: number;
  regression_summaries: Array<{ item_id: string; metric: string; baseline_score: number; candidate_score: number }> | null;
  created_at: string;
}

export default function DiffDetailPage() {
  const params = useParams();
  const diffId = params?.diffId as string;
  const [diff, setDiff] = useState<DiffDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    const token = typeof window !== "undefined" ? window.localStorage.getItem("evalops_access_token") : null;
    if (!token || !diffId) {
      setLoading(false);
      return;
    }
    const url = `${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/diffs/${diffId}`;
    fetch(url, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          const msg = typeof body?.detail === "string" ? body.detail : "Diff not found";
          throw new Error(msg);
        }
        return res.json();
      })
      .then((data: DiffDetail) => {
        setDiff(data);
        setLoading(false);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to load diff");
        setLoading(false);
      });
  }, [diffId]);

  if (loading) return <p className="text-sm text-slate-300">Loading…</p>;
  if (error) return <p className="text-sm text-red-400">{error}</p>;
  if (!diff) return null;

  const summaries = Array.isArray(diff.regression_summaries) ? diff.regression_summaries : [];

  const metricDeltaData = Object.entries(diff.per_metric_deltas || {}).map(([name, delta]) => ({
    name,
    delta: typeof delta === "number" ? delta : 0,
    fill: (typeof delta === "number" && delta < 0) ? "#f87171" : "#34d399",
  }));

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Link href="/app/diff" className="text-sm text-slate-400 hover:text-slate-200">
          ← Diffs
        </Link>
      </div>
      <h1 className="text-xl font-semibold text-white">Diff {diff.id}</h1>
      <PageIntro
        description="Per-metric deltas and regression summaries. Red = candidate worse than baseline."
      />
      {mounted && metricDeltaData.length > 0 && (
        <DiffChart metricDeltaData={metricDeltaData} />
      )}
      <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-4 space-y-4">
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-slate-400">Baseline run</span>
            <p className="font-medium text-white">
              <Link href={`/app/evals/${diff.baseline_eval_run_id}`} className="text-indigo-300 hover:text-indigo-200">
                {diff.baseline_eval_run_id}
              </Link>
            </p>
          </div>
          <div>
            <span className="text-slate-400">Candidate run</span>
            <p className="font-medium text-white">
              <Link href={`/app/evals/${diff.candidate_eval_run_id}`} className="text-indigo-300 hover:text-indigo-200">
                {diff.candidate_eval_run_id}
              </Link>
            </p>
          </div>
          <div>
            <span className="text-slate-400">Overall score delta</span>
            <p className="font-medium text-white">
              {diff.overall_score_delta != null ? diff.overall_score_delta.toFixed(4) : "—"}
            </p>
          </div>
          <div>
            <span className="text-slate-400">Regressions</span>
            <p className="font-medium text-white">{diff.regressions_count}</p>
          </div>
        </div>
        {Object.keys(diff.per_metric_deltas || {}).length > 0 && (
          <div>
            <h3 className="text-sm font-medium text-slate-200 mb-2">Per-metric deltas</h3>
            <div className="flex flex-wrap gap-2">
              {Object.entries(diff.per_metric_deltas).map(([name, delta]) => (
                <span key={name} className="rounded bg-slate-800 px-2 py-1 text-xs text-slate-200">
                  {name}: {typeof delta === "number" ? delta.toFixed(4) : String(delta)}
                </span>
              ))}
            </div>
          </div>
        )}
        {summaries.length > 0 && (
          <div>
            <h3 className="text-sm font-medium text-slate-200 mb-2">Regression summaries</h3>
            <div className="overflow-x-auto">
              <table className="min-w-full text-xs">
                <thead>
                  <tr className="text-slate-400">
                    <th className="px-2 py-1 text-left">Item</th>
                    <th className="px-2 py-1 text-left">Metric</th>
                    <th className="px-2 py-1 text-right">Baseline</th>
                    <th className="px-2 py-1 text-right">Candidate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {summaries.map((s, i) => (
                    <tr key={i}>
                      <td className="px-2 py-1 text-slate-200">{s.item_id}</td>
                      <td className="px-2 py-1 text-slate-200">{s.metric}</td>
                      <td className="px-2 py-1 text-right text-slate-200">{(s.baseline_score ?? 0).toFixed(4)}</td>
                      <td className="px-2 py-1 text-right text-slate-200">{(s.candidate_score ?? 0).toFixed(4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        <p className="text-xs text-slate-500">Created {new Date(diff.created_at).toLocaleString()}</p>
      </div>
    </div>
  );
}
