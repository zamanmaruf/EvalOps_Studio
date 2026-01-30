"""Evaluator unit tests."""
import pytest

from evalops_api.evaluators import get_evaluator
from evalops_api.evaluators.base import EvaluationContext


def test_required_fields_pass():
    ev = get_evaluator("required_fields")
    assert ev is not None
    ctx = EvaluationContext(
        item={
            "required_fields": ["a", "b"],
            "output": {"a": 1, "b": 2},
        },
        trace=None,
    )
    results = list(ev.evaluate(ctx))
    assert len(results) == 1
    assert results[0].metric_name == "required_fields_present"
    assert results[0].score == 1.0


def test_required_fields_fail():
    ev = get_evaluator("required_fields")
    assert ev is not None
    ctx = EvaluationContext(
        item={
            "required_fields": ["a", "b"],
            "output": {"a": 1},
        },
        trace=None,
    )
    results = list(ev.evaluate(ctx))
    assert len(results) == 1
    assert results[0].metric_name == "required_fields_present"
    assert results[0].score == 0.0


def test_latency_threshold():
    ev = get_evaluator("latency_threshold")
    assert ev is not None
    ctx = EvaluationContext(
        item={"latency_threshold_ms": 200},
        trace={"duration_ms": 100},
    )
    results = list(ev.evaluate(ctx))
    assert len(results) == 1
    assert results[0].metric_name == "latency_below_threshold"
    assert results[0].score == 1.0
