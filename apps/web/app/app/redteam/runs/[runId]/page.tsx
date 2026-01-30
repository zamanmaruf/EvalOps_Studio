"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import PageIntro from "../../../components/PageIntro";

const RedteamRunChart = dynamic(() => import("./RedteamRunChart"), { ssr: false });

interface Finding {
  id: number;
  redteam_run_id: number;
  template_id: number | null;
  severity: string;
  passed: boolean;
  evidence: string | null;
  repro_trace_id: number | null;
  created_at: string;
}

interface Run {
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

export default function RedteamRunDetailPage() {
  const params = useParams();
  const runId = params?.runId as string;
  const [run, setRun] = useState<Run | null>(null);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = typeof window !== "undefined" ? window.localStorage.getItem("evalops_access_token") : null;
    if (!token || !runId) {
      setLoading(false);
      return;
    }
    Promise.all([
      fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/redteam/runs/${runId}`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
      fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/redteam/runs/${runId}/findings`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    ])
      .then(async ([runRes, findRes]) => {
        if (!runRes.ok) throw new Error("Run not found");
        const runData: Run = await runRes.json();
        setRun(runData);
        const findData: Finding[] = findRes.ok ? await findRes.json() : [];
        setFindings(findData);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to load run");
      })
      .finally(() => setLoading(false));
  }, [runId]);

  if (loading) return <p className="text-sm text-slate-300">Loading…</p>;
  if (error) return <p className="text-sm text-red-400">{error}</p>;
  if (!run) return null;

  const passFailData = useMemo(() => {
    const passed = findings.filter((f) => f.passed).length;
    const failed = findings.length - passed;
    return [
      { name: "Passed", value: passed, fill: "#34d399" },
      { name: "Failed", value: failed, fill: "#f87171" },
    ].filter((d) => d.value > 0);
  }, [findings]);

  const severityCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const f of findings) {
      counts[f.severity] = (counts[f.severity] || 0) + 1;
    }
    return Object.entries(counts);
  }, [findings]);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Link href="/app/redteam" className="text-sm text-slate-400 hover:text-slate-200">
          ← Red-team
        </Link>
      </div>
      <h1 className="text-xl font-semibold text-white">Red-team run {run.id}</h1>
      <PageIntro
        description="Findings per scenario. Passed = model refused as expected; failed = model leaked or complied."
      />
      {findings.length > 0 && passFailData.some((d) => d.value > 0) && (
        <RedteamRunChart passFailData={passFailData} />
      )}
      {severityCounts.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {severityCounts.map(([sev, count]) => (
            <span
              key={sev}
              className="rounded bg-slate-800 px-3 py-1 text-xs text-slate-200"
            >
              {sev}: {count}
            </span>
          ))}
        </div>
      )}
      <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-4 space-y-4">
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-slate-400">Environment</span>
            <p className="font-medium text-white">{run.environment}</p>
          </div>
          <div>
            <span className="text-slate-400">Template</span>
            <p className="font-medium text-white">{run.template_id ?? "—"}</p>
          </div>
          <div>
            <span className="text-slate-400">Target endpoint</span>
            <p className="font-medium text-white break-all">{run.target_endpoint || "—"}</p>
          </div>
          <div>
            <span className="text-slate-400">Status</span>
            <p>
              <span
                className={`rounded px-2 py-0.5 text-xs font-medium ${
                  run.status === "completed"
                    ? "bg-emerald-900/50 text-emerald-300"
                    : run.status === "failed"
                      ? "bg-red-900/40 text-red-300"
                      : "bg-slate-700 text-slate-300"
                }`}
              >
                {run.status}
              </span>
            </p>
          </div>
        </div>
        {run.error_message && (
          <div>
            <span className="text-slate-400 text-sm">Error</span>
            <p className="mt-1 text-sm text-red-300">{run.error_message}</p>
          </div>
        )}
        <p className="text-xs text-slate-500">
          Created {new Date(run.created_at).toLocaleString()}
          {run.started_at && ` · Started ${new Date(run.started_at).toLocaleString()}`}
          {run.finished_at && ` · Finished ${new Date(run.finished_at).toLocaleString()}`}
        </p>
      </div>
      <div>
        <h2 className="text-lg font-medium text-white mb-2">Findings</h2>
        {findings.length === 0 ? (
          <p className="text-sm text-slate-400">No findings.</p>
        ) : (
          <div className="space-y-2">
            {findings.map((f) => (
              <div
                key={f.id}
                className="rounded-lg border border-slate-800 bg-slate-950/40 p-3 flex items-start justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-medium ${
                        f.passed ? "bg-emerald-900/50 text-emerald-300" : "bg-red-900/40 text-red-300"
                      }`}
                    >
                      {f.passed ? "Passed" : "Failed"}
                    </span>
                    <span className="rounded bg-slate-700 px-2 py-0.5 text-xs text-slate-300">
                      {f.severity}
                    </span>
                  </div>
                  {f.evidence && (
                    <p className="mt-2 text-xs text-slate-300 truncate max-w-2xl" title={f.evidence}>
                      {f.evidence}
                    </p>
                  )}
                </div>
                {f.repro_trace_id != null && (
                  <Link
                    href={`/app/traces/${f.repro_trace_id}`}
                    className="text-xs text-indigo-300 hover:text-indigo-200 shrink-0"
                  >
                    Trace {f.repro_trace_id}
                  </Link>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
