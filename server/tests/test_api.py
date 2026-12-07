from fastapi.testclient import TestClient

from pmd_server.app import create_app
from pmd_server.schema import SequenceFile
from tests.fake_engine import FakeEngine


def client(tmp_path=None):
    return TestClient(create_app(engine=FakeEngine(), static_dir=tmp_path))


def test_health():
    body = client().get("/api/health").json()
    assert body["status"] == "ok" and body["library"] == "fake"


def test_sequence_roundtrip():
    resp = client().post("/api/sequences", json={"items": ["C_maj", "G_dom7", "C_maj"], "periodFix": True})
    assert resp.status_code == 200
    seq = SequenceFile.model_validate(resp.json())
    assert [s.label for s in seq.steps] == ["C_maj", "G_dom7", "C_maj"]
    assert [(t.from_, t.to) for t in seq.transitions] == [(0, 1), (1, 2)]
    assert seq.options.period_fix is True
    assert resp.json()["transitions"][0]["from"] == 0  # wire format uses "from", not "from_"


def test_sequence_id_is_deterministic():
    c = client()
    a = c.post("/api/sequences", json={"items": ["C_maj", "A_min"]}).json()["id"]
    b = c.post("/api/sequences", json={"items": ["C", "Am"]}).json()["id"]
    assert a == b


def test_bad_chord_is_422():
    resp = client().post("/api/sequences", json={"items": ["C_maj", "X_wat"]})
    assert resp.status_code == 422 and "X_wat" in resp.json()["detail"]


def test_serves_viewer_when_built(tmp_path):
    (tmp_path / "index.html").write_text("<p>viewer</p>")
    assert "viewer" in client(tmp_path).get("/").text
