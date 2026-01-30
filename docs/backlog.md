## EvalOps Studio Backlog

This document tracks scoped follow-up work that is intentionally deferred from the initial v1 implementation. Items should be phrased so they can be implemented independently without large refactors.

### Ingestion & OTLP

- **OTLP HTTP receiver (traces)**  
  Implement a minimal OTLP over HTTP endpoint at `/v1/otlp` that:
  - Accepts OTLP trace payloads (Protobuf encoded over HTTP).
  - Converts OTLP spans into the EvalOps internal span model.
  - Reuses the same PII redaction and storage pipeline as `/v1/ingest`.
  - Handles multi-resource spans and multi-tenant mapping via resource attributes.

- **Client-side compression negotiation**  
  Allow ingest clients to send compressed payloads (gzip) and negotiate compression via headers, to reduce bandwidth for high-volume spans.

### Evaluators & metrics

- **Advanced RAG grounding via embeddings**  
  When `OPENAI_API_KEY` (or another embedding provider) is configured:
  - Compute embeddings for answer sentences and retrieved contexts.
  - Use cosine similarity to score grounding at a finer-grained level than lexical overlap.
  - Expose per-sentence grounding evidence in evaluator results.

- **LLM-based safety classifier**  
  Implement an optional LLM-based safety evaluator that:
  - Uses a rubric to classify outputs into categories (e.g., self-harm, hate, PII leakage, policy violation).
  - Returns structured labels and confidence scores alongside deterministic rule-based checks.

- **Scenario-aware metrics**  
  Add richer metrics for multi-turn agent flows, such as:
  - Tool invocation correctness across multiple steps.
  - Recovery from tool failures.
  - Adherence to system instructions over long conversations.

### Diff, clustering, and analytics

- **ML-based regression clustering**  
  Replace or augment rule-based failure clustering with similarity-based clustering:
  - Use embeddings (text or structured features) for failed items.
  - Apply a simple clustering algorithm (e.g., k-means, HDBSCAN) to group regressions.
  - Surface representative examples per cluster in the UI.

- **Timeline and cohort analytics**  
  Add views to:
  - Track eval scores over time (e.g., per suite per commit).
  - Filter and compare cohorts (e.g., by tag, language, region).

### Replay & Red-team

- **Live endpoint replay debugging**  
  Extend replay to:
  - Execute against live HTTP endpoints (not just internal model configs).
  - Capture and diff full HTTP request/response bodies for debugging.

- **LLM-generated red-team scenarios**  
  When an LLM key is available:
  - Generate targeted adversarial prompts based on a project’s existing traces and schemas.
  - Continuously expand scenario coverage over time as new failure modes are discovered.

### CI / GitHub integration

- **GitHub PR comment bot**  
  Implement a small service or GitHub Action step that:
  - Posts a markdown summary of eval results and diffs as a PR comment.
  - Updates the comment on subsequent pushes to the branch.

- **Branch/commit-aware eval history**  
  Track eval runs and diffs by commit SHA and branch:
  - Allow gating rules by branch (e.g., stricter rules on `main`).
  - Show historical regressions per branch in the UI.

### Governance & observability

- **Fine-grained access controls**  
  Extend RBAC with:
  - Per-project roles.
  - Read-only API keys.
  - Feature flags per role (e.g., who can trigger red-team runs).

- **Enhanced observability for EvalOps Studio itself**  
  Add:
  - More detailed OpenTelemetry spans in API and worker.
  - Dashboards for system health (queue depth, job runtimes, ingest rates).

### UX & docs

- **Deep-dive docs and recipes**  
  Add documentation sections for:
  - Integrating EvalOps Studio with popular LLM stacks (LangChain, LlamaIndex, custom agents).
  - Example eval designs for common use cases (RAG Q&A, agents with tools, chatbots).

- **Accessibility and internationalization**  
  Improve UI accessibility (keyboard navigation, ARIA labels) and prepare for localization support, starting with English-only labels but structured messages.

