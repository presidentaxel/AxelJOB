"""AXE-1533 : la génération en streaming envoie un ping pendant un appel long (Cloudflare coupe à 100 s sans octet)."""

import asyncio
import json
import time

import pytest

from backend import main


async def _collect(fn, every_s):
    task = asyncio.ensure_future(asyncio.to_thread(fn))
    pings = [line async for line in main._ndjson_pings_until(task, every_s)]
    return pings, task


def test_slow_call_sends_pings_then_result():
    pings, task = asyncio.run(_collect(lambda: time.sleep(0.35) or "ok", 0.1))
    assert len(pings) >= 2
    assert all(json.loads(p) == {"type": "ping"} and p.endswith("\n") for p in pings)
    assert task.result() == "ok"


def test_fast_call_sends_no_ping():
    pings, task = asyncio.run(_collect(lambda: "ok", 0.5))
    assert pings == []
    assert task.result() == "ok"


def test_error_is_kept_for_the_caller():
    def boom():
        raise ValueError("gemini")

    pings, task = asyncio.run(_collect(boom, 0.5))
    assert pings == []
    with pytest.raises(ValueError):
        task.result()
