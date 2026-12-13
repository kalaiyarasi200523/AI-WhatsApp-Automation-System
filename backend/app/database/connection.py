from typing import Optional
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from app.config import settings


class DatabaseManager:
    client: Optional[AsyncIOMotorClient] = None
    db: Optional[AsyncIOMotorDatabase] = None
    connected: bool = False
    connection_error: Optional[str] = None

    async def connect(self) -> None:
        try:
            self.client = AsyncIOMotorClient(
                settings.mongodb_uri,
                serverSelectionTimeoutMS=4000,
                connectTimeoutMS=4000,
            )
            await self.client.admin.command("ping")
            self.db = self.client[settings.mongodb_db_name]
            self.connected = True
            self.connection_error = None
        except Exception as exc:
            self.connected = False
            self.connection_error = str(exc)
            raise

    async def disconnect(self) -> None:
        if self.client is not None:
            self.client.close()
        self.client = None
        self.db = None
        self.connected = False

    def get_db(self) -> AsyncIOMotorDatabase:
        if self.db is None:
            raise RuntimeError("MongoDB database is not initialized.")
        return self.db


db_manager = DatabaseManager()
