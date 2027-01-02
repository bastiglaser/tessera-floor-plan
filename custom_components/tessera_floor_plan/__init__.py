"""Tessera Floor Plan: the set-up page in Home Assistant's sidebar, and the sensor and picture the Tessera plugin shows."""

from __future__ import annotations

import hashlib
from pathlib import Path

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.typing import ConfigType

from . import api
from .const import DOMAIN
from .home import FloorPlanEntry, Home

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
PANEL = "tessera-floor-plan"


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Serve the page's files and its two questions. The address changes with them, so an update is never an old page."""
    page = Path(__file__).parent / "page"

    def stamp() -> str:
        return hashlib.sha256(b"".join(file.read_bytes() for file in sorted(page.iterdir()))).hexdigest()[:12]

    hass.data[DOMAIN] = f"/{DOMAIN}/{await hass.async_add_executor_job(stamp)}"
    await hass.http.async_register_static_paths(
        [StaticPathConfig(hass.data[DOMAIN], str(page), True)]
    )
    api.async_setup(hass)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: FloorPlanEntry) -> bool:
    """Bring up one plan: its picture first, since the sensor names it."""
    entry.runtime_data = Home(hass, entry.entry_id)
    await entry.runtime_data.load()
    await hass.config_entries.async_forward_entry_setups(entry, [Platform.IMAGE])
    await hass.config_entries.async_forward_entry_setups(entry, [Platform.SENSOR, Platform.BINARY_SENSOR])
    if PANEL not in hass.data.get(frontend.DATA_PANELS, {}):
        await panel_custom.async_register_panel(
            hass,
            frontend_url_path=PANEL,
            webcomponent_name="tessera-floor-plan-panel",
            sidebar_title="Grundriss" if hass.config.language.startswith("de") else "Floor plan",
            sidebar_icon="mdi:floor-plan",
            module_url=f"{hass.data[DOMAIN]}/panel.js",
            require_admin=True,
        )
    return True


async def async_unload_entry(hass: HomeAssistant, entry: FloorPlanEntry) -> bool:
    """Take one plan down, and the page with the last."""
    if not await hass.config_entries.async_unload_platforms(entry, [Platform.IMAGE, Platform.SENSOR, Platform.BINARY_SENSOR]):
        return False
    if all(other is entry for other in hass.config_entries.async_loaded_entries(DOMAIN)):
        frontend.async_remove_panel(hass, PANEL)
    return True


async def async_remove_entry(hass: HomeAssistant, entry: FloorPlanEntry) -> None:
    """Delete what was saved for a plan that is gone."""
    await Home(hass, entry.entry_id).remove()
