// The audio graph. Every track gets a Channel; the master bus runs through the WEATHER (filter, storm sends,
// crusher) and a glue/limit stage. A Tap on the master records takes; a second Tap records the microphone.
import { encodeWav } from '../lib/wav.js';
import { micSession } from '../lib/speaker.js';

export const SR = 48000;

export class Channel {
  constructor(eng, id) {
    const c = eng.ctx;
    this.id = id; this.eng = eng;
    this.input = c.createGain();
    this.fader = c.createGain();
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000; this.lp.Q.value = 0.5;
    this.pan = c.createStereoPanner();
    this.revSend = c.createGain(); this.revSend.gain.value = 0;
    this.dlySend = c.createGain(); this.dlySend.gain.value = 0;
    this.meter = c.createAnalyser(); this.meter.fftSize = 512;
    this.input.connect(this.fader).connect(this.lp).connect(this.pan);
    this.pan.connect(eng.bus); this.pan.connect(this.revSend).connect(eng.revIn); this.pan.connect(this.dlySend).connect(eng.dlyIn);
    this.pan.connect(this.meter);
    this.buf = new Float32Array(512);
    this.level = 0;
  }
  set(p, t, tc = 0.03) {
    // only touch params that actually moved, so a 20 Hz stream of orb drags doesn't pile up automation events
    this.last ??= {};
    const go = (k, param, v) => { if (v === undefined || this.last[k] === v) return; this.last[k] = v; param.setTargetAtTime(v, t, tc); };
    go('gain', this.fader.gain, p.gain);
    go('pan', this.pan.pan, p.pan === undefined ? undefined : Math.max(-1, Math.min(1, p.pan)));
    go('lp', this.lp.frequency, p.lp === undefined ? undefined : 80 * 250 ** p.lp); // lp 0..1 → 80 Hz..20 kHz
    go('rev', this.revSend.gain, p.rev);
    go('dly', this.dlySend.gain, p.dly);
  }
  /** Turn: the channel gets its own place around the listener — a gain (who is in front), a pan (left/right)
   *  and a low-pass (behind you is darker). Plain nodes moved with slow ramps: no clicks, unlike HRTF panners. */
  spatial(on) {
    const c = this.pan.context, bus = this.eng.bus;
    if (on && !this.focus) {
      this.focus = c.createGain(); this.sp = c.createStereoPanner(); this.behind = c.createBiquadFilter(); this.behind.type = 'lowpass'; this.behind.frequency.value = 20000; this.behind.Q.value = 0.5;
      this.pan.disconnect(bus); this.pan.connect(this.focus).connect(this.sp).connect(this.behind).connect(bus);
    } else if (!on && this.focus) {
      const t = c.currentTime; this.focus.gain.setTargetAtTime(1, t, 0.05); this.sp.pan.setTargetAtTime(0, t, 0.05); this.behind.frequency.setTargetAtTime(20000, t, 0.05);
      const [f, sp, bh] = [this.focus, this.sp, this.behind]; this.focus = this.sp = this.behind = null;
      setTimeout(() => { this.pan.connect(bus); this.pan.disconnect(f); bh.disconnect(); sp.disconnect(); f.disconnect(); }, 300);
    }
  }
  /** Where it sits now: rel = its angle from where you face (radians), g = how much it comes forward. */
  place(rel, g) {
    if (!this.focus) return; const t = this.pan.context.currentTime, back = Math.max(0, -Math.cos(rel));
    this.focus.gain.setTargetAtTime(g, t, 0.15); this.sp.pan.setTargetAtTime(Math.sin(rel) * 0.85, t, 0.12);
    this.behind.frequency.setTargetAtTime(20000 * (1 - back) ** 2 + 1400 * back + 600, t, 0.15);
  }
  readLevel() {
    this.meter.getFloatTimeDomainData(this.buf);
    let s = 0; for (let i = 0; i < this.buf.length; i++) s += this.buf[i] * this.buf[i];
    const rms = Math.sqrt(s / this.buf.length);
    this.level = Math.max(rms, this.level * 0.86);
    return this.level;
  }
  dispose() { for (const n of [this.input, this.fader, this.lp, this.pan, this.revSend, this.dlySend]) n.disconnect(); }
}

function makeIR(ctx, seconds) {
  const len = Math.round(seconds * ctx.sampleRate);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch); let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / ctx.sampleRate;
      const k = 0.08 + 0.9 * Math.min(1, t / seconds); // the tail darkens as it decays, like a fjord, not a tile room
      lp += (Math.random() * 2 - 1 - lp) * (1 - k);
      d[i] = lp * Math.exp(-t * 6.9 / seconds) * (i < 0.012 * ctx.sampleRate ? i / (0.012 * ctx.sampleRate) : 1);
    }
  }
  return ir;
}

export class AudioEngine {
  constructor({ latency = 0.02 } = {}) {
    this.ctx = new AudioContext({ sampleRate: SR, latencyHint: latency });
    this.channels = new Map();
    this.ready = this.init();
  }

  async init() {
    const c = this.ctx;
    await c.audioWorklet.addModule(new URL('./worklets.js', import.meta.url));
    const g = (v = 1) => { const n = c.createGain(); n.gain.value = v; return n; };

    this.bus = g();            // sum of all tracks
    this.post = g();           // bus + fx returns
    this.bus.connect(this.post);

    // fjord reverb
    this.revIn = g(); this.reverb = c.createConvolver(); this.reverb.buffer = makeIR(c, 3.6);
    this.revOut = g(0.85);
    this.revIn.connect(this.reverb).connect(this.revOut).connect(this.post);

    // tempo ping-pong delay with a filtered feedback loop
    this.dlyIn = g(); this.dlyGate = g(1);
    this.dL = c.createDelay(4); this.dR = c.createDelay(4);
    this.fb = g(0.42);
    this.fbHP = c.createBiquadFilter(); this.fbHP.type = 'highpass'; this.fbHP.frequency.value = 260;
    this.fbLP = c.createBiquadFilter(); this.fbLP.type = 'lowpass'; this.fbLP.frequency.value = 5200;
    const merge = c.createChannelMerger(2); this.dlyOut = g(0.8);
    this.dlyIn.connect(this.dlyGate).connect(this.dL);
    this.dL.connect(this.dR); this.dR.connect(this.fbHP).connect(this.fbLP).connect(this.fb).connect(this.dL);
    this.dL.connect(merge, 0, 0); this.dR.connect(merge, 0, 1);
    merge.connect(this.dlyOut).connect(this.post);

    // weather sends straight off the bus
    this.wxRev = g(0); this.wxDly = g(0);
    this.bus.connect(this.wxRev).connect(this.revIn);
    this.bus.connect(this.wxDly).connect(this.dlyIn);

    // weather on the master
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000; this.lp.Q.value = 0.9;
    this.hp = c.createBiquadFilter(); this.hp.type = 'highpass'; this.hp.frequency.value = 18; this.hp.Q.value = 0.9;
    this.crusher = new AudioWorkletNode(c, 'crusher', { outputChannelCount: [2] });
    this.glue = c.createDynamicsCompressor();
    this.glue.threshold.value = -14; this.glue.ratio.value = 2.2; this.glue.attack.value = 0.02; this.glue.release.value = 0.25; this.glue.knee.value = 8;
    this.limit = c.createDynamicsCompressor();
    this.limit.threshold.value = -2; this.limit.ratio.value = 20; this.limit.attack.value = 0.001; this.limit.release.value = 0.12; this.limit.knee.value = 0;
    this.master = g(0.9);
    this.analyser = c.createAnalyser(); this.analyser.fftSize = 2048; this.analyser.smoothingTimeConstant = 0.8;
    this.post.connect(this.lp).connect(this.hp).connect(this.crusher).connect(this.glue).connect(this.limit).connect(this.master);
    // nothing leaves louder than it can be: the very top is rounded off softly instead of clipped
    const soft = c.createWaveShaper(), cv = new Float32Array(4097), half = g(0.25);
    for (let i = 0; i < 4097; i++) { const x = (i / 2048 - 1) * 4, a = Math.abs(x); cv[i] = Math.sign(x) * (a < 0.8 ? a : 0.8 + 0.19 * Math.tanh((a - 0.8) / 0.19)); }
    soft.curve = cv; this.out = soft; this.master.connect(half).connect(soft);
    soft.connect(this.analyser);
    soft.connect(c.destination);

    this.tap = new AudioWorkletNode(c, 'tap', { numberOfInputs: 1, numberOfOutputs: 0 });
    soft.connect(this.tap);
    this.setTempo(120);
  }

  setTempo(bpm) {
    const beat = 60 / bpm;
    const t = this.ctx.currentTime; for (const d of [this.dL, this.dR]) d.delayTime.setTargetAtTime(beat * 0.75, t, 0.08); // dotted eighths, ping → pong (glided to: a jump would click)
  }

  channel(id) {
    let ch = this.channels.get(id);
    if (!ch) { ch = new Channel(this, id); this.channels.set(id, ch); }
    return ch;
  }
  dropChannel(id) { this.channels.get(id)?.dispose(); this.channels.delete(id); }

  /** weather: x ∈ [-1,1] cold(lowpass)…warm(highpass); y ∈ [0,1] calm…storm. */
  setWeather({ x = 0, y = 0, freeze = false }) {
    const t = this.ctx.currentTime, tc = 0.06;
    const cold = Math.max(0, -x), warm = Math.max(0, x);
    this.lp.frequency.setTargetAtTime(20000 * (1 - cold) ** 3.2 + 140 * cold, t, tc);
    this.lp.Q.setTargetAtTime(0.7 + cold * 6, t, tc);
    this.hp.frequency.setTargetAtTime(18 + 2200 * warm ** 2.4, t, tc);
    this.hp.Q.setTargetAtTime(0.7 + warm * 5, t, tc);
    this.wxRev.gain.setTargetAtTime(y * 0.55, t, tc);
    this.wxDly.gain.setTargetAtTime(y > 0.25 ? (y - 0.25) * 0.7 : 0, t, tc);
    this.fb.gain.setTargetAtTime(freeze ? 0.995 : 0.38 + y * 0.32, t, tc);
    this.dlyGate.gain.setTargetAtTime(freeze ? 0 : 1, t, 0.01);
    const storm = Math.max(0, (y - 0.72) / 0.28);
    this.crusher.parameters.get('mix').setValueAtTime(storm, t);
    this.crusher.parameters.get('bits').setValueAtTime(16 - storm * 11, t);
    this.crusher.parameters.get('down').setValueAtTime(1 + storm * 18, t);
  }

  /** Thunder: a one-bar delay throw + reverb swell. */
  thunder(at, barDur) {
    const a = at ?? this.ctx.currentTime;
    for (const [p, peak] of [[this.wxDly.gain, 0.9], [this.wxRev.gain, 0.8]]) {
      const base = p.value;
      p.cancelScheduledValues(a); p.setValueAtTime(base, a); p.linearRampToValueAtTime(peak, a + 0.03);
      p.setValueAtTime(peak, a + barDur * 0.5); p.linearRampToValueAtTime(base, a + barDur);
    }
  }

  meterLevel(buf) {
    this.analyser.getFloatTimeDomainData(buf);
    let pk = 0; for (let i = 0; i < buf.length; i++) pk = Math.max(pk, Math.abs(buf[i]));
    return pk;
  }

  /** Record the master from an exact ctx frame. Returns {stop(atFrame) → Promise<{wav:Blob, seconds}>}. */
  recordMaster(startFrame) { return recordTap(this.tap, startFrame); }

  /** Microphone in → its own tap. Resolves to the same recorder interface. */
  async openMic(deviceId = this.micDevice || '') {
    this.micUsers = (this.micUsers || 0) + 1;   // everyone who opens it lets go of it (releaseMic)
    if (this.mic && this.mic.deviceId === deviceId) return this.mic;
    this.mic?.close(); micSession(true);
    // phones: echo cancellation on, so the band coming out of the phone's own speaker is not recorded with you;
    // computers: off (headphones or an interface), and the input can be chosen (a virtual input carries the
    // computer's own sound, not a microphone)
    const phone = matchMedia('(pointer:coarse)').matches;
    const audio = { echoCancellation: phone, noiseSuppression: false, autoGainControl: false, ...(deviceId ? { deviceId: { exact: deviceId } } : {}) };
    let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio }); } catch (e) { this.micUsers--; micSession(false); throw e; }
    const src = this.ctx.createMediaStreamSource(stream);
    // the tap needs an output that leads somewhere, or some browsers (Safari) never run it
    const tap = new AudioWorkletNode(this.ctx, 'tap', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
    const mute = this.ctx.createGain(); mute.gain.value = 0; tap.connect(mute).connect(this.ctx.destination);
    const monitor = this.ctx.createAnalyser(); monitor.fftSize = 1024;
    src.connect(tap); src.connect(monitor);
    const label = stream.getAudioTracks()[0]?.label || 'microphone';
    this.mic = { stream, tap, monitor, deviceId, label, record: (f) => recordTap(tap, f), close: () => { stream.getTracks().forEach((t) => t.stop()); src.disconnect(); tap.disconnect(); this.mic = null; micSession(false); } };
    return this.mic;
  }
  /** Done with the microphone: it closes when nobody else is using it (an iPhone's speaker needs that). */
  releaseMic() { this.micUsers = Math.max(0, (this.micUsers || 0) - 1); if (!this.micUsers) this.mic?.close(); }
  /** The audio inputs there are (names appear once the microphone has been allowed). */
  async inputs() { try { return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput'); } catch { return []; } }

  /** Input + output latency estimate, used to line mic takes up with what the player heard. */
  roundTrip() { return (this.ctx.baseLatency || 0) + (this.ctx.outputLatency || 0.02) + 0.01; }
}

function recordTap(tap, startFrame) {
  const chunks = []; let frames = 0; let resolveDone;
  const done = new Promise((r) => { resolveDone = r; });
  tap.port.onmessage = (e) => {
    if (e.data.chunk) { chunks.push(...e.data.chunk); frames += e.data.n; }
    if (e.data.done) resolveDone();
  };
  tap.port.postMessage({ cmd: 'start', startFrame });
  return {
    get seconds() { return frames / SR; },
    async stop(stopFrame) {
      tap.port.postMessage({ cmd: 'stop', stopFrame });
      await done;
      const L = new Float32Array(frames), R = new Float32Array(frames); let o = 0;
      for (const [l, r] of chunks) { L.set(l, o); R.set(r, o); o += l.length; }
      return { L, R, seconds: frames / SR, wav: () => encodeWav([L, R], SR) };
    },
  };
}
