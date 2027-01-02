"""What the set-up page asks: the plans there are, and to keep one."""

from __future__ import annotations

import base64
import binascii
from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import config_validation as cv, entity_registry as er
from homeassistant.helpers.json import json_bytes

from .blend import check
from .const import DOMAIN, LAMPS
from .sensor import lines

MAX_PICTURE = 2_500_000  # bytes; Home Assistant takes messages of 4 MB, and a picture grows by a third on the way


def _picture(value: Any) -> bytes:
    """A PNG or a JPEG in base64."""
    try:
        raw = base64.b64decode(cv.string(value), validate=True)
    except binascii.Error as error:
        raise vol.Invalid("not a picture") from error
    if not raw.startswith((b"\x89PNG\r\n\x1a\n", b"\xff\xd8\xff")):
        raise vol.Invalid("not a PNG or JPEG")
    if len(raw) > MAX_PICTURE:
        raise vol.Invalid("the picture is too large")
    return raw


PERCENT = vol.All(vol.Coerce(float), vol.Range(min=-50, max=150))
PLACE = vol.All([PERCENT], vol.Length(min=4, max=4))
CORNER = vol.All([PERCENT], vol.Length(min=2, max=2))
# For each room its outlines on the picture, which need not be right-angled.
SHAPES = vol.All([vol.All([vol.All([CORNER], vol.Length(min=3, max=60))], vol.Length(max=13))], vol.Length(max=12))
MANY = vol.Length(max=100)  # more than a screen holds, and few enough for Home Assistant to work out with every change
DEVICES = vol.All(vol.Schema({vol.All(cv.string, vol.Length(max=64)): cv.entity_id}), MANY)
TEXT = vol.All(cv.string, vol.Length(max=64))
TOP = {vol.Required("icon"): TEXT, vol.Required("tone"): vol.All(int, vol.Range(min=0, max=4))}
# What the macro takes (tessera_floor_plan.jinja), entities in place of values.
PLAN = vol.Schema(
    {
        vol.Required("rooms"): vol.All(
            [
                {
                    vol.Required("name"): TEXT,
                    vol.Required("at"): PLACE,
                    vol.Optional("more"): vol.All([PLACE], vol.Length(max=12)),
                    vol.Optional("plate"): vol.In(["name", "none"]),
                    vol.Optional("plate_at"): vol.All([PERCENT], vol.Length(min=2, max=2)),
                    vol.Optional("temperature"): cv.entity_id,
                    vol.Optional("climate"): cv.entity_id,
                    vol.Optional("air"): cv.entity_id,
                    vol.Optional("air_when"): TEXT,
                    vol.Optional("window"): vol.All([cv.entity_id], MANY),
                    vol.Optional("lights"): DEVICES,
                    vol.Optional("sockets"): DEVICES,
                }
            ],
            vol.Length(max=12),
        ),
        vol.Required("values"): vol.All(
            [{**TOP, vol.Required("label"): TEXT, vol.Required("entity"): cv.entity_id}], vol.Length(max=6)
        ),
        vol.Required("foot"): vol.All(
            [{**TOP, vol.Required("entity"): vol.Any(LAMPS, cv.entity_id)}], vol.Length(max=4)
        ),
        vol.Required("people"): vol.All(
            [{vol.Required("letter"): TEXT, vol.Required("entity"): cv.entity_id}], vol.Length(max=4)
        ),
    }
)


@callback
def async_setup(hass: HomeAssistant) -> None:
    """Take the page's questions."""
    websocket_api.async_register_command(hass, ws_plans)
    websocket_api.async_register_command(hass, ws_save)
    websocket_api.async_register_command(hass, ws_pictures)


def _entity(hass: HomeAssistant, platform: str, unique_id: str) -> str | None:
    return er.async_get(hass).async_get_entity_id(platform, DOMAIN, unique_id)


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/plans"})
@websocket_api.require_admin
@callback
def ws_plans(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Every plan as it was saved, with its entities."""
    connection.send_result(
        msg["id"],
        [
            {
                "entry_id": entry.entry_id,
                "title": entry.title,
                "design": entry.runtime_data.data.get("design"),
                "stamp": entry.runtime_data.stamp,
                "two": entry.runtime_data.shapes is not None,
                "image": _entity(hass, "image", f"{entry.entry_id}_picture"),
            }
            for entry in hass.config_entries.async_loaded_entries(DOMAIN)
        ],
    )


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/save",
        vol.Required("entry_id"): str,
        vol.Required("design"): dict,
        vol.Required("plan"): PLAN,
        vol.Optional("picture"): _picture,
        vol.Optional("dark"): _picture,
        vol.Optional("shapes"): SHAPES,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Keep a plan, and say which sensor shows it and how large it is for a screen."""
    entry = hass.config_entries.async_get_entry(msg["entry_id"])
    if entry is None or entry.domain != DOMAIN or entry.state is not ConfigEntryState.LOADED:
        connection.send_error(msg["id"], websocket_api.ERR_NOT_FOUND, "This plan is gone")
        return
    home, shapes = entry.runtime_data, msg.get("shapes")
    if shapes is not None:
        if len(shapes) != len(msg["plan"]["rooms"]) or ("dark" not in msg and home.shapes is None):
            connection.send_error(msg["id"], websocket_api.ERR_INVALID_FORMAT, "The picture with the lamps off is missing")
            return
        try:
            for name in ("picture", "dark"):
                if name in msg:
                    await hass.async_add_executor_job(check, msg[name])
        except Exception:  # noqa: BLE001 - whatever Pillow finds wrong with it
            connection.send_error(msg["id"], websocket_api.ERR_INVALID_FORMAT, "A picture cannot be read")
            return
    await home.save(msg["design"], msg["plan"], msg.get("picture"), msg.get("dark"), shapes)
    connection.send_result(
        msg["id"],
        {
            "sensor": _entity(hass, "sensor", entry.entry_id),
            "bytes": len(json_bytes(lines(hass, msg["plan"]))),
        },
    )


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/pictures", vol.Required("entry_id"): str})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_pictures(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """The pictures of a plan as they were saved, for the page to open again."""
    entry = hass.config_entries.async_get_entry(msg["entry_id"])
    if entry is None or entry.domain != DOMAIN or entry.state is not ConfigEntryState.LOADED:
        connection.send_error(msg["id"], websocket_api.ERR_NOT_FOUND, "This plan is gone")
        return
    lit, dark = await entry.runtime_data.pictures()
    connection.send_result(
        msg["id"],
        {name: raw and base64.b64encode(raw).decode() for name, raw in (("picture", lit), ("dark", dark))},
    )
