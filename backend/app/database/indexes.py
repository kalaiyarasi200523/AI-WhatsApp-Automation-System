from motor.motor_asyncio import AsyncIOMotorDatabase


async def ensure_indexes(db: AsyncIOMotorDatabase) -> None:
    """Create MongoDB indexes for fast lookups and data integrity."""
    await db.customers.create_index("customer_id", unique=True)
    await db.customers.create_index("phone")
    await db.customers.create_index("qualification_status")
    await db.customers.create_index("updated_at")

    await db.calls.create_index("call_id", unique=True)
    await db.calls.create_index("customer_id")
    await db.calls.create_index("status")
    await db.calls.create_index("started_at")

    await db.conversations.create_index("conversation_id", unique=True)
    await db.conversations.create_index("customer_id")
    await db.conversations.create_index("channel")
    await db.conversations.create_index("updated_at")

    await db.qualification_rules.create_index("rule_id", unique=True)
    await db.whatsapp_enquiries.create_index("enquiry_id", unique=True)
    await db.whatsapp_enquiries.create_index("customer_id")
    await db.test_scenarios.create_index("scenario_id", unique=True)
    await db.test_scenarios.create_index("number")
    await db.system_settings.create_index("settings_id", unique=True)
