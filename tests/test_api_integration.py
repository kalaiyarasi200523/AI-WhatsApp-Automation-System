import pytest
from httpx import ASGITransport, AsyncClient
from app.main import app


@pytest.mark.asyncio
async def test_core_rest_endpoints():
    async with app.router.lifespan_context(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            health = await client.get("/api/health")
            assert health.status_code == 200
            assert health.json()["mongodb_connected"] is True

            # Create customer
            cust_resp = await client.post(
                "/api/customers",
                json={
                    "name": "Integration Test Lead",
                    "phone": "+91 98111 22334",
                    "requirement": "WhatsApp CRM automation",
                    "budget_amount": 55000,
                    "interest_level": "high",
                    "preferred_callback_time": "Tomorrow 5 PM",
                    "preferred_language": "en",
                },
            )
            assert cust_resp.status_code == 200
            cid = cust_resp.json()["customer_id"]
            assert cust_resp.json()["qualification_status"] == "qualified"

            # WhatsApp enquiry simulation
            wa_resp = await client.post(
                "/api/whatsapp/enquiries",
                json={
                    "customer_name": "WA Tester",
                    "customer_phone": "+91 98222 33445",
                    "message": "Hi, we need ecommerce order alerts. Budget is 40000 rupees.",
                },
            )
            assert wa_resp.status_code == 200
            assert wa_resp.json()["mode"] in {"simulation", "live_cloud_api"}

            # Analytics overview
            analytics = await client.get("/api/analytics/overview")
            assert analytics.status_code == 200
            assert analytics.json()["kpis"]["total_customers"] >= 1

            # Cleanup test customer
            del_resp = await client.delete(f"/api/customers/{cid}")
            assert del_resp.status_code == 200
