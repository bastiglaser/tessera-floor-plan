# Changelog

## 1.3.0

- New in the integration: a second picture of your own, the same view with every lamp off. Each room then comes from the picture that fits its lamps, with real light instead
  of a shade. The corners of a room can be moved for it, along slanted walls too. Set the tile's shade to 0. With one picture everything stays as it was.

## 1.2.2

- Fixed: with a plan for each of several floors, two floors could share their rooms after tiles were added or moved a few times: one floor then showed the other's
  rooms on its picture, and a tap opened the wrong room, until the screen restarted. Each tile keeps a plan of its own now.
- Fixed: a tile without data ("Too much in the plan") still opened the rooms it had shown before.

## 1.2.1

- Fixed: the language button of the set-up page left the last message and the names of the corners in the old language.
- Both READMEs link to each other and hold the same.

## 1.2.0

- Fixed: Tessera's app cuts the picture's address after 48 letters. By hand the picture then never loaded, and with a long name or after quick saves the screen showed an old one.
  The address is short now. By hand: take the new image and `picture` lines from the example.
- Faster: temperatures, power and other readings are sent every 10 seconds, and the new setting "Lamp signal" shows a switched lamp at once. Choose
  the entity "Switched" of your plan there; without it a lamp can wait up to 5 seconds.

## 1.1.1

- Fixed: a device with an entity id of more than 47 letters reached the screen cut off, and half an id can be another device's. It is shown now and not switched, and the
  set-up page says so. By hand: take the new `tessera_floor_plan.jinja`.
- Fixed: saving failed when a name had an emoji where the page cuts it.
- Fixed: saving while another plan was opening could put one plan's rooms into the other, and a picture of one's own that did not load was replaced by a drawn one.
- Fixed: two saves at once could fail or leave a plan with the other's picture.
- Fixed: an open room's card could still switch a device that had just left the plan.
- Fixed: a corner dragged over another side could fold a room over itself, and the screen got the wrong parts.
- Safer: the set-up page may load nothing but its own files and send nothing anywhere, which the browser now enforces. The integration refuses plans far larger than a screen holds.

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
