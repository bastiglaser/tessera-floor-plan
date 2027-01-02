#pragma once
#include <memory>
#include "esphome/core/component.h"
#include "esphome/core/preferences.h"
#include "esphome/components/smart_display/plugin_api.h"
#include "plan.h"

namespace esphome::floor_plan {

class FloorPlan : public Component, public tessera::Plugin {
 public:
  void setup() override;
  float get_setup_priority() const override { return setup_priority::DATA; }

  // The tile's data into its plan.
  static void read(Plan &plan, JsonObjectConst data);
  char mark() const { return text("decimal_mark")[0]; }

  std::weak_ptr<Plan> open_plan;   // what the open card shows; its tile and the card own it
  int open_room = -1;          // ALL_LAMPS: every lamp of the plan
  static constexpr int ALL_LAMPS = -2;

  // A finger on the screen starts this timer of Home Assistant, so what turns its pages by itself can wait.
  void on_press() override;
  void touch_timer(int tile, const char *name);   // the setting of a plan tile

 private:
  uint32_t pressed_ = 0;
  struct Touch {
    int32_t tile = -1;
    char timer[49] = "";
  } touch_;
  ESPPreferenceObject kept_;
};

}  // namespace esphome::floor_plan
