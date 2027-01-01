#pragma once
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>

// The plan as the sensor in Home Assistant tells it: its rooms with what is in them, and the values of the head. No LVGL
// and no ESPHome, so test/plan_test.cpp runs it on a computer.
//
// The sensor's attribute `plan` is a list of short texts (the app cuts each at 48 bytes), written by the macro in
// examples/tessera_floor_plan.jinja:
//   R|x|y|w|h|name                       a room, its place in percent of the picture; what follows is in it
//   T|temperature                        W|1 a window is open      A|1 airing helps      F|1 a heater without a setting heats
//   H|state|target|action|min|max|step   then @climate.entity
//   L|on|name  or  P|on|name             a lamp or a socket, then @its.entity
//   V|icon|tone|label|value              a value of the head (before the first room or after the last)
namespace esphome::floor_plan {

constexpr int MAX_ROOMS = 12, MAX_DEVICES = 32, MAX_VALUES = 6, MAX_KEYS = 14;

struct Heater {
  char entity[49] = "";
  bool there = false, on = false, heating = false;
  float target = NAN, low = 5, high = 30, step = 0.5f;
};

struct Room {
  char name[33] = "";
  float x = 0, y = 0, w = 0, h = 0;      // percent of the picture
  float temperature = NAN;
  int8_t window = -1, air = -1, flame = -1;   // 1 yes, 0 no, -1 the room has none
  Heater heater;
  bool inside(float px, float py) const { return px >= x && px < x + w && py >= y && py < y + h; }
};

struct Device {
  char entity[49] = "", name[33] = "";
  int8_t room = 0;
  bool lamp = true, there = false, on = false;
};

struct Value {
  char icon[16] = "", label[33] = "", value[33] = "";
  int8_t tone = 0;
};

// A copy of at most `size - 1` bytes that never ends inside a letter of two or more bytes.
inline void copy(char *to, size_t size, const std::string &from) {
  size_t n = from.size() < size ? from.size() : size - 1;
  if (n < from.size())
    while (n > 0 && (from[n] & 0xC0) == 0x80) --n;
  memcpy(to, from.data(), n);
  to[n] = 0;
}

struct Plan {
  Room room[MAX_ROOMS];
  Device device[MAX_DEVICES];
  Value value[MAX_VALUES];
  int rooms = 0, devices = 0, values = 0;
  uint32_t version = 0;      // rises with every reading

  void clear() {
    rooms = devices = values = 0;
    last_ = Last::NOTHING;
  }

  void line(const char *text) {
    if (!text || !*text) return;
    if (text[0] == '@') return entity(text + 1);
    if (text[1] != '|') return;
    std::string part[7];
    const int parts = text[0] == 'R' ? 6 : text[0] == 'H' ? 7 : text[0] == 'V' ? 5 : 3;
    split(text, part, parts);
    last_ = Last::NOTHING;
    switch (text[0]) {
      case 'R':
        if (rooms == MAX_ROOMS) return full();
        in_ = true;
        room[rooms] = Room{};
        room[rooms].x = number(part[1]), room[rooms].y = number(part[2]);
        room[rooms].w = number(part[3]), room[rooms].h = number(part[4]);
        copy(room[rooms].name, sizeof(Room::name), part[5]);
        ++rooms;
        return;
      case 'V': {
        if (values == MAX_VALUES) return;
        Value &v = value[values++];
        v = Value{};
        copy(v.icon, sizeof(v.icon), part[1]);
        v.tone = static_cast<int8_t>(atoi(part[2].c_str()));
        copy(v.label, sizeof(v.label), part[3]);
        copy(v.value, sizeof(v.value), part[4]);
        return;
      }
      default: break;
    }
    if (!rooms || !in_) return;
    Room &r = room[rooms - 1];
    switch (text[0]) {
      case 'T': r.temperature = number(part[1]); return;
      case 'W': r.window = part[1] == "1"; return;
      case 'A': r.air = part[1] == "1"; return;
      case 'F': r.flame = part[1] == "1"; return;
      case 'H': {
        Heater &h = r.heater;
        h.there = known(part[1]);
        h.on = h.there && part[1] != "off";
        h.target = number(part[2]);
        h.heating = h.on && (part[3] == "heating" || part[3] == "preheating");
        if (const float v = number(part[4]); std::isfinite(v)) h.low = v;
        if (const float v = number(part[5]); std::isfinite(v)) h.high = v;
        if (const float v = number(part[6]); std::isfinite(v) && v > 0) h.step = v;
        r.flame = h.heating;
        last_ = Last::HEATER;
        return;
      }
      case 'L':
      case 'P': {
        if (devices == MAX_DEVICES) return;
        Device &d = device[devices++];
        d = Device{};
        d.room = static_cast<int8_t>(rooms - 1);
        d.lamp = text[0] == 'L';
        d.there = known(part[1]);
        d.on = part[1] == "on";
        copy(d.name, sizeof(d.name), part[2]);
        last_ = Last::DEVICE;
        return;
      }
      default: return;
    }
  }

  // The room under a finger, in percent of the picture: the smallest, so a cupboard in a room can be a room too.
  int room_at(float x, float y) const {
    int best = -1;
    for (int i = 0; i < rooms; ++i)
      if (room[i].inside(x, y) && (best < 0 || room[i].w * room[i].h < room[best].w * room[best].h)) best = i;
    return best;
  }
  // Whether a room has lamps, and whether one is on.
  bool has_lamps(int r) const {
    for (int i = 0; i < devices; ++i)
      if (device[i].room == r && device[i].lamp) return true;
    return false;
  }
  bool lit(int r) const {
    for (int i = 0; i < devices; ++i)
      if (device[i].room == r && device[i].lamp && device[i].on) return true;
    return false;
  }

  static bool known(const std::string &state) { return !state.empty() && state != "unavailable" && state != "unknown" && state != "None"; }
  static float number(const std::string &s) {
    char *end = nullptr;
    const float v = strtof(s.c_str(), &end);
    return end == s.c_str() || !std::isfinite(v) ? NAN : v;
  }

 private:
  enum class Last : uint8_t { NOTHING, HEATER, DEVICE } last_ = Last::NOTHING;
  bool in_ = false;          // the room the lines belong to fitted
  void full() { in_ = false; }
  void entity(const char *id) {
    if (last_ == Last::HEATER && rooms) copy(room[rooms - 1].heater.entity, sizeof(Heater::entity), id);
    if (last_ == Last::DEVICE && devices) copy(device[devices - 1].entity, sizeof(Device::entity), id);
    last_ = Last::NOTHING;
  }
  // The last part takes what is left, so a name may hold the mark between the parts.
  static void split(const char *text, std::string *part, int parts) {
    for (int i = 0; i < parts; ++i) {
      const char *bar = i + 1 < parts ? strchr(text, '|') : nullptr;
      if (!bar) {
        part[i] = text;
        return;
      }
      part[i].assign(text, bar - text);
      text = bar + 1;
    }
  }
};

// "20,2°" or "21°": one decimal unless `whole` and it is a whole number, with the language's decimal mark.
inline std::string degrees(float v, char mark, bool whole) {
  if (!std::isfinite(v)) return "-";
  char out[16];
  const bool round = whole && std::fabs(v - std::round(v)) < 0.05f;
  snprintf(out, sizeof(out), round ? "%.0f°" : "%.1f°", static_cast<double>(v) + (v < 0 ? -1e-5 : 1e-5));
  for (char *c = out; *c; ++c)
    if (*c == '.') *c = mark;
  return out;
}

// The next set temperature for a tap on + or -: on the thermostat's own steps and within its range.
inline float stepped(const Heater &h, float now, int way) {
  const float next = std::round(now / h.step) * h.step + way * h.step;
  return next < h.low ? h.low : next > h.high ? h.high : next;
}

}  // namespace esphome::floor_plan
