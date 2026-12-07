"""FastAPI application: JSON API under /api, and the built viewer at /.

Run via scripts/serve.sh (HTTPS on the LAN), or for local work:
    uvicorn pmd_server.app:create_app --factory
"""
from __future__ import annotations

import os
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles

from . import __version__
from .chords import ChordInputError
from .engine import PmdEngine
from .schema import SequenceRequest
from .sequences import build_sequence

DEFAULT_STATIC = Path(__file__).resolve().parents[2] / "apps" / "viewer" / "dist"


def _default_engine() -> PmdEngine:
    from .bridge import TivPmdEngine  # imported lazily so the app can start with a fake engine in tests

    return TivPmdEngine()


def create_app(engine: PmdEngine | None = None, static_dir: Path | None = None) -> FastAPI:
    engine = engine or _default_engine()
    app = FastAPI(title="PMD-XR server", version=__version__)

    @app.get("/api/health")
    def health() -> dict:
        return {
            "status": "ok",
            "server": __version__,
            "library": engine.library_name(),
            "libraryVersion": engine.library_version(),
        }

    @app.get("/api/vocabulary")
    def vocabulary() -> dict:
        return {"chordTypes": engine.chord_type_templates()}

    @app.post("/api/sequences")
    def sequences(req: SequenceRequest) -> dict:
        try:
            seq = build_sequence(req, engine)
        except ChordInputError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        return seq.model_dump(by_alias=True)

    static = static_dir or Path(os.environ.get("PMD_XR_STATIC", DEFAULT_STATIC))
    if static.is_dir() and (static / "index.html").exists():
        app.mount("/", StaticFiles(directory=static, html=True), name="viewer")

    return app
