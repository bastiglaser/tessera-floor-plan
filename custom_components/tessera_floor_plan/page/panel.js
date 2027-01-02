// The page in Home Assistant's sidebar: the set-up page in a frame of its own, and what it may ask of Home Assistant.
// wizard.js finds this as `HOME`.
const BASE = new URL('.', import.meta.url).href;

class TesseraFloorPlanPanel extends HTMLElement {
  set hass(hass) { this._hass = hass; this.start(); }
  connectedCallback() { this.start(); }
  disconnectedCallback() { this.replaceChildren(); this.started = false; }

  async start() {
    if (this.started || !this._hass || !this.isConnected) return;
    this.started = true;
    const frame = Object.assign(document.createElement('iframe'), { title: 'Floor plan', src: `${BASE}index.html` });
    frame.style.cssText = 'display:block;border:0;width:100%;height:100vh;height:100dvh';
    try { frame.home = await this.home(); } catch (e) { this.textContent = String((e && e.message) || e); this.started = false; return; }
    if (this.isConnected) this.replaceChildren(frame);
  }

  async home() {
    const ask = message => this._hass.callWS(message), plans = () => ask({ type: 'tessera_floor_plan/plans' });
    let kept = [], keptAt = 0;
    const first = await plans();
    const home = {
      plans: first, entry: (first[0] || {}).entry_id, language: this._hass.language || 'en', dark: !!(this._hass.themes && this._hass.themes.darkMode),
      menu: () => this.dispatchEvent(new CustomEvent('hass-toggle-menu', { bubbles: true, composed: true })),
      // A template's answer; a list or an object comes as its own text.
      ask: template => this._hass.callApi('POST', 'template', { template }).then(a => typeof a === 'string' ? a : JSON.stringify(a)),
      // Every entity a person sees, by name, with its area behind it.
      entities: () => {
        if (Date.now() - keptAt < 5000) return kept;
        const { states, entities = {}, devices = {}, areas = {} } = this._hass;
        kept = Object.values(states).filter(s => !(entities[s.entity_id] || {}).hidden).map(s => {
          const e = entities[s.entity_id] || {}, area = areas[e.area_id || (devices[e.device_id] || {}).area_id], name = String(s.attributes.friendly_name || s.entity_id);
          return { id: s.entity_id, domain: s.entity_id.split('.')[0], name, label: area ? `${name} · ${area.name}` : name, kind: s.attributes.device_class || '', unit: s.attributes.unit_of_measurement || '' };
        }).sort((a, b) => a.label.localeCompare(b.label));
        keptAt = Date.now();
        return kept;
      },
      load: async () => {
        const plan = (await plans()).find(p => p.entry_id === home.entry) || {}, image = plan.stamp && this._hass.states[plan.image];
        // Of two pictures the image shows a mixture, so the page asks for both as they were saved.
        if (plan.two) {
          const got = await ask({ type: 'tessera_floor_plan/pictures', entry_id: home.entry }), url = raw => raw && `data:image/${raw.startsWith('iVBOR') ? 'png' : 'jpeg'};base64,${raw}`;
          return { design: plan.design, picture: url(got.picture), dark: url(got.dark) || 'data:,' };
        }
        return { design: plan.design, picture: image && `${image.attributes.entity_picture}&v=${plan.stamp}` };
      },
      save: what => ask({ type: 'tessera_floor_plan/save', entry_id: home.entry, ...what }),
    };
    return home;
  }
}
customElements.define('tessera-floor-plan-panel', TesseraFloorPlanPanel);
