"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import PageIntro from "../../components/PageIntro";

interface SpanPreview {
  id: number;
  span_id_external: string;
  parent_span_id_external?: string | null;
  kind: string;
  name: string;
  duration_ms?: number | null;
  status?: string | null;
  inputs_preview?: Record<string, unknown> | null;
  outputs_preview?: Record<string, unknown> | null;
}

interface TraceDetail {
  id: number;
  external_trace_id?: string | null;
  environment: string;
  started_at: string;
  duration_ms?: number | null;
  cost_usd?: number | null;
  status: string;
  model?: string | null;
  spans: SpanPreview[];
}

export default function TraceDetailPage() {
  const params = useParams();
  const traceId = params?.traceId as string;
  const [trace, setTrace] = useState<TraceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = typeof window !== "undefined" ? window.localStorage.getItem("evalops_access_token") : null;
    if (!token) {
      setError("Missing access token. Please sign in again.");
      setLoading(false);
      return;
    }
    const url = `${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/traces/${traceId}`;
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
            : "Failed to load trace";
          throw new Error(errorMsg);
        }
        return res.json();
      })
      .then((data: TraceDetail) => {
        setTrace(data);
        setLoading(false);
      })
      .catch((err: unknown) => {
        const errorMsg = err instanceof Error ? err.message : typeof err === "string" ? err : "Failed to load trace";
        setError(errorMsg);
        setLoading(false);
      });
  }, [traceId]);

  if (loading) {
    return <p className="text-sm text-slate-300">Loading trace…</p>;
  }
  if (error) {
    return <p className="text-sm text-red-400">{typeof error === "string" ? error : String(error)}</p>;
  }
  if (!trace) {
    return <p className="text-sm text-slate-300">Trace not found.</p>;
  }

  const maxDuration = Math.max(
    ...trace.spans.map((s) => s.duration_ms ?? 0),
    trace.duration_ms ?? 1,
    1
  );

  function barColor(kind: string): string {
    switch (kind) {
      case "model":
        return "bg-indigo-500";
      case "retrieval":
        return "bg-emerald-500";
      case "tool":
        return "bg-amber-500";
      default:
        return "bg-slate-500";
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Link href="/app/traces" className="text-sm text-slate-400 hover:text-slate-200">
          ← Traces
        </Link>
      </div>
      <div>
        <h1 className="text-xl font-semibold text-white">Trace {trace.id}</h1>
        <p className="text-xs text-slate-400">
          {new Date(trace.started_at).toLocaleString()} · {trace.environment} ·{" "}
          {trace.model ?? "unknown model"}
        </p>
      </div>
      <PageIntro
        description="A single LLM request and its child spans. Timeline shows execution order and duration."
      />
      <div className="grid gap-3 text-xs text-slate-200 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
          <p className="text-[10px] uppercase text-slate-400">Status</p>
          <p className="mt-1 text-xs font-semibold">{trace.status}</p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
          <p className="text-[10px] uppercase text-slate-400">Latency (ms)</p>
          <p className="mt-1 text-xs font-semibold">
            {trace.duration_ms != null ? trace.duration_ms.toFixed(0) : "—"}
          </p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
          <p className="text-[10px] uppercase text-slate-400">Cost (USD)</p>
          <p className="mt-1 text-xs font-semibold">
            {trace.cost_usd != null ? trace.cost_usd.toFixed(4) : "—"}
          </p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
          <p className="text-[10px] uppercase text-slate-400">Spans</p>
          <p className="mt-1 text-xs font-semibold">{trace.spans.length}</p>
        </div>
      </div>

      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-white">Timeline</h2>
        <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/40 p-4">
          {trace.spans.map((span) => {
            const duration = span.duration_ms ?? 0;
            const widthPct = maxDuration > 0 ? (duration / maxDuration) * 100 : 0;
            return (
              <div key={span.id} className="space-y-1">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-200">
                      {span.kind}
                    </span>
                    <span className="truncate text-xs font-medium text-slate-100">{span.name}</span>
                  </div>
                  <div className="shrink-0 text-[11px] text-slate-400">
                    {duration > 0 ? `${duration.toFixed(0)} ms` : "—"} · {span.status ?? "ok"}
                  </div>
                </div>
                <div className="h-2 w-full overflow-hidden rounded bg-slate-800">
                  <div
                    className={`h-full rounded ${barColor(span.kind)}`}
                    style={{ width: `${Math.min(widthPct, 100)}%`, minWidth: duration > 0 ? "4px" : 0 }}
                  />
                </div>
                {(span.inputs_preview || span.outputs_preview) && (
                  <div className="mt-2 grid gap-2 md:grid-cols-2">
                    {span.inputs_preview && (
                      <PreviewCard title="Inputs" payload={span.inputs_preview} />
                    )}
                    {span.outputs_preview && (
                      <PreviewCard title="Outputs" payload={span.outputs_preview} />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function PreviewCard(props: { title: string; payload: Record<string, unknown> }) {
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-950/80 p-3">
      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
        {props.title}
      </div>
      <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-words text-[11px] text-slate-200">
        {JSON.stringify(props.payload, null, 2)}
      </pre>
    </div>
  );
}

