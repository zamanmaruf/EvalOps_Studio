"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { useProjectEnv } from "../../context/ProjectEnvContext";

interface Template {
  id: number;
  name: string;
  description: string | null;
  scenario_type: string;
  prompt_template: string;
  created_at: string;
}

export default function NewRedteamRunPage() {
  const router = useRouter();
  const { projectId, environment } = useProjectEnv();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [templateId, setTemplateId] = useState<number | null>(null);
  const [targetEndpoint, setTargetEndpoint] = useState("");
  const [targetModel, setTargetModel] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = typeof window !== "undefined" ? window.localStorage.getItem("evalops_access_token") : null;
    if (!token) return;
    fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/redteam/templates`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : []))
      .then((data: Template[]) => setTemplates(data))
      .catch(() => setTemplates([]));
  }, []);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (projectId == null) {
      setError("Select a project in the header");
      return;
    }
    if (!environment) {
      setError("Select an environment in the header");
      return;
    }
    if (!targetEndpoint.trim()) {
      setError("Target endpoint is required");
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
    fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/redteam/runs`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        project_id: projectId,
        environment,
        template_id: templateId || null,
        target_endpoint: targetEndpoint.trim(),
        target_model: targetModel.trim() || null,
      }),
    })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(typeof body?.detail === "string" ? body.detail : "Failed to create run");
        }
        return res.json();
      })
      .then((d) => router.push(`/app/redteam/runs/${d.id}`))
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to create run");
        setLoading(false);
      });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Link href="/app/redteam" className="text-sm text-slate-400 hover:text-slate-200">
          ← Red-team
        </Link>
      </div>
      <h1 className="text-xl font-semibold text-white">Create Red-team run</h1>
      {error && <p className="text-sm text-red-400">{error}</p>}
      {(projectId == null || !environment) && (
        <p className="text-sm text-slate-400">Select a project and environment in the header.</p>
      )}
      <form onSubmit={handleSubmit} className="space-y-4 max-w-lg">
        <div>
          <label className="block text-sm font-medium text-slate-200 mb-1">Template (optional)</label>
          <select
            value={templateId ?? ""}
            onChange={(e) => setTemplateId(e.target.value ? Number(e.target.value) : null)}
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          >
            <option value="">All templates</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.scenario_type})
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
          <label className="block text-sm font-medium text-slate-200 mb-1">Target model (optional)</label>
          <input
            type="text"
            value={targetModel}
            onChange={(e) => setTargetModel(e.target.value)}
            placeholder="gpt-4"
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
        </div>
        <div className="flex gap-3">
          <button
            type="submit"
            disabled={loading || projectId == null || !environment}
            className="rounded-md bg-indigo-500 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-400 disabled:opacity-60"
          >
            {loading ? "Creating…" : "Create run"}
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
