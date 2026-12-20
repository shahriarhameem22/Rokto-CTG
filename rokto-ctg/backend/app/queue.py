"""Background job queue.

Redis carries the jobs. The database stays the source of truth: the worker also
sweeps it regularly, so a job lost by a restart is picked up again.
"""
import json
import logging
import queue as _queue
import threading
import time

import redis

from .config import get_settings

log = logging.getLogger("rokto.queue")
KEY = "rokto:jobs"
_local: _queue.Queue = _queue.Queue()
_hits: dict[str, tuple[int, float]] = {}
_lock = threading.Lock()
_client = None


def client():
    global _client
    url = get_settings().redis_url
    if url and _client is None:
        _client = redis.Redis.from_url(url, socket_connect_timeout=3, socket_timeout=15, decode_responses=True)
    return _client


def enqueue(job: str, **data) -> None:
    message = json.dumps({"job": job, **data})
    r = client()
    if r:
        try:
            r.lpush(KEY, message)
            return
        except redis.RedisError:
            log.warning("Redis unavailable; the database sweep will pick this job up")
    if get_settings().run_worker_in_web:
        _local.put(message)


def next_job(timeout: int = 5) -> dict | None:
    r = client()
    if r:
        try:
            item = r.brpop(KEY, timeout=timeout)
            if item:
                return json.loads(item[1])
        except redis.RedisError:
            time.sleep(1)
        try:
            return json.loads(_local.get_nowait())
        except _queue.Empty:
            return None
    try:
        return json.loads(_local.get(timeout=timeout))
    except _queue.Empty:
        return None


def over_limit(key: str, limit: int, seconds: int) -> bool:
    """Count an event; True once there are more than `limit` in the time window."""
    r = client()
    if r:
        try:
            name = f"rokto:rate:{key}"
            count = r.incr(name)
            if count == 1:
                r.expire(name, seconds)
            return count > limit
        except redis.RedisError:
            pass
    with _lock:
        if len(_hits) > 10000:
            _hits.clear()
        count, until = _hits.get(key, (0, 0))
        if until < time.time():
            count, until = 0, time.time() + seconds
        _hits[key] = (count + 1, until)
        return count + 1 > limit
