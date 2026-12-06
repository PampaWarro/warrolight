const EventEmitter = require("events");
const rtaudio = require("rtaudio");

// Without an input device (the Joya Mac mini has no microphone) every start
// fails, so retries slow down from 1 s to one every 30 s, one line each,
// instead of a stack trace every second that buries the server log.
const FIRST_RETRY_MS = 1000;
const MAX_RETRY_MS = 30000;

function convertFrame(frame) {
  return {
    sampleRate: frame.sampleRate,
    samples: frame.samples,
    bassMax: frame.bass.normalizedPeak,
    bassAvg: frame.bass.normalizedRms,
    bassRms: frame.bass.normalizedRms,
    bassPeakDecay: frame.bass.normalizedPeakMid,
    bassFastPeakDecay: frame.bass.normalizedPeakFast,
    midMax: frame.mid.normalizedPeak,
    midAvg: frame.mid.normalizedRms,
    midRms: frame.mid.normalizedRms,
    midPeakDecay: frame.mid.normalizedPeakMid,
    midFastPeakDecay: frame.mid.normalizedPeakFast,
    highMax: frame.high.normalizedPeak,
    highAvg: frame.high.normalizedRms,
    highRms: frame.high.normalizedRms,
    highPeakDecay: frame.high.normalizedPeakMid,
    highFastPeakDecay: frame.high.normalizedPeakFast,
    fft: frame.fft,
    slowFft: frame.fft,
    highPeakDecayNoBass: Math.max(
      0,
      frame.high.normalizedPeakMid - frame.bass.normalizedPeakMid
    ),
    midPeakDecayNoBass: Math.max(
      0,
      frame.mid.normalizedPeakMid - frame.bass.normalizedPeakMid
    ),
    highRmsNoBass: Math.max(
      0,
      frame.high.normalizedRmsMid,
      -frame.bass.normalizedRmsMid
    ),
    midRmsNoBass: Math.max(
      0,
      frame.mid.normalizedRmsMid - frame.bass.normalizedRmsMid
    ),
    max: frame.normalizedPeak,
    rms: frame.normalizedRms,
    slowRms: frame.normalizedRmsMid,
    peakDecay: frame.normalizedPeakMid,
    fastPeakDecay: frame.normalizedPeakFast,
  };
}

class AudioInput extends EventEmitter {
  constructor(options) {
    super();
    this._sampleRate = options.sampleRate || 48000;
    this._deviceIndex = options.deviceIndex || undefined;
    this._running = false;
    this._startRetryMs = FIRST_RETRY_MS;
  }

  start() {
    if (this._running) {
      throw "Already running";
    }
    this._doStart();
  }

  stop() {
    if (this._rtaudioStream) {
      throw "Can't stop audio stream that never started";
    }
    this._running = false;
    if (this._retryTimeout) {
      clearTimeout(this._retryTimeout);
    }
    this._rtaudioStream.stop();
    this._rtaudioStream = null;
  }

  _doStart() {
    this._running = true;
    this._rtaudioStream = new rtaudio.InputStream({
      device: this._deviceIndex,
      sampleRate: this._sampleRate,
      callback: this._rtaudioStreamCallback.bind(this),
    });
    try {
      this._rtaudioStream.start();
      this._startRetryMs = FIRST_RETRY_MS;
    } catch (err) {
      if (this._running) {
        this._attemptRetry("start", err, this._startRetryMs);
        this._startRetryMs = Math.min(this._startRetryMs * 2, MAX_RETRY_MS);
      }
    }
  }

  _rtaudioStreamCallback(err, frame) {
    if (err) {
      if (this._running) {
        this._attemptRetry("callback", err, FIRST_RETRY_MS);
      }
      return;
    }
    this.emit("audioframe", convertFrame(frame));
  }

  _attemptRetry(stage, err, delayMs) {
    const reason = err && err.message ? err.message : err;
    console.error(`rtaudio ${stage} error: ${reason}. Retrying audio in ${delayMs / 1000}s`);
    if (this._retryTimeout) {
      clearTimeout(this._retryTimeout);
    }
    this._retryTimeout = setTimeout(this._doStart.bind(this), delayMs);
  }
}

module.exports = {
  AudioInput,
  listDevices: rtaudio.getDevices,
};
