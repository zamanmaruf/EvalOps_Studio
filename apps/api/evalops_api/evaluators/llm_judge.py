from __future__ import annotations

import os
from typing import Any, Dict

from .base import Evaluator, EvaluationContext, MetricResult


class LlmJudgeEvaluator(Evaluator):
    """LLM-as-judge evaluator using external LLM API (OpenAI-compatible)."""

    @property
    def name(self) -> str:
        return "llm_judge"

    def evaluate(self, context: EvaluationContext) -> list[MetricResult]:
        api_key = os.getenv("OPENAI_API_KEY")
        if not api_key:
            return []  # Skip if no API key configured

        rubric = context.item.get("rubric") or context.item.get("llm_rubric")
        if not rubric:
            return []

        output = context.item.get("output") or context.item.get("response")
        question = context.item.get("question") or context.item.get("input")
        if not output or not question:
            return []

        # Format prompt for LLM judge.
        prompt = f"""You are an evaluator judging the quality of an AI response.

Question: {question}

Response: {output}

Rubric: {rubric}

Rate the response on a scale of 0.0 to 1.0 based on the rubric. Return a JSON object with:
- "score": float between 0.0 and 1.0
- "rationale": string explaining your rating

JSON:"""

        try:
            import openai

            client = openai.OpenAI(api_key=api_key)
            response = client.chat.completions.create(
                model=os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
                messages=[{"role": "user", "content": prompt}],
                temperature=0.0,
                response_format={"type": "json_object"},
            )
            result = response.choices[0].message.content
            import json

            parsed = json.loads(result)
            score = float(parsed.get("score", 0.0))
            rationale = parsed.get("rationale", "No rationale provided")

            return [
                MetricResult(
                    metric_name="llm_judge_score",
                    score=max(0.0, min(1.0, score)),
                    severity="pass" if score >= 0.7 else "warning" if score >= 0.5 else "fail",
                    notes=rationale,
                )
            ]
        except Exception as e:
            return [
                MetricResult(
                    metric_name="llm_judge_score",
                    score=0.0,
                    severity="fail",
                    notes=f"LLM judge evaluation failed: {str(e)}",
                )
            ]
