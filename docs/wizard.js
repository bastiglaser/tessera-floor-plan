// The set-up page of the floor plan: rooms from Home Assistant, a picture drawn from them, and the sensor ready to use.
// It runs in two places. In Home Assistant (custom_components/tessera_floor_plan, panel.js) it asks for the rooms itself and
// saves there. On the web it only works in this browser, sends nothing anywhere, and ends in two files to download.
'use strict';
const HOME = (window.frameElement && window.frameElement.home) || null;   // what panel.js offers; null on the web
// The same macro as examples/tessera_floor_plan.jinja (test/macro.py holds them together).
const MACRO = "{%- macro _clean(text, length) -%}\n{{ (text | string | replace('|', '/') | replace('\\n', ' '))[:length] }}\n{%- endmacro -%}\n\n{%- macro _target(id) -%}{{ '@' ~ id if id | length < 48 else '' }}{%- endmacro -%}\n\n{%- macro plan(rooms, values=[], foot=[], people=[]) -%}\n{%- set ns = namespace(out=[]) -%}\n{%- for v in values[:6] -%}\n  {%- set ns.out = ns.out + ['V|' ~ _clean(v.icon | default('home'), 15) ~ '|' ~ v.tone | default(0) ~ '|' ~ _clean(v.label, 16) ~ '|' ~ _clean(v.value, 16)] -%}\n{%- endfor -%}\n{%- for v in foot[:4] -%}\n  {%- set ns.out = ns.out + ['B|' ~ _clean(v.icon | default('home'), 15) ~ '|' ~ v.tone | default(0) ~ '|' ~ _clean(v.value, 16)] -%}\n{%- endfor -%}\n{%- for p in people[:4] -%}\n  {%- set ns.out = ns.out + ['Z|' ~ (1 if is_state(p.entity, 'home') else 0) ~ '|' ~ _clean(p.letter, 1)] -%}\n{%- endfor -%}\n{%- for r in rooms[:12] -%}\n  {%- set at = r.at -%}\n  {%- set ns.out = ns.out + ['R|' ~ at[0] ~ '|' ~ at[1] ~ '|' ~ at[2] ~ '|' ~ at[3] ~ '|' ~ _clean(r.name, 24)] -%}\n  {%- for more in r.more | default([]) -%}\n    {%- set ns.out = ns.out + ['+|' ~ more[0] ~ '|' ~ more[1] ~ '|' ~ more[2] ~ '|' ~ more[3]] -%}\n  {%- endfor -%}\n  {%- if r.plate_at is defined -%}\n    {%- set ns.out = ns.out + ['M|' ~ r.plate_at[0] ~ '|' ~ r.plate_at[1]] -%}\n  {%- endif -%}\n  {%- if r.plate is defined -%}\n    {%- set ns.out = ns.out + ['N|' ~ (1 if r.plate == 'name' else 0)] -%}\n  {%- endif -%}\n  {%- set degrees = states(r.temperature) if r.temperature is defined else\n                    (state_attr(r.climate, 'current_temperature') if r.climate is defined else none) -%}\n  {%- if degrees | float(none) is not none -%}\n    {%- set ns.out = ns.out + ['T|' ~ degrees | float | round(1)] -%}\n  {%- endif -%}\n  {%- if r.window is defined -%}\n    {%- set windows = [r.window] if r.window is string else r.window -%}\n    {%- set ns.out = ns.out + ['W|' ~ (1 if windows | select('is_state', ['on', 'open']) | list else 0)] -%}\n  {%- endif -%}\n  {%- if r.air is defined -%}\n    {%- set air = states(r.air) -%}\n    {%- set ns.out = ns.out + ['A|' ~ (1 if air == 'on' or (r.air_when is defined and r.air_when in air) else 0)] -%}\n  {%- endif -%}\n  {%- if r.climate is defined -%}\n    {%- set c = r.climate -%}\n    {%- set ns.out = ns.out + ['H|' ~ states(c) ~ '|' ~ state_attr(c, 'temperature') ~ '|' ~ state_attr(c, 'hvac_action') ~ '|'\n                               ~ state_attr(c, 'min_temp') ~ '|' ~ state_attr(c, 'max_temp') ~ '|' ~ state_attr(c, 'target_temp_step'), _target(c)] -%}\n  {%- elif r.heater is defined -%}\n    {%- set ns.out = ns.out + ['F|' ~ (1 if is_state(r.heater, 'on') else 0)] -%}\n  {%- endif -%}\n  {%- for kind, list in [('L', r.lights | default({})), ('P', r.sockets | default({}))] -%}\n    {%- for name, id in list.items() -%}\n      {%- set ns.out = ns.out + [kind ~ '|' ~ _clean(states(id), 12) ~ '|' ~ _clean(name, 24), _target(id)] -%}\n    {%- endfor -%}\n  {%- endfor -%}\n{%- endfor -%}\n{{ ns.out }}\n{%- endmacro -%}";
// What Home Assistant answers with its areas and what is in them. A switch counts when it is the device itself.
const ASK = `{%- set ns = namespace(a=[], v=[]) -%}
{%- for a in areas() -%}
{%- set e = area_entities(a) | reject('is_hidden_entity') | list -%}
{%- set n = namespace(l={}, p={}, c=[], t=[], w={}, d={}) -%}
{%- for s in expand(e) if s.entity_id in e and s.state != 'unavailable' -%}
{%- set k = s.attributes.device_class | default('') -%}
{%- if s.domain == 'light' -%}{%- set n.l = dict(n.l, **{s.entity_id: s.name}) -%}
{%- elif s.domain == 'switch' and s.name in [device_attr(s.entity_id, 'name_by_user'), device_attr(s.entity_id, 'name')] -%}{%- set n.p = dict(n.p, **{s.entity_id: s.name}) -%}
{%- elif s.domain == 'climate' -%}{%- set n.c = n.c + [s.entity_id] -%}
{%- elif s.domain == 'sensor' and k == 'temperature' -%}{%- set n.t = n.t + [s.entity_id] -%}
{%- elif s.domain == 'binary_sensor' and k == 'window' -%}{%- set n.w = dict(n.w, **{s.entity_id: s.name}) -%}
{%- elif s.domain == 'binary_sensor' and k in ['door', 'opening', 'garage_door'] -%}{%- set n.d = dict(n.d, **{s.entity_id: s.name}) -%}
{%- endif -%}
{%- endfor -%}
{%- set ns.a = ns.a + [{'name': area_name(a), 'lights': n.l, 'sockets': n.p, 'climate': n.c, 'temperature': n.t, 'window': n.w, 'door': n.d}] -%}
{%- endfor -%}
{%- for s in states.sensor if s.attributes.device_class | default('') in ['power', 'energy', 'temperature', 'battery'] and s.state not in ['unavailable', 'unknown'] and not is_hidden_entity(s.entity_id) -%}
{%- set ns.v = ns.v + [[s.entity_id, s.name]] -%}
{%- endfor -%}
{{ {'floor_plan': 1, 'areas': ns.a, 'values': ns.v[:400]} | to_json }}`;

const WORDS = {
  en: {
    title: 'Set up your floor plan', intro: 'For the Tessera plugin Floor plan. Take your rooms from Home Assistant, put them in place, download. The page draws the 3D picture for you. Easier, without files: the integration for Home Assistant, see the README on GitHub.',
    s1: '1. Get your rooms', s1p: 'Copy the question, open the template editor in Home Assistant, paste it there and copy the answer on the right back into the field. You can also skip this and add rooms by hand.',
    copy: 'Copy the question', copied: 'Copied', open: 'Open the template editor', paste: 'The answer from Home Assistant', bad: 'That is not the whole answer. Copy everything from the first { to the last }.', got: n => `${n} rooms taken over. Put them in place below.`, none: 'Home Assistant has no areas with lamps, thermostats or sensors. Add rooms by hand below.',
    s2: '2. Put the rooms in place', s2p: 'Drag a room to move it and drag its corner to change its size. Tap it to choose what it has. Lay the rooms against each other: the page draws walls and doors.',
    add: 'Add a room', own: 'Use my own picture', noPhoto: 'Draw the picture for me', room: 'Room', pick: 'Tap a room to change it.', name: 'Name', type: 'Furniture', lights: 'Lamps', climate: 'Thermostat', temperature: 'Temperature', window: 'Window', air: 'Says when to air (optional entity)', airWhen: 'Word in it that means yes (empty: on)', sockets: 'Sockets', careful: 'should this stay on?', nothing: 'none', more: 'Another entity', addOne: 'Add', remove: 'Remove this room', typed: 'Type an entity, such as light.kitchen', full: 'The plan holds 12 rooms.',
    types: { kitchen: 'Kitchen', bath: 'Bathroom', living: 'Living room', bed: 'Bedroom', child: "Child's room", office: 'Study', hall: 'Hall', empty: 'Empty' },
    s3: '3. Download', s3p: 'Choose up to six values to show above the plan, if you like.', value: 'Value', label: 'Label', icon: 'Icon', make: 'Make the picture and the sensor', noRooms: 'Add a room first.', dlPng: 'Picture', dlYaml: 'Sensor', badId: id => `This is not an entity: ${id}`, no3d: 'This browser cannot draw in 3D. Use your own picture, or another browser.',
    steps: s => ['Save both files. Put <code>floorplan.png</code> in <code>/config/www/</code> and <code>tessera_floor_plan.yaml</code> in <code>/config/packages/</code>. Make the folders if they are not there.', 'Only the first time, add this to <code>configuration.yaml</code> (with a <code>homeassistant:</code> already there, add the second line under it):<pre>homeassistant:\n  packages: !include_dir_named packages</pre>', 'Restart Home Assistant.', `In Tessera, add the plugin, place <b>Floor plan</b> on a page of its own, choose <code>sensor.tessera_floor_plan</code> and set the shape of the picture to <b>${s} %</b>.`],
    privacy: 'Everything happens in your browser. Nothing you enter leaves this page.',
    windows: 'Windows and doors', plate: 'Label on the picture', plates: { '': 'Temperature and icons', name: 'With the name', none: 'No label' }, spot: 'Place the label myself', form: 'Shape', forms: { rect: 'Rectangle', L: 'L shape', T: 'T shape', U: 'U shape', free: 'My own shape' }, turn: 'Turn', formHelp: 'Drag the round corners. A plus adds a corner there; a corner dragged onto the next one goes away.', corner: 'Corner', addCorner: 'Add a corner here', parts: 'The screen takes 12 parts for all rooms together. Give a room a simpler shape.', dropPart: 'Remove the last part', part: 'part', badPhoto: 'This browser cannot read that picture. Take a PNG or a JPEG.', long: n => `${n} of your devices have an id of more than 47 letters. The screen shows them but cannot switch them; give them a shorter id in Home Assistant.`, choose: 'Choose …', here: 'In this room', all: 'All',
    foot: 'Under the plan, up to four', lampsOn: 'Lamps that are on (a tap opens all lamps)', people: 'People, up to four', letter: 'Letter',
    night: 'Picture with the lamps off', noNight: 'Without the second picture', nightHelp: 'Optional: the same view once more, with every lamp off. A room then comes from the picture that fits its lamps. Your first picture needs every lamp on.', nightSize: 'The second picture has another shape than the first. It must be the same view.',
    lean: 'Move the corners for the light', leanHelp: 'Drag the round corners onto the walls of the room, slanted too. The dashed line is where light and dark meet; the room itself stays as it is.', straight: 'Back to the room\'s shape', noShade: 'Set the shade over dark rooms to <b>0 %</b>: the picture is dark there already.',
    home: { title: 'Floor plan', intro: 'Your home as a picture for a Tessera screen. Take your rooms over, put them in place, save.', s1: '1. Rooms', s1p: 'Your areas come with their lamps, thermostats, sensors and sockets. Taking them over again starts the plan afresh; nothing counts until you save.', fetch: 'Take my rooms over', failed: 'Home Assistant did not answer. Try again.', lost: 'Your own picture did not load. Reload this page, choose it again or let the page draw one. Until then nothing is saved, so the old one stays.',
      s3: '3. Save', make: 'Save', saving: 'Saving …', menu: 'Menu', which: 'Plan', privacy: 'The picture and your rooms stay in your Home Assistant.', noSave: why => `Not saved: ${why}`, big: 'Saved, but the plan is too large for one tile: the screen may leave out the last devices. Untick what you do not need, or split the home into two plans.',
      steps: (s, sensor) => ['Saved. Home Assistant keeps the picture and the sensor up to date by itself.', `The first time: in Tessera, add the plugin, place <b>Floor plan</b> on a page of its own and choose <code>${sensor}</code>.`, `There, set the shape of the picture to <b>${s} %</b>.`] } },
  de: {
    title: 'Grundriss einrichten', intro: 'Für das Tessera-Plugin Grundriss. Räume aus Home Assistant übernehmen, zurechtschieben, herunterladen. Das 3D-Bild zeichnet die Seite für dich. Einfacher, ohne Dateien: die Integration für Home Assistant, siehe README auf GitHub.',
    s1: '1. Räume holen', s1p: 'Abfrage kopieren, den Vorlagen-Editor in Home Assistant öffnen, dort einfügen und die Antwort von rechts hier ins Feld kopieren. Du kannst das auch überspringen und Räume von Hand anlegen.',
    copy: 'Abfrage kopieren', copied: 'Kopiert', open: 'Vorlagen-Editor öffnen', paste: 'Antwort aus Home Assistant', bad: 'Das ist nicht die ganze Antwort. Kopiere alles von der ersten { bis zur letzten }.', got: n => `${n} Räume übernommen. Schieb sie unten zurecht.`, none: 'In Home Assistant hat kein Bereich Lampen, Thermostate oder Sensoren. Lege die Räume unten von Hand an.',
    s2: '2. Räume zurechtschieben', s2p: 'Raum ziehen zum Verschieben, an der Ecke ziehen für die Größe. Antippen, um auszuwählen, was er hat. Leg die Räume aneinander: Wände und Türen zeichnet die Seite.',
    add: 'Raum hinzufügen', own: 'Eigenes Bild verwenden', noPhoto: 'Bild zeichnen lassen', room: 'Raum', pick: 'Tippe einen Raum an, um ihn zu ändern.', name: 'Name', type: 'Einrichtung', lights: 'Lampen', climate: 'Thermostat', temperature: 'Temperatur', window: 'Fenster', air: 'Sagt, wann Lüften hilft (Entität, freiwillig)', airWhen: 'Wort darin, das Ja bedeutet (leer: on)', sockets: 'Steckdosen', careful: 'soll das anbleiben?', nothing: 'keins', more: 'Weitere Entität', addOne: 'Hinzufügen', remove: 'Diesen Raum entfernen', typed: 'Entität eintippen, etwa light.kueche', full: 'Der Grundriss fasst 12 Räume.',
    types: { kitchen: 'Küche', bath: 'Bad', living: 'Wohnzimmer', bed: 'Schlafzimmer', child: 'Kinderzimmer', office: 'Arbeitszimmer', hall: 'Flur', empty: 'Leer' },
    s3: '3. Herunterladen', s3p: 'Wenn du magst, wähle bis zu sechs Werte, die über dem Grundriss stehen.', value: 'Wert', label: 'Beschriftung', icon: 'Icon', make: 'Bild und Sensor erstellen', noRooms: 'Lege zuerst einen Raum an.', dlPng: 'Bild', dlYaml: 'Sensor', badId: id => `Das ist keine Entität: ${id}`, no3d: 'Dieser Browser kann nicht in 3D zeichnen. Nimm ein eigenes Bild oder einen anderen Browser.',
    steps: s => ['Beide Dateien speichern. <code>floorplan.png</code> nach <code>/config/www/</code> und <code>tessera_floor_plan.yaml</code> nach <code>/config/packages/</code> legen. Fehlende Ordner anlegen.', 'Nur beim ersten Mal in die <code>configuration.yaml</code> eintragen (gibt es <code>homeassistant:</code> schon, nur die zweite Zeile darunter):<pre>homeassistant:\n  packages: !include_dir_named packages</pre>', 'Home Assistant neu starten.', `In Tessera das Plugin hinzufügen, <b>Grundriss</b> auf eine eigene Seite legen, <code>sensor.tessera_floor_plan</code> wählen und die Form des Bildes auf <b>${s} %</b> stellen.`],
    privacy: 'Alles passiert in deinem Browser. Was du einträgst, verlässt diese Seite nicht.',
    windows: 'Fenster und Türen', plate: 'Schild im Bild', plates: { '': 'Temperatur und Icons', name: 'Mit Namen', none: 'Kein Schild' }, spot: 'Schild selbst platzieren', form: 'Form', forms: { rect: 'Rechteck', L: 'L-Form', T: 'T-Form', U: 'U-Form', free: 'Eigene Form' }, turn: 'Drehen', formHelp: 'Zieh die runden Ecken. Ein Plus fügt dort eine Ecke ein; eine Ecke, die du auf die nächste ziehst, verschwindet.', corner: 'Ecke', addCorner: 'Hier eine Ecke einfügen', parts: 'Das Display fasst 12 Raumteile für alle Räume zusammen. Gib einem Raum eine einfachere Form.', dropPart: 'Letzten Raumteil entfernen', part: 'Teil', badPhoto: 'Dieses Bild kann der Browser nicht lesen. Nimm ein PNG oder JPEG.', long: n => `${n} deiner Geräte haben eine ID mit mehr als 47 Zeichen. Das Display zeigt sie, kann sie aber nicht schalten; gib ihnen in Home Assistant eine kürzere ID.`, choose: 'Auswählen …', here: 'In diesem Raum', all: 'Alle',
    foot: 'Unter dem Grundriss, bis zu vier', lampsOn: 'Lampen, die an sind (Tipp öffnet alle Lampen)', people: 'Personen, bis zu vier', icons: { home: 'Haus', power: 'Leistung', energy: 'Energie', grid: 'Stromnetz', temperature: 'Temperatur', waste: 'Müll', plant: 'Pflanze', solar: 'Solar', battery: 'Batterie', lamp: 'Lampe', air: 'Luft', window: 'Fenster', heating: 'Heizung', plug: 'Steckdose' }, letter: 'Buchstabe',
    night: 'Bild mit Lampen aus', noNight: 'Ohne zweites Bild', nightHelp: 'Freiwillig: dieselbe Ansicht noch einmal, mit allen Lampen aus. Jeder Raum kommt dann aus dem Bild, das zu seinen Lampen passt. Im ersten Bild müssen alle Lampen an sein.', nightSize: 'Das zweite Bild hat eine andere Form als das erste. Es muss dieselbe Ansicht sein.',
    lean: 'Ecken für das Licht verschieben', leanHelp: 'Zieh die runden Ecken auf die Wände des Raums, auch schräg. An der gestrichelten Linie treffen sich Hell und Dunkel; der Raum selbst bleibt, wie er ist.', straight: 'Zurück zur Form des Raums', noShade: 'Den Schatten über dunklen Räumen auf <b>0 %</b> stellen: Das Bild ist dort schon dunkel.',
    home: { title: 'Grundriss', intro: 'Dein Zuhause als Bild für ein Tessera-Display. Räume übernehmen, zurechtschieben, speichern.', s1: '1. Räume', s1p: 'Deine Bereiche kommen mit Lampen, Thermostaten, Sensoren und Steckdosen. Erneutes Übernehmen fängt den Grundriss neu an; gültig wird alles erst beim Speichern.', fetch: 'Meine Räume übernehmen', failed: 'Home Assistant hat nicht geantwortet. Versuch es noch einmal.', lost: 'Dein eigenes Bild wurde nicht geladen. Lade die Seite neu, wähle es noch einmal oder lass eins zeichnen. Bis dahin wird nichts gespeichert, das alte bleibt also erhalten.',
      s3: '3. Speichern', make: 'Speichern', saving: 'Speichert …', menu: 'Menü', which: 'Grundriss', privacy: 'Bild und Räume bleiben in deinem Home Assistant.', noSave: why => `Nicht gespeichert: ${why}`, big: 'Gespeichert, aber der Grundriss ist zu groß für eine Kachel: Das Display lässt womöglich die letzten Geräte weg. Nimm Haken heraus, die du nicht brauchst, oder teile die Wohnung auf zwei Grundrisse auf.',
      steps: (s, sensor) => ['Gespeichert. Home Assistant hält Bild und Sensor von selbst aktuell.', `Beim ersten Mal: in Tessera das Plugin hinzufügen, <b>Grundriss</b> auf eine eigene Seite legen und <code>${sensor}</code> wählen.`, `Dort die Form des Bildes auf <b>${s} %</b> stellen.`] } } };

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const cut = (s, most) => [...String(s)].slice(0, most).join('');   // whole letters: half an emoji is no text Home Assistant takes
const ENTITY = /^[a-z_]+\.[a-z0-9_]+$/;
const CAREFUL = /k(ü|ue)hl|gefrier|fridge|freezer|router|nas\b|server|wasch|wash|trockner|dryer|sp(ü|ue)l|dish|heiz|heat|pump|switch\b|aqua/i;
const ICONS = ['home', 'power', 'energy', 'grid', 'temperature', 'waste', 'plant', 'solar', 'battery', 'lamp', 'air', 'window', 'heating', 'plug'];
const KIND = [[/k(ü|ue)che|kitchen/i, 'kitchen'], [/bad|bath|wc|toil|dusch/i, 'bath'], [/schlaf|bedroom/i, 'bed'], [/kind|child|kid|nursery/i, 'child'], [/b(ü|ue)ro|arbeit|office|study/i, 'office'], [/flur|diele|hall|corridor|windfang|eingang|entr/i, 'hall'], [/wohn|ess|living|dining/i, 'living']];
const LAMPS = 'lamps';   // in place of an entity under the plan: how many lamps are on
const BUDGET = 2400;   // bytes of a plan Tessera surely hands a tile whole
const SHAPE = 70;   // the drawn picture: 1000 x 700

let lang = (navigator.language || 'en').startsWith('de') ? 'de' : 'en';
let rooms = [], picked = -1, known = { values: [] }, chosen = [], foot = [], people = [], photo = null, leaning = false;   // `photo.night`: the same view with the lamps off
const t = () => HOME ? { ...WORDS[lang], ...WORDS[lang].home } : WORDS[lang];
const room = more => ({ name: '', area: '', type: 'empty', lights: [], sockets: [], windows: [], climates: [], temperatures: [], climate: '', temperature: '', air: '', airWhen: '', parts: [], form: 'rect', shape: null, plate: '', spot: null, lean: null, ...more });

function words() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = t()[e.dataset.t]; });
  $('menu').ariaLabel = t().menu || '';
  $('lang').textContent = lang === 'de' ? 'English' : 'Deutsch';
  $('done').hidden = true;
  panel(); values();
}

// ---- 1: the rooms of Home Assistant ----
const entries = (o, on) => Object.entries(o || {}).map(([id, name]) => ({ id, name: String(name), on }));
function take(text) {
  let data;
  try { data = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch { return t().bad; }
  if (!data || !data.floor_plan || !Array.isArray(data.areas)) return t().bad;
  known = { values: Array.isArray(data.values) ? data.values : [] };
  rooms = data.areas.map(a => {
    const lights = entries(a.lights, true), names = new Set(lights.map(l => l.name)), climates = a.climate || [], temperatures = a.temperature || [];
    return room({ name: String(a.name), area: String(a.name), type: (KIND.find(k => k[0].test(a.name)) || [0, 'empty'])[1], lights,
      sockets: entries(a.sockets, false).filter(s => !names.has(s.name)), windows: [...entries(a.window, true), ...entries(a.door, false)], climates, temperatures,
      climate: climates[0] || '', temperature: climates.length ? '' : temperatures[0] || '' });
  }).filter(r => r.lights.length || r.climate || r.windows.length || r.temperature).slice(0, 12);
  arrange(); picked = -1; draw(); panel(); values();
  return rooms.length ? t().got(rooms.length) : t().none;
}
// A first place for every room, side by side in rows.
function arrange() {
  const n = rooms.length, columns = n > 8 ? 4 : n > 4 ? 3 : Math.max(1, Math.min(2, n)), rows = Math.ceil(n / columns);
  rooms.forEach((r, i) => {
    const row = Math.floor(i / columns), inRow = row === rows - 1 ? n - row * columns : columns;
    Object.assign(r, { x: snap(100 / inRow * (i % columns)), y: snap(100 / rows * row) });
    r.w = snap(100 / inRow * (i % columns + 1)) - r.x; r.h = snap(100 / rows * (row + 1)) - r.y;
  });
}
const snap = v => Math.round(v / 2.5) * 2.5;

// ---- 2: the plan ----
// A room that is no rectangle keeps its corners in `shape`, as parts of its box from 0 to 1, each side straight across or
// down. The screen knows rectangles alone, so `pieces` cuts the shape into as few as it can; the largest comes first.
const FORMS = { L: [[0, 0], [0.5, 0], [0.5, 0.5], [1, 0.5], [1, 1], [0, 1]], T: [[0, 0], [1, 0], [1, 0.45], [0.7, 0.45], [0.7, 1], [0.3, 1], [0.3, 0.45], [0, 0.45]],
  U: [[0, 0], [0.35, 0], [0.35, 0.55], [0.65, 0.55], [0.65, 0], [1, 0], [1, 1], [0, 1]] };
const MAX_PARTS = 12;
const corners = r => r.shape.map(([u, v]) => [r.x + u * r.w, r.y + v * r.h]);
function slabs(points) {
  const xs = [...new Set(points.map(p => p[0]))].sort((a, b) => a - b), out = [];
  let last = [];
  for (let i = 0; i + 1 < xs.length; ++i) {
    const mid = (xs[i] + xs[i + 1]) / 2, ys = [], now = [];
    points.forEach((p, k) => { const n = points[(k + 1) % points.length]; if ((p[0] < mid) !== (n[0] < mid)) ys.push(p[1]); });
    ys.sort((a, b) => a - b);
    for (let k = 0; k + 1 < ys.length; k += 2) {
      const same = last.find(o => o.y === ys[k] && o.y + o.h === ys[k + 1]);
      if (same) { same.w = xs[i + 1] - same.x; now.push(same); } else if (ys[k + 1] > ys[k]) { const o = { x: xs[i], y: ys[k], w: xs[i + 1] - xs[i], h: ys[k + 1] - ys[k] }; out.push(o); now.push(o); }
    }
    last = now;
  }
  return out;
}
function pieces(r) {
  if (!r.shape) return [r, ...r.parts];
  const exact = corners(r).map(p => p.map(v => Math.round(v * 1000) / 1000)), down = slabs(exact);
  const across = slabs(exact.map(([x, y]) => [y, x])).map(o => ({ x: o.y, y: o.x, w: o.h, h: o.w }));
  return (across.length < down.length ? across : down).filter(o => o.w > 0.2 && o.h > 0.2).sort((a, b) => b.w * b.h - a.w * a.h);
}
// Takes corners in percent of the stage: the box follows them.
function reshape(r, points) {
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y;
  if (w < 5 || h < 5) return false;
  const side = points.map((p, i) => [p, points[(i + 1) % points.length]]), between = (v, a, b) => v > Math.min(a, b) && v < Math.max(a, b);
  const cross = ([a, b], [c, d]) => a[1] === b[1] && c[0] === d[0] && between(c[0], a[0], b[0]) && between(a[1], c[1], d[1]);
  // Two sides on one line, one over the other: the room would fold over itself. Neighbours may; `tidy` takes that away.
  const over = ([a, b], [c, d]) => [0, 1].some(k => a[k] === b[k] && c[k] === d[k] && a[k] === c[k] && Math.min(Math.max(a[1 - k], b[1 - k]), Math.max(c[1 - k], d[1 - k])) > Math.max(Math.min(a[1 - k], b[1 - k]), Math.min(c[1 - k], d[1 - k])));
  if (side.some((s, i) => side.some((o, k) => cross(s, o) || (k > i + 1 && k - i < side.length - 1 && over(s, o))))) return false;
  Object.assign(r, { x, y, w, h, shape: points.map(p => [(p[0] - x) / w, (p[1] - y) / h]) });
  return true;
}
// Without corners that lie on each other or in the middle of a straight side.
function tidy(points) {
  let p = points, n;
  do { n = p.length; p = p.filter((c, i) => { const b = p[(i + n - 1) % n]; return c[0] !== b[0] || c[1] !== b[1]; });
    const m = p.length, i = p.findIndex((c, k) => [0, 1].some(a => p[(k + m - 1) % m][a] === c[a] && p[(k + 1) % m][a] === c[a])); if (i >= 0) p = p.filter((_, k) => k !== i); } while (p.length < n);
  return p;
}
// A corner moves, and its two neighbours with it, so that every side stays straight.
function moveCorner(points, i, to) {
  const n = points.length, out = points.map(p => [...p]), before = (i + n - 1) % n, after = (i + 1) % n, flat = points[i][1] === points[after][1];
  const fix = photo ? v => Math.round(v * 2) / 2 : snap, lim = v => Math.min(100, Math.max(0, fix(v)));
  const goal = to.map(lim), pull = [flat ? points[(after + 1) % n] : points[(before + n - 1) % n], flat ? points[(before + n - 1) % n] : points[(after + 1) % n]];
  [0, 1].forEach(a => { [points[before], points[after], pull[a]].forEach(p => { if (p[a] !== points[i][a] && Math.abs(goal[a] - p[a]) < 1.5) goal[a] = p[a]; }); });
  out[i] = goal; out[flat ? after : before][1] = goal[1]; out[flat ? before : after][0] = goal[0];
  return out;
}
// A step in the middle of side `i`: its second half moves inwards.
function addCorner(r, i) {
  const p = corners(r), n = p.length, a = p[i], b = p[(i + 1) % n], c = p[(i + 2) % n], flat = a[1] === b[1], along = flat ? 0 : 1, over = 1 - along;
  const mid = (a[along] + b[along]) / 2, deep = b[over] + (c[over] - b[over]) * 0.35, at = (u, v) => flat ? [u, v] : [v, u], out = p.map(q => [...q]);
  out[(i + 1) % n][over] = deep; out.splice(i + 1, 0, at(mid, a[over]), at(mid, deep));
  if (reshape(r, out)) r.form = 'free';
}
function grabCorner(e, r, i) {
  e.preventDefault();
  const box = $('stage').getBoundingClientRect(), from = corners(r).map(p => p.map(v => Math.round(v * 1000) / 1000)), sx = e.clientX, sy = e.clientY;
  const move = m => { if (reshape(r, moveCorner(from, i, [from[i][0] + (m.clientX - sx) / box.width * 100, from[i][1] + (m.clientY - sy) / box.height * 100]))) { r.form = 'free'; draw(); } };
  const up = () => {
    removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
    const p = tidy(corners(r).map(q => q.map(v => Math.round(v * 1000) / 1000)));
    if (p.length <= 4) Object.assign(r, { shape: null, form: 'rect' }); else reshape(r, p);
    draw(); panel();
  };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
}
// The outline of a room for the light: its corners, each moved by `lean` (percent of the stage), so walls may be slanted.
const square = r => r.shape ? corners(r) : [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]];
const inside = v => Math.min(100, Math.max(0, v));
function light(r) {
  const p = square(r), by = r.lean && r.lean.length === p.length ? r.lean : p.map(() => [0, 0]);
  return p.map((c, i) => [inside(c[0] + by[i][0]), inside(c[1] + by[i][1])]);
}
const outlines = r => [light(r), ...(r.shape ? [] : r.parts.map(square))];
function leanTo(r, i, to) { const p = square(r), now = light(r); now[i] = to.map(inside); r.lean = now.map((c, k) => [c[0] - p[k][0], c[1] - p[k][1]]); }
function lightLines() {
  if (!photo || !photo.night) return [];
  const svg = SVG('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', class: 'glow' });
  rooms.forEach((r, i) => outlines(r).forEach(p => svg.append(SVG('polygon', { points: p.map(c => c.join()).join(' '), ...(i === picked ? { class: 'sel' } : {}) }))));
  return [svg];
}
function redrawLight(r, i) { $('stage').querySelectorAll('.glow,.dot,.plus').forEach(d => d.remove()); $('stage').append(...lightLines(), ...dots(r, i)); }
function leanDots(r, i) {
  return light(r).map((c, k) => {
    const d = el('button', { type: 'button', className: 'dot lean', ariaLabel: `${t().corner} ${k + 1}` }); Object.assign(d.style, { left: c[0] + '%', top: c[1] + '%' });
    d.onpointerdown = e => {
      e.preventDefault(); const box = $('stage').getBoundingClientRect(), sx = e.clientX, sy = e.clientY;
      const move = m => { leanTo(r, k, [c[0] + (m.clientX - sx) / box.width * 100, c[1] + (m.clientY - sy) / box.height * 100]); redrawLight(r, i); };
      const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
      addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    };
    d.onkeydown = e => { const m = { ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0], ArrowUp: [0, -0.5], ArrowDown: [0, 0.5] }[e.key]; if (!m) return; e.preventDefault(); leanTo(r, k, [c[0] + m[0], c[1] + m[1]]); redrawLight(r, i); $('stage').querySelectorAll('.dot')[k].focus(); };
    return d;
  });
}
const SVG = (tag, set) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); Object.entries(set).forEach(([k, v]) => e.setAttribute(k, v)); return e; };
// What a shaped room adds to its box: the outline, the name in its largest piece and, when picked, its corners.
function outline(r, b) {
  const svg = SVG('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none' }), big = pieces(r)[0], name = el('span', { textContent: r.name });
  svg.append(SVG('polygon', { points: r.shape.map(p => p.map(v => v * 100).join()).join(' ') }));
  Object.assign(name.style, { left: (big.x - r.x) / r.w * 100 + '%', top: (big.y - r.y) / r.h * 100 + '%', width: big.w / r.w * 100 + '%' });
  b.replaceChildren(name, svg, el('i')); b.classList.add('shaped');
}
function dots(r, i) {
  if (i === picked && leaning && photo && photo.night) return leanDots(r, i);
  if (i !== picked || !r.shape) return [];
  const p = corners(r), dot = (kind, at, label) => { const d = el('button', { type: 'button', className: kind, ariaLabel: label, textContent: kind === 'plus' ? '+' : '' }); Object.assign(d.style, { left: at[0] + '%', top: at[1] + '%' }); return d; };
  return [...p.map((c, k) => { const n = p[(k + 1) % p.length], d = dot('plus', [(c[0] + n[0]) / 2, (c[1] + n[1]) / 2], t().addCorner); d.onclick = () => { addCorner(r, k); draw(); panel(); }; return d; }),
    ...p.map((c, k) => { const d = dot('dot', c, `${t().corner} ${k + 1}`); d.onpointerdown = e => grabCorner(e, r, k);
      d.onkeydown = e => { const m = { ArrowLeft: [-2.5, 0], ArrowRight: [2.5, 0], ArrowUp: [0, -2.5], ArrowDown: [0, 2.5] }[e.key]; if (!m) return; e.preventDefault();
        if (reshape(r, moveCorner(corners(r), k, [c[0] + m[0], c[1] + m[1]]))) { r.form = 'free'; draw(); $('stage').querySelectorAll('.dot')[k].focus(); } }; return d; })];
}
const boxes = new Map();   // the box on the stage of each room, part and label
function seat(o) { Object.assign(boxes.get(o).style, { left: o.x + '%', top: o.y + '%', ...(o.w ? { width: o.w + '%', height: o.h + '%' } : {}) }); }
function draw() {
  const s = $('stage');
  s.style.aspectRatio = photo ? `${photo.width} / ${photo.height}` : '3 / 2';
  s.style.backgroundImage = photo ? `url(${photo.url})` : '';
  s.classList.toggle('photo', !!photo);
  boxes.clear();
  s.replaceChildren(...rooms.flatMap((r, i) => [r, ...(r.shape ? [] : r.parts), ...(r.spot && r.plate !== 'none' && i === picked ? [r.spot] : [])].map(o => {
    const spot = o === r.spot, b = el('button', { type: 'button', className: spot ? 'spot' : 'room' + (i === picked ? ' sel' : ''), textContent: spot ? '°C' : o === r ? r.name : `${r.name} (${t().part})` });
    if (spot) b.ariaLabel = t().plate; else if (o === r && r.shape) outline(r, b); else b.append(el('i'));
    boxes.set(o, b); seat(o);
    b.onpointerdown = e => grab(e, i, o, e.target.tagName === 'I');
    b.onclick = () => { if (picked !== i) { picked = i; draw(); panel(); } };
    b.onkeydown = e => {
      const d = { ArrowLeft: [-2.5, 0], ArrowRight: [2.5, 0], ArrowUp: [0, -2.5], ArrowDown: [0, 2.5] }[e.key];
      if (!d) return;
      e.preventDefault(); shift(r, o, start(r, o), d[0], d[1], e.shiftKey && !spot); boxes.get(o).focus();
    };
    return b;
  })), ...lightLines(), ...rooms.flatMap(dots));
}
function place(r, to) {
  const fix = photo ? v => Math.round(v * 2) / 2 : snap, w = r.w || 0, h = r.h || 0;
  if (to.w !== undefined) { r.w = Math.min(100 - r.x, Math.max(7.5, fix(to.w))); r.h = Math.min(100 - r.y, Math.max(7.5, fix(to.h))); }
  else { r.x = Math.min(100 - w, Math.max(0, fix(to.x))); r.y = Math.min(100 - h, Math.max(0, fix(to.y))); }
}
// A room takes its parts and its label along; a part and a label move alone.
const start = (r, o) => (o === r ? [r, ...(r.shape ? [] : r.parts), ...(r.spot ? [r.spot] : [])] : [o]).map(p => [p, { ...p }]);
function shift(r, o, from, dx, dy, corner) {
  if (corner) { const f = from[0][1]; place(o, { w: f.w + dx, h: f.h + dy }); }
  else from.forEach(([p, f]) => place(p, { x: f.x + dx, y: f.y + dy }));
  from.forEach(([p]) => { if (boxes.has(p)) seat(p); });
  if (r.shape || (photo && photo.night)) redrawLight(r, rooms.indexOf(r));
}
function grab(e, i, o, corner) {
  e.preventDefault();
  const box = $('stage').getBoundingClientRect(), r = rooms[i], from = start(r, o), sx = e.clientX, sy = e.clientY;
  if (picked !== i) { picked = i; panel(); }
  draw();
  const move = m => shift(r, o, from, (m.clientX - sx) / box.width * 100, (m.clientY - sy) / box.height * 100, corner);
  const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
}
function field(label, input) { const id = 'f' + Math.random().toString(36).slice(2); input.id = id; return [el('label', { htmlFor: id, textContent: label }), input]; }
// What each field takes, of everything Home Assistant has.
const only = (...domains) => e => domains.includes(e.domain);
const TAKES = { climate: only('climate'), lamp: only('light', 'switch', 'input_boolean', 'fan'), person: only('person', 'device_tracker'), value: only('sensor', 'input_number', 'number', 'counter', 'input_text', 'input_select'),
  temperature: e => e.domain === 'sensor' && e.kind === 'temperature', window: e => e.domain === 'binary_sensor' && ['', 'window', 'door', 'opening', 'garage_door'].includes(e.kind),
  air: e => e.domain === 'binary_sensor' || e.domain === 'input_boolean' || (e.domain === 'sensor' && !e.unit) };
// In Home Assistant a list of names, those of the room first; on the web one of the ids it named, or a field to type in.
function entity(takes, list, value, set, hint, empty = t().nothing) {
  const s = el('select');
  if (HOME) {
    const all = HOME.entities().filter(TAKES[takes]), near = all.filter(e => list.includes(e.id)), option = e => el('option', { value: e.id, textContent: e.label });
    s.append(el('option', { value: '', textContent: empty }));
    if (near.length) s.append(Object.assign(el('optgroup', {}, ...near.map(option)), { label: t().here }));
    s.append(Object.assign(el('optgroup', {}, ...all.filter(e => !near.includes(e)).map(option)), { label: t().all }));
    if (value && !all.some(e => e.id === value)) s.append(el('option', { value, textContent: value }));
  } else if (list.length) s.append(el('option', { value: '', textContent: empty }), ...(value && !list.includes(value) ? [value, ...list] : list).map(v => el('option', { value: v, textContent: v })));
  else { const i = el('input', { value, placeholder: hint, autocapitalize: 'off', spellcheck: false }); i.onchange = () => set(i.value.trim()); return i; }
  s.value = value; s.onchange = () => set(s.value); return s;
}
function ticks(title, list, domain, takes) {
  const out = [el('label', { textContent: title })];
  list.forEach(d => {
    const c = el('input', { type: 'checkbox', checked: d.on }); c.onchange = () => { d.on = c.checked; };
    const line = el('label', { className: 'tick' }, c, el('span', { textContent: d.name }));
    if (domain === 'switch' && CAREFUL.test(d.name)) line.append(el('small', { textContent: t().careful }));
    out.push(line);
  });
  const add = v => { if (!ENTITY.test(v)) return false; const old = list.find(d => d.id === v), e = HOME && HOME.entities().find(x => x.id === v);
    if (old) old.on = true; else list.push({ id: v, name: e ? e.name : v.split('.')[1].replace(/_/g, ' '), on: true }); panel(); return true; };
  if (HOME) { const more = entity(takes, [], '', add, '', t().more + ' …'); more.ariaLabel = `${title}: ${t().more}`; out.push(el('div', { className: 'row' }, more)); return out; }
  const id = el('input', { placeholder: domain + '.…', ariaLabel: t().more, autocapitalize: 'off', spellcheck: false }), key = el('button', { type: 'button', textContent: t().addOne });
  key.onclick = () => { if (!add(id.value.trim())) id.focus(); };
  const row = el('div', { className: 'row' }, id, key); row.style.flexWrap = 'nowrap'; out.push(row);
  return out;
}
function pickWord(words, value, set) { const s = el('select'); Object.entries(words).forEach(([v, w]) => s.append(el('option', { value: v, textContent: w }))); s.value = value; s.onchange = () => set(s.value); return s; }
function panel() {
  const p = $('panel'), r = rooms[picked];
  if (!r) { p.replaceChildren(el('p', { textContent: t().pick })); return; }
  const key = (text, act) => { const b = el('button', { type: 'button', textContent: text }); b.onclick = () => { act(); draw(); panel(); }; return b; };
  const name = el('input', { value: r.name, maxLength: 24 });
  name.oninput = () => { r.name = name.value; const b = boxes.get(r); if (b) b.firstChild.textContent = r.name || ' '; };
  const when = el('input', { value: r.airWhen, maxLength: 64 }); when.oninput = () => { r.airWhen = when.value.trim(); };
  const spot = el('input', { type: 'checkbox', checked: !!r.spot }); spot.onchange = () => { r.spot = spot.checked ? { x: snap(r.x + r.w / 2), y: snap(r.y + r.h / 2) } : null; draw(); };
  const { free, ...ready } = t().forms, form = pickWord(r.form === 'free' ? { ...ready, free } : ready, r.form, v => {
    if (v === 'free') return;
    Object.assign(r, { form: v, shape: v === 'rect' ? null : FORMS[v].map(p => [...p]), parts: [], lean: null }); draw(); panel();
  });
  const parts = el('div', { className: 'row' });
  if (r.shape) parts.append(key(t().turn, () => { r.shape = r.shape.map(([u, v]) => [1 - v, u]); r.lean = null; }), el('small', { textContent: t().formHelp }));
  if (!r.shape && r.parts.length) parts.append(key(t().dropPart, () => r.parts.pop()));
  const slant = el('div'), lean = el('input', { type: 'checkbox', checked: leaning }); lean.onchange = () => { leaning = lean.checked; draw(); panel(); };
  if (photo && photo.night) slant.append(el('label', { className: 'tick' }, lean, el('span', { textContent: t().lean })), ...(leaning ? [el('small', { textContent: t().leanHelp }), el('div', { className: 'row' }, key(t().straight, () => { r.lean = null; }))] : []));
  p.replaceChildren(...field(t().name, name), ...field(t().form, form), parts, slant, ...(photo ? [] : field(t().type, pickWord(t().types, r.type, v => { r.type = v; }))), ...ticks(t().lights, r.lights, 'light', 'lamp'),
    ...field(t().climate, entity('climate', r.climates, r.climate, v => { r.climate = v; }, 'climate.…')), ...field(t().temperature, entity('temperature', r.temperatures, r.temperature, v => { r.temperature = v; }, 'sensor.…')),
    ...ticks(t().windows, r.windows, 'binary_sensor', 'window'), ...ticks(t().sockets, r.sockets, 'switch', 'lamp'),
    ...field(t().air, entity('air', [], r.air, v => { r.air = v; }, 'binary_sensor.…')), ...field(t().airWhen, when),
    ...field(t().plate, pickWord(t().plates, r.plate, v => { r.plate = v; draw(); })), el('label', { className: 'tick' }, spot, el('span', { textContent: t().spot })),
    el('div', { className: 'row' }, key(t().remove, () => { rooms.splice(picked, 1); picked = -1; })));
}
// The values above the plan and under it, and the people: a row for each, and an empty one to start the next.
function values() {
  const list = el('datalist', { id: 'sensors' }); known.values.forEach(([id, name]) => list.append(el('option', { value: id, label: name })));
  const nameOf = id => { const e = HOME && HOME.entities().find(x => x.id === id), k = known.values.find(v => v[0] === id); return e ? e.name : k ? String(k[1]) : ''; };
  const rows = (all, most, takes, fresh, rest, home = all) => (all.length < most ? [...all, fresh] : all).map(v => {
    const set = id => {
      v.id = id; if (id && !home.includes(v)) home.push(v); if (!id && home.includes(v)) home.splice(home.indexOf(v), 1);
      if (id && v.label === '') v.label = cut(nameOf(id), 16);
      const kind = ((HOME && id && HOME.entities().find(x => x.id === id)) || {}).kind; if (v.icon === 'home' && ICONS.includes(kind)) v.icon = kind;
      if (id && v.letter === '') v.letter = cut(nameOf(id) || id.split('.')[1] || '', 1).toUpperCase();
      values();
    };
    const id = entity(takes, [], v.id, set, takes === 'person' ? 'person.…' : 'sensor.…', t().choose); id.ariaLabel = t().value;
    if (!HOME && takes === 'value') id.setAttribute('list', 'sensors');
    const cells = [id, ...rest(v)];
    const row = el('div', { className: 'row' }, ...cells); row.style.display = 'grid'; row.style.gridTemplateColumns = ['minmax(0,2fr)', 'minmax(0,1fr)', 'minmax(0,1fr)'].slice(0, cells.length).join(' '); return row;
  });
  const text = (v, k, most) => { const i = el('input', { value: v[k], placeholder: t()[k], ariaLabel: t()[k], maxLength: most }); i.oninput = () => { v[k] = i.value; }; return i; };
  const icon = v => { const s = el('select', { ariaLabel: t().icon }); ICONS.forEach(n => s.append(el('option', { value: n, textContent: (t().icons || {})[n] || n }))); s.value = v.icon; s.onchange = () => { v.icon = s.value; }; return s; };
  const lamps = el('input', { type: 'checkbox', checked: foot.some(v => v.id === LAMPS) });
  lamps.disabled = !lamps.checked && foot.length >= 4;
  lamps.onchange = () => { foot = foot.filter(v => v.id !== LAMPS); if (lamps.checked) foot.unshift({ id: LAMPS, icon: 'lamp' }); values(); };
  const others = foot.filter(v => v.id !== LAMPS);
  $('values').replaceChildren(list, ...rows(chosen, 6, 'value', { id: '', label: '', icon: 'home' }, v => [text(v, 'label', 16), icon(v)]),
    el('h3', { textContent: t().foot }), el('label', { className: 'tick' }, lamps, el('span', { textContent: t().lampsOn })), ...rows(others, 4 - (foot.length - others.length), 'value', { id: '', icon: 'home' }, v => [icon(v)], foot),
    el('h3', { textContent: t().people }), ...rows(people, 4, 'person', { id: '', letter: '' }, v => [text(v, 'letter', 1)]));
}

// ---- 3: the picture ----
// The rooms in metres on a floor of 12 x 8, seen from above and a little from the front.
function picture() {
  const T = THREE, W = 1000, H = W * SHAPE / 100, scene = new T.Scene(), sky = new T.Color(0x0b1119); scene.background = sky;
  const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setSize(W, H); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.ACESFilmicToneMapping;
  const paint = c => new T.MeshStandardMaterial({ color: new T.Color(c).convertSRGBToLinear(), roughness: 0.85 });
  const box = (x, z, w, l, h, c, y = 0) => { const m = new T.Mesh(new T.BoxGeometry(w, h, l), paint(c)); m.position.set(x + w / 2, y + h / 2, z + l / 2); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
  // Every room with its parts; only the room itself is furnished.
  const R = rooms.flatMap((r, i) => pieces(r).map((o, k) => ({ room: i, type: r.type, bare: k > 0, x0: o.x * 0.12, z0: o.y * 0.08, x1: (o.x + o.w) * 0.12, z1: (o.y + o.h) * 0.08 })));
  const x0 = Math.min(...R.map(o => o.x0)), x1 = Math.max(...R.map(o => o.x1)), z0 = Math.min(...R.map(o => o.z0)), z1 = Math.max(...R.map(o => o.z1)), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  scene.add(new T.HemisphereLight(0xdfe8ff, 0x40382c, 0.45));
  const sun = new T.DirectionalLight(0xfff1dc, 0.75); sun.position.set(cx - 6, 12, cz - 7); sun.target.position.set(cx, 0, cz); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11 }); scene.add(sun, sun.target);
  box(cx - 20, cz - 16, 40, 32, 0.1, 0x4d6b45, -0.22);
  const FLOOR = { kitchen: 0xb9c2c9, bath: 0x9fb7bd, living: 0xb88a5a, bed: 0x8d99ab, child: 0x9aa79a, office: 0xc2a98b, hall: 0xa9835a, empty: 0xb3ada2 };
  R.forEach(o => { box(o.x0, o.z0, o.x1 - o.x0, o.z1 - o.z0, 0.12, 0x6b6f76, -0.12); box(o.x0, o.z0, o.x1 - o.x0, o.z1 - o.z0, 0.02, FLOOR[o.type]); if (!o.bare) furnish(o, box); });
  // Doors stand where two rooms share a wall; with halls in the home only to a hall, and for a room without one to any neighbour.
  // Between two parts of one room the wall is open all along.
  const near = (a, b) => Math.abs(a - b) < 0.05, shared = [], open = [];
  R.forEach((a, i) => R.forEach((b, j) => {
    if (j <= i) return;
    const same = a.room === b.room, least = same ? 0.05 : 1.1, add = (side, [lo, hi]) => {
      if (hi - lo <= least) return;
      if (same) open.push({ ...side, lo: lo - 0.06, hi: hi + 0.06 }); else shared.push({ ...side, a: a.room, b: b.room, lo: (lo + hi) / 2 - 0.42, hi: (lo + hi) / 2 + 0.42 });
    };
    for (const x of [a.x0, a.x1]) if (near(x, b.x0) || near(x, b.x1)) add({ x }, [Math.max(a.z0, b.z0), Math.min(a.z1, b.z1)]);
    for (const z of [a.z0, a.z1]) if (near(z, b.z0) || near(z, b.z1)) add({ z }, [Math.max(a.x0, b.x0), Math.min(a.x1, b.x1)]);
  }));
  const hall = d => rooms[d.a].type === 'hall' || rooms[d.b].type === 'hall', reached = new Set(), door = d => { open.push(d); reached.add(d.a).add(d.b); };
  shared.filter(hall).forEach(door);
  shared.filter(d => !hall(d)).forEach(d => { if (!reached.has(d.a) || !reached.has(d.b)) door(d); });
  const wall = (fixed, a, b, upright) => {
    let from = a - 0.06;
    const piece = to => { if (to - from > 0.03) upright ? box(fixed - 0.06, from, 0.12, to - from, 1.2, 0xf0ede7) : box(from, fixed - 0.06, to - from, 0.12, 1.2, 0xf0ede7); };
    open.filter(d => near(upright ? d.x : d.z, fixed) && d.lo < b && d.hi > a).sort((p, q) => p.lo - q.lo).forEach(d => { piece(d.lo); from = Math.max(from, d.hi); });
    piece(b + 0.06);
  };
  R.forEach(o => { wall(o.x0, o.z0, o.z1, true); wall(o.x1, o.z0, o.z1, true); wall(o.z0, o.x0, o.x1, false); wall(o.z1, o.x0, o.x1, false); });
  R.filter(o => !o.bare).slice(0, 10).forEach(o => { const l = new T.PointLight(0xffd9a0, 0.5, 5.5, 1.6); l.position.set((o.x0 + o.x1) / 2, 1.9, (o.z0 + o.z1) / 2); scene.add(l); });
  // The camera steps back until the whole home is in the picture.
  const cam = new T.PerspectiveCamera(32, W / H, 0.1, 120), at = (x, y, z) => new T.Vector3(x, y, z).project(cam);
  for (let d = 5; d < 60; d += 0.25) {
    cam.position.set(cx, d * 0.9, cz + d * 0.42); cam.lookAt(cx, 0, cz); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    if ([x0, x1].every(x => [z0, z1].every(z => [0, 1.2].every(y => { const p = at(x, y, z); return Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.93; })))) break;
  }
  r.render(scene, cam);
  // Where each floor is on the picture, in percent: the middle line of its slanted sides.
  const px = (x, z) => { const p = at(x, 0, z); return [50 + 50 * p.x, 50 - 50 * p.y]; };
  const flat = R.map(o => {
    const a = px(o.x0, o.z0), b = px(o.x1, o.z0), c = px(o.x1, o.z1), d = px(o.x0, o.z1);
    const left = (a[0] + d[0]) / 2, right = (b[0] + c[0]) / 2; return [left, a[1], right - left, d[1] - a[1]];
  });
  const places = rooms.map((r, i) => ({ at: flat[R.findIndex(o => o.room === i)], more: flat.filter((_, k) => R[k].room === i && R[k].bare), spot: r.spot && px(r.spot.x * 0.12, r.spot.y * 0.08) }));
  const canvas = el('canvas', { width: W, height: H }); canvas.getContext('2d').drawImage(r.domElement, 0, 0); r.dispose(); r.forceContextLoss && r.forceContextLoss();
  return { canvas, places };
}
// Furniture that fits the room: each piece stays away when there is no space for it.
function furnish(o, box) {
  const w = o.x1 - o.x0, l = o.z1 - o.z0, X = o.x0 + 0.15, Z = o.z0 + 0.15, put = (x, z, pw, pl, h, c, y) => { if (x >= o.x0 + 0.05 && z >= o.z0 + 0.05 && x + pw <= o.x1 - 0.05 && z + pl <= o.z1 - 0.05) box(x, z, pw, pl, h, c, y); };
  const mx = (o.x0 + o.x1) / 2, mz = (o.z0 + o.z1) / 2, E = o.x1 - 0.15, S = o.z1 - 0.15;
  if (o.type === 'kitchen') { const long = Math.min(w - 0.3, 3.6); put(X, Z, long, 0.6, 0.85, 0xe9e4da); put(X, Z, long, 0.62, 0.05, 0x3a3f45, 0.85); put(X + 0.6, Z + 0.06, 0.7, 0.45, 0.03, 0x111417, 0.9);
    if (l > 2.2) { put(mx - 0.65, mz, 1.3, 0.8, 0.74, 0xa9753f); [[-0.5, -0.45], [0.1, -0.45], [-0.5, 0.85], [0.1, 0.85]].forEach(p => put(mx + p[0], mz + p[1], 0.4, 0.38, 0.45, 0x3f4c59)); } }
  if (o.type === 'bath') { put(X, Z, 0.75, Math.min(1.7, l - 0.4), 0.55, 0xffffff); put(E - 0.7, Z, 0.7, 0.45, 0.8, 0xf4f4f4); put(E - 0.42, S - 0.65, 0.42, 0.6, 0.42, 0xffffff); put(mx - 0.35, S - 0.75, 0.7, 0.55, 0.03, 0x3c7f8c); }
  if (o.type === 'living') { const sw = Math.min(2.3, w - 0.6); put(mx - sw / 2, S - 0.85, sw, 0.85, 0.42, 0x42566b); put(mx - sw / 2, S - 0.28, sw, 0.28, 0.8, 0x42566b); put(mx - sw / 2, S - 2, sw, 1, 0.03, 0xc9c2b4); put(mx - 0.5, S - 1.75, 1, 0.5, 0.35, 0x6e4b2a);
    put(mx - sw / 2.2, Z, sw / 1.1, 0.38, 0.42, 0x2f3338); put(mx - sw / 2.6, Z + 0.1, sw / 1.3, 0.06, 0.85, 0x0c0f13, 0.5); put(E - 0.38, Z, 0.38, 0.38, 0.9, 0x3f7a45); if (l > 3.8) put(X, Z + 0.7, 0.34, 1.5, 1.05, 0x7a5330); }
  if (o.type === 'bed' || o.type === 'child') { const child = o.type === 'child', bw = child ? 0.95 : 1.65, bl = child ? 1.8 : 2, c = child ? 0xe3c46b : 0x6a4a33; put(X, Z, bw, Math.min(bl, l - 0.4), 0.38, c); put(X + 0.05, Z + 0.05, bw - 0.1, Math.min(bl, l - 0.4) - 0.1, 0.16, 0xf4f4f4, 0.38); if (l > 2) put(X + 0.05, Z + 0.55, bw - 0.1, Math.min(bl, l - 0.4) - 0.6, 0.06, child ? 0x7fa7d6 : 0x54708f, 0.54);
    put(E - 0.6, Z + (child ? 0 : 0.3), 0.6, Math.min(1.9, l - 0.8), 1.1, child ? 0xd98f6b : 0xd9d2c5); if (child) put(mx - 0.5, S - 1.3, 1.3, 1.1, 0.03, 0x5fa8a0); }
  if (o.type === 'office') { put(mx - 0.85, Z, 1.7, 0.7, 0.72, 0x8d6238); put(mx - 0.45, Z + 0.1, 0.9, 0.06, 0.48, 0x0c0f13, 0.76); put(mx - 0.25, Z + 0.95, 0.5, 0.5, 0.5, 0x22272d); put(E - 0.36, S - 1.5, 0.36, 1.5, 1.1, 0x7a5330); }
  if (o.type === 'hall') { if (w > l) put(mx - 0.9, mz - 0.25, 1.8, 0.5, 0.02, 0x7d3f3a); else put(mx - 0.25, mz - 0.9, 0.5, 1.8, 0.02, 0x7d3f3a); }
}

// ---- the sensor ----
// A text inside the template: quotes of its own, and no mark that ends the template.
const plain = s => String(s).replace(/\\/g, '').replace(/[{}%#|\x00-\x1f\x7f-\x9f\u2028\u2029]/g, ' ').trim();   // the last ones end a line in YAML
const q = s => "'" + plain(s).replace(/'/g, "\\'") + "'";
// What the macro takes, as plain data: custom_components/tessera_floor_plan saves it as it is.
function plan(places) {
  const round = a => a.map(v => +v.toFixed(1)), tone = { power: 1, solar: 2, battery: 4, lamp: 1 };
  return {
    rooms: rooms.map((r, i) => {
      const o = { name: cut(r.name.trim(), 24) || t().room, at: round(places[i].at) }, windows = r.windows.filter(d => d.on).map(d => d.id);
      if (places[i].more.length) o.more = places[i].more.map(round);
      if (r.plate) o.plate = r.plate;
      if (places[i].spot && r.plate !== 'none') o.plate_at = round(places[i].spot);
      for (const k of ['temperature', 'climate', 'air']) if (r[k]) o[k] = r[k];
      if (r.air && r.airWhen) o.air_when = cut(r.airWhen, 64);
      if (windows.length) o.window = windows;
      for (const k of ['lights', 'sockets']) {
        const used = Object.create(null); r[k].filter(d => d.on).forEach(d => { const name = HOME ? d.name : plain(d.name); let n = cut(name, 24); for (let c = 2; used[n]; ++c) n = `${cut(name, 21)} ${c}`; used[n] = d.id; });
        if (Object.keys(used).length) o[k] = used;
      }
      return o;
    }),
    values: chosen.map(v => ({ icon: v.icon, tone: tone[v.icon] || 0, label: cut(v.label || v.id.split('.')[1], 16), entity: v.id })),
    foot: foot.map(v => ({ icon: v.icon, tone: tone[v.icon] || 0, entity: v.id })),
    people: people.map(v => ({ letter: v.letter || '?', entity: v.id })) };
}
const literal = v => typeof v === 'string' ? q(v) : Array.isArray(v) ? `[${v.map(literal).join(', ')}]` : typeof v === 'object' ? `{${Object.entries(v).map(([k, w]) => `${q(k)}: ${literal(w)}`).join(', ')}}` : String(v);
function sensor(places, stamp) {
  const p = plan(places), lights = p.rooms.flatMap(r => Object.values(r.lights || {})), lines = a => a.map(v => '  ' + v).join(',\n');
  const shown = a => lines(a.map(({ entity: id, ...v }) => `${literal(v).slice(0, -1)}, 'value': ${id === LAMPS ? `${literal(lights)} | select('is_state', 'on') | list | count` : `states(${q(id)}, rounded=True, with_unit=True)`}}`));
  const body = MACRO + `\n{{ plan(rooms=[\n${lines(p.rooms.map(literal))}\n], values=[\n${shown(p.values)}\n], foot=[\n${shown(p.foot)}\n], people=[\n${lines(p.people.map(literal))}\n]) }}`;
  const switched = [...new Set(JSON.stringify([p.rooms, p.people]).match(/\b(light|switch|climate|binary_sensor|person|input_boolean|fan|cover)\.[a-z0-9_]+/g) || [])];
  const lamps = [...new Set(p.rooms.flatMap(r => [...Object.values(r.lights || {}), ...Object.values(r.sockets || {})]))];
  return `# Made by the set-up page of the Tessera plugin Floor plan: https://github.com/bastiglaser/tessera-floor-plan
template:
  # The picture as an image entity. Home Assistant fetches the file from itself; Tessera cannot read /local/ directly.
  # With HTTPS on Home Assistant write https:// and add \`verify_ssl: false\`.
  - image:
      - name: Tessera plan
        unique_id: tessera_plan_picture
        url: http://127.0.0.1:8123/local/floorplan.png?v=${stamp}
  # Written when something is switched, and readings only every 10 seconds: Tessera's app sends a screen at most one
  # change of a sensor in five seconds, so a value that changes all the time would hold a lamp back.
  - triggers:
${switched.length ? `      - trigger: state\n        entity_id:\n${switched.map(id => '          - ' + id).join('\n')}\n` : ''}      - trigger: time_pattern
        seconds: "/10"
      - trigger: homeassistant
        event: start
      - trigger: event
        event_type: event_template_reloaded
    sensor:
      - name: Tessera floor plan
        unique_id: tessera_floor_plan
        icon: mdi:floor-plan
        state: "ok"
        picture: "/api/image_proxy/image.tessera_plan?v={{ '%04x' % ((states('image.tessera_plan') | as_timestamp(0) | int) % 65536) }}"
        attributes:
          plan: >-
${body.split('\n').map(l => l.trim() ? '            ' + l.trim() : '').filter(Boolean).join('\n')}

${lamps.length ? `  # Flips when a lamp or socket is switched. Choose it as "Lamp signal" of the tile: then a lamp shows at once.
  - triggers:
      - trigger: state
        entity_id:
${lamps.map(id => '          - ' + id).join('\n')}
    conditions: "{{ trigger.from_state is not none and trigger.from_state.state != trigger.to_state.state }}"
    binary_sensor:
      - name: Tessera floor plan switched
        unique_id: tessera_floor_plan_switched
        state: "{{ this.state | default('off') != 'on' }}"
` : ''}
# The plan changes with every value in it, so keep it out of the database.
recorder:
  exclude:
    entities:
      - sensor.tessera_floor_plan
`;
}
function wrong() {
  const ids = [...[...chosen, ...foot, ...people].map(v => v.id).filter(id => id !== LAMPS), ...rooms.flatMap(r => [r.climate, r.temperature, r.air, ...[...r.lights, ...r.sockets, ...r.windows].filter(d => d.on).map(d => d.id)])];
  return ids.find(id => id && !ENTITY.test(id));
}
async function make() {
  const say = m => { $('makeMsg').textContent = m; };
  say(''); $('done').hidden = true;
  if (!rooms.length) return say(t().noRooms);
  const bad = wrong(); if (bad) return say(t().badId(bad));
  if (rooms.reduce((n, r) => n + pieces(r).length - 1, 0) > MAX_PARTS) return say(t().parts);
  let canvas, places;
  if (photo) { canvas = photo.canvas; const at = o => [o.x, o.y, o.w, o.h]; places = rooms.map(r => ({ at: at(pieces(r)[0]), more: pieces(r).slice(1).map(at), spot: r.spot && [r.spot.x, r.spot.y] })); }
  else try { ({ canvas, places } = picture()); } catch (e) { console.error(e); return say(t().no3d); }
  const shape = Math.round(canvas.height / canvas.width * 100);
  if (HOME) return keep(canvas, places, shape, say);
  const png = await new Promise(done => canvas.toBlob(done, 'image/png'));
  const link = (id, blob) => { const a = $(id); if (a.href) URL.revokeObjectURL(a.href); a.href = URL.createObjectURL(blob); return a.href; };
  $('shot').src = link('dlPng', png);
  link('dlYaml', new Blob([sensor(places, Math.floor(Date.now() / 1000))], { type: 'text/yaml' }));
  $('steps').innerHTML = t().steps(shape).map(s => `<li>${s}</li>`).join('');   // the page's own words and one number
  say(tooLong()); $('done').hidden = false; $('done').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// How many devices the screen can show but not switch (the macro's _target).
const tooLong = () => { const n = rooms.flatMap(r => [r.climate, ...[...r.lights, ...r.sockets].filter(d => d.on).map(d => d.id)]).filter(id => id.length > 47).length; return n ? t().long(n) : ''; };
// Saving waits while a plan is being opened or saved, and while its own picture is missing: it would replace what is kept.
let opening = 0, loading = false, saving = false, failed = false, lost = false;
const ready = () => { $('make').disabled = loading || saving || failed || lost; };
// Saves in Home Assistant. A picture of one's own goes only when it is new, so it is not packed again each time.
async function keep(canvas, places, shape, say) {
  const turn = opening, sent = photo, ask = { design: { rooms, chosen, foot, people, photo: !!photo }, plan: plan(places) }, night = photo && photo.night;
  if (!photo || photo.fresh) ask.picture = canvas.toDataURL(photo ? 'image/jpeg' : 'image/png', 0.9).split(',')[1];
  if (night) { ask.shapes = rooms.map(r => outlines(r).map(p => p.map(c => c.map(v => +v.toFixed(2))))); if (night.fresh) ask.dark = night.canvas.toDataURL('image/jpeg', 0.9).split(',')[1]; }
  saving = true; ready(); say(t().saving);
  try {
    const got = await HOME.save(ask);
    if (sent) sent.fresh = false;
    if (night) night.fresh = false;
    if (turn !== opening) return say('');   // another plan is on the page by now
    say([got.bytes > BUDGET ? t().big : '', tooLong()].filter(Boolean).join(' '));
    $('shot').src = canvas.toDataURL('image/jpeg', 0.9);
    $('steps').innerHTML = [...t().steps(shape, got.sensor), ...(night ? [t().noShade] : [])].map(s => `<li>${s}</li>`).join('');   // the page's own words, a number and an entity id
    $('done').hidden = false; $('done').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (e) { say(t().noSave(e && e.message || e)); } finally { saving = false; ready(); }
}
async function fetchRooms() {
  const turn = opening; $('pasteMsg').textContent = '';
  try { const answer = await HOME.ask(ASK); if (turn === opening) $('pasteMsg').textContent = take(answer); } catch (e) { console.error(e); if (turn === opening) $('pasteMsg').textContent = t().failed; }
}
// What was saved, with the lamps and sockets that came to its areas since, unticked.
async function openPlan() {
  const turn = ++opening; loading = true; failed = lost = false; ready(); $('makeMsg').textContent = '';
  rooms = []; chosen = []; foot = []; people = []; photo = null; picked = -1; $('done').hidden = true; $('pasteMsg').textContent = ''; $('noPhoto').hidden = true; leaning = false; nightRow(); draw(); panel(); values();
  let saved;
  try { saved = await HOME.load(); } catch (e) { console.error(e); if (turn === opening) { loading = false; failed = true; ready(); $('pasteMsg').textContent = t().failed; } return; }
  if (turn !== opening) return;
  if (!saved.design || !saved.design.rooms) { loading = false; ready(); return fetchRooms(); }
  ({ chosen = [], foot = [], people = [] } = saved.design); rooms = saved.design.rooms.map(room);
  if (saved.design.photo) {
    const show = src => new Promise(done => { const img = new Image(); img.onerror = () => done(null); img.onload = () => done(img); if (src) img.src = src; else done(null); });
    const img = await show(saved.picture), dark = saved.dark && await show(saved.dark);
    if (turn !== opening) return;
    if (img && (dark || !saved.dark)) { usePhoto(img, img.width, img.height, false); if (dark) useNight(dark, false); } else { lost = true; $('noPhoto').hidden = false; $('makeMsg').textContent = t().lost; }
  }
  loading = false; ready(); draw(); panel(); values();
  try {
    const now = JSON.parse(await HOME.ask(ASK));
    if (turn !== opening) return;
    rooms.forEach(r => { const a = now.areas.find(x => r.area && x.name === r.area); if (!a) return;
      for (const [list, found] of [[r.lights, a.lights], [r.sockets, a.sockets], [r.windows, { ...a.window, ...a.door }]]) entries(found, false).forEach(d => { if (![...r.lights, ...list].some(o => o.id === d.id || (list === r.sockets && o.name === d.name))) list.push(d); });
      r.climates = a.climate; r.temperatures = a.temperature; });
    panel();
  } catch (e) { console.error(e); }
}
function usePhoto(img, width, height, fresh) {
  found();
  const canvas = el('canvas', { width, height }); canvas.getContext('2d').drawImage(img, 0, 0, width, height);
  const night = photo && photo.width === width && photo.height === height ? photo.night : null;   // another picture of the same size keeps its second one
  photo = { canvas, width, height, url: canvas.toDataURL('image/jpeg', 0.8), fresh, night }; $('noPhoto').hidden = false; nightRow(); draw(); panel();
}
// The same view with the lamps off. Home Assistant puts the two together, so the page on the web does not offer it.
function useNight(img, fresh) {
  if (Math.abs(img.height / img.width / (photo.height / photo.width) - 1) > 0.02) { $('makeMsg').textContent = t().nightSize; return; }
  const canvas = el('canvas', { width: photo.width, height: photo.height }); canvas.getContext('2d').drawImage(img, 0, 0, photo.width, photo.height);
  photo.night = { canvas, fresh }; $('makeMsg').textContent = ''; nightRow(); draw(); panel();
}
function nightRow() { $('nightRow').hidden = !HOME || !photo; $('noNight').hidden = !(photo && photo.night); }

const found = () => { if (lost) { lost = false; ready(); $('makeMsg').textContent = ''; } };

$('lang').onclick = () => {
  const was = t(); lang = lang === 'de' ? 'en' : 'de'; const now = t();
  for (const m of [$('pasteMsg'), $('makeMsg')]) {   // what the page said last, in the other language too
    const k = Object.keys(was).find(k => was[k] === m.textContent);
    if (k) m.textContent = now[k]; else if (m.textContent === was.got(rooms.length)) m.textContent = now.got(rooms.length);
  }
  draw(); words();
};
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(ASK); } catch { const a = el('textarea', { value: ASK }); document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); }
  $('copy').textContent = t().copied; setTimeout(() => { $('copy').textContent = t().copy; }, 1800);
};
$('paste').oninput = () => { const v = $('paste').value.trim(); $('pasteMsg').textContent = v ? take(v) : ''; };
$('add').onclick = () => {
  if (rooms.length >= 12) { $('makeMsg').textContent = t().full; return; }
  rooms.push(room({ name: `${t().room} ${rooms.length + 1}`, type: 'living', x: 35, y: 35, w: 30, h: 35 }));
  picked = rooms.length - 1; draw(); panel();
};
$('file').onchange = () => {
  const f = $('file').files[0]; if (!f) return;
  const img = new Image(), bad = () => { $('file').value = ''; $('makeMsg').textContent = t().badPhoto; }; img.onerror = bad; img.onload = () => {
    if (!img.width || !img.height) return bad();
    $('makeMsg').textContent = '';
    const k = Math.min(1, 1200 / Math.max(img.width, img.height));
    usePhoto(img, Math.round(img.width * k), Math.round(img.height * k), true);
  }; img.src = URL.createObjectURL(f);
};
$('night').onchange = () => {
  const f = $('night').files[0]; if (!f || !photo) return;
  const img = new Image(), bad = () => { $('makeMsg').textContent = t().badPhoto; }; $('night').value = '';
  img.onerror = bad; img.onload = () => { if (!photo) return; if (!img.width || !img.height) return bad(); useNight(img, true); }; img.src = URL.createObjectURL(f);
};
$('noNight').onclick = () => { if (photo) photo.night = null; leaning = false; nightRow(); draw(); panel(); };
$('noPhoto').onclick = () => { photo = null; leaning = false; found(); nightRow(); $('file').value = ''; $('noPhoto').hidden = true; rooms.forEach(r => [r, ...r.parts].forEach(o => place(o, { x: o.x, y: o.y }))); draw(); panel(); };
$('make').onclick = make;
if (HOME) {
  lang = HOME.language.startsWith('de') ? 'de' : 'en';
  document.documentElement.classList.toggle('dark', HOME.dark); document.documentElement.classList.toggle('light', !HOME.dark);
  $('web').hidden = true; $('inHome').hidden = false; $('dlRow').hidden = true;
  $('menu').hidden = false; $('menu').onclick = HOME.menu;
  $('fetch').onclick = () => failed ? openPlan() : fetchRooms();
  const which = $('which'); HOME.plans.forEach(p => which.append(el('option', { value: p.entry_id, textContent: p.title }))); which.hidden = HOME.plans.length < 2;
  which.onchange = () => { HOME.entry = which.value; openPlan(); };
}
draw(); words();
if (HOME) openPlan().catch(e => { console.error(e); $('pasteMsg').textContent = t().failed; });
