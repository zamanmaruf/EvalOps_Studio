"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import PageIntro from "../../components/PageIntro";

interface DatasetVersion {
  id: number;
  dataset_id: number;
  version: number;
  item_count: number;
  created_at: string;
}

interface Dataset {
  id: number;
  name: string;
  description?: string | null;
}

export default function DatasetDetailPage() {
  const params = useParams();
  const datasetId = params?.datasetId as string;
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [versions, setVersions] = useState<DatasetVersion[]>([]);
  const [filteredResults, setFilteredResults] = useState<DatasetVersion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);

  useEffect(() => {
    const token = typeof window !== "undefined" ? window.localStorage.getItem("evalops_access_token") : null;
    if (!token) {
      setError("Missing access token");
      setLoading(false);
      return;
    }

    // Fetch dataset and versions
    Promise.all([
      fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/datasets/${datasetId}`, {
        headers: { Authorization: `Bearer ${token}` },
      }).then(async (res) => {
        if (!res.ok) throw new Error("Failed to load dataset");
        return res.json();
      }),
      fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/datasets/${datasetId}/versions`, {
        headers: { Authorization: `Bearer ${token}` },
      }).then(async (res) => {
        if (!res.ok) throw new Error("Failed to load versions");
        return res.json();
      }),
    ])
      .then(([datasetData, versionsData]) => {
        setDataset(datasetData);
        setVersions(versionsData);
        setFilteredResults(versionsData);
        setLoading(false);
      })
      .catch((err: unknown) => {
        const errorMsg = err instanceof Error ? err.message : typeof err === "string" ? err : "Failed to load dataset";
        setError(errorMsg);
        setLoading(false);
      });
  }, [datasetId]);

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith(".csv") && !file.name.endsWith(".jsonl")) {
      setError("Only CSV and JSONL files are supported");
      return;
    }

    setUploading(true);
    setUploadProgress("Uploading file...");
    setError(null);

    const token = typeof window !== "undefined" ? window.localStorage.getItem("evalops_access_token") : null;
    if (!token) {
      setError("Missing access token");
      setUploading(false);
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/datasets/${datasetId}/versions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          const errorMsg = Array.isArray(body?.detail)
            ? body.detail.map((e: any) => `${e.loc?.join(".") || ""}: ${e.msg || ""}`).join(", ")
            : typeof body?.detail === "string"
            ? body.detail
            : "Upload failed";
          throw new Error(errorMsg);
        }
        return res.json();
      })
      .then((data: DatasetVersion) => {
        setUploadProgress("Processing... (this may take a moment)");
        const newVersions = [...versions, data];
        setVersions(newVersions);
        setFilteredResults(newVersions);
        // Poll for completion
        const pollInterval = setInterval(() => {
        fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/datasets/${datasetId}/versions`, {
          headers: { Authorization: `Bearer ${token}` },
        })
          .then(async (res) => {
            if (!res.ok) throw new Error("Failed to refresh versions");
            return res.json();
          })
          .then((updatedVersions: DatasetVersion[]) => {
              const updated = updatedVersions.find((v) => v.id === data.id);
              if (updated && updated.item_count > 0) {
                clearInterval(pollInterval);
                setUploadProgress(null);
                setUploading(false);
                setVersions(updatedVersions);
                setFilteredResults(updatedVersions);
              }
            })
            .catch(() => {
              clearInterval(pollInterval);
              setUploadProgress(null);
              setUploading(false);
            });
        }, 2000);
        setTimeout(() => {
          clearInterval(pollInterval);
          setUploadProgress(null);
          setUploading(false);
        }, 60000);
      })
      .catch((err: unknown) => {
        const errorMsg = err instanceof Error ? err.message : typeof err === "string" ? err : "Upload failed";
        setError(errorMsg);
        setUploadProgress(null);
        setUploading(false);
      });
  }

  if (loading) {
    return <p className="text-sm text-slate-300">Loading dataset…</p>;
  }
  if (error && !dataset) {
    return <p className="text-sm text-red-400">{typeof error === "string" ? error : String(error)}</p>;
  }

  const maxItems = versions.length > 0 ? Math.max(...versions.map((v) => v.item_count), 1) : 1;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Link href="/app/datasets" className="text-sm text-slate-400 hover:text-slate-200">
          ← Datasets
        </Link>
      </div>
      <div>
        <h1 className="text-xl font-semibold text-white">{dataset?.name || `Dataset ${datasetId}`}</h1>
        {dataset?.description && <p className="mt-1 text-sm text-slate-300">{dataset.description}</p>}
      </div>
      <PageIntro
        description="Versions are immutable snapshots. Upload CSV or JSONL to add a new version."
      />

      <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-4">
        <label className="block text-sm font-medium text-slate-200 mb-2">Upload New Version</label>
        <input
          type="file"
          accept=".csv,.jsonl"
          onChange={handleFileUpload}
          disabled={uploading}
          className="block w-full text-sm text-slate-300 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-indigo-500 file:text-white hover:file:bg-indigo-400 disabled:opacity-60"
        />
        {uploadProgress && (
          <p className="mt-2 text-xs text-indigo-300">{uploadProgress}</p>
        )}
        {error && <p className="mt-2 text-xs text-red-400">{typeof error === "string" ? error : String(error)}</p>}
      </div>

      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-white">Versions ({versions.length})</h2>
        {versions.length === 0 ? (
          <p className="text-sm text-slate-400">No versions yet. Upload a file to create the first version.</p>
        ) : (
          <div className="space-y-2">
            {versions.map((v) => {
              const pct = maxItems > 0 ? (v.item_count / maxItems) * 100 : 0;
              return (
                <div
                  key={v.id}
                  className="flex items-center justify-between gap-4 rounded-lg border border-slate-800 bg-slate-950/40 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <span className="text-sm font-medium text-white">Version {v.version}</span>
                    <span className="ml-2 text-xs text-slate-400">
                      {v.item_count} items · {new Date(v.created_at).toLocaleString()}
                    </span>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded bg-slate-800">
                      <div
                        className="h-full rounded bg-indigo-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
