import asyncio
import logging

from app.config import settings
from app.database.db import SessionLocal
from app.services.sessions import SessionService


logger = logging.getLogger(__name__)


def _run_cleanup_once() -> int:
    db = SessionLocal()
    try:
        service = SessionService(db)
        return service.cleanup_expired_sessions()
    finally:
        db.close()


async def run_session_cleanup_loop() -> None:
    while True:
        try:
            deleted_count = await asyncio.to_thread(_run_cleanup_once)
            if deleted_count:
                logger.info("Deleted %s expired sessions", deleted_count)
        except Exception:
            logger.exception("Error during expired session cleanup")

        await asyncio.sleep(settings.session_cleanup_interval_seconds)
