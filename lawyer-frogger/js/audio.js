/* Legal Rush — procedural audio engine.
   Everything is synthesized with the Web Audio API: a laid-back ~90 BPM
   "hip hop brunch" loop (swung boom-bap drums, Rhodes-style 7th chords,
   mellow sine bass) plus cartoon sound effects. No audio files needed.
   The AudioContext is created/resumed on the first user gesture to satisfy
   browser autoplay policies. */
(function () {
  'use strict';

  var LF = (window.LF = window.LF || {});

  var BPM = 90;
  var SIXTEENTH = 60 / BPM / 4;
  var SWING = 0.31; // fraction of a 16th to delay off-beats (that lazy brunch feel)
  var BARS = 4;
  var STEPS = BARS * 16;

  // note name → frequency
  function nf(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  // 4-bar progression: Fmaj9 → Em7 → Dm9 → Cmaj7-ish (warm, jazzy, kid-safe)
  var CHORDS = [
    { bass: 41, notes: [57, 60, 64, 67] }, // F2  | A3 C4 E4 G4
    { bass: 40, notes: [55, 59, 62, 66] }, // E2  | G3 B3 D4 F#4
    { bass: 38, notes: [57, 60, 62, 65] }, // D2  | A3 C4 D4 F4
    { bass: 36, notes: [55, 59, 64, 62] }  // C2  | G3 B3 E4 D4
  ];

  function AudioEngine() {
    this.ctx = null;
    this.muted = false;
    this.musicOn = false;
    this._timer = null;
    this._nextStep = 0;
    this._nextTime = 0;
    this._noiseBuf = null;
  }

  AudioEngine.prototype.unlock = function () {
    if (!this.ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 1;
      // Gentle limiter so stacked sounds never clip harshly
      this.comp = this.ctx.createDynamicsCompressor();
      this.comp.threshold.value = -14;
      this.comp.ratio.value = 6;
      this.master.connect(this.comp).connect(this.ctx.destination);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.6;
      this.musicBus.connect(this.master);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.9;
      this.sfxBus.connect(this.master);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  };

  AudioEngine.prototype.setMuted = function (m) {
    this.muted = m;
    if (this.master) {
      this.master.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.02);
    }
  };

  AudioEngine.prototype._noise = function () {
    if (!this._noiseBuf) {
      var len = this.ctx.sampleRate * 1;
      this._noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      var d = this._noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    var src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuf;
    return src;
  };

  // ---------------- music voices ----------------

  AudioEngine.prototype._kick = function (t) {
    var ctx = this.ctx;
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.11);
    g.gain.setValueAtTime(0.95, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    o.connect(g).connect(this.musicBus);
    o.start(t); o.stop(t + 0.26);
  };

  AudioEngine.prototype._snare = function (t) {
    var ctx = this.ctx;
    var n = this._noise();
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 0.8;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    n.connect(bp).connect(g).connect(this.musicBus);
    n.start(t); n.stop(t + 0.18);
    // body "pop"
    var o = ctx.createOscillator();
    var og = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(210, t);
    o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
    og.gain.setValueAtTime(0.32, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.connect(og).connect(this.musicBus);
    o.start(t); o.stop(t + 0.12);
  };

  AudioEngine.prototype._hat = function (t, open) {
    var ctx = this.ctx;
    var n = this._noise();
    var hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 7200;
    var g = ctx.createGain();
    var dur = open ? 0.24 : 0.05;
    g.gain.setValueAtTime(open ? 0.17 : 0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    n.connect(hp).connect(g).connect(this.musicBus);
    n.start(t); n.stop(t + dur + 0.02);
  };

  // Rhodes-ish electric-piano chord: paired detuned sines through a lowpass,
  // with a soft attack and slow tremolo.
  AudioEngine.prototype._rhodesChord = function (t, midis, dur, vel) {
    var ctx = this.ctx;
    var out = ctx.createGain();
    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 2400; lp.Q.value = 0.4;
    var trem = ctx.createGain();
    trem.gain.value = 1;
    var lfo = ctx.createOscillator();
    lfo.frequency.value = 4.6;
    var lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.12;
    lfo.connect(lfoGain).connect(trem.gain);
    out.connect(lp).connect(trem).connect(this.musicBus);
    lfo.start(t); lfo.stop(t + dur + 0.1);

    var v = (vel || 0.13) / midis.length * 4;
    for (var i = 0; i < midis.length; i++) {
      var f = nf(midis[i]);
      [0, 1].forEach(function (k) {
        var o = ctx.createOscillator();
        o.type = k === 0 ? 'sine' : 'triangle';
        o.frequency.value = f * (k === 0 ? 1 : 1.003); // slight detune = warmth
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(v * (k === 0 ? 1 : 0.35), t + 0.02);
        g.gain.setTargetAtTime(0.0001, t + dur * 0.5, dur * 0.28);
        o.connect(g).connect(out);
        o.start(t); o.stop(t + dur + 0.3);
      });
    }
  };

  AudioEngine.prototype._bass = function (t, midi, dur) {
    var ctx = this.ctx;
    var o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = nf(midi);
    var o2 = ctx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.value = nf(midi) * 2.001;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.34, t + 0.02);
    g.gain.setTargetAtTime(0.0001, t + dur * 0.6, 0.09);
    var g2 = ctx.createGain();
    g2.gain.value = 0.12;
    o.connect(g);
    o2.connect(g2).connect(g);
    g.connect(this.musicBus);
    o.start(t); o.stop(t + dur + 0.2);
    o2.start(t); o2.stop(t + dur + 0.2);
  };

  // ---------------- sequencer ----------------

  AudioEngine.prototype._scheduleStep = function (step, t) {
    var s16 = step % 16;           // position within the bar
    var bar = Math.floor(step / 16) % BARS;
    var chord = CHORDS[bar];

    // Drums — classic head-nod boom bap
    if (s16 === 0 || s16 === 7 || s16 === 10) this._kick(t);
    if (s16 === 4 || s16 === 12) this._snare(t);
    if (s16 % 2 === 0) this._hat(t, s16 === 14);

    // Bass: root on the one, walk to the fifth mid-bar
    if (s16 === 0) this._bass(t, chord.bass, SIXTEENTH * 6);
    if (s16 === 8) this._bass(t, chord.bass + 7, SIXTEENTH * 3);
    if (s16 === 12) this._bass(t, chord.bass, SIXTEENTH * 3);

    // Chords: lazy stab on the one, answer on the "3-and"
    if (s16 === 0) this._rhodesChord(t, chord.notes, SIXTEENTH * 10, 0.14);
    if (s16 === 11) this._rhodesChord(t, chord.notes.slice(1), SIXTEENTH * 4, 0.09);

    // Sparkly melody note every other bar (keeps kids engaged)
    if (s16 === 6 && bar % 2 === 1) {
      this._rhodesChord(t, [chord.notes[2] + 12], SIXTEENTH * 3, 0.07);
    }
  };

  AudioEngine.prototype.startMusic = function () {
    if (!this.unlock() || this.musicOn) return;
    this.musicOn = true;
    this._nextStep = 0;
    this._nextTime = this.ctx.currentTime + 0.06;
    var self = this;
    this._timer = setInterval(function () {
      // schedule ahead in small chunks (standard look-ahead pattern)
      while (self._nextTime < self.ctx.currentTime + 0.18) {
        var swing = (self._nextStep % 2 === 1) ? SIXTEENTH * SWING : 0;
        self._scheduleStep(self._nextStep % STEPS, self._nextTime + swing);
        self._nextStep++;
        self._nextTime += SIXTEENTH;
      }
    }, 40);
  };

  AudioEngine.prototype.stopMusic = function () {
    this.musicOn = false;
    if (this._timer) { clearInterval(this._timer); this._timer = null; }
  };

  // ---------------- sound effects ----------------

  AudioEngine.prototype._blip = function (f0, f1, dur, type, vol) {
    if (!this.ctx) return;
    var t = this.ctx.currentTime;
    var o = this.ctx.createOscillator();
    o.type = type || 'square';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur);
    var g = this.ctx.createGain();
    g.gain.setValueAtTime(vol || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.sfxBus);
    o.start(t); o.stop(t + dur + 0.02);
  };

  AudioEngine.prototype.sfxHop = function () {
    this._blip(340, 620, 0.09, 'square', 0.07);
  };

  AudioEngine.prototype.sfxBonk = function () {
    if (!this.ctx) return;
    var t = this.ctx.currentTime;
    // cartoon "boing-thud"
    this._blip(300, 70, 0.3, 'sawtooth', 0.14);
    var n = this._noise();
    var lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 900;
    var g = this.ctx.createGain();
    g.gain.setValueAtTime(0.3, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    n.connect(lp).connect(g).connect(this.sfxBus);
    n.start(t); n.stop(t + 0.3);
  };

  AudioEngine.prototype.sfxSplash = function () {
    if (!this.ctx) return;
    var t = this.ctx.currentTime;
    var n = this._noise();
    var bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, t);
    bp.frequency.exponentialRampToValueAtTime(300, t + 0.4);
    var g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    n.connect(bp).connect(g).connect(this.sfxBus);
    n.start(t); n.stop(t + 0.5);
    this._blip(500, 120, 0.35, 'sine', 0.1);
  };

  AudioEngine.prototype.sfxLevelUp = function () {
    if (!this.ctx) return;
    var self = this;
    // happy little gavel-court fanfare arpeggio: C E G C
    [72, 76, 79, 84].forEach(function (m, i) {
      var t = self.ctx.currentTime + i * 0.11;
      var o = self.ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = nf(m);
      var g = self.ctx.createGain();
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      o.connect(g).connect(self.sfxBus);
      o.start(t); o.stop(t + 0.3);
    });
  };

  AudioEngine.prototype.sfxGameOver = function () {
    if (!this.ctx) return;
    var self = this;
    [64, 62, 60, 55].forEach(function (m, i) {
      var t = self.ctx.currentTime + i * 0.17;
      var o = self.ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = nf(m);
      var g = self.ctx.createGain();
      g.gain.setValueAtTime(0.13, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      o.connect(g).connect(self.sfxBus);
      o.start(t); o.stop(t + 0.35);
    });
  };

  LF.AudioEngine = AudioEngine;
})();
