"""Adding a floor plan: its name. Everything else is set on the page in the sidebar."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigFlow, ConfigFlowResult
from homeassistant.const import CONF_NAME
from homeassistant.helpers import config_validation as cv

from .const import DOMAIN


class FloorPlanFlow(ConfigFlow, domain=DOMAIN):
    """Asks for a name; a home of several floors has a plan for each."""

    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Make the plan."""
        if user_input is not None and (name := user_input[CONF_NAME].strip()):
            return self.async_create_entry(title=name, data={})
        name = "Grundriss" if self.hass.config.language.startswith("de") else "Floor plan"
        return self.async_show_form(
            step_id="user", data_schema=vol.Schema({vol.Required(CONF_NAME, default=name): cv.string})
        )
