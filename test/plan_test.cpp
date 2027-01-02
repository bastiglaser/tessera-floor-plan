#include "../components/floor_plan/plan.h"
using namespace esphome::floor_plan;
int bad = 0, n = 0;
#define OK(x) (++n, (x) ? 0 : (++bad, printf("FAILED %d: %s\n", __LINE__, #x)))
int main() {
  Plan p;
  for (const char *l : {"V|power|1|House now|139 W", "T|99", "R|10|20|30|40|Kitchen | diner", "T|20.17", "W|0", "A|1", "H|heat|21|heating|5|25|0.5", "@climate.kitchen",
                        "L|on|Ceiling", "@light.kitchen", "P|unavailable|Coffee", "@switch.coffee", "R|15|25|5|5|Pantry", "F|1", "X|1", "", "V|nope|9", "@stray.entity"}) p.line(l);
  p.line(nullptr);
  OK(p.rooms == 2 && p.devices == 2 && p.values == 2);
  OK(!strcmp(p.room[0].name, "Kitchen | diner")); OK(std::fabs(p.room[0].temperature - 20.17f) < 1e-3);
  OK(p.room[0].window == 0 && p.room[0].air == 1 && p.room[0].flame == 1); OK(!strcmp(p.room[0].heater.entity, "climate.kitchen"));
  OK(p.room[0].heater.on && p.room[0].heater.heating && p.room[0].heater.low == 5 && p.room[0].heater.high == 25);
  OK(p.device[0].on && p.device[0].lamp && !strcmp(p.device[0].entity, "light.kitchen")); OK(!p.device[1].there && !p.device[1].lamp && !strcmp(p.device[1].entity, "switch.coffee"));
  OK(!strcmp(p.value[0].value, "139 W") && p.value[0].tone == 1); OK(p.room[1].flame == 1 && !p.room[1].heater.entity[0]);
  OK(p.room_at(12, 22) == 0); OK(p.room_at(17, 27) == 1); OK(p.room_at(90, 90) == -1); OK(p.has_lamps(0) && p.lit(0) && !p.has_lamps(1));
  p.clear(); OK(p.rooms == 0); p.line("L|on|lost"); OK(p.devices == 0);
  for (int i = 0; i < 20; ++i) { p.line("R|0|0|1|1|x"); p.line("L|on|y"); p.line("@light.y"); }
  OK(p.rooms == MAX_ROOMS); OK(p.devices == MAX_ROOMS);      // a room too many takes nothing with it
  for (int i = 0; i < 60; ++i) p.line("V|a|1|b|c"); OK(p.values == MAX_VALUES);
  p.clear(); p.line("R|a|b|c|d|Küche"); OK(p.room_at(0, 0) == -1); for (int i = 0; i < 40; ++i) p.line("L|on|y"); OK(p.devices == MAX_DEVICES);
  p.clear(); p.line("R|0|0|9|9|x"); p.line("H|off|20|off|None|None|None"); OK(!p.room[0].heater.on && p.room[0].heater.low == 5 && p.room[0].heater.step == 0.5f);
  char small[5]; copy(small, sizeof(small), "abcü"); OK(!strcmp(small, "abc")); copy(small, sizeof(small), "abü"); OK(!strcmp(small, "abü"));
  OK(degrees(20.17f, ',', false) == "20,2°"); OK(degrees(21, '.', true) == "21°"); OK(degrees(21, '.', false) == "21.0°"); OK(degrees(20.5f, '.', true) == "20.5°"); OK(degrees(NAN, '.', true) == "-");
  Heater h; OK(stepped(h, 21, 1) == 21.5f); OK(stepped(h, 30, 1) == 30); OK(stepped(h, 5, -1) == 5); h.step = 1; OK(stepped(h, 20.4f, 1) == 21);
  p.clear(); for (const char *l : {"B|lamp|2|3 on", "Z|1|B", "Z|0|M", "R|0|0|50|50|Hall", "N|1", "M|20|30", "+|50|0|10|90", "R|60|0|9|9|Shed", "N|0", "T|3"}) p.line(l);
  OK(p.feet == 1 && !strcmp(p.foot[0].value, "3 on") && p.foot[0].tone == 2); OK(p.people == 2 && p.person[0].home && !p.person[1].home && !strcmp(p.person[1].letter, "M"));
  OK(p.room[0].named == 1 && p.room[0].plate_x == 20 && p.room[0].plate_y == 30); OK(p.room_at(55, 80) == 0 && p.room_at(10, 80) == -1 && p.room_at(61, 1) == 1); OK(p.room[1].named == 0 && std::isnan(p.room[1].plate_x));
  for (int i = 0; i < 20; ++i) { p.line("B|a|0|b"); p.line("Z|1|x"); p.line("+|0|0|1|1"); } OK(p.feet == MAX_FOOT && p.people == MAX_PEOPLE && p.parts == MAX_PARTS);
  p.clear(); for (const char *l : {"R|0|0|9|9|a", "+|9|0|9|9", "L|on|1", "@light.1", "R|20|0|9|9|b", "L|on|2", "@light.2", "L|off|3", "@light.3", "P|on|4", "@switch.4", "L|on|5"}) p.line(l);
  OK(p.has_parts(0) && !p.has_parts(1)); OK(p.lamp_on(0, -1) && p.lamp_on(1, -1) && !p.lamp_on(2, -1) && !p.lamp_on(3, -1) && !p.lamp_on(4, -1)); OK(p.lamp_on(0, 0) && !p.lamp_on(1, 0));
  OK(part_of(480, 50) == 240 && part_of(480, NAN) == 0 && part_of(480, 1e30f) == 1440 && part_of(480, -1e30f) == -960);
  h = Heater{}; h.step = 1e-30f; OK(std::fabs(stepped(h, 21, 1) - 21.1f) < 1e-3);
  p.clear(); for (const char *l : {"R|0|0|9|9|x", "L|on|long", "", "L|on|y", "@light.y"}) p.line(l); OK(p.devices == 2 && !p.device[0].entity[0] && !strcmp(p.device[1].entity, "light.y"));
  printf("%d checks, %d failed\n", n, bad); return bad != 0;
}
