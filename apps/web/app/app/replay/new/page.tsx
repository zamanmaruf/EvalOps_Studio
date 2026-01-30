"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { useProjectEnv } from "../../context/ProjectEnvContext";

interface Trace {
  id: number;
  external_trace_id?: string | null;
  project_id: number;
  environment: string;
  started_at: string;
  duration_ms?: number | null;
  status: string;
  model?: string | null;
}

export default function NewReplayPage() {
  const router = useRouter();
  const { projectId, environment } = useProjectEnv();
  const [traces, setTraces] = useState<Trace[]>([]);
  const [sourceTraceId, setSourceTraceId] = useState<number | null>(null);
  const [targetEndpoint, setTargetEndpoint] = useState("");
  const [newConfigJson, setNewConfigJson] = useState('{"model": "default"}');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = typeof window !== "undefined" ? window.localStorage.getItem("evalops_access_token") : null;
    if (!token || projectId == null || !environment) {
      setTraces([]);
      return;
    }
    fetch(
      `${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/traces?project_id=${projectId}&environment=${encodeURIComponent(environment)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    )
      .then((r) => (r.ok ? r.json() : []))
      .then((data: Trace[]) => setTraces(data))
      .catch(() => setTraces([]));
  }, [projectId, environment]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (projectId == null) {
      setError("Select a project in the header");
      return;
    }
    if (sourceTraceId == null) {
      setError("Select a source trace");
      return;
    }
    if (!targetEndpoint.trim()) {
      setError("Target endpoint is required");
      return;
    }
    let config: Record<string, unknown> = {};
    try {
      config = JSON.parse(newConfigJson);
    } catch {
      setError("Invalid JSON for new config");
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
    fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/replays`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        project_id: projectId,
        source_trace_id: sourceTraceId,
        target_endpoint: targetEndpoint.trim(),
        new_config: config,
      }),
    })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(typeof body?.detail === "string" ? body.detail : "Failed to create replay");
        }
        return res.json();
      })
      .then((d) => router.push(`/app/replay/${d.id}`))
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to create replay");
        setLoading(false);
      });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Link href="/app/replay" className="text-sm text-slate-400 hover:text-slate-200">
          ← Replays
        </Link>
      </div>
      <h1 className="text-xl font-semibold text-white">Create Replay</h1>
      {error && <p className="text-sm text-red-400">{error}</p>}
      {(projectId == null || !environment) && (
        <p className="text-sm text-slate-400">Select a project and environment in the header.</p>
      )}
      <form onSubmit={handleSubmit} className="space-y-4 max-w-lg">
        <div>
          <label className="block text-sm font-medium text-slate-200 mb-1">Source trace *</label>
          <select
            value={sourceTraceId ?? ""}
            onChange={(e) => setSourceTraceId(e.target.value ? Number(e.target.value) : null)}
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            required
          >
            <option value="">Select</option>
            {traces.map((t) => (
              <option key={t.id} value={t.id}>
                {t.id} — {new Date(t.started_at).toLocaleString()} ({t.model ?? "—"})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-200 mb-1">Target endpoint (URL) *</label>
          <input
            type="url"
            value={targetEndpoint}
            onChange={(e) => setTargetEndpoint(e.target.value)}
            placeholder="https://api.example.com/chat"
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-200 mb-1">New config (JSON)</label>
          <textarea
            value={newConfigJson}
            onChange={(e) => setNewConfigJson(e.target.value)}
            rows={4}
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono text-white"
          />
        </div>
        <div className="flex gap-3">
          <button
            type="submit"
            disabled={loading || projectId == null || !environment || traces.length === 0}
            className="rounded-md bg-indigo-500 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-400 disabled:opacity-60"
          >
            {loading ? "Creating…" : "Create Replay"}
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
