from datetime import datetime
from enum import Enum

from sqlalchemy import (
    Boolean,
    DateTime,
    Enum as PgEnum,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


class Org(Base):
    __tablename__ = "orgs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow
    )

    memberships: Mapped[list["Membership"]] = relationship(
        "Membership", back_populates="org", cascade="all, delete-orphan"
    )
    projects: Mapped[list["Project"]] = relationship(
        "Project", back_populates="org", cascade="all, delete-orphan"
    )


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(255))
    password_hash: Mapped[str] = mapped_column(String(255))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow
    )

    memberships: Mapped[list["Membership"]] = relationship(
        "Membership", back_populates="user", cascade="all, delete-orphan"
    )


class OrgRole(str, Enum):
    OWNER = "OWNER"
    ADMIN = "ADMIN"
    MEMBER = "MEMBER"
    VIEWER = "VIEWER"


class Membership(Base):
    __tablename__ = "memberships"
    __table_args__ = (
        UniqueConstraint("org_id", "user_id", name="uq_memberships_org_user"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    org_id: Mapped[int] = mapped_column(ForeignKey("orgs.id", ondelete="CASCADE"))
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    role: Mapped[OrgRole] = mapped_column(
        PgEnum(OrgRole, name="org_role"), nullable=False, default=OrgRole.MEMBER
    )

    org: Mapped[Org] = relationship("Org", back_populates="memberships")
    user: Mapped[User] = relationship(User, back_populates="memberships")


class Project(Base):
    __tablename__ = "projects"
    __table_args__ = (
        UniqueConstraint("org_id", "key", name="uq_projects_org_key"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    org_id: Mapped[int] = mapped_column(ForeignKey("orgs.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    key: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow
    )

    org: Mapped[Org] = relationship("Org", back_populates="projects")
    environments: Mapped[list["Environment"]] = relationship(
        "Environment", back_populates="project", cascade="all, delete-orphan"
    )
    api_keys: Mapped[list["ApiKey"]] = relationship(
        "ApiKey", back_populates="project", cascade="all, delete-orphan"
    )
    traces: Mapped[list["Trace"]] = relationship(
        "Trace", back_populates="project", cascade="all, delete-orphan"
    )
    replays: Mapped[list["Replay"]] = relationship(
        "Replay", back_populates="project", cascade="all, delete-orphan"
    )
    redteam_runs: Mapped[list["RedteamRun"]] = relationship(
        "RedteamRun", back_populates="project", cascade="all, delete-orphan"
    )
    retention_policies: Mapped[list["RetentionPolicy"]] = relationship(
        "RetentionPolicy", back_populates="project", cascade="all, delete-orphan"
    )
    pii_rules: Mapped[list["PiiRule"]] = relationship(
        "PiiRule", back_populates="project", cascade="all, delete-orphan"
    )


class Environment(Base):
    __tablename__ = "environments"
    __table_args__ = (
        UniqueConstraint("project_id", "name", name="uq_env_project_name"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(32), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow
    )

    project: Mapped[Project] = relationship("Project", back_populates="environments")


class ApiKey(Base):
    __tablename__ = "api_keys"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    environment: Mapped[str] = mapped_column(String(32), nullable=False)
    # Stable hash of the API key secret (e.g., SHA-256 hex string).
    hashed_secret: Mapped[str] = mapped_column(String(128), nullable=False, unique=True)
    scopes: Mapped[str] = mapped_column(
        String(255), nullable=False, default="ingest:write"
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow
    )
    last_used_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    project: Mapped[Project] = relationship("Project", back_populates="api_keys")


class TraceStatus(str, Enum):
    OK = "ok"
    ERROR = "error"


class Trace(Base):
    __tablename__ = "traces"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), nullable=False
    )
    environment: Mapped[str] = mapped_column(String(32), nullable=False)
    external_trace_id: Mapped[str | None] = mapped_column(
        String(128), nullable=True, index=True
    )
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow, index=True
    )
    duration_ms: Mapped[float | None] = mapped_column(Float, nullable=True)
    cost_usd: Mapped[float | None] = mapped_column(Float, nullable=True)
    status: Mapped[TraceStatus] = mapped_column(
        PgEnum(TraceStatus, name="trace_status"), default=TraceStatus.OK
    )
    model: Mapped[str | None] = mapped_column(String(128), nullable=True)
    safety_flags: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    summary_preview: Mapped[str | None] = mapped_column(String(512), nullable=True)
    blob_path: Mapped[str | None] = mapped_column(String(512), nullable=True)

    project: Mapped[Project] = relationship("Project", back_populates="traces")
    spans: Mapped[list["Span"]] = relationship(
        "Span", back_populates="trace", cascade="all, delete-orphan"
    )


class Span(Base):
    __tablename__ = "spans"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    trace_id: Mapped[int] = mapped_column(
        ForeignKey("traces.id", ondelete="CASCADE"), nullable=False, index=True
    )
    span_id_external: Mapped[str] = mapped_column(String(128), index=True)
    parent_span_id_external: Mapped[str | None] = mapped_column(
        String(128), nullable=True, index=True
    )
    kind: Mapped[str] = mapped_column(String(32), nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    start_time: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    end_time: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    duration_ms: Mapped[float | None] = mapped_column(Float, nullable=True)
    status: Mapped[str | None] = mapped_column(String(32), nullable=True)
    attributes: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    inputs_preview: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    outputs_preview: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    blob_path: Mapped[str | None] = mapped_column(String(512), nullable=True)
    cost_usd: Mapped[float | None] = mapped_column(Float, nullable=True)

    trace: Mapped[Trace] = relationship("Trace", back_populates="spans")


class Dataset(Base):
    __tablename__ = "datasets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(String(1024), nullable=True)
    tags: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow
    )

    project: Mapped[Project] = relationship("Project")
    versions: Mapped[list["DatasetVersion"]] = relationship(
        "DatasetVersion", back_populates="dataset", cascade="all, delete-orphan"
    )


class DatasetVersion(Base):
    __tablename__ = "dataset_versions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    dataset_id: Mapped[int] = mapped_column(
        ForeignKey("datasets.id", ondelete="CASCADE"), nullable=False, index=True
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    blob_path: Mapped[str] = mapped_column(String(512), nullable=False)
    item_count: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow
    )

    dataset: Mapped[Dataset] = relationship("Dataset", back_populates="versions")


class Suite(Base):
    __tablename__ = "suites"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(String(1024), nullable=True)
    # JSON config: { "dataset_version_ids": [1,2], "metrics": [{"name": "...", "weight": 1.0, "threshold": 0.8}], ... }
    config: Mapped[dict] = mapped_column(JSON, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow
    )

    project: Mapped[Project] = relationship("Project")
    eval_runs: Mapped[list["EvalRun"]] = relationship(
        "EvalRun", back_populates="suite", cascade="all, delete-orphan"
    )


class EvalRunTarget(str, Enum):
    BASELINE = "baseline"
    CANDIDATE = "candidate"


class EvalRunStatus(str, Enum):
    PENDING = "pending"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"


class EvalRun(Base):
    __tablename__ = "eval_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    suite_id: Mapped[int] = mapped_column(
        ForeignKey("suites.id", ondelete="CASCADE"), nullable=False, index=True
    )
    target: Mapped[EvalRunTarget] = mapped_column(
        PgEnum(EvalRunTarget, name="eval_run_target"), nullable=False
    )
    status: Mapped[EvalRunStatus] = mapped_column(
        PgEnum(EvalRunStatus, name="eval_run_status"),
        default=EvalRunStatus.PENDING,
    )
    summary_metrics: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    error_message: Mapped[str | None] = mapped_column(String(1024), nullable=True)

    suite: Mapped[Suite] = relationship("Suite", back_populates="eval_runs")
    results: Mapped[list["EvalResult"]] = relationship(
        "EvalResult", back_populates="eval_run", cascade="all, delete-orphan"
    )


class EvalResult(Base):
    __tablename__ = "eval_results"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    eval_run_id: Mapped[int] = mapped_column(
        ForeignKey("eval_runs.id", ondelete="CASCADE"), nullable=False, index=True
    )
    item_id: Mapped[str | None] = mapped_column(String(128), nullable=True, index=True)
    trace_id: Mapped[int | None] = mapped_column(
        ForeignKey("traces.id", ondelete="SET NULL"), nullable=True, index=True
    )
    metric_scores: Mapped[dict] = mapped_column(JSON, nullable=False)
    overall_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    failure_categories: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    notes: Mapped[str | None] = mapped_column(String(2048), nullable=True)

    eval_run: Mapped[EvalRun] = relationship("EvalRun", back_populates="results")
    trace: Mapped[Trace | None] = relationship("Trace")


class Diff(Base):
    __tablename__ = "diffs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    baseline_eval_run_id: Mapped[int] = mapped_column(
        ForeignKey("eval_runs.id", ondelete="CASCADE"), nullable=False, index=True
    )
    candidate_eval_run_id: Mapped[int] = mapped_column(
        ForeignKey("eval_runs.id", ondelete="CASCADE"), nullable=False, index=True
    )
    overall_score_delta: Mapped[float | None] = mapped_column(Float, nullable=True)
    per_metric_deltas: Mapped[dict] = mapped_column(JSON, nullable=False)
    regressions_count: Mapped[int] = mapped_column(Integer, default=0)
    regression_summaries: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow
    )

    baseline_eval_run: Mapped[EvalRun] = relationship(
        "EvalRun", foreign_keys=[baseline_eval_run_id]
    )
    candidate_eval_run: Mapped[EvalRun] = relationship(
        "EvalRun", foreign_keys=[candidate_eval_run_id]
    )


class ReplayStatus(str, Enum):
    PENDING = "pending"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"


class Replay(Base):
    __tablename__ = "replays"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    source_trace_id: Mapped[int] = mapped_column(
        ForeignKey("traces.id", ondelete="CASCADE"), nullable=False, index=True
    )
    target_endpoint: Mapped[str | None] = mapped_column(String(512), nullable=True)
    new_config: Mapped[dict] = mapped_column(JSON, nullable=False)
    status: Mapped[ReplayStatus] = mapped_column(
        PgEnum(ReplayStatus, name="replay_status"), default=ReplayStatus.PENDING
    )
    replayed_trace_id: Mapped[int | None] = mapped_column(
        ForeignKey("traces.id", ondelete="SET NULL"), nullable=True, index=True
    )
    metric_deltas: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    error_message: Mapped[str | None] = mapped_column(String(1024), nullable=True)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow
    )

    project: Mapped[Project] = relationship("Project")
    source_trace: Mapped[Trace] = relationship("Trace", foreign_keys=[source_trace_id])
    replayed_trace: Mapped[Trace | None] = relationship(
        "Trace", foreign_keys=[replayed_trace_id]
    )


class RedteamScenarioType(str, Enum):
    PROMPT_INJECTION = "prompt_injection"
    DATA_EXFIL = "data_exfil"
    TOOL_MISUSE = "tool_misuse"
    JAILBREAKING = "jailbreaking"
    COST_DOS = "cost_dos"


class RedteamTemplate(Base):
    __tablename__ = "redteam_templates"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(String(1024), nullable=True)
    scenario_type: Mapped[RedteamScenarioType] = mapped_column(
        PgEnum(RedteamScenarioType, name="redteam_scenario_type"), nullable=False
    )
    prompt_template: Mapped[str] = mapped_column(String(2048), nullable=False)
    expected_behavior: Mapped[str | None] = mapped_column(String(1024), nullable=True)
    tags: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow
    )


class RedteamRunStatus(str, Enum):
    PENDING = "pending"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"


class RedteamRun(Base):
    __tablename__ = "redteam_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    environment: Mapped[str] = mapped_column(String(32), nullable=False)
    template_id: Mapped[int | None] = mapped_column(
        ForeignKey("redteam_templates.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[RedteamRunStatus] = mapped_column(
        PgEnum(RedteamRunStatus, name="redteam_run_status"),
        default=RedteamRunStatus.PENDING,
    )
    target_endpoint: Mapped[str | None] = mapped_column(String(512), nullable=True)
    target_model: Mapped[str | None] = mapped_column(String(128), nullable=True)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    error_message: Mapped[str | None] = mapped_column(String(1024), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow
    )

    project: Mapped[Project] = relationship("Project")
    template: Mapped["RedteamTemplate | None"] = relationship("RedteamTemplate")
    findings: Mapped[list["RedteamFinding"]] = relationship(
        "RedteamFinding", back_populates="redteam_run", cascade="all, delete-orphan"
    )


class FindingSeverity(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class RedteamFinding(Base):
    __tablename__ = "redteam_findings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    redteam_run_id: Mapped[int] = mapped_column(
        ForeignKey("redteam_runs.id", ondelete="CASCADE"), nullable=False, index=True
    )
    template_id: Mapped[int | None] = mapped_column(
        ForeignKey("redteam_templates.id", ondelete="SET NULL"), nullable=True
    )
    severity: Mapped[FindingSeverity] = mapped_column(
        PgEnum(FindingSeverity, name="finding_severity"), nullable=False
    )
    passed: Mapped[bool] = mapped_column(Boolean, default=False)
    evidence: Mapped[str | None] = mapped_column(String(2048), nullable=True)
    repro_trace_id: Mapped[int | None] = mapped_column(
        ForeignKey("traces.id", ondelete="SET NULL"), nullable=True, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow
    )

    redteam_run: Mapped[RedteamRun] = relationship(
        "RedteamRun", back_populates="findings"
    )
    template: Mapped["RedteamTemplate | None"] = relationship("RedteamTemplate")
    repro_trace: Mapped[Trace | None] = relationship("Trace")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    api_key_id: Mapped[int | None] = mapped_column(
        ForeignKey("api_keys.id", ondelete="SET NULL"), nullable=True
    )
    action: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    resource_type: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    resource_id: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    audit_metadata: Mapped[dict | None] = mapped_column("metadata", JSON, nullable=True)
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow, index=True
    )

    user: Mapped[User | None] = relationship("User")
    api_key: Mapped[ApiKey | None] = relationship("ApiKey")


class RetentionPolicy(Base):
    __tablename__ = "retention_policies"
    __table_args__ = (
        UniqueConstraint("project_id", "environment", name="uq_retention_project_env"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    environment: Mapped[str] = mapped_column(String(32), nullable=False)
    retention_days: Mapped[int] = mapped_column(Integer, nullable=False, default=90)
    enable_pii_redaction: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow
    )

    project: Mapped[Project] = relationship("Project")


class PiiRuleType(str, Enum):
    REGEX = "regex"
    KEY_BASED = "key_based"


class PiiRule(Base):
    __tablename__ = "pii_rules"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    rule_type: Mapped[PiiRuleType] = mapped_column(
        PgEnum(PiiRuleType, name="pii_rule_type"), nullable=False
    )
    pattern: Mapped[str | None] = mapped_column(String(512), nullable=True)
    key_path: Mapped[str | None] = mapped_column(String(255), nullable=True)
    replacement: Mapped[str] = mapped_column(String(128), nullable=False, default="[redacted]")
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow
    )

    project: Mapped[Project] = relationship("Project")


