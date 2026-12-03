(() => {
  const App = (window.AdaAquascapeApp = window.AdaAquascapeApp || {});
  const { state } = App;

  // ADA 百合管清澈微水流白噪音與超白玻璃清脆互動音景
  App.SoundEngine = {
    ctx: null,
    ambienceNodes: null,
    ambienceActive: false,

    ensureContext(allowForAmbience = false) {
      if (!allowForAmbience && !state.soundOn) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    },

    syncAmbience() {
      if (!state.ambienceOn || !state.flowOn) {
        if (this.ambienceNodes && this.ctx) {
          const now = this.ctx.currentTime;
          this.ambienceNodes.masterGain.gain.cancelScheduledValues(now);
          this.ambienceNodes.masterGain.gain.setTargetAtTime(0.0001, now, 0.25);
          this.ambienceActive = false;
        }
        return;
      }

      const ac = this.ensureContext(true);
      if (!ac || ac.state !== 'running') return;

      if (!this.ambienceNodes) {
        const bufferSize = ac.sampleRate * 4;
        const buffer = ac.createBuffer(1, bufferSize, ac.sampleRate);
        const data = buffer.getChannelData(0);
        let lastOut = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          data[i] = (lastOut + 0.03 * white) / 1.03;
          lastOut = data[i];
          data[i] *= 1.35;
        }

        const src = ac.createBufferSource();
        src.buffer = buffer;
        src.loop = true;

        // 模擬百合出水口輕柔推動水面的清透溪流聲
        const bandpass = ac.createBiquadFilter();
        bandpass.type = 'bandpass';
        bandpass.frequency.value = 540;
        bandpass.Q.value = 0.85;

        const lfo = ac.createOscillator();
        const lfoGain = ac.createGain();
        lfo.type = 'sine';
        lfo.frequency.value = 0.18;
        lfoGain.gain.value = 110;
        lfo.connect(lfoGain);
        lfoGain.connect(bandpass.frequency);

        const masterGain = ac.createGain();
        masterGain.gain.value = 0.0001;

        src.connect(bandpass);
        bandpass.connect(masterGain);
        masterGain.connect(ac.destination);

        src.start();
        lfo.start();
        this.ambienceNodes = { src, bandpass, lfo, masterGain };
      }

      if (!this.ambienceActive) {
        const now = ac.currentTime;
        this.ambienceNodes.masterGain.gain.cancelScheduledValues(now);
        this.ambienceNodes.masterGain.gain.setTargetAtTime(0.065, now, 0.55);
        this.ambienceActive = true;
      }
    },

    playPlop() {
      this.syncAmbience();
      const ac = this.ensureContext();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(510, now);
      osc.frequency.exponentialRampToValueAtTime(230, now + 0.07);
      osc.frequency.exponentialRampToValueAtTime(680, now + 0.14);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.095, now + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.18);
    },

    playNibble() {
      const ac = this.ensureContext();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(780 + Math.random() * 140, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.055);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.045, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.075);
    },

    playGlassTap() {
      this.syncAmbience();
      const ac = this.ensureContext();
      if (!ac) return;
      const now = ac.currentTime;
      [980, 1960].forEach((freq, idx) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.74, now + (idx === 0 ? 0.18 : 0.09));
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(idx === 0 ? 0.10 : 0.04, now + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.20);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(now);
        osc.stop(now + 0.21);
      });
    },

    playAddShrimp() {
      this.syncAmbience();
      const ac = this.ensureContext();
      if (!ac) return;
      const now = ac.currentTime;
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'sine';
        const t = now + i * 0.055;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.05, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(t);
        osc.stop(t + 0.17);
      });
    },

    playLightSwitch() {
      this.syncAmbience();
      const ac = this.ensureContext();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(680, now);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.05);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.045, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    },

    playMolt() {
      const ac = this.ensureContext();
      if (!ac) return;
      const now = ac.currentTime;
      [880, 1174.66].forEach((freq, i) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'sine';
        const t = now + i * 0.06;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.04, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(t);
        osc.stop(t + 0.17);
      });
    },

    playPlaceDecor() {
      this.syncAmbience();
      const ac = this.ensureContext();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(300, now);
      osc.frequency.exponentialRampToValueAtTime(175, now + 0.09);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.08, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.13);
    }
  };
})();
