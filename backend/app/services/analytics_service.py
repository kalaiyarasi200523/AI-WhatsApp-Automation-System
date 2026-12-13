from collections import Counter
from typing import Any, Dict, List
from motor.motor_asyncio import AsyncIOMotorDatabase


async def compute_dashboard_and_analytics(db: AsyncIOMotorDatabase) -> Dict[str, Any]:
    calls = await db.calls.find({}, {"_id": 0}).sort("started_at", -1).to_list(length=500)
    customers = await db.customers.find({}, {"_id": 0}).to_list(length=500)
    conversations = await db.conversations.find({}, {"_id": 0}).sort("updated_at", -1).to_list(length=500)
    enquiries = await db.whatsapp_enquiries.find({}, {"_id": 0}).to_list(length=500)

    total_calls = len(calls)
    successful_calls = sum(1 for c in calls if c.get("status") == "completed")
    failed_calls = sum(1 for c in calls if c.get("status") in {"failed", "no_response"})
    in_progress_calls = sum(1 for c in calls if c.get("status") == "in_progress")

    qualified_leads = sum(1 for cu in customers if cu.get("qualification_status") == "qualified")
    unqualified_leads = sum(1 for cu in customers if cu.get("qualification_status") == "unqualified")
    pending_followups = sum(
        1 for cu in customers if cu.get("qualification_status") in {"follow_up_needed", "pending"}
    )

    durations = [c.get("duration_seconds", 0) or 0 for c in calls if c.get("duration_seconds")]
    avg_duration_seconds = round(sum(durations) / len(durations), 1) if durations else 0.0

    # Failure reasons breakdown
    failure_counter = Counter(
        c.get("failure_reason") for c in calls if c.get("failure_reason")
    )
    failure_reasons = [
        {"reason": k.replace("_", " ").title(), "raw_key": k, "count": v}
        for k, v in failure_counter.items()
    ]

    # Language usage breakdown
    lang_counter: Counter = Counter()
    lang_labels = {"en": "English", "hi": "Hindi", "ta": "Tamil", "en-hi": "Hinglish"}
    for c in calls:
        for l in c.get("languages_used", [c.get("active_language", "en")]):
            lang_counter[l] += 1
    for conv in conversations:
        if conv.get("channel") == "whatsapp":
            lang_counter[conv.get("active_language", "en")] += 1
    language_usage = [
        {"language": lang_labels.get(k, k), "code": k, "count": v}
        for k, v in lang_counter.items()
    ]

    # Intent distribution
    intent_counter: Counter = Counter()
    for conv in conversations:
        for intent in conv.get("detected_intents", []):
            intent_counter[intent] += 1
    intent_distribution = [
        {"intent": k.replace("_", " ").title(), "count": v}
        for k, v in intent_counter.most_common(8)
    ]

    # Call trends grouped by date
    trend_map: Dict[str, Dict[str, Any]] = {}
    for c in reversed(calls):
        dt = c.get("started_at")
        day_key = dt.strftime("%b %d") if hasattr(dt, "strftime") else "Recent"
        if day_key not in trend_map:
            trend_map[day_key] = {"date": day_key, "total": 0, "successful": 0, "failed": 0, "qualified": 0}
        trend_map[day_key]["total"] += 1
        if c.get("status") == "completed":
            trend_map[day_key]["successful"] += 1
        elif c.get("status") in {"failed", "no_response"}:
            trend_map[day_key]["failed"] += 1
        if c.get("qualification_result") == "qualified":
            trend_map[day_key]["qualified"] += 1

    # Recent activity feed
    recent_activity: List[Dict[str, Any]] = []
    for c in calls[:6]:
        recent_activity.append({
            "id": c["call_id"],
            "type": "voice_call",
            "title": f"{c.get('direction', 'inbound').title()} call — {c.get('customer_name', 'Caller')}",
            "status": c.get("status"),
            "qualification": c.get("qualification_result"),
            "summary": c.get("summary"),
            "timestamp": c.get("started_at"),
            "is_demo_seed": c.get("is_demo_seed", False),
        })
    for w in enquiries[:4]:
        recent_activity.append({
            "id": w["enquiry_id"],
            "type": "whatsapp",
            "title": f"WhatsApp ({w.get('mode', 'simulation')}) — {w.get('customer_name')}",
            "status": w.get("message_status"),
            "qualification": w.get("qualification_status"),
            "summary": w.get("latest_message"),
            "timestamp": w.get("updated_at"),
            "is_demo_seed": w.get("is_demo_seed", False),
        })
    recent_activity.sort(key=lambda x: str(x.get("timestamp") or ""), reverse=True)

    live_calls_count = sum(1 for c in calls if not c.get("is_demo_seed", False))
    demo_calls_count = sum(1 for c in calls if c.get("is_demo_seed", False))

    return {
        "kpis": {
            "total_conversations": len(conversations),
            "total_calls": total_calls,
            "successful_calls": successful_calls,
            "failed_calls": failed_calls,
            "in_progress_calls": in_progress_calls,
            "qualified_leads": qualified_leads,
            "unqualified_leads": unqualified_leads,
            "pending_followups": pending_followups,
            "total_customers": len(customers),
            "total_whatsapp_enquiries": len(enquiries),
            "avg_duration_seconds": avg_duration_seconds,
            "qualification_rate": round((qualified_leads / len(customers)) * 100, 1) if customers else 0.0,
            "live_calls_count": live_calls_count,
            "demo_calls_count": demo_calls_count,
        },
        "charts": {
            "trends": list(trend_map.values()),
            "failure_reasons": failure_reasons,
            "language_usage": language_usage,
            "intent_distribution": intent_distribution,
            "qualification_breakdown": [
                {"status": "Qualified", "count": qualified_leads},
                {"status": "Follow-up Needed", "count": sum(1 for c in customers if c.get("qualification_status") == "follow_up_needed")},
                {"status": "Pending", "count": sum(1 for c in customers if c.get("qualification_status") == "pending")},
                {"status": "Unqualified", "count": unqualified_leads},
            ],
        },
        "recent_activity": recent_activity[:8],
    }
