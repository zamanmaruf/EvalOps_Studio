"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { useProjectEnv } from "../../context/ProjectEnvContext";

export default function NewDatasetPage() {
  const router = useRouter();
  const { projectId } = useProjectEnv();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name) {
      setError("Name is required");
      return;
    }
    if (projectId == null) {
      setError("Select a project in the header");
      return;
    }

    setLoading(true);
    const token = typeof window !== "undefined" ? window.localStorage.getItem("evalops_access_token") : null;
    if (!token) {
      setError("Missing access token");
      setLoading(false);
      return;
    }

    fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/datasets`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name,
        description: description || null,
        project_id: projectId,
        tags: tags ? tags.split(",").map((t) => t.trim()).filter(Boolean) : null,
      }),
    })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          const errorMsg = Array.isArray(body?.detail)
            ? body.detail.map((e: any) => `${e.loc?.join(".") || ""}: ${e.msg || ""}`).join(", ")
            : typeof body?.detail === "string"
            ? body.detail
            : "Failed to create dataset";
          throw new Error(errorMsg);
        }
        return res.json();
      })
      .then((data) => {
        router.push(`/app/datasets/${data.id}`);
      })
      .catch((err: unknown) => {
        const errorMsg = err instanceof Error ? err.message : typeof err === "string" ? err : "Failed to create dataset";
        setError(errorMsg);
        setLoading(false);
      });
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold text-white">Create Dataset</h1>
      {error && <p className="text-sm text-red-400">{typeof error === "string" ? error : String(error)}</p>}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <label className="block text-sm font-medium text-slate-200">Name *</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
            required
          />
        </div>
        <div className="space-y-2">
          <label className="block text-sm font-medium text-slate-200">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
            rows={3}
          />
        </div>
        <div className="space-y-2">
          <label className="block text-sm font-medium text-slate-200">Tags (comma-separated)</label>
          <input
            type="text"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="rag, qa, production"
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
          />
        </div>
        <div className="flex gap-3">
          <button
            type="submit"
            disabled={loading || projectId == null}
            className="rounded-md bg-indigo-500 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-400 disabled:opacity-60"
          >
            {loading ? "Creating…" : "Create Dataset"}
          </button>
          <button
            type="button"
            onClick={() => router.back()}
            className="rounded-md border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
