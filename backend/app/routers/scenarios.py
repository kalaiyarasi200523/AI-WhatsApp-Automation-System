from fastapi import APIRouter, HTTPException
from app.database.connection import db_manager
from app.services.scenario_runner import run_all_scenarios, run_single_scenario

router = APIRouter(prefix="/api/scenarios", tags=["Test Scenarios"])


@router.get("")
async def list_scenarios():
    db = db_manager.get_db()
    items = await db.test_scenarios.find({}, {"_id": 0}).sort("number", 1).to_list(length=50)
    return {"items": items, "total": len(items)}


@router.post("/{scenario_id}/run")
async def execute_scenario(scenario_id: str):
    db = db_manager.get_db()
    try:
        return await run_single_scenario(db, scenario_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/run-all")
async def execute_all_scenarios():
    db = db_manager.get_db()
    results = await run_all_scenarios(db)
    passed = sum(1 for r in results if r.get("last_status") == "passed")
    return {"total": len(results), "passed": passed, "failed": len(results) - passed, "items": results}
