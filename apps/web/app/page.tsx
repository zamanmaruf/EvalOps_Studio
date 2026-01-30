import Link from "next/link";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950">
      <div className="mx-auto flex max-w-5xl flex-col gap-12 px-6 py-16">
        <header className="flex items-center justify-between">
          <span className="text-lg font-semibold tracking-tight">
            EvalOps <span className="text-indigo-400">Studio</span>
          </span>
          <nav className="flex items-center gap-4 text-sm text-slate-300">
            <a href="#features" className="hover:text-white">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-white">
              How it works
            </a>
            <Link
              href="/app/login"
              className="rounded-md bg-indigo-500 px-4 py-1.5 text-sm font-medium text-white shadow hover:bg-indigo-400"
            >
              Launch Demo
            </Link>
          </nav>
        </header>

        <section className="space-y-6">
          <h1 className="text-balance text-4xl font-semibold tracking-tight text-white sm:text-5xl">
            Production-grade evals and reliability for{" "}
            <span className="text-indigo-400">LLMs, RAG, and agents</span>.
          </h1>
          <p className="max-w-2xl text-balance text-slate-300">
            EvalOps Studio lets you trace, evaluate, diff, replay, red-team, and
            gate your AI systems in one self-hosted platform. Understand every
            span, every regression, and every risk before it hits production.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/app/login"
              className="rounded-md bg-indigo-500 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/30 hover:bg-indigo-400"
            >
              Launch Demo
            </Link>
            <a
              href="#features"
              className="text-sm font-medium text-slate-200 hover:text-white"
            >
              Explore features
            </a>
          </div>
        </section>

        <section id="features" className="grid gap-6 md:grid-cols-3">
          <FeatureCard title="Trace" body="Capture LLM, retrieval, and tool spans with cost and latency for every request." />
          <FeatureCard title="Evaluate" body="Build datasets and suites with deterministic checks, safety rules, and optional LLM judges." />
          <FeatureCard title="Diff & Gate" body="Compare baseline vs candidate runs and block regressions in CI before they ship." />
        </section>

        <section
          id="how-it-works"
          className="grid gap-8 rounded-2xl border border-slate-800 bg-slate-900/40 p-8 md:grid-cols-2"
        >
          <div className="space-y-3">
            <h2 className="text-xl font-semibold text-white">
              From trace to CI gate in minutes.
            </h2>
            <p className="text-sm text-slate-300">
              Instrument your app with the EvalOps SDKs, send spans to the
              ingest endpoint, and build suites that reflect how your product
              really behaves in the wild.
            </p>
            <p className="text-sm text-slate-300">
              EvalOps Studio runs entirely in your infrastructure via Docker,
              with PostgreSQL, Redis, and MinIO under the hood.
            </p>
          </div>
          <div className="space-y-2 text-sm text-slate-300">
            <p className="font-mono text-xs text-slate-400">
              Example lifecycle
            </p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>Instrument your LLM/RAG stack with the SDKs.</li>
              <li>Ship traces and spans to the `/v1/ingest` endpoint.</li>
              <li>Curate datasets and define eval suites.</li>
              <li>Run evals on every change and inspect diffs.</li>
              <li>Use the CLI + GitHub Action to gate pull requests.</li>
            </ol>
          </div>
        </section>
      </div>
    </main>
  );
}

function FeatureCard(props: { title: string; body: string }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5 shadow-sm">
      <h3 className="text-sm font-semibold text-white">{props.title}</h3>
      <p className="mt-2 text-sm text-slate-300">{props.body}</p>
    </div>
  );
}

