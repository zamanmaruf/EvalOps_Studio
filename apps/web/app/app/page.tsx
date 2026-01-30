"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import PageIntro from "./components/PageIntro";
import StatCard from "./components/StatCard";
import { useProjectEnv } from "./context/ProjectEnvContext";

const LIMIT = 5;

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("evalops_access_token");
}

function api(path: string) {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL || "";
  const token = getToken();
  const headers: HeadersInit = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;
  return fetch(`${base}${path}`, { headers }).then((r) => (r.ok ? r.json() : []));
}

interface TraceSummary {
  id: number;
  started_at: string;
  status: string;
  duration_ms?: number | null;
  cost_usd?: number | null;
  model?: string | null;
}

interface EvalRunSummary {
  id: number;
  status: string;
  summary_metrics?: { avg_overall_score?: number } | null;
}

interface DiffSummary {
  id: number;
  overall_score_delta: number | null;
  regressions_count: number;
}

export default function AppDashboardPage() {
  const { projectId, environment } = useProjectEnv();
  const [traces, setTraces] = useState<TraceSummary[]>([]);
  const [allTraces, setAllTraces] = useState<TraceSummary[]>([]);
  const [evalRuns, setEvalRuns] = useState<EvalRunSummary[]>([]);
  const [allEvalRuns, setAllEvalRuns] = useState<EvalRunSummary[]>([]);
  const [diffs, setDiffs] = useState<DiffSummary[]>([]);
  const [allDiffs, setAllDiffs] = useState<DiffSummary[]>([]);
  const [replays, setReplays] = useState<{ id: number; status: string; source_trace_id: number }[]>([]);
  const [redteamRuns, setRedteamRuns] = useState<{ id: number; status: string; environment: string }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setLoading(false);
      return;
    }
    const tracesUrl =
      projectId != null && environment
        ? `/v1/traces?project_id=${projectId}&environment=${encodeURIComponent(environment)}`
        : null;
    Promise.all([
      tracesUrl ? api(tracesUrl) : Promise.resolve([]),
      api("/v1/eval-runs"),
      api("/v1/diffs"),
      api("/v1/replays" + (projectId != null ? `?project_id=${projectId}` : "")),
      api("/v1/redteam/runs" + (projectId != null ? `?project_id=${projectId}` : "")),
    ])
      .then(([t, e, d, r, rt]) => {
        const traceList = Array.isArray(t) ? t : [];
        const evalList = Array.isArray(e) ? e : [];
        const diffList = Array.isArray(d) ? d : [];
        setAllTraces(traceList);
        setTraces(traceList.slice(0, LIMIT));
        setAllEvalRuns(evalList);
        setEvalRuns(evalList.slice(0, LIMIT));
        setAllDiffs(diffList);
        setDiffs(diffList.slice(0, LIMIT));
        setReplays(Array.isArray(r) ? r.slice(0, LIMIT) : []);
        setRedteamRuns(Array.isArray(rt) ? rt.slice(0, LIMIT) : []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [projectId, environment]);

  const totalTraces = allTraces.length;
  const avgLatency =
    totalTraces > 0
      ? allTraces
          .filter((t) => t.duration_ms != null)
          .reduce((a, t) => a + (t.duration_ms ?? 0), 0) /
        allTraces.filter((t) => t.duration_ms != null).length
      : 0;
  const totalCost = allTraces.reduce((a, t) => a + (t.cost_usd ?? 0), 0);
  const completedEvalRuns = allEvalRuns.filter((r) => r.status === "completed");
  const avgEvalScore =
    completedEvalRuns.length > 0
      ? completedEvalRuns.reduce(
          (a, r) => a + (r.summary_metrics?.avg_overall_score ?? 0) * 100,
          0
        ) / completedEvalRuns.length
      : 0;
  const totalRegressions = allDiffs.reduce((a, d) => a + d.regressions_count, 0);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold text-white">Dashboard</h1>
      <PageIntro
        description="Overview of recent activity. Traces flow into evaluations; diffs and replays help compare and iterate."
      >
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span className="font-medium text-indigo-400">Traces</span>
          <span>→</span>
          <span className="font-medium text-indigo-400">Evaluate</span>
          <span>→</span>
          <span className="font-medium text-indigo-400">Diff</span>
          <span>→</span>
          <span className="font-medium text-indigo-400">Replay</span>
        </div>
      </PageIntro>

      {loading && <p className="text-sm text-slate-300">Loading…</p>}
      {!loading && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total traces"
              value={totalTraces}
              subtext={
                avgLatency > 0
                  ? `Avg ${avgLatency.toFixed(0)} ms · $${totalCost.toFixed(4)} cost`
                  : undefined
              }
            />
            <StatCard
              label="Avg eval score"
              value={avgEvalScore > 0 ? `${avgEvalScore.toFixed(1)}%` : "—"}
              subtext={
                completedEvalRuns.length > 0
                  ? `${completedEvalRuns.length} completed runs`
                  : undefined
              }
            />
            <StatCard
              label="Total regressions"
              value={totalRegressions}
              subtext={allDiffs.length > 0 ? `Across ${allDiffs.length} diffs` : undefined}
            />
            <StatCard
              label="Red-team runs"
              value={redteamRuns.length}
              subtext={
                redteamRuns.filter((r) => r.status === "completed").length > 0
                  ? `${redteamRuns.filter((r) => r.status === "completed").length} completed`
                  : undefined
              }
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <Widget
              title="Recent traces"
              description="LLM calls ingested from your app"
              link="/app/traces"
              empty={
                projectId == null || !environment
                  ? "Select project & env"
                  : "Ingest via POST /v1/ingest"
              }
            >
              {traces.map((t) => (
                <Link
                  key={t.id}
                  href={`/app/traces/${t.id}`}
                  className="block rounded-lg border border-slate-800 bg-slate-950/40 p-2 hover:bg-slate-900/60"
                >
                  <span className="text-xs font-medium text-indigo-300">#{t.id}</span>
                  <span className="ml-2 text-xs text-slate-400">
                    {new Date(t.started_at).toLocaleString()} · {t.status}
                  </span>
                </Link>
              ))}
            </Widget>
            <Widget
              title="Recent eval runs"
              description="Suite evaluations (baseline and candidate)"
              link="/app/evals"
              empty="Run a suite to start"
            >
              {evalRuns.map((r) => (
                <Link
                  key={r.id}
                  href={`/app/evals/${r.id}`}
                  className="block rounded-lg border border-slate-800 bg-slate-950/40 p-2 hover:bg-slate-900/60"
                >
                  <span className="text-xs font-medium text-indigo-300">#{r.id}</span>
                  <span className="ml-2 text-xs text-slate-400">
                    {r.status}
                    {r.summary_metrics?.avg_overall_score != null
                      ? ` · ${(r.summary_metrics.avg_overall_score * 100).toFixed(1)}%`
                      : ""}
                  </span>
                </Link>
              ))}
            </Widget>
            <Widget
              title="Recent diffs"
              description="Baseline vs candidate comparison"
              link="/app/diff"
              empty="Compare two eval runs"
            >
              {diffs.map((d) => (
                <Link
                  key={d.id}
                  href={`/app/diff/${d.id}`}
                  className="block rounded-lg border border-slate-800 bg-slate-950/40 p-2 hover:bg-slate-900/60"
                >
                  <span className="text-xs font-medium text-indigo-300">#{d.id}</span>
                  <span className="ml-2 text-xs text-slate-400">
                    Δ {d.overall_score_delta != null ? d.overall_score_delta.toFixed(3) : "—"} ·{" "}
                    {d.regressions_count} regressions
                  </span>
                </Link>
              ))}
            </Widget>
            <Widget
              title="Recent replays"
              description="Trace re-runs with new config"
              link="/app/replay"
              empty={projectId == null ? "Select project" : "Re-run a trace with new config"}
            >
              {replays.map((r) => (
                <Link
                  key={r.id}
                  href={`/app/replay/${r.id}`}
                  className="block rounded-lg border border-slate-800 bg-slate-950/40 p-2 hover:bg-slate-900/60"
                >
                  <span className="text-xs font-medium text-indigo-300">#{r.id}</span>
                  <span className="ml-2 text-xs text-slate-400">
                    trace {r.source_trace_id} · {r.status}
                  </span>
                </Link>
              ))}
            </Widget>
            <Widget
              title="Recent red-team runs"
              description="Adversarial prompt testing"
              link="/app/redteam"
              empty={projectId == null ? "Select project" : "Create run + select templates"}
            >
              {redteamRuns.map((r) => (
                <Link
                  key={r.id}
                  href={`/app/redteam/runs/${r.id}`}
                  className="block rounded-lg border border-slate-800 bg-slate-950/40 p-2 hover:bg-slate-900/60"
                >
                  <span className="text-xs font-medium text-indigo-300">#{r.id}</span>
                  <span className="ml-2 text-xs text-slate-400">
                    {r.environment} · {r.status}
                  </span>
                </Link>
              ))}
            </Widget>
          </div>
        </>
      )}
    </div>
  );
}

function Widget({
  title,
  description,
  link,
  empty,
  children,
}: {
  title: string;
  description?: string;
  link: string;
  empty: string;
  children: React.ReactNode;
}) {
  const hasItems = Array.isArray(children) ? (children as unknown[]).length > 0 : !!children;

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-4">
      <div className="mb-3 flex items-start justify-between">
        <div>
          <h2 className="text-sm font-semibold text-white">{title}</h2>
          {description && (
            <p className="mt-0.5 text-[11px] text-slate-500">{description}</p>
          )}
        </div>
        <Link href={link} className="text-xs text-indigo-300 hover:text-indigo-200">
          View all
        </Link>
      </div>
      <div className="space-y-2">
        {hasItems ? children : <p className="text-xs text-slate-500">{empty}</p>}
      </div>
    </div>
  );
}
