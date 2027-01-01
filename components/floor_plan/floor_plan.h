#pragma once
#include "esphome/core/component.h"
#include "esphome/core/preferences.h"
#include "esphome/components/smart_display/plugin_api.h"
#include "plan.h"

namespace esphome::floor_plan {

class FloorPlan : public Component, public tessera::Plugin {
 public:
  void setup() override;
  float get_setup_priority() const override { return setup_priority::DATA; }

  // The plan of a tile, kept as long as the screen runs: the card of a room reads it while the page may be gone.
  Plan *plan_of(int tile);
  // The tile's data into its plan.
  static void read(Plan &plan, JsonObjectConst data);
  char mark() const { return text("decimal_mark")[0]; }

  Plan *open_plan = nullptr;   // what the open card shows
  int open_room = -1;          // ALL_LAMPS: every lamp of the plan
  static constexpr int ALL_LAMPS = -2;

  // A finger on the screen starts this timer of Home Assistant, so what turns its pages by itself can wait.
  void on_press() override;
  void touch_timer(int tile, const char *name);   // the setting of a plan tile

 private:
  static constexpr int MAX_PLANS = 4;
  Plan *plan_[MAX_PLANS] = {};
  int tile_[MAX_PLANS] = {};
  uint32_t pressed_ = 0;
  struct Touch {
    int32_t tile = -1;
    char timer[49] = "";
  } touch_;
  ESPPreferenceObject kept_;
};

}  // namespace esphome::floor_plan
