import pytest
from httpx import ASGITransport, AsyncClient
from app.main import app


@pytest.mark.asyncio
async def test_all_16_scenarios_execute_and_pass():
    async with app.router.lifespan_context(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.post("/api/scenarios/run-all")
            assert resp.status_code == 200
            data = resp.json()
            assert data["total"] >= 15
            failed = [item for item in data["items"] if item["last_status"] != "passed"]
            assert not failed, f"Failed scenarios: {[(f['scenario_id'], f.get('failure_reason')) for f in failed]}"
