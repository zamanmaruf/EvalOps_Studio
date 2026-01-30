"use client";

import { useEffect, useState } from "react";
import PageIntro from "../components/PageIntro";
import { useProjectEnv } from "../context/ProjectEnvContext";

type Tab = "audit" | "retention" | "pii";

interface AuditEntry {
  id: number;
  user_id: number | null;
  action: string;
  resource_type: string;
  resource_id: number | null;
  metadata: Record<string, unknown> | null;
  timestamp: string;
}

interface RetentionPolicy {
  id: number;
  project_id: number;
  environment: string;
  retention_days: number;
  enable_pii_redaction: boolean;
  created_at: string;
  updated_at: string;
}

interface PiiRule {
  id: number;
  project_id: number;
  rule_type: string;
  pattern: string | null;
  key_path: string | null;
  replacement: string;
  enabled: boolean;
  created_at: string;
}

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("evalops_access_token");
}

function api(path: string, opts: RequestInit = {}) {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL || "";
  const token = getToken();
  const headers: HeadersInit = { ...(opts.headers as Record<string, string>) };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  return fetch(`${base}${path}`, { ...opts, headers });
}

export default function SettingsPage() {
  const { projectId } = useProjectEnv();
  const [tab, setTab] = useState<Tab>("audit");
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [policies, setPolicies] = useState<RetentionPolicy[]>([]);
  const [piiRules, setPiiRules] = useState<PiiRule[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setError("Missing access token");
      return;
    }
    if (tab === "audit") {
      setLoading(true);
      setError(null);
      api("/v1/audit-log")
        .then((r) => (r.ok ? r.json() : []))
        .then((data: AuditEntry[]) => {
          setAudit(data);
          setLoading(false);
        })
        .catch(() => {
          setError("Failed to load audit log");
          setLoading(false);
        });
    } else if (tab === "retention" && projectId != null) {
      setLoading(true);
      setError(null);
      api(`/v1/projects/${projectId}/retention-policies`)
        .then((r) => (r.ok ? r.json() : []))
        .then((data: RetentionPolicy[]) => {
          setPolicies(data);
          setLoading(false);
        })
        .catch(() => {
          setError("Failed to load retention policies");
          setLoading(false);
        });
    } else if (tab === "pii" && projectId != null) {
      setLoading(true);
      setError(null);
      api(`/v1/projects/${projectId}/pii-rules`)
        .then((r) => (r.ok ? r.json() : []))
        .then((data: PiiRule[]) => {
          setPiiRules(data);
          setLoading(false);
        })
        .catch(() => {
          setError("Failed to load PII rules");
          setLoading(false);
        });
    } else {
      setLoading(false);
    }
  }, [tab, projectId]);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold text-white">Settings</h1>
      <div className="flex gap-2 border-b border-slate-800 pb-2">
        <button
          type="button"
          onClick={() => setTab("audit")}
          className={`rounded px-3 py-1.5 text-sm font-medium ${
            tab === "audit" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
          }`}
        >
          Audit log
        </button>
        <button
          type="button"
          onClick={() => setTab("retention")}
          className={`rounded px-3 py-1.5 text-sm font-medium ${
            tab === "retention" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
          }`}
        >
          Retention
        </button>
        <button
          type="button"
          onClick={() => setTab("pii")}
          className={`rounded px-3 py-1.5 text-sm font-medium ${
            tab === "pii" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
          }`}
        >
          PII rules
        </button>
      </div>
      {error && <p className="text-sm text-red-400">{error}</p>}
      {(tab === "retention" || tab === "pii") && projectId == null && (
        <p className="text-sm text-slate-400">Select a project in the header to manage retention and PII rules.</p>
      )}
      {tab === "audit" && (
        <div className="space-y-4">
          <PageIntro description="Who did what, when. All create/update/delete actions are logged." />
          {loading && <p className="text-sm text-slate-300">Loading…</p>}
          {!loading && audit.length === 0 && <p className="text-sm text-slate-400">No audit entries.</p>}
          {!loading && audit.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950/40">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-900/60 text-xs uppercase text-slate-400">
                  <tr>
                    <th className="px-4 py-2">Time</th>
                    <th className="px-4 py-2">Action</th>
                    <th className="px-4 py-2">Resource</th>
                    <th className="px-4 py-2">ID</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {audit.map((e) => (
                    <tr key={e.id}>
                      <td className="px-4 py-2 text-xs text-slate-200">
                        {new Date(e.timestamp).toLocaleString()}
                      </td>
                      <td className="px-4 py-2 text-xs text-slate-200">{e.action}</td>
                      <td className="px-4 py-2 text-xs text-slate-200">{e.resource_type}</td>
                      <td className="px-4 py-2 text-xs text-slate-200">{e.resource_id ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      {tab === "retention" && projectId != null && (
        <div className="space-y-4">
          <PageIntro description="How long to keep traces and blobs per environment. Expired data is periodically deleted." />
          {loading && <p className="text-sm text-slate-300">Loading…</p>}
          {!loading && policies.length === 0 && (
            <p className="text-sm text-slate-400">No retention policies. Create one via the API for this project.</p>
          )}
          {!loading && policies.length > 0 && (
            <div className="space-y-2">
              {policies.map((p) => (
                <div
                  key={p.id}
                  className="rounded-lg border border-slate-800 bg-slate-950/40 p-3 flex items-center justify-between"
                >
                  <div>
                    <span className="text-sm font-medium text-white">{p.environment}</span>
                    <p className="text-xs text-slate-400">
                      {p.retention_days} days · PII redaction {p.enable_pii_redaction ? "on" : "off"}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {tab === "pii" && projectId != null && (
        <div className="space-y-4">
          <PageIntro description="Regex and key-based rules redact sensitive data before storage. Only redacted payloads are stored by default." />
          {loading && <p className="text-sm text-slate-300">Loading…</p>}
          {!loading && piiRules.length === 0 && (
            <p className="text-sm text-slate-400">No PII rules. Create one via the API for this project.</p>
          )}
          {!loading && piiRules.length > 0 && (
            <div className="space-y-2">
              {piiRules.map((r) => (
                <div
                  key={r.id}
                  className="rounded-lg border border-slate-800 bg-slate-950/40 p-3 flex items-center justify-between"
                >
                  <div>
                    <span className="text-sm font-medium text-white">{r.rule_type}</span>
                    <p className="text-xs text-slate-400">
                      {r.pattern != null ? `pattern: ${r.pattern}` : `key: ${r.key_path}`} → {r.replacement}
                    </p>
                  </div>
                  <span
                    className={`rounded px-2 py-0.5 text-xs ${r.enabled ? "bg-emerald-900/50 text-emerald-300" : "bg-slate-700 text-slate-400"}`}
                  >
                    {r.enabled ? "On" : "Off"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
