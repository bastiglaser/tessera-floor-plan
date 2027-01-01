#include "floor_plan.h"
#include <algorithm>
#include <string>

namespace esphome::floor_plan {

using tessera::Font;
using tessera::Hue;
using tessera::Tone;
namespace ui = tessera::ui;

// Icons of Tessera's set (screen_manager/app/tile_icons.py).
constexpr uint32_t ICON_LAMP = 0xF0335, ICON_LAMP_OFF = 0xF0E4F, ICON_AIR = 0xF059D, ICON_WINDOW = 0xF05B1, ICON_MINUS = 0xF0374,
                   ICON_PLUS = 0xF0415, ICON_FLAME = 0xF0238, ICON_PLUG = 0xF06A5, ICON_HOME = 0xF02DC;
// The names a value of the head can give its icon.
struct Named {
  const char *name;
  uint32_t icon;
};
constexpr Named ICONS[] = {
    {"home", ICON_HOME},      {"power", 0xF0241},   {"energy", 0xF1901}, {"grid", 0xF0D3E},  {"temperature", 0xF050F},
    {"waste", 0xF0A79},       {"plant", 0xF0E66},   {"solar", 0xF0A72},  {"battery", 0xF12A3}, {"lamp", ICON_LAMP},
    {"air", ICON_AIR},        {"window", ICON_WINDOW}, {"heating", ICON_FLAME}, {"plug", ICON_PLUG},
};
uint32_t icon_of(const char *name) {
  for (const Named &n : ICONS)
    if (!strcmp(n.name, name)) return n.icon;
  return ICON_HOME;
}

// A dark plate, readable on a picture in both looks.
lv_obj_t *plate(lv_obj_t *parent, int radius) {
  lv_obj_t *b = ui::block(parent, theme::INSTRUMENT_LINE);
  lv_obj_set_style_radius(b, ui::px(radius), 0);
  return b;
}

// The plan: the values of the head, the picture, a shade over each room whose lamps are off, and a plate in each room
// with its temperature and what it does.
class PlanTile : public tessera::Tile {
 public:
  explicit PlanTile(FloorPlan *plugin) : plugin_(plugin) {}

  void create(const tessera::TileContext &c) override {
    tile_ = c.tile;
    plan_ = plugin_->plan_of(c.tile);
    ui::set_card_color(tessera::CardColor::INSTRUMENT);
    parent_ = c.parent;
    width_ = c.width, height_ = c.height;
    shape_ = c.options["shape"] | 70;
    shade_ = c.options["shade"] | 45;
    plates_ = c.options["plates"] | true;
    guide_ = c.options["guide"] | false;
    if (ui::pictures()) picture_ = ui::picture(c.parent);
    for (lv_obj_t *&s : dark_) {
      s = ui::block(c.parent, theme::INSTRUMENT);
      lv_obj_set_style_radius(s, ui::px(6), 0);
      lv_obj_set_style_bg_opa(s, static_cast<lv_opa_t>(shade_ * 255 / 100), 0);
      lv_obj_add_flag(s, LV_OBJ_FLAG_HIDDEN);
    }
    if (guide_) make_guide();
    for (Mark &m : mark_) {
      m.block = plate(c.parent, 8);
      lv_obj_set_style_bg_opa(m.block, LV_OPA_90, 0);
      m.value = ui::label(m.block, Font::TITLE, theme::INSTRUMENT_INK);
      lv_obj_set_style_text_align(m.value, LV_TEXT_ALIGN_CENTER, 0);
      for (lv_obj_t *&icon : m.icon) icon = ui::label(m.block, Font::ICON_SMALL, theme::INSTRUMENT_MUTED);
      lv_obj_add_flag(m.block, LV_OBJ_FLAG_HIDDEN);
    }
    for (Chip &k : chip_) {
      k.block = plate(c.parent, 11);
      k.icon = ui::label(k.block, Font::ICON_SMALL, theme::INSTRUMENT_MUTED);
      k.label = ui::label(k.block, Font::BODY, theme::INSTRUMENT_MUTED);
      k.value = ui::label(k.block, Font::TITLE, theme::INSTRUMENT_INK);
      lv_obj_add_flag(k.block, LV_OBJ_FLAG_HIDDEN);
    }
    // What to do while there is no plan yet.
    word_ = ui::label(c.parent, Font::BODY, theme::INSTRUMENT_MUTED);
    lv_obj_set_width(word_, c.width);
    lv_obj_set_style_text_align(word_, LV_TEXT_ALIGN_CENTER, 0);
    lv_obj_set_y(word_, (c.height - ui::line_height(Font::BODY)) / 2);
    ui::set_text(word_, plugin_->text("choose"));
    lay_out();
  }

  void on_state(JsonObjectConst data) override {
    if (data["wait"].is<const char *>()) {
      ui::set_text(word_, plugin_->text(!strcmp(data["wait"] | "", "too_large") ? "too_large" : "choose"));
      return;
    }
    if (!plan_) return;
    FloorPlan::read(*plan_, data);
    const char *address = data["attributes"]["entity_picture"] | "";
    if (picture_) ui::set_picture(picture_, address, tessera::Fit::COVER);
    ui::set_text(word_, plan_->rooms ? "" : plugin_->text(data["state"].is<const char *>() ? "no_rooms" : "choose"));
    paint();
  }

  void on_theme() override { paint(); }

  void on_tap() override {
    const tessera::Point p = tessera::tap_point();
    if (!plan_ || !plan_->rooms || p.x < 0 || p.y < top_ || box_w_ <= 0) return;
    int room = -1;
    for (int i = 0; i < plan_->rooms && room < 0; ++i) {
      const Mark &m = mark_[i];
      if (plates_ && p.x >= m.x && p.x < m.x + m.w && p.y >= m.y && p.y < m.y + m.h) room = i;
    }
    if (room < 0) room = plan_->room_at(100.0f * (p.x - box_x_) / box_w_, 100.0f * (p.y - box_y_) / box_h_);
    if (room < 0) return;
    plugin_->open_plan = plan_;
    plugin_->open_room = room;
    tessera::open_card(plugin_->plugin_id(), "room", "", tile_, plan_->room[room].name);
  }

 private:
  struct Mark {
    lv_obj_t *block = nullptr, *value = nullptr, *icon[3] = {};
    int x = 0, y = 0, w = 0, h = 0;
  };
  struct Chip {
    lv_obj_t *block = nullptr, *icon = nullptr, *label = nullptr, *value = nullptr;
  };

  // The head takes the rows its values need, the picture the largest box of its shape in what is left.
  void lay_out() {
    const int values = plan_ ? plan_->values : 0, gap = ui::px(4);
    const int h = ui::line_height(Font::BODY) + ui::line_height(Font::TITLE);
    const int fit = std::max(1, std::min(values, width_ / ui::px(132)));
    const int rows = height_ >= 4 * h ? (values + fit - 1) / fit : 0;
    const int columns = rows ? (values + rows - 1) / rows : 1;   // four values are two and two, not three and one
    const int w = (width_ - (columns - 1) * gap) / columns;
    for (int i = 0; i < MAX_VALUES; ++i) {
      Chip &k = chip_[i];
      if (i >= values || !rows) {
        lv_obj_add_flag(k.block, LV_OBJ_FLAG_HIDDEN);
        continue;
      }
      lv_obj_remove_flag(k.block, LV_OBJ_FLAG_HIDDEN);
      lv_obj_set_pos(k.block, i % columns * (w + gap), i / columns * (h + gap));
      lv_obj_set_size(k.block, w, h);
      lv_obj_set_pos(k.icon, ui::px(6), (h - ui::line_height(Font::ICON_SMALL)) / 2);
      const int x = ui::px(10) + ui::text_width(ui::icon(ICON_HOME), Font::ICON_SMALL);
      lv_obj_set_pos(k.label, x, 0);
      lv_obj_set_width(k.label, w - x - ui::px(3));
      lv_obj_set_pos(k.value, x, ui::line_height(Font::BODY));
      lv_obj_set_width(k.value, w - x - ui::px(3));
    }
    top_ = rows * (h + gap);
    const int room = height_ - top_;
    box_w_ = std::min(width_, room * 100 / shape_);
    box_h_ = box_w_ * shape_ / 100;
    box_x_ = (width_ - box_w_) / 2;
    box_y_ = top_ + (room - box_h_) / 2;
    if (picture_) {
      lv_obj_set_size(picture_, box_w_, box_h_);
      lv_obj_set_pos(picture_, box_x_, box_y_);
    }
    laid_ = values;
    if (guide_) place_guide();
  }

  void paint() {
    if (!plan_) return;
    if (plan_->values != laid_) lay_out();
    for (int i = 0; i < plan_->values; ++i) {
      const Value &v = plan_->value[i];
      ui::set_text(chip_[i].icon, ui::icon(icon_of(v.icon)));
      ui::set_text(chip_[i].label, v.label);
      ui::set_text(chip_[i].value, v.value);
      const Tone tone = v.tone == 1 ? Tone::ACCENT : v.tone == 2 ? Tone::BUSY : v.tone == 3 ? Tone::ALERT : v.tone == 4 ? Tone::GOOD : Tone::NORMAL;
      ui::set_tone(chip_[i].icon, tone, theme::INSTRUMENT_MUTED);
    }
    for (int i = 0; i < MAX_ROOMS; ++i) {
      const bool there = i < plan_->rooms;
      show(dark_[i], there && shade_ > 0 && plan_->has_lamps(i) && !plan_->lit(i));
      show(mark_[i].block, there && plates_);
      if (!there) continue;
      const Room &r = plan_->room[i];
      lv_obj_set_pos(dark_[i], at_x(r.x), at_y(r.y));
      lv_obj_set_size(dark_[i], box_w_ * r.w / 100, box_h_ * r.h / 100);
      paint_mark(mark_[i], r);
    }
  }

  // The temperature (the name where there is none) and under it the flame, orange while it heats, the wind, blue when airing
  // helps, and the window while it is open. Grey is at rest.
  void paint_mark(Mark &k, const Room &r) {
    const std::string words = std::isfinite(r.temperature) ? degrees(r.temperature, plugin_->mark(), false) : r.name;
    const uint32_t code[3] = {r.flame >= 0 ? ICON_FLAME : 0, r.air >= 0 ? ICON_AIR : 0, r.window == 1 ? ICON_WINDOW : 0};
    const int one = ui::text_width(ui::icon(ICON_FLAME), Font::ICON_SMALL), space = ui::px(2);
    int shown = 0;
    for (uint32_t c : code) shown += c != 0;
    const int icons = shown * one + std::max(0, shown - 1) * space;
    k.w = std::max(ui::text_width(words, Font::TITLE), icons) + ui::px(8);
    k.h = ui::line_height(Font::TITLE) + ui::px(2) + (shown ? ui::line_height(Font::ICON_SMALL) - ui::px(3) : 0);
    ui::set_text(k.value, words);
    lv_obj_set_pos(k.value, 0, ui::px(1));
    lv_obj_set_width(k.value, k.w);
    for (int n = 0, x = (k.w - icons) / 2; n < 3; ++n) {
      ui::set_text(k.icon[n], code[n] ? ui::icon(code[n]) : "");
      lv_obj_set_pos(k.icon[n], x, ui::line_height(Font::TITLE) - ui::px(1));
      if (code[n]) x += one + space;
    }
    r.flame == 1 ? ui::set_color(k.icon[0], Hue::ORANGE) : ui::set_color(k.icon[0], theme::INSTRUMENT_MUTED);
    r.air == 1 ? ui::set_color(k.icon[1], Hue::BLUE) : ui::set_color(k.icon[1], theme::INSTRUMENT_MUTED);
    ui::set_color(k.icon[2], Hue::ORANGE);
    k.x = std::clamp(at_x(r.x + r.w / 2) - k.w / 2, 0, std::max(0, width_ - k.w));
    k.y = std::clamp(at_y(r.y + r.h / 2) - k.h / 2, top_, std::max(top_, height_ - k.h));
    lv_obj_set_pos(k.block, k.x, k.y);
    lv_obj_set_size(k.block, k.w, k.h);
  }

  // Lines every ten percent with their numbers, to read off where a room is.
  void make_guide() {
    for (int i = 0; i < 18; ++i) {
      line_[i] = ui::block(parent_, theme::INSTRUMENT_INK);
      lv_obj_set_style_radius(line_[i], 0, 0);
      lv_obj_set_style_bg_opa(line_[i], LV_OPA_50, 0);
      number_[i] = plate(parent_, 3);
      lv_obj_t *word = ui::label(number_[i], Font::BODY, theme::INSTRUMENT_INK);
      const std::string percent = std::to_string((i % 9 + 1) * 10);
      ui::set_text(word, percent);
      lv_obj_set_pos(word, ui::px(2), 0);
      lv_obj_set_size(number_[i], ui::text_width(percent, Font::BODY) + ui::px(4), ui::line_height(Font::BODY));
    }
  }
  void place_guide() {
    for (int i = 0; i < 9; ++i) {
      const int x = at_x((i + 1) * 10), y = at_y((i + 1) * 10);
      lv_obj_set_pos(line_[i], x, box_y_);
      lv_obj_set_size(line_[i], 1, box_h_);
      lv_obj_set_pos(number_[i], x + ui::px(2), box_y_);
      lv_obj_set_pos(line_[9 + i], box_x_, y);
      lv_obj_set_size(line_[9 + i], box_w_, 1);
      lv_obj_set_pos(number_[9 + i], box_x_ + ui::px(2), y);
    }
  }

  static void show(lv_obj_t *part, bool on) {
    if (on) lv_obj_remove_flag(part, LV_OBJ_FLAG_HIDDEN);
    else lv_obj_add_flag(part, LV_OBJ_FLAG_HIDDEN);
  }
  int at_x(float percent) const { return box_x_ + static_cast<int>(box_w_ * percent / 100); }
  int at_y(float percent) const { return box_y_ + static_cast<int>(box_h_ * percent / 100); }

  FloorPlan *plugin_;
  Plan *plan_ = nullptr;
  int tile_ = -1, width_ = 0, height_ = 0, top_ = 0, box_x_ = 0, box_y_ = 0, box_w_ = 0, box_h_ = 0, shape_ = 70, shade_ = 45, laid_ = -1;
  bool plates_ = true, guide_ = false;
  lv_obj_t *parent_ = nullptr, *picture_ = nullptr, *word_ = nullptr, *dark_[MAX_ROOMS] = {}, *line_[18] = {}, *number_[18] = {};
  Mark mark_[MAX_ROOMS];
  Chip chip_[MAX_VALUES];
};

// A room: what it is like, its thermostat, its lamps and its sockets. A tap on a key switches it.
class RoomCard : public tessera::Card {
 public:
  explicit RoomCard(FloorPlan *plugin) : plugin_(plugin) {}

  void open(const tessera::CardContext &c) override {
    plan_ = plugin_->open_plan;
    room_ = plugin_->open_room;
    if (!plan_ || room_ < 0 || room_ >= plan_->rooms) return;
    const Room &r = plan_->room[room_];
    const int gap = ui::px(8);
    width_ = c.width;
    about_ = ui::label(c.parent, Font::BODY_LARGE, theme::MUTED);
    lv_obj_set_width(about_, c.width);
    int y = ui::line_height(Font::BODY_LARGE) + gap;
    if (r.heater.entity[0]) {
      heat_y_ = y, heat_h_ = ui::mm(10), side_ = ui::mm(13);
      lv_obj_t *ground = ui::block(c.parent, theme::TRACK);
      lv_obj_set_pos(ground, 0, y);
      lv_obj_set_size(ground, c.width, heat_h_);
      for (int i = 0; i < 2; ++i) {
        lv_obj_t *key = ui::block(c.parent, theme::KEY);
        lv_obj_set_pos(key, i ? c.width - side_ : 0, y);
        lv_obj_set_size(key, side_, heat_h_);
        ui::takes_taps(key);
        lv_obj_t *sign = ui::label(key, Font::ICON_SMALL, theme::INK);
        lv_obj_set_width(sign, side_);
        lv_obj_set_style_text_align(sign, LV_TEXT_ALIGN_CENTER, 0);
        lv_obj_set_pos(sign, 0, (heat_h_ - ui::line_height(Font::ICON_SMALL)) / 2);
        ui::set_text(sign, ui::icon(i ? ICON_PLUS : ICON_MINUS));
      }
      target_ = ui::label(c.parent, Font::BODY_LARGE, theme::INK);
      lv_obj_set_y(target_, y + (heat_h_ - ui::line_height(Font::BODY_LARGE)) / 2);
      flame_ = ui::label(c.parent, Font::ICON_SMALL, theme::SUBTLE);
      lv_obj_set_y(flame_, y + (heat_h_ - ui::line_height(Font::ICON_SMALL)) / 2);
      ui::set_text(flame_, ui::icon(ICON_FLAME));
      y += heat_h_ + gap;
    }
    // The lamps, a key for all of them when there are more, and the sockets.
    int lamps = 0;
    for (int i = 0; i < plan_->devices && keys_ < MAX_KEYS - 1; ++i)
      if (plan_->device[i].room == room_ && plan_->device[i].lamp) key_[keys_++].device = i, ++lamps;
    if (lamps > 1) key_[keys_++].device = ALL_OFF;
    for (int i = 0; i < plan_->devices && keys_ < MAX_KEYS; ++i)
      if (plan_->device[i].room == room_ && !plan_->device[i].lamp) key_[keys_++].device = i;
    const int least = ui::mm(7);
    int columns = 1;
    while (columns < 3 && keys_ && ((keys_ + columns - 1) / columns) * (least + gap) - gap > c.height - y) ++columns;
    if (keys_ > 4 && columns < 2) columns = 2;
    const int rows = (keys_ + columns - 1) / columns, w = (c.width - (columns - 1) * gap) / columns;
    const int h = rows ? std::clamp((c.height - y - (rows - 1) * gap) / rows, least, ui::mm(11)) : 0;
    for (int i = 0; i < keys_; ++i) {
      Key &k = key_[i];
      k.x = i % columns * (w + gap), k.y = y + i / columns * (h + gap), k.w = w, k.h = h;
      k.block = ui::block(c.parent, theme::TRACK);
      lv_obj_set_pos(k.block, k.x, k.y);
      lv_obj_set_size(k.block, w, h);
      ui::takes_taps(k.block);
      k.icon = ui::label(k.block, Font::ICON_SMALL, theme::INK);
      lv_obj_set_pos(k.icon, ui::px(10), (h - ui::line_height(Font::ICON_SMALL)) / 2);
      const int tx = ui::px(18) + ui::line_height(Font::ICON_SMALL);
      k.word = ui::label(k.block, Font::TITLE, theme::INK);
      lv_obj_set_pos(k.word, tx, (h - ui::line_height(Font::TITLE)) / 2);
      lv_obj_set_width(k.word, w - tx - ui::px(4));
    }
    paint();
  }

  void on_tick(uint32_t) override {
    if (!plan_) return;
    // A temperature that was asked for and never came goes back to what Home Assistant says.
    if (std::isfinite(asked_) && ++waited_ > 8) asked_ = NAN, paint();
    else if (plan_->version != seen_) paint();
  }
  void on_state(JsonObjectConst data) override {
    if (!plan_) return;
    if (data["attributes"]["plan"].is<JsonArrayConst>()) FloorPlan::read(*plan_, data);
    paint();
  }
  void on_theme() override { paint(); }

  bool tap_repeats() override { return true; }   // two lamps one after the other, or + four times
  void on_tap() override {
    if (!plan_ || room_ < 0 || room_ >= plan_->rooms) return;
    const tessera::Point p = tessera::tap_point();
    if (target_ && p.y >= heat_y_ && p.y < heat_y_ + heat_h_) {
      if (p.x < side_ || p.x >= width_ - side_) step(p.x < side_ ? -1 : 1);
      return;
    }
    for (int i = 0; i < keys_; ++i) {
      const Key &k = key_[i];
      if (p.x < k.x || p.x >= k.x + k.w || p.y < k.y || p.y >= k.y + k.h) continue;
      if (k.device != ALL_OFF) {
        const Device &d = plan_->device[k.device];
        if (d.there && d.entity[0]) tessera::wish(d.entity, tessera::Wish::ON_OFF, d.on ? "off" : "on");
        return;
      }
      JsonDocument doc;
      JsonArray list = doc["entity_id"].to<JsonArray>();
      for (int n = 0; n < keys_; ++n)
        if (key_[n].device != ALL_OFF) {
          const Device &d = plan_->device[key_[n].device];
          if (d.lamp && d.on) list.add(d.entity);
        }
      if (list.size()) tessera::action("homeassistant.turn_off", "", doc.as<JsonVariantConst>());
      return;
    }
  }

 private:
  static constexpr int ALL_OFF = -1;
  struct Key {
    lv_obj_t *block = nullptr, *icon = nullptr, *word = nullptr;
    int device = ALL_OFF, x = 0, y = 0, w = 0, h = 0;
  };

  void paint() {
    if (!plan_ || room_ < 0 || room_ >= plan_->rooms) return;
    seen_ = plan_->version;
    const Room &r = plan_->room[room_];
    ui::set_text(about_, about(r));
    if (target_) {
      const Heater &h = r.heater;
      if (std::isfinite(asked_) && std::fabs(asked_ - h.target) < 0.05f) asked_ = NAN;   // it came
      const float target = std::isfinite(asked_) ? asked_ : h.target;
      const std::string words = !h.there ? "-" : h.on ? degrees(target, plugin_->mark(), true) : plugin_->text("heating_off");
      const int icon = ui::text_width(ui::icon(ICON_FLAME), Font::ICON_SMALL) + ui::px(6);
      const int w = ui::text_width(words, Font::BODY_LARGE) + ui::px(2), x = (width_ - icon - w) / 2;
      ui::set_text(target_, words);
      lv_obj_set_x(flame_, x);
      lv_obj_set_x(target_, x + icon);
      lv_obj_set_width(target_, w);
      h.heating ? ui::set_color(flame_, Hue::ORANGE) : ui::set_color(flame_, theme::SUBTLE);
    }
    for (int i = 0; i < keys_; ++i) {
      Key &k = key_[i];
      if (k.device >= plan_->devices) continue;
      const Device *d = k.device == ALL_OFF ? nullptr : &plan_->device[k.device];
      const bool on = d && d->on;
      ui::set_fill(k.block, on ? Tone::ACCENT : Tone::NORMAL, theme::TRACK);
      ui::set_text(k.icon, ui::icon(!d ? ICON_LAMP_OFF : d->lamp ? ICON_LAMP : ICON_PLUG));
      ui::set_text(k.word, d ? d->name : plugin_->text("lamps_off"));
      for (lv_obj_t *l : {k.icon, k.word}) ui::set_color(l, on ? theme::ON_ACCENT : !d || d->there ? theme::INK : theme::SUBTLE);
    }
  }

  // + and -: a step of the thermostat's own, shown at once; + starts one that is off. Tessera sends it when the finger
  // rested, so four taps are one action.
  void step(int way) {
    const Heater &h = plan_->room[room_].heater;
    if (!h.there) return;
    if (!h.on) {
      if (way > 0) tessera::wish(h.entity, tessera::Wish::HVAC_MODE, "heat");
      return;
    }
    const float now = std::isfinite(asked_) ? asked_ : h.target;
    if (!std::isfinite(now)) return;
    asked_ = stepped(h, now, way);
    waited_ = 0;
    char value[16];
    snprintf(value, sizeof(value), "%.1f", static_cast<double>(asked_));
    tessera::wish(h.entity, tessera::Wish::TEMPERATURE, value);
    paint();
  }

  // "20,2° · Window closed · Airing helps"
  std::string about(const Room &r) const {
    std::string s;
    auto add = [&s](const std::string &part) { s += s.empty() ? part : " · " + part; };
    if (std::isfinite(r.temperature)) add(degrees(r.temperature, plugin_->mark(), false));
    if (!r.heater.entity[0] && r.flame >= 0) add(plugin_->text(r.flame ? "heating_on" : "heating_off"));
    if (r.window >= 0) add(plugin_->text(r.window ? "window_open" : "window_closed"));
    if (r.air == 1) add(plugin_->text("airing_helps"));
    return s.empty() && !keys_ ? plugin_->text("nothing_here") : s;
  }

  FloorPlan *plugin_;
  Plan *plan_ = nullptr;
  int room_ = -1, keys_ = 0, heat_y_ = 0, heat_h_ = 0, side_ = 0, width_ = 0, waited_ = 0;
  uint32_t seen_ = 0;
  float asked_ = NAN;
  Key key_[MAX_KEYS];
  lv_obj_t *about_ = nullptr, *target_ = nullptr, *flame_ = nullptr;
};

Plan *FloorPlan::plan_of(int tile) {
  int place = -1;
  for (int i = 0; i < MAX_PLANS; ++i) {
    if (plan_[i] && tile_[i] == tile) return plan_[i];
    if (!plan_[i] && place < 0) place = i;
  }
  if (place < 0) place = tile % MAX_PLANS;   // the layout changed often: the oldest place again
  if (!plan_[place]) plan_[place] = new Plan();
  plan_[place]->clear();
  tile_[place] = tile;
  return plan_[place];
}

void FloorPlan::read(Plan &plan, JsonObjectConst data) {
  plan.clear();
  for (JsonVariantConst line : data["attributes"]["plan"].as<JsonArrayConst>()) plan.line(line | "");
  plan.version++;
}

void FloorPlan::setup() {
  add_tile("plan", [this]() { return new PlanTile(this); });
  add_card("room", [this]() { return new RoomCard(this); });
}

}  // namespace esphome::floor_plan
