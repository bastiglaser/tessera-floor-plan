# Floor plan

**English** | [Deutsch](README.de.md)

Your home as a picture on a [Tessera](https://github.com/MaxGramser/homeassistant_espscreen) screen, in 3D or flat. Each room shows
its temperature and, as icons, whether it heats, whether airing helps and whether a window is open. A room whose lamps are all off gets
darker. A tap on a room opens its thermostat, its lamps and its sockets.

![The plan, a room and the grid on a 4-inch screen](docs/guition.png)

| On the plan | Means |
|---|---|
| Flame, orange / grey | The room heats / the heating rests |
| Wind, blue / grey | Airing helps / it does not |
| Window, orange | A window is open |
| A darker room | All its lamps are off |

The picture is a picture: it does not turn or zoom.

## Set up

[![Video: setting up and using the floor plan](docs/floor-plan-video.jpg)](https://bastiglaser.github.io/tessera-floor-plan/floor-plan-video.mp4)

[Watch the video](<https://bastiglaser.github.io/tessera-floor-plan/floor-plan-video.mp4>) (3:04 minutes, in English): the set-up page and the screen in use. The screen in it is a simulation, the home an example.

Everything is set with the mouse or a finger: no file to edit, no YAML. Two parts belong together: the integration in Home Assistant holds your
rooms and the picture, the plugin in Tessera shows them.

1. **The integration.** [Open this repository in Home Assistant's Marketplace](https://my.home-assistant.io/redirect/hacs_repository/?owner=bastiglaser&repository=tessera-floor-plan&category=integration), choose
   **Download** and restart Home Assistant when it asks. (By hand: Settings > **Marketplace** > **Add from link**, `bastiglaser/tessera-floor-plan`.)
   Before Home Assistant 2026.11 the same link opens [HACS](https://hacs.xyz), which the Marketplace has replaced since.
2. **Add it.** [Add Tessera Floor Plan](https://my.home-assistant.io/redirect/config_flow_start/?domain=tessera_floor_plan), or Settings > Devices & services > Add integration. Give the plan a name.
3. **Your rooms.** Open **Floor plan** in the sidebar (administrators see it). Your areas are there with their lamps, thermostats, sensors and sockets.
   Drag them where they belong, tap one to choose what it shows and its shape (L, T, U or your own), and press **Save**. The page draws the 3D picture, or takes one of your own.
4. **The tile.** In Tessera open **Plugins** and add Floor plan to your screen; the screen builds once. Then place **Floor plan** on a page of its
   own in **Layout**, set its size to the whole page and choose the sensor the set-up page names, such as `sensor.floor_plan`.

Change something later on the same page and save: the screen follows, without a build. For another floor add the integration once more. The plans and
pictures are part of Home Assistant's backups. Needs Home Assistant 2026.2 or later.

**Language:** the set-up page follows the language of Home Assistant, and the button at its top right switches between English and German. The texts on the
screen follow the language Tessera builds it in.

**Lamp signal:** in the tile's settings choose the entity "Switched" of your plan (by hand: `binary_sensor.tessera_floor_plan_switched`). Tessera sends a sensor at most every 5 seconds; with the signal a switched lamp shows at once.

## Set up by hand

Only for those who would rather write YAML, or cannot use the Marketplace. The [set-up page on the web](https://bastiglaser.github.io/tessera-floor-plan/) writes the
file and draws the picture for you in the browser; the steps below do it all by hand.

You need four things: the plugin, a picture, one file and one sensor. To see it work first, take the example picture
[`examples/floorplan.png`](examples/floorplan.png) and come back for your own later.

**1. The plugin.** In Tessera open **Plugins** and add Floor plan to your screen. The screen builds once.

**2. The picture.** Save a PNG or JPEG of your home as `/config/www/floorplan.png` (make the folder `www` if it is not there, and restart
Home Assistant once after that). About 1000 x 700 is plenty. Make it with all lamps on: the plugin darkens the rooms itself. Some ways to one:

- [Sweet Home 3D](https://www.sweethome3d.com) (free): draw your rooms, look at them from above in the 3D view and choose **3D view > Create photo**.
- A screenshot of a 3D dashboard or a floor plan you already have.
- A photo of a drawing on paper.

**3. The macro.** Copy [`examples/tessera_floor_plan.jinja`](examples/tessera_floor_plan.jinja) to `/config/custom_templates/`. Then run the action
`homeassistant.reload_custom_templates`, or restart Home Assistant.

**4. The sensor.** Tessera cannot read `/local/` directly, so the example also makes an image entity of your file, and the sensor names that.
Copy [`examples/floor_plan.yaml`](examples/floor_plan.yaml) into your `configuration.yaml`, put your own rooms in it (below), check
the configuration and restart. Home Assistant then has `sensor.tessera_floor_plan`.

**5. The tile.** In Tessera's **Layout**, place **Floor plan** from the library's Plugins group on a page of its own, choose the sensor and set its
size to the whole page.

**6. Where your rooms are.** Turn on **Show the grid** in the tile's settings. Lines stand every 10 percent of the picture. Read off each room's
left edge, top edge, width and height, write them as `at` in the sensor, and turn the grid off again.

## The rooms

Each room is one block in `rooms`. Only `name` and `at` are needed; leave out what a room does not have.

| Key | What | Example |
|---|---|---|
| `name` | The title of the room's card | `'Kitchen'` |
| `at` | Left, top, width, height, in percent of the picture | `[12, 19, 25, 28]` |
| `temperature` | A temperature sensor. Without it the thermostat's own is used | `'sensor.kitchen_temperature'` |
| `climate` | The thermostat: the flame, and its - and + on the card | `'climate.kitchen'` |
| `heater` | A switch or sensor that is `on` while a heater without a thermostat runs: the flame alone | `'switch.porch_heater'` |
| `window` | A window sensor, or a list of them | `['binary_sensor.window_left', 'binary_sensor.window_right']` |
| `air` | Something that says airing helps: `on`, or a text with `air_when` in it | `'binary_sensor.kitchen_air_it'` |
| `air_when` | The word in a text sensor that means yes | `'Open the window'` |
| `lights` | Name and entity of each lamp: `light`, `switch`, `input_boolean` or `fan` | `{'Ceiling': 'light.kitchen'}` |
| `more` | Further parts of a room that is no rectangle, each as `at`, without overlap | `[[40, 30, 10, 25]]` |
| `plate_at` | The middle of the room's plate, when it should not stand in the middle of the room | `[35, 58]` |
| `plate` | `'name'`: the name stands beside the temperature. `'none'`: no plate | `'name'` |
| `sockets` | The same for what is no lamp. They do not count for the dark of a room | `{'Coffee machine': 'switch.coffee'}` |

Everything under `lights` and `sockets` can be switched with one tap and no question. Leave out what must stay on, such as a freezer or a router.

## The values over the plan

Up to six, each a block in `values`.

| Key | What |
|---|---|
| `label`, `value` | The small and the large text, up to 16 letters each. Any template works for `value` |
| `icon` | `home`, `power`, `energy`, `grid`, `temperature`, `waste`, `plant`, `solar`, `battery`, `lamp`, `air`, `window`, `heating` or `plug` |
| `tone` | The icon's colour: `0` quiet, `1` the screen's accent, `2` busy, `3` alert, `4` good |

## The foot and the people

`plan(rooms=[...], values=[...], foot=[...], people=[...])` takes two more lists.

| List | Each block | What |
|---|---|---|
| `foot` | `icon`, `tone`, `value` | Up to four short values under the plan. A tap on one with the icon `lamp` opens every lamp of the plan |
| `people` | `letter`, `entity` | Up to four round badges beside the values, green while the person is `home`: `{'letter': 'A', 'entity': 'person.anna'}` |

## The tile's settings

| Setting | What |
|---|---|
| Shape of the picture | Its height as a part of its width: 70 for 1000 x 700. Wrong, and an edge of the picture is cut off and the rooms sit beside their place |
| Shade over dark rooms | How dark a room gets while its lamps are off; 0 for no shade |
| Show temperature and icons | Off shows the picture alone; a tap still opens a room |
| Show the grid | The lines for step 6 |
| Start a timer on touch | A timer helper of Home Assistant that starts again with each touch of the screen (every 3 seconds at most), on any page. For an automation that turns the pages by itself: let it run only while the timer is idle |
| Takeover (Tessera's own, under Whole page) | On: the picture runs to every edge of the screen. Off: the plan stands in a card |

## Good to know

- **Limits.** 12 rooms, 32 lamps and sockets, 24 keys on one room's card, 6 values. Tessera gives a tile about 2.6 KB, so long entity ids and
  many devices fill it sooner; what does not fit is missing at the end of the list. An entity id may be up to 47 letters;
  a lamp, socket or thermostat with a longer one is shown but cannot be switched.
- **A picture of your own with real light.** With the integration: load a picture with every lamp on and, with "Picture with the lamps off", the same
  view with every lamp off. Each room then comes from the picture that fits, lit from its first lamp on. Move the corners of the rooms onto the walls and
  set the shade to 0. Light that falls through an open door ends at the room's edge, so closed doors in the picture work best.
- **The light of each lamp.** The plugin shows whatever picture the sensor names, so Home Assistant may draw it: a template
  sensor with a trigger on the lamps can run a `shell_command` that writes the picture, and put the state of the lamps into the address
  in the image's `url` (`?v=...`). The screen then asks for it anew. Set the shade to 0.
- **Another picture at night.** the image's `url` may be a template:
  `url: "{{ 'http://127.0.0.1:8123/local/floorplan_night.png' if is_state('sun.sun', 'below_horizon') else 'http://127.0.0.1:8123/local/floorplan.png' }}"`.
- **A changed picture under the same name** can take a while to show. Add `?v=2` to the image's `url`, or give the file a new name.
- **More floors.** Make a second sensor with its own picture and a second tile, up to four on a screen.
- **The database.** The plan changes with every value in it. The example keeps it out of the recorder; if you have a `recorder:` already, add the
  sensor to its `exclude`.

## When it does not work

| You see | Do |
|---|---|
| "Choose the floor plan's sensor" | Choose the sensor in the tile's settings |
| "The sensor has no rooms yet" | Look at `sensor.tessera_floor_plan` in Developer tools > States. Its `plan` must be a list. An error about `tessera_floor_plan.jinja`: step 3 |
| A grey block instead of the picture | Open `http://<your Home Assistant>:8123/local/floorplan.png` in a browser. Nothing there: step 2. Else the sensor's `picture` must start with `/api/image_proxy/`, not `/local/`, and be at most 48 letters long; with HTTPS see the comment in the example |
| A room opens beside its place | Set the shape of the picture first, then read the rooms off the grid again |
| A lamp does not switch | The name of its entity in the sensor is wrong, or it is unavailable: its key is grey |

## Screens

For every screen with PSRAM; the CYD has too little memory. Runs on a Guition 4-inch, and was tried on Tessera's own bench, which runs the real firmware on a computer: the
Guition 4-inch (480 x 480) and the Waveshare 7-inch (800 x 480).

## Privacy

**What the set-up reads, and where it goes:** your areas with the names and entity ids of their lamps, sockets, thermostats, temperature, window and door
sensors, and your power, energy, temperature and battery sensors (the integration's page also offers your other entities to choose from). On the web page you
copy that answer over yourself and it stays in your browser; the integration saves the plan and its picture in Home Assistant. The page sends none of it
anywhere. (GitHub, which hosts the web page, sees that you opened it.)

Everything stays between Home Assistant and your screen. The plugin uses no service on the internet. The integration keeps the picture where only
Home Assistant serves it. Set up by hand: files in `/config/www/` can be opened without
signing in by anyone who can reach your Home Assistant and knows their name, so put nothing in the picture you would not show a guest.

## Made by

[bastiglaser](https://github.com/bastiglaser), with the help of AI. MIT licence. The set-up page draws with [three.js](https://threejs.org) (MIT, `docs/three.LICENSE.txt`).
