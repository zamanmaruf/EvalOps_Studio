from __future__ import annotations

import os
from typing import Any, Dict

from .base import Evaluator, EvaluationContext, MetricResult


class RagGroundingEvaluator(Evaluator):
    """RAG grounding check via lexical overlap, citations, and optional embedding similarity."""

    @property
    def name(self) -> str:
        return "rag_grounding"

    def evaluate(self, context: EvaluationContext) -> list[MetricResult]:
        answer = context.item.get("output") or context.item.get("response")
        retrieved_contexts = context.item.get("retrieved_contexts", [])
        if not answer or not retrieved_contexts:
            return []

        if isinstance(answer, dict):
            answer_text = answer.get("text") or answer.get("content") or str(answer)
        else:
            answer_text = str(answer)

        # Simple lexical overlap check (word-level).
        answer_words = set(answer_text.lower().split())
        context_text = " ".join(str(c) for c in retrieved_contexts).lower()
        context_words = set(context_text.split())

        overlap = len(answer_words & context_words)
        total_answer_words = len(answer_words)
        overlap_ratio = overlap / total_answer_words if total_answer_words > 0 else 0.0

        # Citation check (simple pattern).
        has_citations = any(
            "[citation" in answer_text.lower() or "[ref" in answer_text.lower()
            for _ in [1]
        )

        # Optional embedding-based similarity if OpenAI API key is available.
        embedding_score = None
        api_key = os.getenv("OPENAI_API_KEY")
        if api_key:
            try:
                import openai

                client = openai.OpenAI(api_key=api_key)
                
                # Get embeddings for answer and contexts.
                answer_emb = client.embeddings.create(
                    model="text-embedding-3-small",
                    input=answer_text,
                ).data[0].embedding
                
                context_embs = []
                for ctx in retrieved_contexts[:5]:  # Limit to first 5 contexts
                    ctx_text = str(ctx)
                    ctx_emb = client.embeddings.create(
                        model="text-embedding-3-small",
                        input=ctx_text,
                    ).data[0].embedding
                    context_embs.append(ctx_emb)
                
                # Compute cosine similarity with best matching context.
                import numpy as np
                
                best_sim = 0.0
                for ctx_emb in context_embs:
                    sim = np.dot(answer_emb, ctx_emb) / (
                        np.linalg.norm(answer_emb) * np.linalg.norm(ctx_emb)
                    )
                    best_sim = max(best_sim, sim)
                
                embedding_score = float(best_sim)
            except Exception:
                # Fallback to lexical if embedding fails.
                pass

        # Combine scores: use embedding if available, otherwise lexical.
        if embedding_score is not None:
            score = min(1.0, embedding_score * 0.8 + (0.2 if has_citations else 0.0))
            notes = f"Embedding similarity: {embedding_score:.2%}, citations: {has_citations}"
        else:
            score = min(1.0, overlap_ratio * 0.7 + (0.3 if has_citations else 0.0))
            notes = f"Lexical overlap: {overlap_ratio:.2%}, citations: {has_citations}"

        passed = score >= 0.5

        return [
            MetricResult(
                metric_name="rag_grounding",
                score=score,
                severity="pass" if passed else "warning",
                notes=notes,
            )
        ]
