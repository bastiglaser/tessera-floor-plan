"""Flips whenever a lamp or socket of the plan is switched. The plugin watches it: Tessera's app holds a sensor back for
up to five seconds after it was last sent, but not a tile that something else changed."""

from __future__ import annotations

from homeassistant.components.binary_sensor import BinarySensorEntity
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .const import DOMAIN, SWITCHED
from .home import FloorPlanEntry


async def async_setup_entry(
    hass: HomeAssistant, entry: FloorPlanEntry, async_add_entities: AddConfigEntryEntitiesCallback
) -> None:
    """Add the signal of a plan."""
    async_add_entities([SwitchedSensor(entry)])


class SwitchedSensor(BinarySensorEntity):
    """Its state means nothing; that it changed does."""

    _attr_has_entity_name = True
    _attr_translation_key = "switched"
    _attr_should_poll = False
    _attr_is_on = False

    def __init__(self, entry: FloorPlanEntry) -> None:
        """Name it after its plan."""
        self._entry_id = entry.entry_id
        self._attr_unique_id = f"{entry.entry_id}_switched"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.entry_id)}, name=entry.title, entry_type=DeviceEntryType.SERVICE
        )

    async def async_added_to_hass(self) -> None:
        """Wait for a switch."""
        self.async_on_remove(async_dispatcher_connect(self.hass, SWITCHED.format(self._entry_id), self._flip))

    @callback
    def _flip(self) -> None:
        self._attr_is_on = not self._attr_is_on
        self.async_write_ha_state()
