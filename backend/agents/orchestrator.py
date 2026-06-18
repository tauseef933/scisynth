from __future__ import annotations

import asyncio
import json
from typing import Annotated, Any

import httpx
import redis
from langgraph.graph import END, StateGraph
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from typing_extensions import TypedDict

from backend.agents.analysis import AnalysisResult, analyze
from backend.agents.retrieval import RetrievedChunk, retrieve
from backend.agents.vision import FigureAnalysis, analyze_figures
from backend.config import settings
from backend.db.models import Figure

_VALID_INTENTS = {"search", "synthesize", "compare", "extract"}


class GraphState(TypedDict):
    query: str
    session_id: str | None
    top_k: int
    intent: str
    retrieved_chunks: list[RetrievedChunk]
    figure_analyses: list[FigureAnalysis]
    analysis_result: AnalysisResult | None
    final_response: AnalysisResult | None
    db: Any


async def _classify_intent(state: GraphState) -> GraphState:
    query = state["query"]
    prompt = (
        f"Classify this query as one of: [search, synthesize, compare, extract].\n"
        f"Query: {query}\nReturn only the label."
    )
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(
                f"{settings.OLLAMA_BASE_URL}/api/generate",
                json={"model": "mistral", "prompt": prompt, "stream": False},
            )
            response.raise_for_status()
            label = response.json()["response"].strip().lower()
            intent = label if label in _VALID_INTENTS else "search"
    except Exception:
        intent = "search"

    return {**state, "intent": intent}


async def _retrieve(state: GraphState) -> GraphState:
    db: AsyncSession = state["db"]
    chunks = await retrieve(state["query"], state["top_k"], db)
    return {**state, "retrieved_chunks": chunks}


async def _analyze_figures_node(state: GraphState) -> GraphState:
    db: AsyncSession = state["db"]
    retrieved_chunks: list[RetrievedChunk] = state.get("retrieved_chunks", [])
    import uuid as _uuid
    relevant_doc_ids = {_uuid.UUID(c.document_id) for c in retrieved_chunks if c.document_id}

    if not relevant_doc_ids:
        return {**state, "figure_analyses": []}

    result = await db.execute(
        select(Figure).where(Figure.document_id.in_(relevant_doc_ids))
    )
    figures: list[Figure] = list(result.scalars().all())
    if not figures:
        return {**state, "figure_analyses": []}
    analyses = await analyze_figures(figures, db)
    return {**state, "figure_analyses": analyses}


async def _retrieve_and_figures(state: GraphState) -> GraphState:
    retrieve_coro = _retrieve(state)
    figures_coro = _analyze_figures_node(state)
    retrieve_result, figures_result = await asyncio.gather(retrieve_coro, figures_coro)
    return {
        **state,
        "retrieved_chunks": retrieve_result["retrieved_chunks"],
        "figure_analyses": figures_result["figure_analyses"],
    }


async def _analyze_node(state: GraphState) -> GraphState:
    result = await analyze(
        state["query"],
        state["retrieved_chunks"],
        state["figure_analyses"],
    )
    return {**state, "analysis_result": result}


def _persist_result_to_redis(session_id: str, result: AnalysisResult) -> None:
    try:
        client = redis.Redis.from_url(settings.REDIS_URL, decode_responses=True)
        key = f"session:{session_id}:result"
        client.set(key, result.model_dump_json(), ex=86400)
    except Exception:
        pass


async def _format_response(state: GraphState) -> GraphState:
    result = state["analysis_result"]
    session_id = state.get("session_id")
    if result and session_id:
        _persist_result_to_redis(session_id, result)
    return {**state, "final_response": result}


def build_graph() -> StateGraph:
    graph = StateGraph(GraphState)

    graph.add_node("classify_intent", _classify_intent)
    graph.add_node("retrieve_and_figures", _retrieve_and_figures)
    graph.add_node("analyze", _analyze_node)
    graph.add_node("format_response", _format_response)

    graph.set_entry_point("classify_intent")
    graph.add_edge("classify_intent", "retrieve_and_figures")
    graph.add_edge("retrieve_and_figures", "analyze")
    graph.add_edge("analyze", "format_response")
    graph.add_edge("format_response", END)

    return graph


_compiled_graph = build_graph().compile()


async def run_pipeline(
    query: str,
    session_id: str | None,
    top_k: int,
    db: AsyncSession,
) -> AnalysisResult:
    initial_state: GraphState = {
        "query": query,
        "session_id": session_id,
        "top_k": top_k,
        "intent": "",
        "retrieved_chunks": [],
        "figure_analyses": [],
        "analysis_result": None,
        "final_response": None,
        "db": db,
    }
    final_state: GraphState = await _compiled_graph.ainvoke(initial_state)
    result = final_state.get("final_response")
    if result is None:
        raise RuntimeError("Orchestrator produced no final response.")
    return result
