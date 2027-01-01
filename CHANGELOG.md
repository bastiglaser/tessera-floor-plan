# Changelog

## 1.1.0

- New: an integration for Home Assistant (`custom_components/`, through the Marketplace or HACS) with a set-up page in the sidebar. Rooms, picture, values, foot and people
  are set there and saved in Home Assistant; no file to edit and no YAML. An existing sensor of your own keeps working.
- The set-up page knows rooms of any right-angled shape (L, T, U or your own, with corners to drag), the label's place, several windows, the foot and the people.
- The plan takes the whole page: the picture runs to every edge of the screen, without a frame.
- New in the macro: `foot` (up to four values under the plan) and `people` (who is at home). A tap on the foot's lamp opens every lamp.
- New for a room: `more` (a room that is no rectangle), `plate_at` (where its plate stands) and `plate` (with its name, or none).
- New setting: a timer of Home Assistant that starts when someone touches the screen. It also works right after a restart, before the plan was shown.
- The example and the set-up page hand the picture over as an image entity: Tessera gets "404" for `/local/` addresses.

## 1.0.0

- Your home as a picture, with the temperature, heating, airing and open windows of each room.
- Rooms whose lamps are off get darker.
- A set-up page takes your rooms from Home Assistant and draws the 3D picture.
- A tap on a room opens its thermostat, lamps and sockets.
