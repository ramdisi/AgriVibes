from __future__ import annotations
from typing import Any
from uuid import UUID

from langgraph.checkpoint.base import BaseCheckpointSaver
from psycopg.types.json import Jsonb
from psycopg_pool import AsyncConnectionPool

from agrivibe.models.chat import Turn
from agrivibe.models.farmer import Farmer
from agrivibe.models.threads import Thread,ThreadSummary

TITLE_LENGTH=80

SUMMARY="""
    SELECT t.id::text AS thread_id, t.title, t.created_at, t.updated_at, count(u.id)::int AS turns
    FROM threads t LEFT JOIN turns u ON u.thread_id = t.id
"""

class ThreadNotFound(LookupError):
    """if not exist or not belongs to farmer ,api returns 404"""

def title_for(message:str)->str:
    message=" ".join(message.split())
    return message if len(message)<=TITLE_LENGTH else message[:TITLE_LENGTH-1].rstrip()

def thread_key(thread_id:str)->UUID:
    try:
        return UUID(thread_id)
    except ValueError as err:
        raise ThreadNotFound(thread_id) from err

class ThreadService:
    """listing,reading,deleting threads"""
    
    def __init__(self,pool:AsyncConnectionPool,checkpointer:BaseCheckpointSaver):
        self.pool=pool
        self.checkpointer=checkpointer

    async def add_farmer(self,farmer:Farmer)->None:
        await self._run(
            "INSERT INTO farmers (id, name) VALUES (%s, %s) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name",
            (farmer.id, farmer.name),
        )

    async def list(self, farmer_id: str) -> list[ThreadSummary]:
        rows = await self._all(
            SUMMARY + "WHERE t.farmer_id = %s GROUP BY t.id ORDER BY t.updated_at DESC", (farmer_id,)
        )
        return [ThreadSummary(**row) for row in rows]

    async def summary(self, farmer_id: str, thread_id: str) -> ThreadSummary:
        row = await self._one(
            SUMMARY + "WHERE t.id = %s AND t.farmer_id = %s GROUP BY t.id", (thread_key(thread_id), farmer_id)
        )
        if row is None:
            raise ThreadNotFound(thread_id)
        return ThreadSummary(**row)

    async def get(self, farmer_id: str, thread_id: str) -> Thread:
        summary = await self.summary(farmer_id, thread_id)
        rows = await self._all(
            """SELECT message, answer, tools_called, requirements, findings, started_at, seconds
               FROM turns WHERE thread_id = %s ORDER BY position""",
            (thread_key(thread_id),),
        )
        return Thread(**summary.model_dump(), history=[Turn(**row) for row in rows])

    async def record_turn(self, farmer_id: str, thread_id: str, turn: Turn) -> None:
        key, saved = thread_key(thread_id), turn.model_dump(mode="json")
        async with self.pool.connection() as conn, conn.transaction():
            cursor = await conn.execute(
                """INSERT INTO threads (id, farmer_id, title, created_at) VALUES (%s, %s, %s, %s)
                   ON CONFLICT (id) DO UPDATE SET updated_at = now() WHERE threads.farmer_id = EXCLUDED.farmer_id
                   RETURNING id""",
                (key, farmer_id, title_for(turn.message), turn.started_at),
            )
            if await cursor.fetchone() is None:
                raise ThreadNotFound(thread_id)
            await conn.execute(
                """INSERT INTO turns (thread_id, position, message, answer, tools_called, requirements, findings, started_at, seconds)
                   SELECT %(thread)s, coalesce(max(position) + 1, 0), %(message)s, %(answer)s, %(tools)s,
                          %(requirements)s, %(findings)s, %(started_at)s, %(seconds)s
                   FROM turns WHERE thread_id = %(thread)s""",
                {
                    "thread": key,
                    "message": turn.message,
                    "answer": turn.answer,
                    "tools": turn.tools_called,
                    "requirements": Jsonb(saved["requirements"]) if turn.requirements is not None else None,
                    "findings": Jsonb(saved["findings"]),
                    "started_at": turn.started_at,
                    "seconds": turn.seconds,
                },
            )

    async def delete(self, farmer_id: str, thread_id: str) -> None:
        row = await self._one(
            "DELETE FROM threads WHERE id = %s AND farmer_id = %s RETURNING id", (thread_key(thread_id), farmer_id)
        )
        if row is None:
            raise ThreadNotFound(thread_id)
        await self.checkpointer.adelete_thread(thread_id)

    async def _run(self, query: str, params: tuple) -> None:
        async with self.pool.connection() as conn:
            await conn.execute(query, params)

    async def _one(self, query: str, params: tuple) -> dict[str, Any] | None:
        async with self.pool.connection() as conn:
            return await (await conn.execute(query, params)).fetchone()

    async def _all(self, query: str, params: tuple) -> list[dict[str, Any]]:
        async with self.pool.connection() as conn:
            return await (await conn.execute(query, params)).fetchall()
