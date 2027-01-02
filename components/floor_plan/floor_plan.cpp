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
    plugin_->touch_timer(c.tile, c.options["touch"] | "");
    // Over the whole glass the picture lies behind everything; else it has its place under the head.
    ground_ = c.backdrop ? c.backdrop.room : c.parent;
    if (c.backdrop) glass_w_ = c.backdrop.width, glass_h_ = c.backdrop.height, in_x_ = c.backdrop.x, in_y_ = c.backdrop.y;
    if (ui::pictures()) {
      picture_ = ui::picture(ground_, c.backdrop ? tessera::Placeholder::NONE : tessera::Placeholder::BLOCK);
      if (c.backdrop) make_window();
    }
    for (lv_obj_t *&s : dark_) s = make_shade();
    for (lv_obj_t *&s : dark_part_) s = make_shade();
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
    for (Foot &f : foot_) {
      f.block = plate(c.parent, 11);
      f.icon = ui::label(f.block, Font::ICON_SMALL, theme::INSTRUMENT_MUTED);
      f.value = ui::label(f.block, Font::TITLE, theme::INSTRUMENT_INK);
      ui::takes_taps(f.block);
      lv_obj_add_flag(f.block, LV_OBJ_FLAG_HIDDEN);
    }
    for (Face &f : face_) {
      f.block = ui::block(c.parent, theme::INSTRUMENT_LINE);
      lv_obj_set_style_radius(f.block, LV_RADIUS_CIRCLE, 0);
      f.letter = ui::label(f.block, Font::TITLE, theme::INSTRUMENT_MUTED);
      lv_obj_set_style_text_align(f.letter, LV_TEXT_ALIGN_CENTER, 0);
      lv_obj_add_flag(f.block, LV_OBJ_FLAG_HIDDEN);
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
    if (window_) ui::set_picture(window_, address, tessera::Fit::COVER);
    ui::set_text(word_, plan_->rooms ? "" : plugin_->text(data["state"].is<const char *>() ? "no_rooms" : "choose"));
    paint();
  }

  void on_theme() override { paint(); }
  void on_tick(uint32_t) override {
    if (!glass_ || held() == drawn_) return;
    drawn_ = held();
    lv_obj_invalidate(glass_);
  }
  void on_picture(lv_obj_t *place, tessera::PictureState state) override {
    if (place == window_) lv_obj_invalidate(glass_);
  }

  void on_tap() override {
    const tessera::Point p = tessera::tap_point();
    if (!plan_ || !plan_->rooms || p.x < 0 || p.y < top_ || box_w_ <= 0) return;
    for (int i = 0; i < plan_->feet; ++i) {
      const Foot &f = foot_[i];
      if (p.x < f.x || p.x >= f.x + f.w || p.y < f.y || p.y >= f.y + f.h) continue;
      if (!strcmp(plan_->foot[i].icon, "lamp")) open(FloorPlan::ALL_LAMPS, plugin_->text("all_lamps"));
      return;
    }
    int room = -1;
    for (int i = 0; i < plan_->rooms && room < 0; ++i) {
      const Mark &m = mark_[i];
      if (plates_ && m.w && p.x >= m.x && p.x < m.x + m.w && p.y >= m.y && p.y < m.y + m.h) room = i;
    }
    if (room < 0) room = plan_->room_at(100.0f * (p.x - box_x_) / box_w_, 100.0f * (p.y - box_y_) / box_h_);
    if (room >= 0) open(room, plan_->room[room].name);
  }

 private:
  // Tessera 0.88 asks for the pictures of a tile that takes the page over as they lie on the glass, but looks for their
  // places from the tile's corner, so a place outside the tile's own room never gets its picture. All places of a tile
  // share one picture that starts at the glass's corner. So a second, tiny place inside the tile's room holds it, and
  // `glass_` draws the whole of it. It asks that place at each drawing and keeps no picture of its own.
  void make_window() {
    glass_ = ui::block(ground_, theme::INSTRUMENT);
    lv_obj_set_style_bg_opa(glass_, LV_OPA_TRANSP, 0);
    lv_obj_set_pos(glass_, 0, 0);
    lv_obj_set_size(glass_, glass_w_, glass_h_);
    lv_obj_add_event_cb(glass_, draw_glass, LV_EVENT_DRAW_MAIN, this);
    window_ = ui::picture(ground_, tessera::Placeholder::NONE);
    for (lv_obj_t *o : {window_, picture_}) lv_obj_set_style_radius(o, 0, 0);
  }
  const lv_image_dsc_t *held() const {
    lv_obj_t *image = window_ ? lv_obj_get_child(window_, 0) : nullptr;
    if (!image || !lv_obj_check_type(image, &lv_image_class) || lv_obj_has_flag(image, LV_OBJ_FLAG_HIDDEN)) return nullptr;
    return static_cast<const lv_image_dsc_t *>(lv_image_get_src(image));
  }
  static void draw_glass(lv_event_t *e) {
    auto *self = static_cast<PlanTile *>(lv_event_get_user_data(e));
    const lv_image_dsc_t *src = self->held();
    const int right = self->box_x_ + self->in_x_ + self->box_w_;
    if (!src || !src->header.w || !src->header.h || right <= 0) return;
    lv_draw_image_dsc_t d;
    lv_draw_image_dsc_init(&d);
    d.src = src;
    if (static_cast<int>(src->header.w) < right)   // a screen short of memory gets it smaller
      d.scale_x = d.scale_y = LV_SCALE_NONE * right / src->header.w;
    d.pivot = {0, 0};
    lv_area_t at;
    lv_obj_get_coords(self->glass_, &at);
    at.x2 = at.x1 + src->header.w - 1;
    at.y2 = at.y1 + src->header.h - 1;
    lv_draw_image(lv_event_get_layer(e), &d, &at);
  }

  lv_obj_t *make_shade() {
    lv_obj_t *s = ui::block(ground_, theme::INSTRUMENT);
    lv_obj_set_style_bg_opa(s, static_cast<lv_opa_t>(shade_ * 255 / 100), 0);
    lv_obj_add_flag(s, LV_OBJ_FLAG_HIDDEN);
    return s;
  }
  // The shade over one rectangle of a room. A room of more than one has square corners, so its parts meet without notches.
  void shade(lv_obj_t *s, int room, float x, float y, float w, float h, bool round) {
    show(s, shade_ > 0 && plan_->has_lamps(room) && !plan_->lit(room));
    lv_obj_set_style_radius(s, round ? ui::px(6) : 0, 0);
    lv_obj_set_pos(s, at_x(x) + in_x_, at_y(y) + in_y_);
    lv_obj_set_size(s, part_of(box_w_, w), part_of(box_h_, h));
  }

  void open(int room, const std::string &title) {
    plugin_->open_plan = plan_;
    plugin_->open_room = room;
    tessera::open_card(plugin_->plugin_id(), "room", "", tile_, title);
  }
  struct Foot {
    lv_obj_t *block = nullptr, *icon = nullptr, *value = nullptr;
    int x = 0, y = 0, w = 0, h = 0;
  };
  struct Face {
    lv_obj_t *block = nullptr, *letter = nullptr;
  };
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
      place_chip(k, i % columns * (w + gap), i / columns * (h + gap), w, h);
      lv_obj_set_pos(k.icon, ui::px(6), (h - ui::line_height(Font::ICON_SMALL)) / 2);
      const int x = ui::px(10) + ui::text_width(ui::icon(ICON_HOME), Font::ICON_SMALL);
      lv_obj_set_pos(k.label, x, 0);
      lv_obj_set_pos(k.value, x, ui::line_height(Font::BODY));
    }
    rows_ = rows, columns_ = columns;
    // The people stand at the end of the head's last row, and that row's values share what is left.
    const int people = plan_ ? plan_->people : 0, face = ui::px(30);
    if (people && !rows) top_ = face + gap;
    else top_ = rows * (h + gap);
    faces_ = people ? people * face + (people - 1) * ui::px(3) : 0;
    for (int i = 0; i < MAX_PEOPLE; ++i) {
      show(face_[i].block, i < people);
      if (i >= people) continue;
      lv_obj_set_size(face_[i].block, face, face);
      lv_obj_set_pos(face_[i].block, width_ - faces_ + i * (face + ui::px(3)), rows ? (rows - 1) * (h + gap) + (h - face) / 2 : 0);
      lv_obj_set_width(face_[i].letter, face);
      lv_obj_set_pos(face_[i].letter, 0, (face - ui::line_height(Font::TITLE)) / 2);
    }
    // The foot.
    const int feet = plan_ && height_ >= 4 * h ? plan_->feet : 0, fh = ui::px(32);
    for (int i = 0; i < MAX_FOOT; ++i) {
      Foot &f = foot_[i];
      show(f.block, i < feet);
      f.w = 0;
      if (i >= feet) continue;
      f.w = (width_ - (feet - 1) * gap) / feet, f.h = fh, f.x = i * (f.w + gap), f.y = height_ - fh;
      lv_obj_set_pos(f.block, f.x, f.y);
      lv_obj_set_size(f.block, f.w, f.h);
      lv_obj_set_pos(f.icon, ui::px(6), (fh - ui::line_height(Font::ICON_SMALL)) / 2);
      const int tx = ui::px(9) + ui::text_width(ui::icon(ICON_LAMP), Font::ICON_SMALL);
      lv_obj_set_pos(f.value, tx, (fh - ui::line_height(Font::TITLE)) / 2);
      lv_obj_set_width(f.value, f.w - tx - ui::px(3));
    }
    bottom_ = feet ? height_ - fh - gap : height_;
    if (glass_h_) {
      // As wide as the glass and on its lower edge; the head's last row may stand over it.
      const int room = glass_h_ - in_y_ - top_ / 2;
      box_w_ = std::min(glass_w_, room * 100 / shape_);
      box_h_ = box_w_ * shape_ / 100;
      box_x_ = (glass_w_ - box_w_) / 2 - in_x_;
      box_y_ = glass_h_ - box_h_ - in_y_;
    } else {
      const int room = bottom_ - top_;
      box_w_ = std::min(width_, room * 100 / shape_);
      box_h_ = box_w_ * shape_ / 100;
      box_x_ = (width_ - box_w_) / 2;
      box_y_ = top_ + (room - box_h_) / 2;
    }
    if (picture_) {
      lv_obj_set_size(picture_, box_w_, box_h_);
      lv_obj_set_pos(picture_, box_x_ + in_x_, box_y_ + in_y_);
    }
    if (window_) {
      lv_obj_set_size(window_, WINDOW, WINDOW);
      lv_obj_set_pos(window_, in_x_ + WINDOW, in_y_ + WINDOW);
    }
    laid_ = values, laid_feet_ = feet, laid_people_ = people;
    if (guide_) place_guide();
  }

  void place_chip(Chip &k, int x, int y, int w, int h) {
    lv_obj_set_pos(k.block, x, y);
    lv_obj_set_size(k.block, w, h);
    const int tx = ui::px(10) + ui::text_width(ui::icon(ICON_HOME), Font::ICON_SMALL);
    lv_obj_set_width(k.label, w - tx - ui::px(3));
    lv_obj_set_width(k.value, w - tx - ui::px(3));
  }

  // Beside the people there is less room, so each value of that row gets what its words need.
  void share_last_row() {
    if (!faces_ || !rows_) return;
    const int first = (rows_ - 1) * columns_, n = plan_->values - first, gap = ui::px(4);
    if (n <= 0) return;
    const int h = ui::line_height(Font::BODY) + ui::line_height(Font::TITLE), room = width_ - faces_ - n * gap;
    const int lead = ui::px(13) + ui::text_width(ui::icon(ICON_HOME), Font::ICON_SMALL);
    int need[MAX_VALUES] = {}, all = 0;
    for (int i = 0; i < n; ++i) {
      const Value &v = plan_->value[first + i];
      need[i] = lead + ui::px(3) + std::max(ui::text_width(v.label, Font::BODY), ui::text_width(v.value, Font::TITLE));
      all += need[i];
    }
    for (int i = 0, x = 0; i < n; ++i) {
      const int w = all > room ? need[i] * room / all : need[i] + (room - all) / n;
      place_chip(chip_[first + i], x, (rows_ - 1) * (h + gap), w, h);
      x += w + gap;
    }
  }

  static Tone tone_of(const Value &v) {
    return v.tone == 1 ? Tone::ACCENT : v.tone == 2 ? Tone::BUSY : v.tone == 3 ? Tone::ALERT : v.tone == 4 ? Tone::GOOD : Tone::NORMAL;
  }

  void paint() {
    if (!plan_) return;
    if (plan_->values != laid_ || plan_->feet != laid_feet_ || plan_->people != laid_people_) lay_out();
    share_last_row();
    for (int i = 0; i < plan_->feet; ++i) {
      ui::set_text(foot_[i].icon, ui::icon(icon_of(plan_->foot[i].icon)));
      ui::set_text(foot_[i].value, plan_->foot[i].value);
      ui::set_tone(foot_[i].icon, tone_of(plan_->foot[i]), theme::INSTRUMENT_MUTED);
    }
    for (int i = 0; i < plan_->people; ++i) {
      ui::set_text(face_[i].letter, plan_->person[i].letter);
      ui::set_fill(face_[i].block, plan_->person[i].home ? Tone::GOOD : Tone::NORMAL, theme::INSTRUMENT_LINE);
      ui::set_color(face_[i].letter, plan_->person[i].home ? theme::ON_ACCENT : theme::INSTRUMENT_MUTED);
    }
    for (int i = 0; i < plan_->values; ++i) {
      const Value &v = plan_->value[i];
      ui::set_text(chip_[i].icon, ui::icon(icon_of(v.icon)));
      ui::set_text(chip_[i].label, v.label);
      ui::set_text(chip_[i].value, v.value);
      ui::set_tone(chip_[i].icon, tone_of(v), theme::INSTRUMENT_MUTED);
    }
    for (int i = 0; i < MAX_ROOMS; ++i) {
      const bool there = i < plan_->rooms;
      const bool plated = there && plates_ && plan_->room[i].named != 0;
      show(mark_[i].block, plated);
      mark_[i].w = 0;
      if (!there) {
        show(dark_[i], false);
        continue;
      }
      const Room &r = plan_->room[i];
      shade(dark_[i], i, r.x, r.y, r.w, r.h, !plan_->has_parts(i));
      if (plated) paint_mark(mark_[i], r);
    }
    for (int i = 0; i < MAX_PARTS; ++i) {
      if (i >= plan_->parts) {
        show(dark_part_[i], false);
        continue;
      }
      const Part &p = plan_->part[i];
      shade(dark_part_[i], p.room, p.x, p.y, p.w, p.h, false);
    }
  }

  // The temperature (the name where there is none) and under it the flame, orange while it heats, the wind, blue when airing
  // helps, and the window while it is open. Grey is at rest.
  void paint_mark(Mark &k, const Room &r) {
    std::string words = std::isfinite(r.temperature) ? degrees(r.temperature, plugin_->mark(), false) : r.name;
    if (r.named == 1 && std::isfinite(r.temperature)) words = std::string(r.name) + " " + words;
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
    k.x = std::clamp(at_x(std::isfinite(r.plate_x) ? r.plate_x : r.x + r.w / 2) - k.w / 2, 0, std::max(0, width_ - k.w));
    k.y = std::clamp(at_y(std::isfinite(r.plate_y) ? r.plate_y : r.y + r.h / 2) - k.h / 2, top_, std::max(top_, bottom_ - k.h));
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
  int at_x(float percent) const { return box_x_ + part_of(box_w_, percent); }
  int at_y(float percent) const { return box_y_ + part_of(box_h_, percent); }

  FloorPlan *plugin_;
  Plan *plan_ = nullptr;
  int tile_ = -1, width_ = 0, height_ = 0, top_ = 0, box_x_ = 0, box_y_ = 0, box_w_ = 0, box_h_ = 0, shape_ = 70, shade_ = 45, laid_ = -1,
      laid_feet_ = 0, laid_people_ = 0, rows_ = 0, columns_ = 1, faces_ = 0, bottom_ = 0;
  int glass_w_ = 0, glass_h_ = 0, in_x_ = 0, in_y_ = 0;   // the glass, and where the tile's room lies in it
  static constexpr int WINDOW = 8;
  lv_obj_t *window_ = nullptr, *glass_ = nullptr;
  const void *drawn_ = nullptr;   // to see that another picture came; never read
  Foot foot_[MAX_FOOT];
  Face face_[MAX_PEOPLE];
  bool plates_ = true, guide_ = false;
  lv_obj_t *parent_ = nullptr, *ground_ = nullptr, *picture_ = nullptr, *word_ = nullptr, *dark_[MAX_ROOMS] = {}, *dark_part_[MAX_PARTS] = {}, *line_[18] = {}, *number_[18] = {};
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
    if (!there()) return;
    const bool all = room_ == FloorPlan::ALL_LAMPS;
    const int gap = ui::px(8);
    width_ = c.width;
    int y = 0;
    if (!all) {
      about_ = ui::label(c.parent, Font::BODY_LARGE, theme::MUTED);
      lv_obj_set_width(about_, c.width);
      y = ui::line_height(Font::BODY_LARGE) + gap;
    }
    if (!all && plan_->room[room_].heater.entity[0]) {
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
      if ((all || plan_->device[i].room == room_) && plan_->device[i].lamp) key_[keys_++].device = i, ++lamps;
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
    if (!there()) return;
    const tessera::Point p = tessera::tap_point();
    if (target_ && p.y >= heat_y_ && p.y < heat_y_ + heat_h_) {
      if (p.x < side_ || p.x >= width_ - side_) step(p.x < side_ ? -1 : 1);
      return;
    }
    for (int i = 0; i < keys_; ++i) {
      const Key &k = key_[i];
      if (p.x < k.x || p.x >= k.x + k.w || p.y < k.y || p.y >= k.y + k.h) continue;
      if (k.device != ALL_OFF) {
        if (k.device >= plan_->devices) return;   // the plan got shorter while the card is open
        const Device &d = plan_->device[k.device];
        if (d.there && d.entity[0]) tessera::wish(d.entity, tessera::Wish::ON_OFF, d.on ? "off" : "on");
        return;
      }
      JsonDocument doc;
      JsonArray list = doc["entity_id"].to<JsonArray>();
      for (int n = 0; n < plan_->devices; ++n)   // also the lamps the card has no key left for
        if (plan_->lamp_on(n, room_ == FloorPlan::ALL_LAMPS ? -1 : room_)) list.add(plan_->device[n].entity);
      if (list.size()) tessera::action("homeassistant.turn_off", "", doc.as<JsonVariantConst>());
      return;
    }
  }

 private:
  bool there() const { return plan_ && (room_ == FloorPlan::ALL_LAMPS || (room_ >= 0 && room_ < plan_->rooms)); }
  static constexpr int ALL_OFF = -1;
  struct Key {
    lv_obj_t *block = nullptr, *icon = nullptr, *word = nullptr;
    int device = ALL_OFF, x = 0, y = 0, w = 0, h = 0;
  };

  void paint() {
    if (!there()) return;
    seen_ = plan_->version;
    if (about_) ui::set_text(about_, about(plan_->room[room_]));
    if (target_) {
      const Heater &h = plan_->room[room_].heater;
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

// The tiles are made when their page is first shown, so the timer is kept in flash: a touch counts right after a
// restart. Only the tile that named it can take it back, not another plan tile without one.
void FloorPlan::touch_timer(int tile, const char *name) {
  if (!name[0] && (tile != touch_.tile || !touch_.timer[0])) return;
  if (tile == touch_.tile && !strncmp(touch_.timer, name, sizeof(touch_.timer) - 1)) return;
  touch_.tile = tile;
  snprintf(touch_.timer, sizeof(touch_.timer), "%s", name);
  kept_.save(&touch_);
}

// Once in a while is enough: the timer starts again with each, and a finger that types is one.
void FloorPlan::on_press() {
  const uint32_t now = millis();
  if (!touch_.timer[0] || (pressed_ && now - pressed_ < 3000)) return;
  pressed_ = now;
  tessera::action("timer.start", touch_.timer);
}

void FloorPlan::setup() {
  kept_ = global_preferences->make_preference<Touch>(0x464C5054);   // "FLPT"
  if (!kept_.load(&touch_)) touch_ = Touch{};
  touch_.timer[sizeof(touch_.timer) - 1] = 0;
  add_tile("plan", [this]() { return new PlanTile(this); });
  add_card("room", [this]() { return new RoomCard(this); });
}

}  // namespace esphome::floor_plan
