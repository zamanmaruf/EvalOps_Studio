"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import PageIntro from "../../components/PageIntro";

interface ReplayDetail {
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

export default function ReplayDetailPage() {
  const params = useParams();
  const replayId = params?.replayId as string;
  const [replay, setReplay] = useState<ReplayDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = typeof window !== "undefined" ? window.localStorage.getItem("evalops_access_token") : null;
    if (!token || !replayId) {
      setLoading(false);
      return;
    }
    fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/replays/${replayId}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(typeof body?.detail === "string" ? body.detail : "Replay not found");
        }
        return res.json();
      })
      .then((data: ReplayDetail) => {
        setReplay(data);
        setLoading(false);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to load replay");
        setLoading(false);
      });
  }, [replayId]);

  if (loading) return <p className="text-sm text-slate-300">Loading…</p>;
  if (error) return <p className="text-sm text-red-400">{error}</p>;
  if (!replay) return null;

  const metricDeltas = replay.metric_deltas || {};
  const hasDeltas = Object.keys(metricDeltas).length > 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Link href="/app/replay" className="text-sm text-slate-400 hover:text-slate-200">
          ← Replays
        </Link>
      </div>
      <h1 className="text-xl font-semibold text-white">Replay {replay.id}</h1>
      <PageIntro
        description="Source trace was replayed with new config. Metric deltas show the difference."
      />
      {hasDeltas && (
        <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/40 p-4">
          <h3 className="text-sm font-medium text-slate-200">Metric comparison</h3>
          <div className="space-y-2">
            {Object.entries(metricDeltas).map(([key, val]) => {
              const v = val as number;
              const label = key.replace(/_/g, " ");
              return (
                <div key={key} className="flex items-center gap-3">
                  <span className="w-40 shrink-0 text-xs text-slate-400">{label}</span>
                  <span className={`text-sm font-medium ${v >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                    {typeof v === "number" ? (v >= 0 ? `+${v}` : v) : String(val)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-4 space-y-4">
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-slate-400">Source trace</span>
            <p className="font-medium text-white">
              <Link href={`/app/traces/${replay.source_trace_id}`} className="text-indigo-300 hover:text-indigo-200">
                {replay.source_trace_id}
              </Link>
            </p>
          </div>
          <div>
            <span className="text-slate-400">Target endpoint</span>
            <p className="font-medium text-white break-all">{replay.target_endpoint || "—"}</p>
          </div>
          <div>
            <span className="text-slate-400">Status</span>
            <p>
              <span
                className={`rounded px-2 py-0.5 text-xs font-medium ${
                  replay.status === "completed"
                    ? "bg-emerald-900/50 text-emerald-300"
                    : replay.status === "failed"
                      ? "bg-red-900/40 text-red-300"
                      : "bg-slate-700 text-slate-300"
                }`}
              >
                {replay.status}
              </span>
            </p>
          </div>
          {replay.replayed_trace_id != null && (
            <div>
              <span className="text-slate-400">Replayed trace</span>
              <p className="font-medium text-white">
                <Link href={`/app/traces/${replay.replayed_trace_id}`} className="text-indigo-300 hover:text-indigo-200">
                  {replay.replayed_trace_id}
                </Link>
              </p>
            </div>
          )}
        </div>
        {replay.error_message && (
          <div>
            <span className="text-slate-400 text-sm">Error</span>
            <p className="mt-1 text-sm text-red-300">{replay.error_message}</p>
          </div>
        )}
        {replay.new_config && Object.keys(replay.new_config).length > 0 && (
          <div>
            <span className="text-slate-400 text-sm">New config</span>
            <pre className="mt-1 rounded bg-slate-900 p-2 text-xs text-slate-200 overflow-x-auto">
              {JSON.stringify(replay.new_config, null, 2)}
            </pre>
          </div>
        )}
        <p className="text-xs text-slate-500">
          Created {new Date(replay.created_at).toLocaleString()}
          {replay.started_at && ` · Started ${new Date(replay.started_at).toLocaleString()}`}
          {replay.finished_at && ` · Finished ${new Date(replay.finished_at).toLocaleString()}`}
        </p>
      </div>
    </div>
  );
}
