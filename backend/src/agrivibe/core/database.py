from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import NamedTuple
from urllib.parse import urlsplit

from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from langgraph.store.postgres import AsyncPostgresStore
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

CONNECT_TIMEOUT_SECONDS=20
SCHEMA=Path(__file__).with_name("schema.sql").read_text()

class Database(NamedTuple):
    pool:AsyncConnectionPool
    checkpointer:AsyncPostgresSaver
    store:AsyncPostgresStore

def where(url:str)->str:
    parts=urlsplit(url)
    return f"{parts.hostname}{parts.path}"

@asynccontextmanager
async def open_database(url:str)->AsyncIterator[Database]:
    pool=AsyncConnectionPool(url,max_size=10,min_size=1,open=False,kwargs={"autocommit":True,"prepare_threshold":0,"row_factory":dict_row},check=AsyncConnectionPool.check_connection)
    try:
        await pool.open(wait=True,timeout=CONNECT_TIMEOUT_SECONDS)
        checkpointer,store=AsyncPostgresSaver(pool),AsyncPostgresStore(pool)
        await checkpointer.setup()
        await store.setup()
        async with pool.connection() as conn:
            await conn.execute(SCHEMA,prepare=False)
    except Exception as error:
        await pool.close()
        raise RuntimeError(f"cant connect postgress server-check database at {where(url)} .env") from error
    try:
        yield Database(pool,checkpointer,store)
    finally:
        await pool.close()