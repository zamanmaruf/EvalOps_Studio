"""
EvalOps evaluator registry and implementations.

Evaluators compute metric scores (0..1) for evaluation items, optionally
using trace context, LLM judges, or deterministic checks.
"""

from .base import Evaluator, MetricResult
from .registry import get_evaluator, list_evaluators, register_evaluator

__all__ = [
    "Evaluator",
    "MetricResult",
    "get_evaluator",
    "list_evaluators",
    "register_evaluator",
]
