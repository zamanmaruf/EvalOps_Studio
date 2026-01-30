"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import PageIntro from "../components/PageIntro";

interface Diff {
  id: number;
  baseline_eval_run_id: number;
  candidate_eval_run_id: number;
  overall_score_delta: number | null;
  per_metric_deltas: Record<string, number>;
  regressions_count: number;
  regression_summaries: Array<{ item_id: string; metric: string; baseline_score: number; candidate_score: number }> | null;
  created_at: string;
}

export default function DiffListPage() {
  const [diffs, setDiffs] = useState<Diff[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = typeof window !== "undefined" ? window.localStorage.getItem("evalops_access_token") : null;
    if (!token) {
      setError("Missing access token. Please sign in again.");
      setLoading(false);
      return;
    }
    const url = `${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/diffs`;
    fetch(url, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          const msg = Array.isArray(body?.detail)
            ? body.detail.map((e: { loc?: string[]; msg?: string }) => `${e.loc?.join(".") || ""}: ${e.msg || ""}`).join(", ")
            : typeof body?.detail === "string"
              ? body.detail
              : "Failed to load diffs";
          throw new Error(msg);
        }
        return res.json();
      })
      .then((data: Diff[]) => {
        setDiffs(data);
        setLoading(false);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to load diffs");
        setLoading(false);
      });
  }, []);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-white">Diffs</h1>
      <PageIntro
        description="Diffs compare baseline vs candidate eval runs. Negative score delta and regressions indicate potential model degradation."
      />
      <div className="flex items-center justify-between">
        <div />
        <Link
          href="/app/diff/new"
          className="rounded-md bg-indigo-500 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-400"
        >
          Create Diff
        </Link>
      </div>
      {loading && <p className="text-sm text-slate-300">Loading diffs…</p>}
      {error && <p className="text-sm text-red-400">{error}</p>}
      {!loading && !error && diffs.length === 0 && (
        <p className="text-sm text-slate-400">
          No diffs yet. Create a diff to compare two eval runs (baseline vs candidate).
        </p>
      )}
      {diffs.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950/40">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-900/60 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-2">ID</th>
                <th className="px-4 py-2">Baseline</th>
                <th className="px-4 py-2">Candidate</th>
                <th className="px-4 py-2">Score Δ</th>
                <th className="px-4 py-2">Regressions</th>
                <th className="px-4 py-2">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {diffs.map((d) => (
                <tr key={d.id} className="hover:bg-slate-900/60">
                  <td className="px-4 py-2">
                    <Link
                      href={`/app/diff/${d.id}`}
                      className="text-xs font-medium text-indigo-300 hover:text-indigo-200"
                    >
                      {d.id}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-xs text-slate-200">{d.baseline_eval_run_id}</td>
                  <td className="px-4 py-2 text-xs text-slate-200">{d.candidate_eval_run_id}</td>
                  <td className="px-4 py-2">
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-medium ${
                        d.overall_score_delta != null && d.overall_score_delta < 0
                          ? "bg-red-900/40 text-red-300"
                          : d.overall_score_delta != null && d.overall_score_delta > 0
                            ? "bg-emerald-900/50 text-emerald-300"
                            : "bg-slate-700 text-slate-300"
                      }`}
                    >
                      {d.overall_score_delta != null ? d.overall_score_delta.toFixed(4) : "—"}
                    </span>
                  </td>
                  <td className="px-4 py-2">
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-medium ${
                        d.regressions_count > 0 ? "bg-red-900/40 text-red-300" : "bg-slate-700 text-slate-400"
                      }`}
                    >
                      {d.regressions_count}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-xs text-slate-200">
                    {new Date(d.created_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
