import sqlite3

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse

from app.db import check_database, get_connection

router = APIRouter(prefix="/api")


@router.get("/health")
def health(conn: sqlite3.Connection = Depends(get_connection)):
    """Reports whether the app is up and its database is usable."""
    try:
        check_database(conn)
    except sqlite3.Error:
        return JSONResponse({"status": "error", "database": "unavailable"}, status_code=503)
    return {"status": "ok", "database": "ok"}
