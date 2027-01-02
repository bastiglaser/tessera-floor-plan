"""The picture of a plan. Tessera's app may read Home Assistant's pictures, but no files under /local/."""

from __future__ import annotations

from homeassistant.components.image import ImageEntity
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.util import dt as dt_util

from .const import DOMAIN, SIGNAL, SWITCHED
from .home import FloorPlanEntry, Home


async def async_setup_entry(
    hass: HomeAssistant, entry: FloorPlanEntry, async_add_entities: AddConfigEntryEntitiesCallback
) -> None:
    """Add the picture of a plan."""
    async_add_entities([PlanPicture(hass, entry)])


class PlanPicture(ImageEntity):
    """The picture as the set-up page saved it, or put together from two."""

    _attr_has_entity_name = True
    _attr_translation_key = "picture"

    def __init__(self, hass: HomeAssistant, entry: FloorPlanEntry) -> None:
        """Start with what was saved."""
        super().__init__(hass)
        self._home: Home = entry.runtime_data
        self._attr_unique_id = f"{entry.entry_id}_picture"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.entry_id)}, name=entry.title, entry_type=DeviceEntryType.SERVICE
        )
        self._date()

    def _date(self) -> None:
        self._attr_image_last_updated = dt_util.utc_from_timestamp(self._home.stamp) if self._home.stamp else None

    async def async_added_to_hass(self) -> None:
        """Follow the plan."""
        await super().async_added_to_hass()
        self.async_on_remove(
            async_dispatcher_connect(self.hass, SIGNAL.format(self._home.entry_id), self._saved)
        )
        self.async_on_remove(
            async_dispatcher_connect(self.hass, SWITCHED.format(self._home.entry_id), self._switched)
        )

    @callback
    def _saved(self) -> None:
        self._date()
        self.async_write_ha_state()

    @callback
    def _switched(self) -> None:
        if self._home.shapes is not None and self._home.stamp:  # of two pictures, this one follows the lamps
            self._attr_image_last_updated = dt_util.utcnow()
            self.async_write_ha_state()

    async def async_image(self) -> bytes | None:
        """The picture's bytes, a PNG or a JPEG."""
        picture = await self._home.picture()
        if picture:
            self._attr_content_type = "image/png" if picture.startswith(b"\x89PNG") else "image/jpeg"
        return picture
