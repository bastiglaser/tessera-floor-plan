"""One floor plan as the set-up page saves it: what the page needs to open it again, what the macro takes, and its picture."""

from __future__ import annotations

import asyncio
from pathlib import Path
import time
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.storage import STORAGE_DIR, Store

from .const import DOMAIN, SIGNAL

type FloorPlanEntry = ConfigEntry[Home]


class Home:
    """What is kept of one plan, in Home Assistant's own storage, so its backups hold it too."""

    def __init__(self, hass: HomeAssistant, entry_id: str) -> None:
        """Name the files of this plan."""
        self.hass = hass
        self.entry_id = entry_id
        self.data: dict[str, Any] = {}
        self._saving = asyncio.Lock()
        self._store: Store[dict[str, Any]] = Store(hass, 1, f"{DOMAIN}.{entry_id}")
        self._file = Path(hass.config.path(STORAGE_DIR, f"{DOMAIN}.{entry_id}.picture"))

    @property
    def plan(self) -> dict[str, Any]:
        """What the macro takes; empty until somebody saved."""
        return self.data.get("plan", {})

    @property
    def stamp(self) -> int:
        """When the picture was saved, 0 while there is none."""
        return self.data.get("stamp", 0)

    async def load(self) -> None:
        """Read what was saved."""
        self.data = await self._store.async_load() or {}

    async def save(self, design: dict[str, Any], plan: dict[str, Any], picture: bytes | None) -> None:
        """Keep a plan and, when there is a new one, its picture; the entities follow."""
        async with self._saving:  # one after the other, so a plan keeps the picture it came with
            stamp = self.stamp
            if picture is not None:
                await self.hass.async_add_executor_job(self._write, picture)
                stamp = max(int(time.time()), stamp + 1)
            self.data = {"design": design, "plan": plan, "stamp": stamp}
            await self._store.async_save(self.data)
        async_dispatcher_send(self.hass, SIGNAL.format(self.entry_id))

    async def picture(self) -> bytes | None:
        """The picture, None while there is none."""
        return await self.hass.async_add_executor_job(self._read) if self.stamp else None

    async def remove(self) -> None:
        """Delete the files of this plan."""
        await self._store.async_remove()
        await self.hass.async_add_executor_job(lambda: self._file.unlink(missing_ok=True))

    def _write(self, picture: bytes) -> None:
        new = self._file.with_suffix(".new")
        new.write_bytes(picture)
        new.replace(self._file)

    def _read(self) -> bytes | None:
        return self._file.read_bytes() if self._file.exists() else None
