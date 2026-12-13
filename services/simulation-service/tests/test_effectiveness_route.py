import asyncio
import json
from unittest.mock import Mock

import httpx
import pytest

from simulation_service import main


async def post_replay(body):
    transport = httpx.ASGITransport(app=main.app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        return await client.post("/api/v1/effectiveness/replay", json=body)


@pytest.fixture
def replay_audit(tmp_path, monkeypatch):
    fixture = tmp_path / "configured.json"
    breaches = [
        {"id": "alpha", "expectedControl": "control-a"},
        {"id": "beta", "expectedControl": "control-b"},
    ]
    fixture.write_text(json.dumps({"breaches": breaches}), encoding="utf-8")
    monkeypatch.setenv("EFFECTIVENESS_BREACHES_PATH", str(fixture))
    audit = Mock(return_value="synthetic-evidence")
    monkeypatch.setattr(main, "publish_audit", audit)
    return audit


@pytest.mark.parametrize(
    "selector",
    [{}, {"breachesPath": None}, {"breachesPath": "/fixtures/phase7/breaches.json"}],
)
def test_replay_uses_server_fixture(selector, replay_audit):
    body = {**selector, "detections": ["control-a"], "correlationId": "test-run"}
    response = asyncio.run(post_replay(body))
    assert response.status_code == 200
    result = response.json()
    assert result["metrics"] == {
        "totalBreaches": 2,
        "detected": 1,
        "missed": 1,
        "coverage": 0.5,
        "missRate": 0.5,
        "missIds": ["beta"],
        "detections": ["control-a"],
    }
    assert result["evidenceRef"] == "synthetic-evidence"
    assert result["correlationId"] == "test-run"
    replay_audit.assert_called_once()
    assert replay_audit.call_args.kwargs["correlation_id"] == "test-run"
    assert replay_audit.call_args.kwargs["payload"] == {"metrics": result["metrics"]}


@pytest.mark.parametrize("selector", ["", "other.json", "/fixtures/phase7/other.json"])
def test_replay_rejects_unknown_selectors_before_loading(selector, replay_audit, monkeypatch):
    loader = Mock(side_effect=AssertionError("unexpected fixture read"))
    monkeypatch.setattr(main, "load_breaches", loader)
    response = asyncio.run(post_replay({"breachesPath": selector}))
    assert response.status_code == 422
    loader.assert_not_called()
    replay_audit.assert_not_called()


def test_missing_configured_fixture_does_not_fall_back(replay_audit, tmp_path, monkeypatch):
    missing = tmp_path / "missing-configured.json"
    monkeypatch.setenv("EFFECTIVENESS_BREACHES_PATH", str(missing))
    response = asyncio.run(post_replay({}))
    assert response.status_code == 503
    assert missing.name not in response.text
    assert str(tmp_path) not in response.text
    replay_audit.assert_not_called()


def test_local_replay_falls_back_to_repository_fixture(replay_audit, tmp_path, monkeypatch):
    monkeypatch.delenv("EFFECTIVENESS_BREACHES_PATH")
    monkeypatch.setattr(main, "DEFAULT_BREACHES_PATH", tmp_path / "unmounted.json")
    response = asyncio.run(post_replay({}))
    assert response.status_code == 200
    result = response.json()
    assert result["metrics"]["detected"] == 4
    assert result["metrics"]["missIds"] == ["br-miss-001"]
    assert result["correlationId"] == result["runId"]
    replay_audit.assert_called_once()
    assert replay_audit.call_args.kwargs["correlation_id"] == result["runId"]
