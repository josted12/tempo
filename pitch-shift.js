// Osmose Music: the key of the recording up or down by semitones, at the same speed (Web Audio
// worklet). Two reading heads slide through a short delay line, faster or slower than the sound
// comes in, each faded in and out so the other takes over while it jumps back: the classic
// « delay line » pitch shifter, light enough for phones. 0 semitones: the sound goes through as is.

const WINDOW = 0.07 // seconds of sound each head reads before it jumps back

class PitchShift extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'semitones', defaultValue: 0, minValue: -12, maxValue: 12, automationRate: 'k-rate' }]
  }

  constructor() {
    super()
    this.size = 1 << 15
    this.lines = [new Float32Array(this.size), new Float32Array(this.size)]
    this.write = 0
    this.phase = 0
    this.window = Math.round(WINDOW * sampleRate)
  }

  read(line, at) {
    const mask = this.size - 1
    const i = Math.floor(at)
    const f = at - i
    return line[i & mask] * (1 - f) + line[(i + 1) & mask] * f
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0]
    const output = outputs[0]
    const semitones = parameters.semitones[0]
    const frames = output[0]?.length ?? 128
    if (!input || input.length === 0) return true
    if (Math.abs(semitones) < 0.01) {
      for (let c = 0; c < output.length; c++) output[c].set(input[Math.min(c, input.length - 1)])
      return true
    }
    // How fast the heads move against the sound: 1 − ratio of the frequencies.
    const ratio = Math.pow(2, semitones / 12)
    const step = (1 - ratio) / this.window
    const w = this.window
    const mask = this.size - 1
    for (let n = 0; n < frames; n++) {
      for (let c = 0; c < 2; c++) this.lines[c][this.write] = input[Math.min(c, input.length - 1)][n]
      // Each head's delay goes from 0 to the window (or back); the two are half a window apart.
      let p = this.phase + step
      p -= Math.floor(p)
      this.phase = p
      const q = (p + 0.5) % 1
      // Faded in and out (the two sum to 1), a little louder: the heads partly cancel each other.
      const g1 = 1.2 * Math.sin(Math.PI * p) ** 2
      const g2 = 1.2 * Math.sin(Math.PI * q) ** 2
      for (let c = 0; c < output.length; c++) {
        const line = this.lines[Math.min(c, 1)]
        output[c][n] = this.read(line, this.write - 1 - p * w) * g1 + this.read(line, this.write - 1 - q * w) * g2
      }
      this.write = (this.write + 1) & mask
    }
    return true
  }
}

registerProcessor('osmose-pitch-shift', PitchShift)
