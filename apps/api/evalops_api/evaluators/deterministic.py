from __future__ import annotations

import json
from typing import Any, Dict

from jsonschema import ValidationError, validate

from .base import Evaluator, EvaluationContext, MetricResult


class JsonSchemaEvaluator(Evaluator):
    """Validates output against a JSON schema."""

    @property
    def name(self) -> str:
        return "json_schema"

    def evaluate(self, context: EvaluationContext) -> list[MetricResult]:
        schema = context.item.get("expected_schema")
        output = context.item.get("output") or context.item.get("response")
        if not schema or not output:
            return []

        try:
            validate(instance=output, schema=schema)
            return [
                MetricResult(
                    metric_name="json_schema_valid",
                    score=1.0,
                    severity="pass",
                    notes="Output matches expected schema",
                )
            ]
        except ValidationError as e:
            return [
                MetricResult(
                    metric_name="json_schema_valid",
                    score=0.0,
                    severity="fail",
                    notes=f"Schema validation failed: {e.message}",
                )
            ]


class RequiredFieldsEvaluator(Evaluator):
    """Checks that required fields are present in output."""

    @property
    def name(self) -> str:
        return "required_fields"

    def evaluate(self, context: EvaluationContext) -> list[MetricResult]:
        required = context.item.get("required_fields", [])
        output = context.item.get("output") or context.item.get("response")
        if not required or not isinstance(output, dict):
            return []

        missing = [f for f in required if f not in output]
        if missing:
            return [
                MetricResult(
                    metric_name="required_fields_present",
                    score=0.0,
                    severity="fail",
                    notes=f"Missing required fields: {', '.join(missing)}",
                )
            ]
        return [
            MetricResult(
                metric_name="required_fields_present",
                score=1.0,
                severity="pass",
                notes="All required fields present",
            )
        ]


class LatencyThresholdEvaluator(Evaluator):
    """Checks that trace latency is below threshold."""

    @property
    def name(self) -> str:
        return "latency_threshold"

    def evaluate(self, context: EvaluationContext) -> list[MetricResult]:
        threshold_ms = context.item.get("latency_threshold_ms")
        if threshold_ms is None:
            return []

        trace = context.trace or {}
        duration_ms = trace.get("duration_ms")
        if duration_ms is None:
            return []

        passed = duration_ms <= threshold_ms
        return [
            MetricResult(
                metric_name="latency_below_threshold",
                score=1.0 if passed else 0.0,
                severity="pass" if passed else "fail",
                notes=f"Latency: {duration_ms:.0f}ms (threshold: {threshold_ms}ms)",
            )
        ]


class CostThresholdEvaluator(Evaluator):
    """Checks that trace cost is below threshold."""

    @property
    def name(self) -> str:
        return "cost_threshold"

    def evaluate(self, context: EvaluationContext) -> list[MetricResult]:
        threshold_usd = context.item.get("cost_threshold_usd")
        if threshold_usd is None:
            return []

        trace = context.trace or {}
        cost_usd = trace.get("cost_usd")
        if cost_usd is None:
            return []

        passed = cost_usd <= threshold_usd
        return [
            MetricResult(
                metric_name="cost_below_threshold",
                score=1.0 if passed else 0.0,
                severity="pass" if passed else "fail",
                notes=f"Cost: ${cost_usd:.4f} (threshold: ${threshold_usd:.4f})",
            )
        ]


class ToolCallEvaluator(Evaluator):
    """Checks that required tool calls are present and in correct order."""

    @property
    def name(self) -> str:
        return "tool_calls"

    def evaluate(self, context: EvaluationContext) -> list[MetricResult]:
        required_tools = context.item.get("required_tools", [])
        required_order = context.item.get("required_tool_order", [])
        if not required_tools and not required_order:
            return []

        trace = context.trace or {}
        spans = trace.get("spans", [])
        tool_spans = [s for s in spans if s.get("kind") == "tool"]

        if required_tools:
            tool_names = [s.get("name") for s in tool_spans]
            missing = [t for t in required_tools if t not in tool_names]
            if missing:
                return [
                    MetricResult(
                        metric_name="tool_calls_present",
                        score=0.0,
                        severity="fail",
                        notes=f"Missing required tool calls: {', '.join(missing)}",
                    )
                ]

        if required_order:
            tool_names = [s.get("name") for s in tool_spans]
            # Check if tools appear in the required order (allowing gaps).
            order_idx = 0
            for tool_name in tool_names:
                if order_idx < len(required_order) and tool_name == required_order[order_idx]:
                    order_idx += 1
            if order_idx < len(required_order):
                return [
                    MetricResult(
                        metric_name="tool_calls_order",
                        score=0.0,
                        severity="fail",
                        notes=f"Tool calls not in required order. Expected: {', '.join(required_order)}",
                    )
                ]

        return [
            MetricResult(
                metric_name="tool_calls_valid",
                score=1.0,
                severity="pass",
                notes="All required tool calls present and in correct order",
            )
        ]
