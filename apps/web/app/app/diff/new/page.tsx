"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";

interface EvalRun {
  id: number;
  suite_id: number;
  target: string;
  status: string;
  summary_metrics?: { avg_overall_score?: number } | null;
  started_at?: string | null;
  finished_at?: string | null;
}

export default function NewDiffPage() {
  const router = useRouter();
  const [runs, setRuns] = useState<EvalRun[]>([]);
  const [baselineId, setBaselineId] = useState<number | null>(null);
  const [candidateId, setCandidateId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = typeof window !== "undefined" ? window.localStorage.getItem("evalops_access_token") : null;
    if (!token) return;
    fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/eval-runs`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : []))
      .then((data: EvalRun[]) => setRuns(data.filter((r) => r.status === "completed")))
      .catch(() => setRuns([]));
  }, []);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (baselineId == null || candidateId == null) {
      setError("Select baseline and candidate runs");
      return;
    }
    if (baselineId === candidateId) {
      setError("Baseline and candidate must be different");
      return;
    }
    setLoading(true);
    setError(null);
    const token = typeof window !== "undefined" ? window.localStorage.getItem("evalops_access_token") : null;
    if (!token) {
      setError("Missing access token");
      setLoading(false);
      return;
    }
    fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/diffs`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        baseline_eval_run_id: baselineId,
        candidate_eval_run_id: candidateId,
      }),
    })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(typeof body?.detail === "string" ? body.detail : "Failed to create diff");
        }
        return res.json();
      })
      .then((d) => router.push(`/app/diff/${d.id}`))
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to create diff");
        setLoading(false);
      });
  }

  const completed = runs;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Link href="/app/diff" className="text-sm text-slate-400 hover:text-slate-200">
          ← Diffs
        </Link>
      </div>
      <h1 className="text-xl font-semibold text-white">Create Diff</h1>
      {error && <p className="text-sm text-red-400">{error}</p>}
      <form onSubmit={handleSubmit} className="space-y-4 max-w-md">
        <div>
          <label className="block text-sm font-medium text-slate-200 mb-1">Baseline run *</label>
          <select
            value={baselineId ?? ""}
            onChange={(e) => setBaselineId(e.target.value ? Number(e.target.value) : null)}
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            required
          >
            <option value="">Select</option>
            {completed.map((r) => (
              <option key={r.id} value={r.id}>
                Run {r.id} (suite {r.suite_id}, {r.target}) — {r.summary_metrics?.avg_overall_score != null ? (r.summary_metrics.avg_overall_score * 100).toFixed(1) : "—"}%
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-200 mb-1">Candidate run *</label>
          <select
            value={candidateId ?? ""}
            onChange={(e) => setCandidateId(e.target.value ? Number(e.target.value) : null)}
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            required
          >
            <option value="">Select</option>
            {completed.map((r) => (
              <option key={r.id} value={r.id}>
                Run {r.id} (suite {r.suite_id}, {r.target}) — {r.summary_metrics?.avg_overall_score != null ? (r.summary_metrics.avg_overall_score * 100).toFixed(1) : "—"}%
              </option>
            ))}
          </select>
        </div>
        {completed.length === 0 && (
          <p className="text-sm text-slate-400">No completed eval runs. Run an eval first.</p>
        )}
        <div className="flex gap-3">
          <button
            type="submit"
            disabled={loading || completed.length < 2}
            className="rounded-md bg-indigo-500 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-400 disabled:opacity-60"
          >
            {loading ? "Creating…" : "Create Diff"}
          </button>
          <button
            type="button"
            onClick={() => router.back()}
            className="rounded-md border border-slate-700 px-4 py-2 text-sm text-slate-200 hover:bg-slate-800"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
