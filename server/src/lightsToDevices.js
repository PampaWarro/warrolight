const _ = require("lodash");

// Which device, and which of its lights, each light of a setup goes to.
// targetDevice[i] is an index into deviceNames, or -1 for a light that no
// device drives; targetPosition[i] is the light's index on that device.
// doubles lists the lights mapped twice (the first mapping wins), unmapped
// the lights no device drives.
module.exports = function lightsToDevices(setup) {
  const deviceNames = _.keys(setup.outputDevices);
  const namesToIndex = {};
  deviceNames.forEach((name, i) => {
    namesToIndex[name] = i;
  });
  const lightToDevice = new Array(setup.lights);
  const doubles = [];

  // For each segment, save that light 'i' of the strip corresponds to light 'j' of device 'deviceName'
  _.each(setup.lightsToDevicesMapping, ({ from, to, baseIndex, deviceName, reverse }) => {
    for (let i = from; i < to; i++) {
      let rangeOffset = i - from;
      let j = reverse ? Math.abs(to - from - rangeOffset - 1 + (baseIndex || 0)) : Math.abs(rangeOffset + (baseIndex || 0));

      if (!lightToDevice[i]) {
        lightToDevice[i] = [namesToIndex[deviceName], j];
      } else {
        doubles.push([deviceName, i]);
      }
    }
  });

  const unmapped = [];
  const targetDevice = [];
  const targetPosition = [];
  for (let i = 0; i < setup.lights; i++) {
    if (!lightToDevice[i]) {
      unmapped.push(i);
      // -1 indicates to the multiplexer that that light can be ignored
      lightToDevice[i] = [-1, 0];
    }
    targetDevice[i] = lightToDevice[i][0];
    targetPosition[i] = lightToDevice[i][1];
  }

  return { deviceNames, targetDevice, targetPosition, doubles, unmapped };
};
