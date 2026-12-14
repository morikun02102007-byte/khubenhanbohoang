import { MonsterType } from '../types/game';

export class HorrorAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private indoorFilter: BiquadFilterNode | null = null;
  private convolver: ConvolverNode | null = null;
  private wetGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private enabled = true;
  private initialized = false;
  private noiseBuffer: AudioBuffer | null = null;
  private windGain: GainNode | null = null;
  private lastFootstepTime = 0;
  private lastPhantomTime = 0;

  public init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? 0.85 : 0;
      this.masterGain.connect(this.ctx.destination);

      this.dryGain = this.ctx.createGain();
      this.dryGain.gain.value = 0.85;
      this.dryGain.connect(this.masterGain);

      this.wetGain = this.ctx.createGain();
      this.wetGain.gain.value = 0.32;

      this.indoorFilter = this.ctx.createBiquadFilter();
      this.indoorFilter.type = 'lowpass';
      this.indoorFilter.frequency.value = 3400;

      // Procedural impulse response for hospital tiled reverb
      const irLen = this.ctx.sampleRate * 1.8;
      const ir = this.ctx.createBuffer(2, irLen, this.ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = ir.getChannelData(ch);
        for (let i = 0; i < irLen; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, 2.6);
        }
      }
      this.convolver = this.ctx.createConvolver();
      this.convolver.buffer = ir;
      this.convolver.connect(this.indoorFilter);
      this.indoorFilter.connect(this.wetGain);
      this.wetGain.connect(this.masterGain);

      // Shared white noise buffer
      const nbLen = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, nbLen, this.ctx.sampleRate);
      const nbData = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < nbLen; i++) {
        nbData[i] = Math.random() * 2 - 1;
      }

      // 42Hz Sub-bass Horror Drone
      this.droneGain = this.ctx.createGain();
      this.droneGain.gain.value = 0.14;
      this.droneGain.connect(this.masterGain);

      const subOsc = this.ctx.createOscillator();
      subOsc.type = 'sine';
      subOsc.frequency.value = 42;
      subOsc.connect(this.droneGain);
      subOsc.start();

      const detuneOsc = this.ctx.createOscillator();
      detuneOsc.type = 'triangle';
      detuneOsc.frequency.value = 62.5;
      const detuneGain = this.ctx.createGain();
      detuneGain.gain.value = 0.04;
      detuneOsc.connect(detuneGain);
      detuneGain.connect(this.droneGain);
      detuneOsc.start();

      // Outdoor wind loop
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = this.noiseBuffer;
      windSrc.loop = true;
      const windFilter = this.ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 340;
      windFilter.Q.value = 1.6;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.06;
      windSrc.connect(windFilter);
      windFilter.connect(this.windGain);
      this.windGain.connect(this.masterGain);
      windSrc.start();

      this.initialized = true;
    } catch {
      // AudioContext unavailable
    }
  }

  public setEnabled(on: boolean) {
    this.enabled = on;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(on ? 0.85 : 0, this.ctx.currentTime, 0.05);
    }
  }

  public isEnabled() {
    return this.enabled;
  }

  public setAcoustics(indoors: boolean) {
    if (!this.ctx || !this.wetGain || !this.windGain) return;
    const now = this.ctx.currentTime;
    this.wetGain.gain.setTargetAtTime(indoors ? 0.45 : 0.12, now, 0.25);
    this.windGain.gain.setTargetAtTime(indoors ? 0.015 : 0.08, now, 0.35);
  }

  public updateListener(x: number, y: number, z: number, fx: number, fz: number) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const listener = this.ctx.listener;
    if (listener.positionX) {
      listener.positionX.value = x;
      listener.positionY.value = y;
      listener.positionZ.value = z;
      listener.forwardX.value = fx;
      listener.forwardY.value = 0;
      listener.forwardZ.value = fz;
      listener.upX.value = 0;
      listener.upY.value = 1;
      listener.upZ.value = 0;
    }
  }

  private createSpatialPanner(x: number, y: number, z: number): PannerNode | null {
    if (!this.ctx) return null;
    const panner = this.ctx.createPanner();
    panner.panningModel = 'equalpower';
    panner.distanceModel = 'inverse';
    panner.refDistance = 3;
    panner.maxDistance = 65;
    panner.rolloffFactor = 1.4;
    panner.positionX.value = x;
    panner.positionY.value = y;
    panner.positionZ.value = z;
    if (this.dryGain) panner.connect(this.dryGain);
    if (this.convolver) panner.connect(this.convolver);
    return panner;
  }

  public playFootstep(wetWater: boolean, sprinting: boolean) {
    if (!this.ctx || !this.noiseBuffer || !this.enabled) return;
    const now = this.ctx.currentTime;
    if (now - this.lastFootstepTime < (sprinting ? 0.28 : 0.45)) return;
    this.lastFootstepTime = now;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = wetWater ? 'bandpass' : 'lowpass';
    filter.frequency.value = wetWater ? 1100 + Math.random() * 400 : 420 + Math.random() * 140;

    const gain = this.ctx.createGain();
    const vol = sprinting ? 0.24 : 0.13;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (wetWater ? 0.22 : 0.12));

    src.connect(filter);
    filter.connect(gain);
    if (this.dryGain) gain.connect(this.dryGain);
    if (this.convolver) gain.connect(this.convolver);
    src.start(now);
    src.stop(now + 0.25);
  }

  public playPhantomFootstep(playerX: number, playerZ: number) {
    if (!this.ctx || !this.noiseBuffer || !this.enabled) return;
    const now = this.ctx.currentTime;
    if (now - this.lastPhantomTime < 2.2) return;
    this.lastPhantomTime = now;

    // Behind player's shoulder
    const angle = Math.random() * Math.PI * 2;
    const panner = this.createSpatialPanner(
      playerX + Math.cos(angle) * 4.5,
      1.2,
      playerZ + Math.sin(angle) * 4.5
    );
    if (!panner) return;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 500;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(panner);
    src.start(now);
    src.stop(now + 0.18);
  }

  public playMonsterCue(type: MonsterType, x: number, y: number, z: number) {
    if (!this.ctx || !this.noiseBuffer || !this.enabled) return;
    const panner = this.createSpatialPanner(x, y, z);
    if (!panner) return;
    const now = this.ctx.currentTime;

    if (type === 'eel') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(58, now);
      osc.frequency.linearRampToValueAtTime(41, now + 0.65);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 260;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(panner);
      osc.start(now);
      osc.stop(now + 0.72);
    } else if (type === 'nurse') {
      // Metallic bone-saw scrape
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(620 + Math.random() * 140, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.35);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.connect(gain);
      gain.connect(panner);
      osc.start(now);
      osc.stop(now + 0.4);
    } else {
      // Crimson Shark water thrash
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 680;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.35, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(panner);
      src.start(now);
      src.stop(now + 0.48);
    }
  }

  public playGunshot(isFlare: boolean) {
    if (!this.ctx || !this.noiseBuffer || !this.enabled || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Boom burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isFlare ? 1600 : 3200, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.45);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(isFlare ? 0.65 : 0.95, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    src.connect(filter);
    filter.connect(gain);
    if (this.dryGain) gain.connect(this.dryGain);
    if (this.convolver) gain.connect(this.convolver);
    src.start(now);
    src.stop(now + 0.65);

    // Tinnitus ring for revolver
    if (!isFlare) {
      const ring = this.ctx.createOscillator();
      ring.type = 'sine';
      ring.frequency.value = 4150;
      const ringGain = this.ctx.createGain();
      ringGain.gain.setValueAtTime(0.06, now + 0.05);
      ringGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.1);
      ring.connect(ringGain);
      ringGain.connect(this.masterGain);
      ring.start(now + 0.05);
      ring.stop(now + 2.2);
    }
  }

  public playDoor(slam: boolean) {
    if (!this.ctx || !this.noiseBuffer || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = slam ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime(slam ? 95 : 220, now);
    osc.frequency.exponentialRampToValueAtTime(slam ? 35 : 140, now + (slam ? 0.18 : 0.35));
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(slam ? 0.45 : 0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (slam ? 0.2 : 0.38));
    osc.connect(gain);
    if (this.dryGain) gain.connect(this.dryGain);
    if (this.convolver) gain.connect(this.convolver);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  public playGlassShatter(x: number, y: number, z: number) {
    if (!this.ctx || !this.noiseBuffer || !this.enabled) return;
    const panner = this.createSpatialPanner(x, y, z);
    if (!panner) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2600;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.75, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(panner);
    src.start(now);
    src.stop(now + 0.5);
  }

  public playGeneratorStart() {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(48, now);
    osc.frequency.exponentialRampToValueAtTime(118, now + 1.2);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.38, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
    osc.connect(filter);
    filter.connect(gain);
    if (this.dryGain) gain.connect(this.dryGain);
    osc.start(now);
    osc.stop(now + 1.45);
  }

  public playPickup() {
    if (!this.ctx || !this.enabled || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.08);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playCurfewSiren() {
    if (!this.ctx || !this.noiseBuffer || !this.enabled || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Crackly loudspeaker static
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    bp.Q.value = 2.0;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.08, now);
    nGain.gain.linearRampToValueAtTime(0.12, now + 1.5);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 3.8);
    src.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 3.9);

    // 3-tone hospital PA chime
    [523, 659, 440].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      const t = now + idx * 0.35;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.6);
    });

    // Optional Vietnamese PA synthesis if SpeechSynthesis is available
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(
          'Thông báo khẩn. Đã đến giờ giới nghiêm. Tất cả bệnh nhân quay về buồng giam ngay lập tức.'
        );
        utter.lang = 'vi-VN';
        utter.rate = 0.85;
        utter.pitch = 0.65;
        utter.volume = 0.75;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore if unsupported
      }
    }
  }

  public playJumpscare() {
    if (!this.ctx || !this.noiseBuffer || !this.enabled || !this.masterGain) return;
    // 0.3s dead silence cut first!
    const master = this.masterGain;
    const now = this.ctx.currentTime;
    master.gain.setValueAtTime(0, now);
    const hitTime = now + 0.3;
    master.gain.setValueAtTime(1.0, hitTime);

    // Deafening sub-bass + dissonant screech
    [48, 195, 587, 830].forEach((f, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = i === 0 ? 'sine' : 'sawtooth';
      osc.frequency.setValueAtTime(f, hitTime);
      osc.frequency.exponentialRampToValueAtTime(f * (i === 0 ? 0.65 : 1.4), hitTime + 1.1);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(i === 0 ? 0.85 : 0.32, hitTime);
      g.gain.exponentialRampToValueAtTime(0.001, hitTime + 1.3);
      osc.connect(g);
      g.connect(master);
      osc.start(hitTime);
      osc.stop(hitTime + 1.35);
    });

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const gNoise = this.ctx.createGain();
    gNoise.gain.setValueAtTime(0.7, hitTime);
    gNoise.gain.exponentialRampToValueAtTime(0.001, hitTime + 1.1);
    src.connect(gNoise);
    gNoise.connect(master);
    src.start(hitTime);
    src.stop(hitTime + 1.15);
  }

  public playHeartbeat(intensity: number) {
    if (!this.ctx || !this.enabled || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [0, 0.16].forEach((offset, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(i === 0 ? 64 : 52, now + offset);
      osc.frequency.exponentialRampToValueAtTime(30, now + offset + 0.12);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22 * intensity, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.14);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.15);
    });
  }

  public dispose() {
    try {
      if (this.ctx) void this.ctx.close();
    } catch {
      // ignore
    }
    this.initialized = false;
  }
}
