from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any, Dict, List


@dataclass
class MetricResult:
    """Result from a single metric evaluation."""

    metric_name: str
    score: float  # 0.0 to 1.0
    severity: str  # "pass", "warning", "fail"
    notes: str | None = None
    evidence_refs: List[str] | None = None


@dataclass
class EvaluationContext:
    """Context passed to evaluators (trace, item, etc.)."""

    item: Dict[str, Any]
    trace: Dict[str, Any] | None = None
    metadata: Dict[str, Any] | None = None


class Evaluator(ABC):
    """Base class for all evaluators."""

    @property
    @abstractmethod
    def name(self) -> str:
        """Unique name for this evaluator."""
        pass

    @abstractmethod
    def evaluate(self, context: EvaluationContext) -> List[MetricResult]:
        """
        Evaluate the item in context and return metric results.

        Args:
            context: Evaluation context with item, optional trace, metadata.

        Returns:
            List of metric results (can be empty if evaluator doesn't apply).
        """
        pass
