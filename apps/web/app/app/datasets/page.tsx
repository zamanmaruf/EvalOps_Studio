"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import PageIntro from "../components/PageIntro";
import { useProjectEnv } from "../context/ProjectEnvContext";

interface Dataset {
  id: number;
  project_id: number;
  name: string;
  description?: string | null;
  tags?: string[] | null;
  created_at: string;
}

export default function DatasetsPage() {
  const { projectId } = useProjectEnv();
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = typeof window !== "undefined" ? window.localStorage.getItem("evalops_access_token") : null;
    if (!token) {
      setError("Missing access token. Please sign in again.");
      setLoading(false);
      return;
    }
    if (projectId == null) {
      setDatasets([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const url = `${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/datasets?project_id=${projectId}`;
    fetch(url, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          const errorMsg = Array.isArray(body?.detail)
            ? body.detail.map((e: any) => `${e.loc?.join(".") || ""}: ${e.msg || ""}`).join(", ")
            : typeof body?.detail === "string"
            ? body.detail
            : "Failed to load datasets";
          throw new Error(errorMsg);
        }
        return res.json();
      })
      .then((data: Dataset[]) => {
        setDatasets(data);
        setLoading(false);
      })
      .catch((err: unknown) => {
        const errorMsg = err instanceof Error ? err.message : typeof err === "string" ? err : "Failed to load datasets";
        setError(errorMsg);
        setLoading(false);
      });
  }, [projectId]);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-white">Datasets</h1>
      <PageIntro
        description="Datasets are test cases for evaluation. Each dataset has versioned items (questions, prompts) used by suites."
      />
      <div className="flex items-center justify-between">
        <div />
        <Link
          href="/app/datasets/new"
          className="rounded-md bg-indigo-500 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-400"
        >
          Create Dataset
        </Link>
      </div>
      {loading && <p className="text-sm text-slate-300">Loading datasets…</p>}
      {error && <p className="text-sm text-red-400">{typeof error === "string" ? error : String(error)}</p>}
      {!loading && !error && projectId == null && (
        <p className="text-sm text-slate-400">
          Select a project in the header to view datasets.
        </p>
      )}
      {!loading && !error && projectId != null && datasets.length === 0 && (
        <p className="text-sm text-slate-400">
          No datasets yet. Create a dataset, then upload a CSV or JSONL with test cases.
        </p>
      )}
      {datasets.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {datasets.map((d) => (
            <Link
              key={d.id}
              href={`/app/datasets/${d.id}`}
              className="rounded-xl border border-slate-800 bg-slate-950/40 p-4 hover:bg-slate-950/60 transition-colors"
            >
              <h3 className="text-sm font-semibold text-white">{d.name}</h3>
              {d.description && <p className="mt-1 text-xs text-slate-300">{d.description}</p>}
              {d.tags && d.tags.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {d.tags.map((tag, i) => (
                    <span key={i} className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                      {tag}
                    </span>
                  ))}
                </div>
              )}
              <p className="mt-2 text-[10px] text-slate-400">
                Created {new Date(d.created_at).toLocaleDateString()}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
