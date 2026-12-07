// The order of a box's outputs. OctoWS2811 drives 8 channels; the cables
// that leave a box may not be in channel order, so OUTPUT_ORDER lists the
// channel behind each cable gland, left to right. Output 1 leaves by the
// first gland, output 8 by the last: the server's frames and the startup
// count (output n lights n red LEDs) follow the glands.
//
// The rib box's glands read 3 4 2 1 8 7 6 5 on the startup count, so its
// envs build with -D OUTPUT_ORDER=3,4,2,1,8,7,6,5. Without it, outputs keep
// channel order.
#pragma once

#include <stddef.h>
#include <stdint.h>

#include <algorithm>

#ifndef OUTPUT_ORDER
#define OUTPUT_ORDER 1, 2, 3, 4, 5, 6, 7, 8
#endif  // OUTPUT_ORDER

namespace output_order {

static constexpr size_t kNumOutputs = 8;
static constexpr uint8_t kChannels[] = {OUTPUT_ORDER};
static_assert(sizeof(kChannels) == kNumOutputs,
              "OUTPUT_ORDER needs 8 channels, one per gland");

constexpr bool listsEveryChannelOnce() {
  for (size_t a = 0; a < kNumOutputs; ++a) {
    if (kChannels[a] < 1 || kChannels[a] > kNumOutputs) {
      return false;
    }
    for (size_t b = a + 1; b < kNumOutputs; ++b) {
      if (kChannels[a] == kChannels[b]) {
        return false;
      }
    }
  }
  return true;
}
static_assert(listsEveryChannelOnce(),
              "OUTPUT_ORDER must list the channels 1 to 8, each once");

// The channel (0 to 7) that output `output` (0 to 7) leaves by.
constexpr size_t channelOf(size_t output) { return kChannels[output] - 1; }

// Copies a frame, which comes in output order, onto the channels. A short
// frame fills the outputs it reaches; the rest keep their LEDs.
template <typename Led>
void copyFrame(const Led* frame, size_t length, Led* leds,
               size_t ledsPerOutput) {
  for (size_t output = 0; output < kNumOutputs; ++output) {
    const size_t start = output * ledsPerOutput;
    if (start >= length) {
      break;
    }
    const size_t count = std::min(ledsPerOutput, length - start);
    std::copy(frame + start, frame + start + count,
              leds + channelOf(output) * ledsPerOutput);
  }
}

}  // namespace output_order
