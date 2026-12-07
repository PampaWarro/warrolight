const _ = require('lodash');
const DeviceSerial = require('./devices/serial');
const DeviceUDP = require('./devices/udp');
const DeviceUDPWLED = require('./devices/udp-wled');
const LightDeviceUDPChunked = require("./devices/udp-chunked");
const lightsToDevices = require("./lightsToDevices");

function initDevicesFromConfig(outputDevices) {
  let devices = {};
  _.each(outputDevices, (deviceConfig, name) => {
    const {type, params} = deviceConfig;

    let device
    switch (type) {
      case 'serial':
        device = new DeviceSerial(params);
        break;
      case 'udp':
        device = new DeviceUDP(params);
        break;
      case 'udp-wled':
        device = new DeviceUDPWLED(params);
        break;
      case 'udp-chunked':
        device = new LightDeviceUDPChunked(params);
        break;
      default:
        throw new Error(`Invalid device type: ${type}`);
    }

    devices[name] = device;
  });
  return devices;
}

module.exports = class DeviceMultiplexer {
  constructor(setup) {
    this.numberOfLights = setup.lights;

    let devices = initDevicesFromConfig(setup.outputDevices)
    const { deviceNames, targetDevice, targetPosition, doubles, unmapped } = lightsToDevices(setup);

    doubles.forEach(([deviceName, i]) => {
      console.warn(
        `There are two devices being mapped to the same light (${deviceName} to ${i})`
      );
    });

    if (unmapped.length) {
      console.warn(
        "In the lights-devices mapping some light were not mapped to any device: ",
        JSON.stringify(unmapped)
      );
    }

    this.devices = deviceNames.map(name => devices[name]);
    this.targetDevice = targetDevice;
    this.targetPosition = targetPosition;
    // The wiring, for the programs that show it (debugLedNumbers).
    this.deviceNames = deviceNames;
    this.outputDevices = setup.outputDevices;
    this.stripOrder = setup.stripOrder;

    this.deviceStateArrays = this.devices.map(
        device => _.map(_.range(device.numberOfLights), i => [0, 0, 0]));

    this.statusCbk = () => null;

    // Report devices' states every 1s
    // TODO: clearInterval?
    setInterval(() => {
      this.statusCbk(
        _.map(devices, (d, name) => {
          return {
            status: d.status,
            deviceId: d.deviceId,
            lastFps: d.lastFps,
            metadata: d.metadata || {},
            // For the remote's connections panel.
            name,
            label: setup.outputDevices[name].label || null,
            lights: d.numberOfLights,
            address: d.remoteAddress || null
          };
        })
      );
    }, 1000);
  }

  onDeviceStatus(cbk) {
    this.statusCbk = cbk;
  }

  setLights(rgbArray) {
    for (let i = 0; i < rgbArray.length; i++) {
      const deviceIndex = this.targetDevice[i];
      const positionIndex = this.targetPosition[i];
      if (deviceIndex >= 0) {
        this.deviceStateArrays[deviceIndex][positionIndex] = rgbArray[i];
      }
    }

    for (let i = 0; i < this.devices.length; i++) {
      this.devices[i].setLights(this.deviceStateArrays[i]);
    }
  }
};
