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

from .blend import Shapes, blend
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
        self._dark = self._file.with_suffix(".dark")
        self._blended: tuple[tuple[int, ...], bytes] | None = None  # the last picture put together, and of what

    @property
    def plan(self) -> dict[str, Any]:
        """What the macro takes; empty until somebody saved."""
        return self.data.get("plan", {})

    @property
    def stamp(self) -> int:
        """When the picture was saved, 0 while there is none."""
        return self.data.get("stamp", 0)

    @property
    def shapes(self) -> Shapes | None:
        """The rooms' outlines on two pictures, one lit and one dark; None for a plan with one picture."""
        return self.data.get("shapes")

    def off(self) -> list[int]:
        """The rooms that have lamps, and none of them on: what the dark picture shows."""
        return [
            number
            for number, room in enumerate(self.plan.get("rooms", [])[: len(self.shapes or [])])
            if (lamps := room.get("lights")) and not any(self.hass.states.is_state(lamp, "on") for lamp in lamps.values())
        ]

    @property
    def version(self) -> int:
        """Another number for every other picture, from 0 to 65535."""
        if self.shapes is None:
            return self.stamp % 65536
        return (self.stamp * 40503 ^ sum(1 << room for room in self.off())) % 65536

    async def load(self) -> None:
        """Read what was saved."""
        self.data = await self._store.async_load() or {}

    async def save(
        self,
        design: dict[str, Any],
        plan: dict[str, Any],
        picture: bytes | None,
        dark: bytes | None = None,
        shapes: Shapes | None = None,
    ) -> None:
        """Keep a plan and, when there are new ones, its pictures; the entities follow. Without `shapes` it has one picture."""
        async with self._saving:  # one after the other, so a plan keeps the picture it came with
            stamp = self.stamp
            if picture is not None:
                await self.hass.async_add_executor_job(self._write, self._file, picture)
            if shapes is None:
                await self.hass.async_add_executor_job(lambda: self._dark.unlink(missing_ok=True))
            elif dark is not None:
                await self.hass.async_add_executor_job(self._write, self._dark, dark)
            if picture is not None or (stamp and (dark is not None or shapes != self.shapes)):
                stamp = max(int(time.time()), stamp + 1)
            self.data = {"design": design, "plan": plan, "stamp": stamp}
            if shapes is not None:
                self.data["shapes"] = shapes
            await self._store.async_save(self.data)
        async_dispatcher_send(self.hass, SIGNAL.format(self.entry_id))

    async def picture(self) -> bytes | None:
        """The picture as the lamps are now, None while there is none."""
        if not self.stamp:
            return None
        shapes, off = self.shapes, self.off()
        if shapes is None or not off:
            return await self.hass.async_add_executor_job(self._read, self._file)
        key = (self.stamp, *off)
        if self._blended and self._blended[0] == key:
            return self._blended[1]
        lit, dark = await self.pictures()
        if lit is None or dark is None:
            return lit
        picture = await self.hass.async_add_executor_job(blend, lit, dark, shapes, off)
        if key[0] == self.stamp:
            self._blended = (key, picture)
        return picture

    async def pictures(self) -> tuple[bytes | None, bytes | None]:
        """The pictures as they were saved: with the lamps on, and with the lamps off when there is one."""
        if not self.stamp:
            return None, None
        return (
            await self.hass.async_add_executor_job(self._read, self._file),
            await self.hass.async_add_executor_job(self._read, self._dark) if self.shapes is not None else None,
        )

    async def remove(self) -> None:
        """Delete the files of this plan."""
        await self._store.async_remove()
        await self.hass.async_add_executor_job(lambda: [file.unlink(missing_ok=True) for file in (self._file, self._dark)])

    @staticmethod
    def _write(file: Path, picture: bytes) -> None:
        new = file.with_suffix(".new")
        new.write_bytes(picture)
        new.replace(file)

    @staticmethod
    def _read(file: Path) -> bytes | None:
        return file.read_bytes() if file.exists() else None
