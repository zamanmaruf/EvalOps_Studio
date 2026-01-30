from typing import Dict, List

from .base import Evaluator

_REGISTRY: Dict[str, Evaluator] = {}


def register_evaluator(evaluator: Evaluator) -> None:
    """Register an evaluator instance."""
    _REGISTRY[evaluator.name] = evaluator


def get_evaluator(name: str) -> Evaluator | None:
    """Get an evaluator by name."""
    return _REGISTRY.get(name)


def list_evaluators() -> List[str]:
    """List all registered evaluator names."""
    return list(_REGISTRY.keys())


# Auto-register built-in evaluators on import
def _register_builtins() -> None:
    from .deterministic import (
        CostThresholdEvaluator,
        JsonSchemaEvaluator,
        LatencyThresholdEvaluator,
        RequiredFieldsEvaluator,
        ToolCallEvaluator,
    )
    from .llm_judge import LlmJudgeEvaluator
    from .rag import RagGroundingEvaluator
    from .safety import SafetyEvaluator

    register_evaluator(JsonSchemaEvaluator())
    register_evaluator(RequiredFieldsEvaluator())
    register_evaluator(ToolCallEvaluator())
    register_evaluator(LatencyThresholdEvaluator())
    register_evaluator(CostThresholdEvaluator())
    register_evaluator(RagGroundingEvaluator())
    register_evaluator(SafetyEvaluator())
    register_evaluator(LlmJudgeEvaluator())


_register_builtins()
