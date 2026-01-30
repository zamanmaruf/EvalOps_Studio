"use client";

import Link from "next/link";
import { ProjectEnvProvider } from "../context/ProjectEnvContext";
import { ErrorBoundary } from "./ErrorBoundary";
import AppHeader from "./AppHeader";

export default function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <ErrorBoundary>
    <ProjectEnvProvider>
      <div className="flex min-h-screen">
        <aside className="hidden w-60 border-r border-slate-800 bg-slate-950/80 p-4 md:block">
          <div className="mb-8 text-sm font-semibold tracking-tight">
            EvalOps <span className="text-indigo-400">Studio</span>
          </div>
          <nav className="space-y-1 text-sm text-slate-300">
            <Link href="/app" className="block rounded px-2 py-1 hover:bg-slate-800" title="Overview of activity, traces, evals, diffs">
              Dashboard
            </Link>
            <Link href="/app/traces" className="block rounded px-2 py-1 hover:bg-slate-800" title="LLM call logs from your app">
              Traces
            </Link>
            <Link href="/app/datasets" className="block rounded px-2 py-1 hover:bg-slate-800" title="Test cases for evaluation">
              Datasets
            </Link>
            <Link href="/app/suites" className="block rounded px-2 py-1 hover:bg-slate-800" title="Define what to evaluate and how">
              Suites
            </Link>
            <Link href="/app/evals" className="block rounded px-2 py-1 hover:bg-slate-800" title="Suite execution results">
              Eval Runs
            </Link>
            <Link href="/app/diff" className="block rounded px-2 py-1 hover:bg-slate-800" title="Compare baseline vs candidate runs">
              Diff
            </Link>
            <Link href="/app/replay" className="block rounded px-2 py-1 hover:bg-slate-800" title="Re-run traces with new config">
              Replay
            </Link>
            <Link href="/app/redteam" className="block rounded px-2 py-1 hover:bg-slate-800" title="Adversarial prompt testing">
              Red-team
            </Link>
            <Link href="/app/settings" className="block rounded px-2 py-1 hover:bg-slate-800" title="Audit log, retention, PII rules">
              Settings
            </Link>
          </nav>
        </aside>
        <main className="flex-1">
          <AppHeader />
          <div className="p-4 md:p-6">{children}</div>
        </main>
      </div>
    </ProjectEnvProvider>
    </ErrorBoundary>
  );
}
