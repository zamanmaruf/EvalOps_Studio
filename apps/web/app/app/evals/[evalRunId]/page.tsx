"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import PageIntro from "../../components/PageIntro";

const EvalRunCharts = dynamic(() => import("./EvalRunCharts"), { ssr: false });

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

interface EvalResult {
  id: number;
  item_id?: string | null;
  trace_id?: number | null;
  metric_scores: Record<string, number>;
  overall_score?: number | null;
  failure_categories?: string[] | null;
  notes?: string | null;
}

export default function EvalRunDetailPage() {
  const params = useParams();
  const evalRunId = params?.evalRunId as string;
  const [evalRun, setEvalRun] = useState<EvalRun | null>(null);
  const [results, setResults] = useState<EvalResult[]>([]);
  const [filteredResults, setFilteredResults] = useState<EvalResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterMetric, setFilterMetric] = useState<string>("all");
  const [filterSeverity, setFilterSeverity] = useState<string>("all");
  const [minScore, setMinScore] = useState<string>("");

  useEffect(() => {
    const token = typeof window !== "undefined" ? window.localStorage.getItem("evalops_access_token") : null;
    if (!token) {
      setError("Missing access token");
      setLoading(false);
      return;
    }

    // Fetch eval run.
    fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/eval-runs/${evalRunId}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          const errorMsg = Array.isArray(body?.detail)
            ? body.detail.map((e: any) => `${e.loc?.join(".") || ""}: ${e.msg || ""}`).join(", ")
            : typeof body?.detail === "string"
            ? body.detail
            : "Failed to load eval run";
          throw new Error(errorMsg);
        }
        return res.json();
      })
      .then((data: EvalRun) => {
        setEvalRun(data);
        // Fetch results.
        return fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/eval-runs/${evalRunId}/results`, {
          headers: { Authorization: `Bearer ${token}` },
        });
      })
      .then(async (res) => {
        if (!res.ok) return null;
        return res.json();
      })
      .then((data: EvalResult[]) => {
        if (data) {
          setResults(data);
          setFilteredResults(data);
        }
        setLoading(false);
      })
      .catch((err: unknown) => {
        const errorMsg = err instanceof Error ? err.message : typeof err === "string" ? err : "Failed to load eval run";
        setError(errorMsg);
        setLoading(false);
      });

    // SSE stream for live updates if running. Note: EventSource does not support custom headers.
    if (evalRunId) {
      try {
        const eventSource = new EventSource(
          `${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/eval-runs/${evalRunId}/events`
        );
      eventSource.onmessage = (e) => {
        // Refresh eval run on status update.
        fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/eval-runs/${evalRunId}`, {
          headers: { Authorization: `Bearer ${token}` },
        })
          .then(async (res) => {
            if (!res.ok) return;
            return res.json();
          })
          .then((data: EvalRun | undefined) => {
            if (data) {
              setEvalRun(data);
              if (data.status === "completed" || data.status === "failed") {
                eventSource.close();
              }
            }
          });
      };
        return () => eventSource.close();
      } catch {
        // SSE not supported or failed; ignore
      }
    }
  }, [evalRunId]);

  useEffect(() => {
    let filtered = [...results];

    // Filter by metric score
    if (filterMetric !== "all") {
      filtered = filtered.filter((r) => {
        const score = (r.metric_scores || {})[filterMetric];
        return score !== undefined;
      });
    }

    // Filter by severity (pass/fail)
    if (filterSeverity === "passed") {
      filtered = filtered.filter((r) => !r.failure_categories || r.failure_categories.length === 0);
    } else if (filterSeverity === "failed") {
      filtered = filtered.filter((r) => r.failure_categories && r.failure_categories.length > 0);
    }

    // Filter by minimum overall score
    if (minScore) {
      const threshold = parseFloat(minScore) / 100;
      filtered = filtered.filter((r) => (r.overall_score ?? 0) >= threshold);
    }

    setFilteredResults(filtered);
  }, [results, filterMetric, filterSeverity, minScore]);

  if (loading) {
    return <p className="text-sm text-slate-300">Loading eval run…</p>;
  }
  if (error || !evalRun) {
    return <p className="text-sm text-red-400">{typeof error === "string" ? error : error ? String(error) : "Eval run not found"}</p>;
  }

  const summary = evalRun.summary_metrics || {};
  const metricAverages = (summary.metric_averages as Record<string, number>) || {};

  const passFailData = useMemo(() => {
    const passed = results.filter((r) => !r.failure_categories || r.failure_categories.length === 0).length;
    const failed = results.length - passed;
    return [
      { name: "Passed", value: passed, fill: "#34d399" },
      { name: "Failed", value: failed, fill: "#f87171" },
    ].filter((d) => d.value > 0);
  }, [results]);

  const scoreBuckets = useMemo(() => {
    const buckets = [
      { range: "0-20%", count: 0, fill: "#f87171" },
      { range: "20-40%", count: 0, fill: "#fbbf24" },
      { range: "40-60%", count: 0, fill: "#fbbf24" },
      { range: "60-80%", count: 0, fill: "#34d399" },
      { range: "80-100%", count: 0, fill: "#34d399" },
    ];
    for (const r of results) {
      const pct = (r.overall_score ?? 0) * 100;
      const idx = Math.min(Math.floor(pct / 20), 4);
      buckets[idx].count += 1;
    }
    return buckets;
  }, [results]);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Link href="/app/evals" className="text-sm text-slate-400 hover:text-slate-200">
          ← Eval Runs
        </Link>
      </div>
      <div>
        <h1 className="text-xl font-semibold text-white">Eval Run {evalRun.id}</h1>
        <p className="text-xs text-slate-400">
          {evalRun.target} · {evalRun.status}
          {evalRun.started_at && ` · Started ${new Date(evalRun.started_at).toLocaleString()}`}
        </p>
      </div>
      <PageIntro
        description="Per-item results and metric breakdown. Use filters to find failures."
      />

      {evalRun.status === "completed" && summary && (
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4">
            <p className="text-[10px] uppercase text-slate-400">Total Items</p>
            <p className="mt-1 text-lg font-semibold text-white">
              {summary.total_items as number | undefined ?? 0}
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4">
            <p className="text-[10px] uppercase text-slate-400">Avg Overall Score</p>
            <p className="mt-1 text-lg font-semibold text-white">
              {((summary.avg_overall_score as number | undefined ?? 0) * 100).toFixed(1)}%
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4">
            <p className="text-[10px] uppercase text-slate-400">Metrics</p>
            <p className="mt-1 text-xs font-semibold text-white">
              {Object.keys(metricAverages).length} configured
            </p>
          </div>
        </div>
      )}

      {results.length > 0 && (
        <EvalRunCharts passFailData={passFailData} scoreBuckets={scoreBuckets} />
      )}

      {Object.keys(metricAverages).length > 0 && (
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-white">Metric Breakdown</h2>
          <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/40 p-4">
            {Object.entries(metricAverages).map(([name, avg]) => (
              <div key={name} className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-200">{name}</span>
                <div className="flex items-center gap-2">
                  <div className="h-2 w-32 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-indigo-500"
                      style={{ width: `${avg * 100}%` }}
                    />
                  </div>
                  <span className="text-xs text-slate-300">{(avg * 100).toFixed(1)}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {results.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">
              Results ({filteredResults.length} of {results.length} items)
            </h2>
            <div className="flex items-center gap-3">
              <select
                value={filterMetric}
                onChange={(e) => setFilterMetric(e.target.value)}
                className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
              >
                <option value="all">All Metrics</option>
                {Object.keys(results[0]?.metric_scores || {}).map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                value={filterSeverity}
                onChange={(e) => setFilterSeverity(e.target.value)}
                className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
              >
                <option value="all">All</option>
                <option value="passed">Passed</option>
                <option value="failed">Failed</option>
              </select>
              <input
                type="number"
                min="0"
                max="100"
                placeholder="Min score %"
                value={minScore}
                onChange={(e) => setMinScore(e.target.value)}
                className="w-24 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
              />
            </div>
          </div>
          <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950/40">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-900/60 text-xs uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-2">Item ID</th>
                  <th className="px-4 py-2 text-right">Overall Score</th>
                  <th className="px-4 py-2">Metrics</th>
                  <th className="px-4 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {filteredResults.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-900/60">
                    <td className="px-4 py-2 text-xs font-mono text-slate-200">{r.item_id ?? "—"}</td>
                    <td className="px-4 py-2 text-right text-xs text-slate-200">
                      {r.overall_score != null ? (r.overall_score * 100).toFixed(1) + "%" : "—"}
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex flex-wrap gap-1">
                        {Object.entries(r.metric_scores || {}).map(([name, score]) => (
                          <span
                            key={name}
                            className={`rounded px-1.5 py-0.5 text-[10px] ${
                              score >= 0.8
                                ? "bg-emerald-900/50 text-emerald-300"
                                : score >= 0.5
                                ? "bg-yellow-900/50 text-yellow-300"
                                : "bg-red-900/50 text-red-300"
                            }`}
                          >
                            {name}: {(score * 100).toFixed(0)}%
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-2 text-xs">
                      {r.failure_categories && r.failure_categories.length > 0 ? (
                        <span className="rounded bg-red-900/40 px-2 py-0.5 text-red-300">
                          Failed
                        </span>
                      ) : (
                        <span className="rounded bg-emerald-900/50 px-2 py-0.5 text-emerald-300">
                          Passed
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {evalRun.error_message && (
        <div className="rounded-lg border border-red-800 bg-red-950/20 p-4">
          <p className="text-sm font-semibold text-red-300">Error</p>
          <p className="mt-1 text-xs text-red-200">{evalRun.error_message}</p>
        </div>
      )}
    </div>
  );
}
