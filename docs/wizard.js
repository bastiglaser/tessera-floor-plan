// The set-up page of the floor plan: rooms from Home Assistant, a picture drawn from them, and the sensor ready to use.
// Everything happens in this browser; nothing is sent anywhere.
'use strict';
// The same macro as examples/tessera_floor_plan.jinja (test/macro.sh holds them together).
const MACRO = "{%- macro _clean(text, length) -%}\n{{ (text | string | replace('|', '/') | replace('\\n', ' '))[:length] }}\n{%- endmacro -%}\n\n{%- macro plan(rooms, values=[], foot=[], people=[]) -%}\n{%- set ns = namespace(out=[]) -%}\n{%- for v in values[:6] -%}\n  {%- set ns.out = ns.out + ['V|' ~ v.icon | default('home') ~ '|' ~ v.tone | default(0) ~ '|' ~ _clean(v.label, 16) ~ '|' ~ _clean(v.value, 16)] -%}\n{%- endfor -%}\n{%- for v in foot[:4] -%}\n  {%- set ns.out = ns.out + ['B|' ~ v.icon | default('home') ~ '|' ~ v.tone | default(0) ~ '|' ~ _clean(v.value, 16)] -%}\n{%- endfor -%}\n{%- for p in people[:4] -%}\n  {%- set ns.out = ns.out + ['Z|' ~ (1 if is_state(p.entity, 'home') else 0) ~ '|' ~ _clean(p.letter, 1)] -%}\n{%- endfor -%}\n{%- for r in rooms[:12] -%}\n  {%- set at = r.at -%}\n  {%- set ns.out = ns.out + ['R|' ~ at[0] ~ '|' ~ at[1] ~ '|' ~ at[2] ~ '|' ~ at[3] ~ '|' ~ _clean(r.name, 24)] -%}\n  {%- for more in r.more | default([]) -%}\n    {%- set ns.out = ns.out + ['+|' ~ more[0] ~ '|' ~ more[1] ~ '|' ~ more[2] ~ '|' ~ more[3]] -%}\n  {%- endfor -%}\n  {%- if r.plate_at is defined -%}\n    {%- set ns.out = ns.out + ['M|' ~ r.plate_at[0] ~ '|' ~ r.plate_at[1]] -%}\n  {%- endif -%}\n  {%- if r.plate is defined -%}\n    {%- set ns.out = ns.out + ['N|' ~ (1 if r.plate == 'name' else 0)] -%}\n  {%- endif -%}\n  {%- set degrees = states(r.temperature) if r.temperature is defined else\n                    (state_attr(r.climate, 'current_temperature') if r.climate is defined else none) -%}\n  {%- if degrees | float(none) is not none -%}\n    {%- set ns.out = ns.out + ['T|' ~ degrees | float | round(1)] -%}\n  {%- endif -%}\n  {%- if r.window is defined -%}\n    {%- set windows = [r.window] if r.window is string else r.window -%}\n    {%- set ns.out = ns.out + ['W|' ~ (1 if windows | select('is_state', ['on', 'open']) | list else 0)] -%}\n  {%- endif -%}\n  {%- if r.air is defined -%}\n    {%- set air = states(r.air) -%}\n    {%- set ns.out = ns.out + ['A|' ~ (1 if air == 'on' or (r.air_when is defined and r.air_when in air) else 0)] -%}\n  {%- endif -%}\n  {%- if r.climate is defined -%}\n    {%- set c = r.climate -%}\n    {%- set ns.out = ns.out + ['H|' ~ states(c) ~ '|' ~ state_attr(c, 'temperature') ~ '|' ~ state_attr(c, 'hvac_action') ~ '|'\n                               ~ state_attr(c, 'min_temp') ~ '|' ~ state_attr(c, 'max_temp') ~ '|' ~ state_attr(c, 'target_temp_step'), '@' ~ c] -%}\n  {%- elif r.heater is defined -%}\n    {%- set ns.out = ns.out + ['F|' ~ (1 if is_state(r.heater, 'on') else 0)] -%}\n  {%- endif -%}\n  {%- for kind, list in [('L', r.lights | default({})), ('P', r.sockets | default({}))] -%}\n    {%- for name, id in list.items() -%}\n      {%- set ns.out = ns.out + [kind ~ '|' ~ states(id) ~ '|' ~ _clean(name, 24), '@' ~ id] -%}\n    {%- endfor -%}\n  {%- endfor -%}\n{%- endfor -%}\n{{ ns.out }}\n{%- endmacro -%}";
// What Home Assistant answers with its areas and what is in them. A switch counts when it is the device itself.
const ASK = `{%- set ns = namespace(a=[], v=[]) -%}
{%- for a in areas() -%}
{%- set e = area_entities(a) | reject('is_hidden_entity') | list -%}
{%- set n = namespace(l={}, p={}, c=[], t=[], w=[]) -%}
{%- for s in expand(e) if s.entity_id in e and s.state != 'unavailable' -%}
{%- set k = s.attributes.device_class | default('') -%}
{%- if s.domain == 'light' -%}{%- set n.l = dict(n.l, **{s.entity_id: s.name}) -%}
{%- elif s.domain == 'switch' and s.name in [device_attr(s.entity_id, 'name_by_user'), device_attr(s.entity_id, 'name')] -%}{%- set n.p = dict(n.p, **{s.entity_id: s.name}) -%}
{%- elif s.domain == 'climate' -%}{%- set n.c = n.c + [s.entity_id] -%}
{%- elif s.domain == 'sensor' and k == 'temperature' -%}{%- set n.t = n.t + [s.entity_id] -%}
{%- elif s.domain == 'binary_sensor' and k in ['window', 'door', 'opening'] -%}{%- set n.w = n.w + [s.entity_id] -%}
{%- endif -%}
{%- endfor -%}
{%- set ns.a = ns.a + [{'name': area_name(a), 'lights': n.l, 'sockets': n.p, 'climate': n.c, 'temperature': n.t, 'window': n.w}] -%}
{%- endfor -%}
{%- for s in states.sensor if s.attributes.device_class | default('') in ['power', 'energy', 'temperature', 'battery'] and s.state not in ['unavailable', 'unknown'] and not is_hidden_entity(s.entity_id) -%}
{%- set ns.v = ns.v + [[s.entity_id, s.name]] -%}
{%- endfor -%}
{{ {'floor_plan': 1, 'areas': ns.a, 'values': ns.v[:400]} | to_json }}`;

const WORDS = {
  en: {
    title: 'Set up your floor plan', intro: 'For the Tessera plugin Floor plan. Take your rooms from Home Assistant, put them in place, download. The page draws the 3D picture for you.',
    s1: '1. Get your rooms', s1p: 'Copy the question, open the template editor in Home Assistant, paste it there and copy the answer on the right back into the field. You can also skip this and add rooms by hand.',
    copy: 'Copy the question', copied: 'Copied', open: 'Open the template editor', paste: 'The answer from Home Assistant', bad: 'That is not the whole answer. Copy everything from the first { to the last }.', got: n => `${n} rooms taken over. Put them in place below.`, none: 'Home Assistant has no areas with lamps, thermostats or sensors. Add rooms by hand below.',
    s2: '2. Put the rooms in place', s2p: 'Drag a room to move it and drag its corner to change its size. Tap it to choose what it has. Lay the rooms against each other: the page draws walls and doors.',
    add: 'Add a room', own: 'Use my own picture', noPhoto: 'Draw the picture for me', room: 'Room', pick: 'Tap a room to change it.', name: 'Name', type: 'Furniture', lights: 'Lamps', climate: 'Thermostat', temperature: 'Temperature', window: 'Window', air: 'Says when to air (optional entity)', airWhen: 'Word in it that means yes (empty: on)', sockets: 'Sockets', careful: 'should this stay on?', nothing: 'none', more: 'Another entity', addOne: 'Add', remove: 'Remove this room', typed: 'Type an entity, such as light.kitchen', full: 'The plan holds 12 rooms.',
    types: { kitchen: 'Kitchen', bath: 'Bathroom', living: 'Living room', bed: 'Bedroom', child: "Child's room", office: 'Study', hall: 'Hall', empty: 'Empty' },
    s3: '3. Download', s3p: 'Choose up to six values to show above the plan, if you like.', value: 'Value', label: 'Label', icon: 'Icon', make: 'Make the picture and the sensor', noRooms: 'Add a room first.', dlPng: 'Picture', dlYaml: 'Sensor', badId: id => `This is not an entity: ${id}`, no3d: 'This browser cannot draw in 3D. Use your own picture, or another browser.',
    steps: s => ['Save both files. Put <code>floorplan.png</code> in <code>/config/www/</code> and <code>tessera_floor_plan.yaml</code> in <code>/config/packages/</code>. Make the folders if they are not there.', 'Only the first time, add this to <code>configuration.yaml</code> (with a <code>homeassistant:</code> already there, add the second line under it):<pre>homeassistant:\n  packages: !include_dir_named packages</pre>', 'Restart Home Assistant.', `In Tessera, add the plugin, place <b>Floor plan</b> on a page of its own, choose <code>sensor.tessera_floor_plan</code> and set the shape of the picture to <b>${s} %</b>.`],
    privacy: 'Everything happens in your browser. Nothing you enter leaves this page.' },
  de: {
    title: 'Grundriss einrichten', intro: 'Für das Tessera-Plugin Grundriss. Räume aus Home Assistant übernehmen, zurechtschieben, herunterladen. Das 3D-Bild zeichnet die Seite für dich.',
    s1: '1. Räume holen', s1p: 'Abfrage kopieren, den Vorlagen-Editor in Home Assistant öffnen, dort einfügen und die Antwort von rechts hier ins Feld kopieren. Du kannst das auch überspringen und Räume von Hand anlegen.',
    copy: 'Abfrage kopieren', copied: 'Kopiert', open: 'Vorlagen-Editor öffnen', paste: 'Antwort aus Home Assistant', bad: 'Das ist nicht die ganze Antwort. Kopiere alles von der ersten { bis zur letzten }.', got: n => `${n} Räume übernommen. Schieb sie unten zurecht.`, none: 'In Home Assistant hat kein Bereich Lampen, Thermostate oder Sensoren. Lege die Räume unten von Hand an.',
    s2: '2. Räume zurechtschieben', s2p: 'Raum ziehen zum Verschieben, an der Ecke ziehen für die Größe. Antippen, um auszuwählen, was er hat. Leg die Räume aneinander: Wände und Türen zeichnet die Seite.',
    add: 'Raum hinzufügen', own: 'Eigenes Bild verwenden', noPhoto: 'Bild zeichnen lassen', room: 'Raum', pick: 'Tippe einen Raum an, um ihn zu ändern.', name: 'Name', type: 'Einrichtung', lights: 'Lampen', climate: 'Thermostat', temperature: 'Temperatur', window: 'Fenster', air: 'Sagt, wann Lüften hilft (Entität, freiwillig)', airWhen: 'Wort darin, das Ja bedeutet (leer: on)', sockets: 'Steckdosen', careful: 'soll das anbleiben?', nothing: 'keins', more: 'Weitere Entität', addOne: 'Hinzufügen', remove: 'Diesen Raum entfernen', typed: 'Entität eintippen, etwa light.kueche', full: 'Der Grundriss fasst 12 Räume.',
    types: { kitchen: 'Küche', bath: 'Bad', living: 'Wohnzimmer', bed: 'Schlafzimmer', child: 'Kinderzimmer', office: 'Arbeitszimmer', hall: 'Flur', empty: 'Leer' },
    s3: '3. Herunterladen', s3p: 'Wenn du magst, wähle bis zu sechs Werte, die über dem Grundriss stehen.', value: 'Wert', label: 'Beschriftung', icon: 'Icon', make: 'Bild und Sensor erstellen', noRooms: 'Lege zuerst einen Raum an.', dlPng: 'Bild', dlYaml: 'Sensor', badId: id => `Das ist keine Entität: ${id}`, no3d: 'Dieser Browser kann nicht in 3D zeichnen. Nimm ein eigenes Bild oder einen anderen Browser.',
    steps: s => ['Beide Dateien speichern. <code>floorplan.png</code> nach <code>/config/www/</code> und <code>tessera_floor_plan.yaml</code> nach <code>/config/packages/</code> legen. Fehlende Ordner anlegen.', 'Nur beim ersten Mal in die <code>configuration.yaml</code> eintragen (gibt es <code>homeassistant:</code> schon, nur die zweite Zeile darunter):<pre>homeassistant:\n  packages: !include_dir_named packages</pre>', 'Home Assistant neu starten.', `In Tessera das Plugin hinzufügen, <b>Grundriss</b> auf eine eigene Seite legen, <code>sensor.tessera_floor_plan</code> wählen und die Form des Bildes auf <b>${s} %</b> stellen.`],
    privacy: 'Alles passiert in deinem Browser. Was du einträgst, verlässt diese Seite nicht.' } };

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const ENTITY = /^[a-z_]+\.[a-z0-9_]+$/;
const CAREFUL = /k(ü|ue)hl|gefrier|fridge|freezer|router|nas\b|server|wasch|wash|trockner|dryer|sp(ü|ue)l|dish|heiz|heat|pump|switch\b|aqua/i;
const ICONS = ['home', 'power', 'energy', 'grid', 'temperature', 'waste', 'plant', 'solar', 'battery', 'lamp', 'air', 'window', 'heating', 'plug'];
const KIND = [[/k(ü|ue)che|kitchen/i, 'kitchen'], [/bad|bath|wc|toil|dusch/i, 'bath'], [/schlaf|bedroom/i, 'bed'], [/kind|child|kid|nursery/i, 'child'], [/b(ü|ue)ro|arbeit|office|study/i, 'office'], [/flur|diele|hall|corridor|windfang|eingang|entr/i, 'hall'], [/wohn|ess|living|dining/i, 'living']];
const SHAPE = 70;   // the drawn picture: 1000 x 700

let lang = (navigator.language || 'en').startsWith('de') ? 'de' : 'en';
let rooms = [], picked = -1, known = { values: [] }, chosen = [], photo = null;
const t = () => WORDS[lang];

function words() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = t()[e.dataset.t]; });
  $('lang').textContent = lang === 'de' ? 'English' : 'Deutsch';
  $('done').hidden = true;
  panel(); values();
}

// ---- 1: the rooms of Home Assistant ----
function take(text) {
  let data;
  try { data = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch { return t().bad; }
  if (!data || !data.floor_plan || !Array.isArray(data.areas)) return t().bad;
  known = { values: Array.isArray(data.values) ? data.values : [] };
  const entries = o => Object.entries(o || {}).map(([id, name]) => ({ id, name: String(name), on: false }));
  rooms = data.areas.map(a => {
    const lights = entries(a.lights), names = new Set(lights.map(l => l.name));
    lights.forEach(l => { l.on = true; });
    return { name: String(a.name), type: (KIND.find(k => k[0].test(a.name)) || [0, 'empty'])[1], lights,
      sockets: entries(a.sockets).filter(s => !names.has(s.name)), climates: a.climate || [], temperatures: a.temperature || [], windows: a.window || [],
      climate: (a.climate || [])[0] || '', temperature: a.climate && a.climate.length ? '' : (a.temperature || [])[0] || '', window: (a.window || [])[0] || '', air: '', airWhen: '' };
  }).filter(r => r.lights.length || r.climate || r.window || r.temperature).slice(0, 12);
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
function draw() {
  const s = $('stage');
  s.style.aspectRatio = photo ? `${photo.width} / ${photo.height}` : '3 / 2';
  s.style.backgroundImage = photo ? `url(${photo.url})` : '';
  s.classList.toggle('photo', !!photo);
  s.replaceChildren(...rooms.map((r, i) => {
    const b = el('button', { type: 'button', className: 'room' + (i === picked ? ' sel' : ''), textContent: r.name });
    Object.assign(b.style, { left: r.x + '%', top: r.y + '%', width: r.w + '%', height: r.h + '%' });
    b.append(el('i'));
    b.onpointerdown = e => grab(e, i, e.target.tagName === 'I');
    b.onclick = () => { if (picked !== i) { picked = i; draw(); panel(); } };
    b.onkeydown = e => {
      const d = { ArrowLeft: [-2.5, 0], ArrowRight: [2.5, 0], ArrowUp: [0, -2.5], ArrowDown: [0, 2.5] }[e.key];
      if (!d) return;
      e.preventDefault(); place(r, e.shiftKey ? { w: r.w + d[0], h: r.h + d[1] } : { x: r.x + d[0], y: r.y + d[1] }); draw(); $('stage').children[i].focus();
    };
    return b;
  }));
}
function place(r, to) {
  const fix = photo ? v => Math.round(v * 2) / 2 : snap;
  if (to.w !== undefined) { r.w = Math.min(100 - r.x, Math.max(7.5, fix(to.w))); r.h = Math.min(100 - r.y, Math.max(7.5, fix(to.h))); }
  else { r.x = Math.min(100 - r.w, Math.max(0, fix(to.x))); r.y = Math.min(100 - r.h, Math.max(0, fix(to.y))); }
}
function grab(e, i, corner) {
  e.preventDefault();
  const box = $('stage').getBoundingClientRect(), r = rooms[i], from = { ...r }, sx = e.clientX, sy = e.clientY;
  if (picked !== i) { picked = i; panel(); }
  draw();
  const move = m => {
    const dx = (m.clientX - sx) / box.width * 100, dy = (m.clientY - sy) / box.height * 100;
    place(r, corner ? { w: from.w + dx, h: from.h + dy } : { x: from.x + dx, y: from.y + dy });
    const b = $('stage').children[i];
    Object.assign(b.style, { left: r.x + '%', top: r.y + '%', width: r.w + '%', height: r.h + '%' });
  };
  const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
}
function field(label, input) { const id = 'f' + Math.random().toString(36).slice(2); input.id = id; return [el('label', { htmlFor: id, textContent: label }), input]; }
function choose(list, value, set) {
  const s = el('select'); const all = value && !list.includes(value) ? [value, ...list] : list;
  s.append(el('option', { value: '', textContent: t().nothing }), ...all.map(v => el('option', { value: v, textContent: v })));
  s.value = value; s.onchange = () => set(s.value); return s;
}
// A list to choose from when Home Assistant named some, a field to type in otherwise.
function entity(list, value, set, hint) {
  if (list && list.length) return choose(list, value, set);
  const i = el('input', { value, placeholder: hint, autocapitalize: 'off', spellcheck: false }); i.oninput = () => set(i.value.trim()); return i;
}
function ticks(title, list, domain) {
  const out = [el('label', { textContent: title })];
  list.forEach(d => {
    const c = el('input', { type: 'checkbox', checked: d.on }); c.onchange = () => { d.on = c.checked; };
    const line = el('label', { className: 'tick' }, c, el('span', { textContent: d.name }));
    if (domain === 'switch' && CAREFUL.test(d.name)) line.append(el('small', { textContent: t().careful }));
    out.push(line);
  });
  const id = el('input', { placeholder: domain + '.…', ariaLabel: t().more, autocapitalize: 'off', spellcheck: false }), add = el('button', { type: 'button', textContent: t().addOne });
  add.onclick = () => { const v = id.value.trim(); if (!ENTITY.test(v)) { id.focus(); return; } list.push({ id: v, name: v.split('.')[1].replace(/_/g, ' '), on: true }); panel(); };
  const row = el('div', { className: 'row' }, id, add); row.style.flexWrap = 'nowrap'; out.push(row);
  return out;
}
function panel() {
  const p = $('panel'), r = rooms[picked];
  if (!r) { p.replaceChildren(el('p', { textContent: t().pick })); return; }
  const name = el('input', { value: r.name, maxLength: 24 });
  name.oninput = () => { r.name = name.value; const b = $('stage').children[picked]; if (b) b.firstChild.textContent = r.name || ' '; };
  const type = el('select'); Object.entries(t().types).forEach(([v, w]) => type.append(el('option', { value: v, textContent: w })));
  type.value = r.type; type.onchange = () => { r.type = type.value; };
  const gone = el('button', { type: 'button', textContent: t().remove }); gone.onclick = () => { rooms.splice(picked, 1); picked = -1; draw(); panel(); };
  const air = el('input', { value: r.air, placeholder: 'binary_sensor.…', autocapitalize: 'off', spellcheck: false }); air.oninput = () => { r.air = air.value.trim(); };
  const when = el('input', { value: r.airWhen }); when.oninput = () => { r.airWhen = when.value.trim(); };
  p.replaceChildren(...field(t().name, name), ...(photo ? [] : field(t().type, type)), ...ticks(t().lights, r.lights, 'light'),
    ...field(t().climate, entity(r.climates, r.climate, v => { r.climate = v; }, 'climate.…')), ...field(t().temperature, entity(r.temperatures, r.temperature, v => { r.temperature = v; }, 'sensor.…')),
    ...field(t().window, entity(r.windows, r.window, v => { r.window = v; }, 'binary_sensor.…')), ...ticks(t().sockets, r.sockets, 'switch'),
    ...field(t().air, air), ...field(t().airWhen, when), el('div', { className: 'row' }, gone));
}
// The values above the plan: a row for each, and an empty one to start the next.
function values() {
  const list = el('datalist', { id: 'sensors' }); known.values.forEach(([id, name]) => list.append(el('option', { value: id, label: name })));
  const rows = (chosen.length < 6 ? [...chosen, { id: '', label: '', icon: 'home' }] : chosen).map((v, i) => {
    const id = el('input', { value: v.id, placeholder: 'sensor.…', ariaLabel: t().value, autocapitalize: 'off', spellcheck: false }); id.setAttribute('list', 'sensors');
    const label = el('input', { value: v.label, placeholder: t().label, ariaLabel: t().label, maxLength: 16 });
    const icon = el('select', { ariaLabel: t().icon }); ICONS.forEach(n => icon.append(el('option', { textContent: n }))); icon.value = v.icon;
    id.onchange = () => {
      v.id = id.value.trim(); const found = known.values.find(k => k[0] === v.id);
      if (found && !v.label) v.label = String(found[1]).slice(0, 16);
      if (v.id && !chosen.includes(v)) chosen.push(v);
      if (!v.id) chosen = chosen.filter(c => c !== v);
      values();
    };
    label.oninput = () => { v.label = label.value; }; icon.onchange = () => { v.icon = icon.value; };
    const row = el('div', { className: 'row' }, id, label, icon); row.style.display = 'grid'; row.style.gridTemplateColumns = 'minmax(0,2fr) minmax(0,1.3fr) minmax(0,1fr)'; return row;
  });
  $('values').replaceChildren(list, ...rows);
}

// ---- 3: the picture ----
// The rooms in metres on a floor of 12 x 8, seen from above and a little from the front.
function picture() {
  const T = THREE, W = 1000, H = W * SHAPE / 100, scene = new T.Scene(), sky = new T.Color(0x0b1119); scene.background = sky;
  const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setSize(W, H); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.ACESFilmicToneMapping;
  const paint = c => new T.MeshStandardMaterial({ color: new T.Color(c).convertSRGBToLinear(), roughness: 0.85 });
  const box = (x, z, w, l, h, c, y = 0) => { const m = new T.Mesh(new T.BoxGeometry(w, h, l), paint(c)); m.position.set(x + w / 2, y + h / 2, z + l / 2); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
  const R = rooms.map(o => ({ type: o.type, x0: o.x * 0.12, z0: o.y * 0.08, x1: (o.x + o.w) * 0.12, z1: (o.y + o.h) * 0.08 }));
  const x0 = Math.min(...R.map(o => o.x0)), x1 = Math.max(...R.map(o => o.x1)), z0 = Math.min(...R.map(o => o.z0)), z1 = Math.max(...R.map(o => o.z1)), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  scene.add(new T.HemisphereLight(0xdfe8ff, 0x40382c, 0.45));
  const sun = new T.DirectionalLight(0xfff1dc, 0.75); sun.position.set(cx - 6, 12, cz - 7); sun.target.position.set(cx, 0, cz); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11 }); scene.add(sun, sun.target);
  box(cx - 20, cz - 16, 40, 32, 0.1, 0x4d6b45, -0.22);
  const FLOOR = { kitchen: 0xb9c2c9, bath: 0x9fb7bd, living: 0xb88a5a, bed: 0x8d99ab, child: 0x9aa79a, office: 0xc2a98b, hall: 0xa9835a, empty: 0xb3ada2 };
  R.forEach(o => { box(o.x0, o.z0, o.x1 - o.x0, o.z1 - o.z0, 0.12, 0x6b6f76, -0.12); box(o.x0, o.z0, o.x1 - o.x0, o.z1 - o.z0, 0.02, FLOOR[o.type]); furnish(o, box); });
  // Doors stand where two rooms share a wall; with halls in the home only to a hall, and for a room without one to any neighbour.
  const near = (a, b) => Math.abs(a - b) < 0.05, shared = [];
  R.forEach((a, i) => R.forEach((b, j) => {
    if (j <= i) return;
    const zs = [Math.max(a.z0, b.z0), Math.min(a.z1, b.z1)], xs = [Math.max(a.x0, b.x0), Math.min(a.x1, b.x1)];
    for (const x of [a.x0, a.x1]) if ((near(x, b.x0) || near(x, b.x1)) && zs[1] - zs[0] > 1.1) shared.push({ i, j, x, at: (zs[0] + zs[1]) / 2 });
    for (const z of [a.z0, a.z1]) if ((near(z, b.z0) || near(z, b.z1)) && xs[1] - xs[0] > 1.1) shared.push({ i, j, z, at: (xs[0] + xs[1]) / 2 });
  }));
  const hall = d => R[d.i].type === 'hall' || R[d.j].type === 'hall', reached = new Set(), doors = [];
  shared.filter(hall).forEach(d => { doors.push(d); reached.add(d.i).add(d.j); });
  shared.filter(d => !hall(d)).forEach(d => { if (!reached.has(d.i) || !reached.has(d.j)) { doors.push(d); reached.add(d.i).add(d.j); } });
  const wall = (fixed, a, b, upright) => {
    const cuts = doors.filter(d => near(upright ? d.x : d.z, fixed) && d.at > a && d.at < b).map(d => d.at).sort((p, q) => p - q);
    let from = a - 0.06;
    for (const c of [...cuts, null]) {
      const to = c === null ? b + 0.06 : c - 0.42;
      if (to - from > 0.03) upright ? box(fixed - 0.06, from, 0.12, to - from, 1.2, 0xf0ede7) : box(from, fixed - 0.06, to - from, 0.12, 1.2, 0xf0ede7);
      if (c !== null) from = c + 0.42;
    }
  };
  R.forEach(o => { wall(o.x0, o.z0, o.z1, true); wall(o.x1, o.z0, o.z1, true); wall(o.z0, o.x0, o.x1, false); wall(o.z1, o.x0, o.x1, false); });
  R.slice(0, 10).forEach(o => { const l = new T.PointLight(0xffd9a0, 0.5, 5.5, 1.6); l.position.set((o.x0 + o.x1) / 2, 1.9, (o.z0 + o.z1) / 2); scene.add(l); });
  // The camera steps back until the whole home is in the picture.
  const cam = new T.PerspectiveCamera(32, W / H, 0.1, 120), at = (x, y, z) => new T.Vector3(x, y, z).project(cam);
  for (let d = 5; d < 60; d += 0.25) {
    cam.position.set(cx, d * 0.9, cz + d * 0.42); cam.lookAt(cx, 0, cz); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    if ([x0, x1].every(x => [z0, z1].every(z => [0, 1.2].every(y => { const p = at(x, y, z); return Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.93; })))) break;
  }
  r.render(scene, cam);
  // Where each floor is on the picture, in percent: the middle line of its slanted sides.
  const places = R.map(o => {
    const px = (x, z) => { const p = at(x, 0, z); return [50 + 50 * p.x, 50 - 50 * p.y]; }, a = px(o.x0, o.z0), b = px(o.x1, o.z0), c = px(o.x1, o.z1), d = px(o.x0, o.z1);
    const left = (a[0] + d[0]) / 2, right = (b[0] + c[0]) / 2; return [left, a[1], right - left, d[1] - a[1]];
  });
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
const q = s => "'" + String(s).replace(/\\/g, '').replace(/'/g, "\\'").replace(/[{}%#\r\n|]/g, ' ').trim() + "'";
function sensor(places, stamp) {
  const list = rooms.map((r, i) => {
    const p = [`'name': ${q(r.name || t().room)}`, `'at': [${places[i].map(v => +v.toFixed(1)).join(', ')}]`];
    for (const k of ['temperature', 'climate', 'window', 'air']) if (r[k]) p.push(`'${k}': ${q(r[k])}`);
    if (r.air && r.airWhen) p.push(`'air_when': ${q(r.airWhen)}`);
    for (const k of ['lights', 'sockets']) {
      const used = {}; r[k].filter(d => d.on).forEach(d => { let n = d.name.slice(0, 24); while (used[n]) n += ' 2'; used[n] = d.id; });
      const all = Object.entries(used).map(([n, id]) => `${q(n)}: ${q(id)}`); if (all.length) p.push(`'${k}': {${all.join(', ')}}`);
    }
    return '  {' + p.join(', ') + '}';
  });
  const top = chosen.map(v => `  {'icon': ${q(v.icon)}, 'tone': ${{ power: 1, solar: 2, battery: 4 }[v.icon] || 0}, 'label': ${q(v.label || v.id.split('.')[1])}, 'value': states(${q(v.id)}, rounded=True, with_unit=True)}`);
  const body = MACRO + '\n{{ plan(rooms=[\n' + list.join(',\n') + '\n], values=[\n' + top.join(',\n') + '\n]) }}';
  return `# Made by the set-up page of the Tessera plugin Floor plan: https://github.com/bastiglaser/tessera-floor-plan
template:
  # The picture as an image entity. Home Assistant fetches the file from itself; Tessera cannot read /local/ directly.
  # With HTTPS on Home Assistant write https:// and add \`verify_ssl: false\`.
  - image:
      - name: Tessera floor plan picture
        unique_id: tessera_floor_plan_picture
        url: http://127.0.0.1:8123/local/floorplan.png?v=${stamp}
  - sensor:
      - name: Tessera floor plan
        unique_id: tessera_floor_plan
        icon: mdi:floor-plan
        state: "ok"
        picture: "{{ state_attr('image.tessera_floor_plan_picture', 'entity_picture') }}&v={{ states('image.tessera_floor_plan_picture') | as_timestamp(0) | int }}"
        attributes:
          plan: >-
${body.split('\n').map(l => l.trim() ? '            ' + l.trim() : '').filter(Boolean).join('\n')}

# The plan changes with every value in it, so keep it out of the database.
recorder:
  exclude:
    entities:
      - sensor.tessera_floor_plan
`;
}
function wrong() {
  const ids = [...chosen.map(v => v.id), ...rooms.flatMap(r => [r.climate, r.temperature, r.window, r.air, ...[...r.lights, ...r.sockets].filter(d => d.on).map(d => d.id)])];
  return ids.find(id => id && !ENTITY.test(id));
}
async function make() {
  const say = m => { $('makeMsg').textContent = m; };
  say(''); $('done').hidden = true;
  if (!rooms.length) return say(t().noRooms);
  const bad = wrong(); if (bad) return say(t().badId(bad));
  let canvas, places;
  if (photo) { canvas = photo.canvas; places = rooms.map(r => [r.x, r.y, r.w, r.h]); }
  else try { ({ canvas, places } = picture()); } catch (e) { console.error(e); return say(t().no3d); }
  const png = await new Promise(done => canvas.toBlob(done, 'image/png')), shape = Math.round(canvas.height / canvas.width * 100);
  const link = (id, blob) => { const a = $(id); if (a.href) URL.revokeObjectURL(a.href); a.href = URL.createObjectURL(blob); return a.href; };
  $('shot').src = link('dlPng', png);
  link('dlYaml', new Blob([sensor(places, Math.floor(Date.now() / 1000))], { type: 'text/yaml' }));
  $('steps').innerHTML = t().steps(shape).map(s => `<li>${s}</li>`).join('');   // the page's own words and one number
  $('done').hidden = false; $('done').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

$('lang').onclick = () => { lang = lang === 'de' ? 'en' : 'de'; words(); };
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(ASK); } catch { const a = el('textarea', { value: ASK }); document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); }
  $('copy').textContent = t().copied; setTimeout(() => { $('copy').textContent = t().copy; }, 1800);
};
$('paste').oninput = () => { const v = $('paste').value.trim(); $('pasteMsg').textContent = v ? take(v) : ''; };
$('add').onclick = () => {
  if (rooms.length >= 12) { $('makeMsg').textContent = t().full; return; }
  rooms.push({ name: `${t().room} ${rooms.length + 1}`, type: 'living', x: 35, y: 35, w: 30, h: 35, lights: [], sockets: [], climates: [], temperatures: [], windows: [], climate: '', temperature: '', window: '', air: '', airWhen: '' });
  picked = rooms.length - 1; draw(); panel();
};
$('file').onchange = () => {
  const f = $('file').files[0]; if (!f) return;
  const img = new Image(); img.onload = () => {
    const k = Math.min(1, 1200 / Math.max(img.width, img.height)), canvas = el('canvas', { width: Math.round(img.width * k), height: Math.round(img.height * k) });
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    photo = { canvas, width: canvas.width, height: canvas.height, url: canvas.toDataURL('image/jpeg', 0.8) }; $('noPhoto').hidden = false; draw(); panel();
  }; img.src = URL.createObjectURL(f);
};
$('noPhoto').onclick = () => { photo = null; $('file').value = ''; $('noPhoto').hidden = true; rooms.forEach(r => place(r, r)); draw(); panel(); };
$('make').onclick = make;
draw(); words();
