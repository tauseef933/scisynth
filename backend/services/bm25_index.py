from __future__ import annotations

import pickle

import redis
from rank_bm25 import BM25Okapi

from backend.config import settings

_REDIS_KEY = "bm25:scisynth"


def _get_redis() -> redis.Redis:
    return redis.Redis.from_url(settings.REDIS_URL, decode_responses=False)


class BM25Index:
    def build(self, chunks: list[str]) -> None:
        tokenized = [text.lower().split() for text in chunks]
        index = BM25Okapi(tokenized)
        payload = pickle.dumps(index)
        client = _get_redis()
        client.set(_REDIS_KEY, payload)

    def _load(self) -> BM25Okapi:
        client = _get_redis()
        raw = client.get(_REDIS_KEY)
        if raw is None:
            raise RuntimeError("BM25 index not built yet; run build() after ingestion.")
        return pickle.loads(raw)  # noqa: S301

    def search(self, query: str, top_k: int) -> list[tuple[int, float]]:
        index: BM25Okapi = self._load()
        tokenized_query = query.lower().split()
        scores: list[float] = index.get_scores(tokenized_query).tolist()
        ranked = sorted(enumerate(scores), key=lambda x: x[1], reverse=True)
        return [(idx, score) for idx, score in ranked[:top_k]]


bm25_index = BM25Index()
