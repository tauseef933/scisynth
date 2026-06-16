from __future__ import annotations

import threading

import numpy as np
from sentence_transformers import SentenceTransformer

from backend.config import settings

_BATCH_SIZE = 32


class Embedder:
    _instance: "Embedder | None" = None
    _lock: threading.Lock = threading.Lock()

    def __new__(cls) -> "Embedder":
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    instance = super().__new__(cls)
                    instance._model = None  # type: ignore[attr-defined]
                    cls._instance = instance
        return cls._instance

    def _load_model(self) -> SentenceTransformer:
        if self._model is None:
            self._model = SentenceTransformer(settings.EMBEDDING_MODEL)
        return self._model

    def embed(self, texts: list[str]) -> list[list[float]]:
        model = self._load_model()
        all_embeddings: list[list[float]] = []

        for i in range(0, len(texts), _BATCH_SIZE):
            batch = texts[i : i + _BATCH_SIZE]
            embeddings = model.encode(batch, normalize_embeddings=True, show_progress_bar=False)
            if isinstance(embeddings, np.ndarray):
                all_embeddings.extend(embeddings.tolist())
            else:
                all_embeddings.extend([e.tolist() for e in embeddings])

        return all_embeddings


embedder = Embedder()
