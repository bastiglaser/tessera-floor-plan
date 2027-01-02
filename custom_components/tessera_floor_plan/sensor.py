"""The sensor the Tessera plugin "Floor plan" shows: its attribute `plan`, written by the same macro as by hand."""

from __future__ import annotations

from functools import cache
from pathlib import Path
from typing import Any

from homeassistant.components.sensor import SensorEntity
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.dispatcher import async_dispatcher_connect, async_dispatcher_send
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.helpers.event import (
    TrackTemplate,
    TrackTemplateResultInfo,
    async_call_later,
    async_track_template_result,
)
from homeassistant.helpers.template import Template

from .const import DOMAIN, LAMPS, SIGNAL, SWITCHED
from .home import FloorPlanEntry, Home

# Puts the entities' values in, then asks the macro. What a person typed reaches it as data, never as a template.
CALL = """
{%- set lamps = namespace(all=[]) -%}
{%- for r in rooms -%}{%- set lamps.all = lamps.all + (r.lights | default({})).values() | list -%}{%- endfor -%}
{%- macro shown(id) -%}
{%- if id == '""" + LAMPS + """' -%}{{ lamps.all | unique | select('is_state', 'on') | list | count }}
{%- elif states(id) in ['unknown', 'unavailable'] -%}-
{%- else -%}{{ states(id, rounded=True, with_unit=True) }}{%- endif -%}
{%- endmacro -%}
{%- set ns = namespace(values=[], foot=[]) -%}
{%- for v in values -%}{%- set ns.values = ns.values + [dict(v, value=shown(v.entity))] -%}{%- endfor -%}
{%- for v in foot -%}{%- set ns.foot = ns.foot + [dict(v, value=shown(v.entity))] -%}{%- endfor -%}
{{ plan(rooms=rooms, values=ns.values, foot=ns.foot, people=people) }}"""
# Lines that only carry a reading. Tessera's app sends a screen at most one change of a sensor in five seconds, so
# readings that change all the time would hold back a lamp: alone, they are written this often.
READINGS = ("V|", "B|", "T|")
PACE = 10.0
PICTURE_MAX = 48  # Tessera's app cuts a text attribute here
EMPTY: dict[str, Any] = {"rooms": [], "values": [], "foot": [], "people": []}


@cache
def _source() -> str:
    return (Path(__file__).parent / "tessera_floor_plan.jinja").read_text(encoding="utf-8") + CALL


def _urgent(plan: list[str]) -> list[str]:
    return [line for line in plan if not line.startswith(READINGS)]


def _switches(plan: list[str]) -> list[str]:
    return [line for line in plan if line.startswith(("L|", "P|"))]


def lines(hass: HomeAssistant, plan: dict[str, Any]) -> list[str]:
    """The plan as the screen reads it, now."""
    return Template(_source(), hass).async_render({**EMPTY, **plan})


async def async_setup_entry(
    hass: HomeAssistant, entry: FloorPlanEntry, async_add_entities: AddConfigEntryEntitiesCallback
) -> None:
    """Add the sensor of a plan."""
    await hass.async_add_executor_job(_source)
    async_add_entities([PlanSensor(entry)])


class PlanSensor(SensorEntity):
    """A plan for a Tessera screen."""

    _attr_has_entity_name = True
    _attr_name = None
    _attr_icon = "mdi:floor-plan"
    _attr_should_poll = False
    _unrecorded_attributes = frozenset({"plan"})  # changes with every value in it

    def __init__(self, entry: FloorPlanEntry) -> None:
        """Name it after its plan."""
        self._home: Home = entry.runtime_data
        self._attr_unique_id = entry.entry_id
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.entry_id)}, name=entry.title, entry_type=DeviceEntryType.SERVICE
        )
        self._attr_extra_state_attributes = {"plan": []}
        self._tracked: TrackTemplateResultInfo | None = None
        self._written = 0.0
        self._later: Any = None
        self._latest: list[str] = []

    async def async_added_to_hass(self) -> None:
        """Follow the plan and everything in it."""
        self.async_on_remove(
            async_dispatcher_connect(self.hass, SIGNAL.format(self._home.entry_id), self._follow)
        )
        self.async_on_remove(self._stop)
        self._follow()

    @callback
    def _stop(self) -> None:
        if self._tracked:
            self._tracked.async_remove()
            self._tracked = None
        if self._later:
            self._later()
            self._later = None

    @callback
    def _follow(self) -> None:
        self._stop()
        self._tracked = async_track_template_result(
            self.hass,
            [TrackTemplate(Template(_source(), self.hass), {**EMPTY, **self._home.plan})],
            self._changed,
        )
        self._tracked.async_refresh()

    @callback
    def _changed(self, event: Any, updates: list[Any]) -> None:
        result = updates[-1].result
        if not isinstance(result, list):  # an error, which Home Assistant has logged: keep the last plan
            return
        self._latest = result
        wait = self._written + PACE - self.hass.loop.time()
        # `event` is None when the plan itself was read anew (a save, a start).
        if (
            event is None
            or wait <= 0
            or self._picture() != self._attr_entity_picture
            or _urgent(result) != _urgent(self._attr_extra_state_attributes["plan"])
        ):
            self._write()
        elif not self._later:
            self._later = async_call_later(self.hass, wait, self._write)

    @callback
    def _write(self, _now: Any = None) -> None:
        if self._later:
            self._later()
            self._later = None
        self._written = self.hass.loop.time()
        switched = _switches(self._latest) != _switches(self._attr_extra_state_attributes["plan"])
        self._attr_native_value = "ok" if self._home.plan.get("rooms") else "empty"
        self._attr_extra_state_attributes = {"plan": self._latest}
        self._attr_entity_picture = self._picture()
        self.async_write_ha_state()
        if switched:
            async_dispatcher_send(self.hass, SWITCHED.format(self._home.entry_id))

    def _picture(self) -> str | None:
        """Where Tessera's app gets the picture, signed in as itself. Without the image's own key, which changes every five
        minutes and would make the screen fetch the same picture again each time; `v` changes with the picture. The app
        cuts the address after 48 letters, so it is kept short: a long entity id of the image is renamed."""
        registry = er.async_get(self.hass)
        image = registry.async_get_entity_id("image", DOMAIN, f"{self._home.entry_id}_picture")
        if not image or not self._home.stamp:
            return None
        version = f"?v={self._home.stamp % 65536:04x}"
        if len(f"/api/image_proxy/{image}{version}") > PICTURE_MAX:
            short = f"image.floor_plan_{self._home.entry_id[-6:].lower()}"
            registry.async_update_entity(image, new_entity_id=short)
            image = short
        return f"/api/image_proxy/{image}{version}"
