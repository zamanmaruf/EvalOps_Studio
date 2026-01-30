"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { useProjectEnv } from "../../context/ProjectEnvContext";

interface Dataset {
  id: number;
  name: string;
}

interface DatasetVersion {
  id: number;
  version: number;
  item_count: number;
}

export default function NewSuitePage() {
  const router = useRouter();
  const { projectId } = useProjectEnv();
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState<number | null>(null);
  const [versions, setVersions] = useState<DatasetVersion[]>([]);
  const [selectedVersionIds, setSelectedVersionIds] = useState<number[]>([]);
  const [availableMetrics] = useState([
    "json_schema",
    "required_fields",
    "tool_calls",
    "latency_threshold",
    "cost_threshold",
    "rag_grounding",
    "safety",
    "llm_judge",
  ]);
  const [selectedMetrics, setSelectedMetrics] = useState<
    Array<{ name: string; weight: number; threshold: number }>
  >([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = typeof window !== "undefined" ? window.localStorage.getItem("evalops_access_token") : null;
    if (!token || projectId == null) {
      setDatasets([]);
      return;
    }
    fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/datasets?project_id=${projectId}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error("Failed to load datasets");
        }
        return res.json();
      })
      .then((data: Dataset[]) => setDatasets(data))
      .catch(() => setError("Failed to load datasets"));
  }, [projectId]);

  useEffect(() => {
    if (!selectedDatasetId) {
      setVersions([]);
      return;
    }
    const token = typeof window !== "undefined" ? window.localStorage.getItem("evalops_access_token") : null;
    if (!token) return;
    fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/datasets/${selectedDatasetId}/versions`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error("Failed to load versions");
        }
        return res.json();
      })
      .then((data: DatasetVersion[]) => setVersions(data))
      .catch(() => setError("Failed to load versions"));
  }, [selectedDatasetId]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name || selectedVersionIds.length === 0 || selectedMetrics.length === 0) {
      setError("Please fill in all required fields");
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

    fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/suites`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name,
        description: description || null,
        project_id: projectId,
        config: {
          dataset_version_ids: selectedVersionIds,
          metrics: selectedMetrics,
        },
      }),
    })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          const errorMsg = Array.isArray(body?.detail)
            ? body.detail.map((e: any) => `${e.loc?.join(".") || ""}: ${e.msg || ""}`).join(", ")
            : typeof body?.detail === "string"
            ? body.detail
            : "Failed to create suite";
          throw new Error(errorMsg);
        }
        return res.json();
      })
      .then(() => {
        router.push("/app/suites");
      })
      .catch((err: unknown) => {
        const errorMsg = err instanceof Error ? err.message : typeof err === "string" ? err : "Failed to create suite";
        setError(errorMsg);
        setLoading(false);
      });
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold text-white">Create Suite</h1>
      {error && <p className="text-sm text-red-400">{typeof error === "string" ? error : String(error)}</p>}
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="space-y-2">
          <label className="block text-sm font-medium text-slate-200">Suite Name *</label>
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
          <label className="block text-sm font-medium text-slate-200">Dataset *</label>
          <select
            value={selectedDatasetId || ""}
            onChange={(e) => setSelectedDatasetId(e.target.value ? Number(e.target.value) : null)}
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
            required
          >
            <option value="">Select a dataset</option>
            {datasets.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
        {versions.length > 0 && (
          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-200">Dataset Versions *</label>
            <div className="space-y-2">
              {versions.map((v) => (
                <label key={v.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={selectedVersionIds.includes(v.id)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedVersionIds([...selectedVersionIds, v.id]);
                      } else {
                        setSelectedVersionIds(selectedVersionIds.filter((id) => id !== v.id));
                      }
                    }}
                    className="rounded border-slate-700"
                  />
                  <span className="text-sm text-slate-200">
                    Version {v.version} ({v.item_count} items)
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}
        <div className="space-y-4">
          <label className="block text-sm font-medium text-slate-200">Metrics *</label>
          <div className="space-y-3">
            {availableMetrics.map((metric) => {
              const existing = selectedMetrics.find((m) => m.name === metric);
              return (
                <div key={metric} className="rounded-lg border border-slate-800 bg-slate-950/40 p-3">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={!!existing}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedMetrics([
                            ...selectedMetrics,
                            { name: metric, weight: 1.0, threshold: 0.8 },
                          ]);
                        } else {
                          setSelectedMetrics(selectedMetrics.filter((m) => m.name !== metric));
                        }
                      }}
                      className="rounded border-slate-700"
                    />
                    <span className="text-sm font-medium text-white">{metric}</span>
                  </label>
                  {existing && (
                    <div className="mt-2 grid grid-cols-2 gap-2 pl-6">
                      <div>
                        <label className="block text-xs text-slate-400">Weight</label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          value={existing.weight}
                          onChange={(e) => {
                            setSelectedMetrics(
                              selectedMetrics.map((m) =>
                                m.name === metric ? { ...m, weight: Number(e.target.value) } : m
                              )
                            );
                          }}
                          className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-400">Threshold</label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="1"
                          value={existing.threshold}
                          onChange={(e) => {
                            setSelectedMetrics(
                              selectedMetrics.map((m) =>
                                m.name === metric ? { ...m, threshold: Number(e.target.value) } : m
                              )
                            );
                          }}
                          className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <div className="flex gap-3">
          <button
            type="submit"
            disabled={loading || projectId == null}
            className="rounded-md bg-indigo-500 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-400 disabled:opacity-60"
          >
            {loading ? "Creating…" : "Create Suite"}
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
