"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

const STORAGE_KEY_PROJECT = "evalops_selected_project_id";
const STORAGE_KEY_ENV = "evalops_selected_environment";

type Project = { id: number; org_id: number; name: string; key: string };
type Environment = { id: number; project_id: number; name: string };

type ContextValue = {
  projectId: number | null;
  projectName: string | null;
  environment: string | null;
  projects: Project[];
  environments: Environment[];
  setProjectId: (id: number | null) => void;
  setEnvironment: (name: string | null) => void;
  loading: boolean;
  userEmail: string | null;
  refetch: () => void;
};

const ProjectEnvContext = createContext<ContextValue | null>(null);

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("evalops_access_token");
}

function apiFetch(path: string, opts: RequestInit = {}) {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL || "";
  const token = getToken();
  const headers: HeadersInit = {
    ...(opts.headers as Record<string, string>),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  return fetch(`${base}${path}`, { ...opts, headers });
}

export function ProjectEnvProvider({ children }: { children: React.ReactNode }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [environments, setEnvironments] = useState<Environment[]>([]);
  const [projectId, setProjectIdState] = useState<number | null>(null);
  const [environment, setEnvironmentState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  const setProjectId = useCallback((id: number | null) => {
    setProjectIdState(id);
    if (typeof window !== "undefined") {
      if (id != null) window.localStorage.setItem(STORAGE_KEY_PROJECT, String(id));
      else window.localStorage.removeItem(STORAGE_KEY_PROJECT);
    }
  }, []);

  const setEnvironment = useCallback((name: string | null) => {
    setEnvironmentState(name);
    if (typeof window !== "undefined") {
      if (name != null) window.localStorage.setItem(STORAGE_KEY_ENV, name);
      else window.localStorage.removeItem(STORAGE_KEY_ENV);
    }
  }, []);

  const fetchData = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setProjects([]);
      setEnvironments([]);
      setUserEmail(null);
      setProjectIdState(null);
      setEnvironmentState(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [meRes, projRes] = await Promise.all([
        apiFetch("/v1/me"),
        apiFetch("/v1/projects"),
      ]);
      if (meRes.ok) {
        const me = await meRes.json().catch(() => null);
        setUserEmail(me?.email ?? null);
      } else {
        setUserEmail(null);
      }
      if (!projRes.ok) {
        setProjects([]);
        setLoading(false);
        return;
      }
      const list: Project[] = await projRes.json().catch(() => []);
      setProjects(list);

      const storedProjectId = typeof window !== "undefined"
        ? window.localStorage.getItem(STORAGE_KEY_PROJECT)
        : null;
      let pid: number | null = null;
      if (storedProjectId) {
        const n = parseInt(storedProjectId, 10);
        if (!isNaN(n) && list.some((p) => p.id === n)) pid = n;
      }
      if (!pid && list.length) pid = list[0].id;
      if (pid != null) setProjectIdState(pid);
    } catch {
      setProjects([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    const onLogin = () => fetchData();
    window.addEventListener("evalops:login", onLogin);
    return () => window.removeEventListener("evalops:login", onLogin);
  }, [fetchData]);

  useEffect(() => {
    if (!projectId) {
      setEnvironments([]);
      setEnvironmentState(null);
      return;
    }
    const token = getToken();
    if (!token) return;
    apiFetch(`/v1/projects/${projectId}/environments`)
      .then((r) => (r.ok ? r.json() : []))
      .then((envList: Environment[]) => {
        setEnvironments(envList);
        const current = typeof window !== "undefined"
          ? window.localStorage.getItem(STORAGE_KEY_ENV)
          : null;
        const valid = current && envList.some((e) => e.name === current);
        if (valid && current) setEnvironmentState(current);
        else if (envList.length) {
          const staging = envList.find((e) => e.name === "staging");
          setEnvironment(staging ? staging.name : envList[0].name);
        } else setEnvironmentState(null);
      })
      .catch(() => setEnvironments([]));
  }, [projectId, setEnvironment]);

  const projectName = useMemo(
    () => projects.find((p) => p.id === projectId)?.name ?? null,
    [projects, projectId],
  );

  const value = useMemo<ContextValue>(
    () => ({
      projectId,
      projectName,
      environment,
      projects,
      environments,
      setProjectId,
      setEnvironment,
      loading,
      userEmail,
      refetch: fetchData,
    }),
    [
      projectId,
      projectName,
      environment,
      projects,
      environments,
      setProjectId,
      setEnvironment,
      loading,
      userEmail,
      fetchData,
    ],
  );

  return (
    <ProjectEnvContext.Provider value={value}>
      {children}
    </ProjectEnvContext.Provider>
  );
}

export function useProjectEnv() {
  const ctx = useContext(ProjectEnvContext);
  if (!ctx) throw new Error("useProjectEnv must be used within ProjectEnvProvider");
  return ctx;
}
