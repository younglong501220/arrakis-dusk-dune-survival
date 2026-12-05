export type SynthPreset =
  | 'dune_brass'
  | 'desert_oud'
  | 'ion_pulse'
  | 'solar_pad'
  | 'war_drums';

export interface AiMusicScore {
  title: string;
  mood: string;
  bpm: number;
  rootMidi: number;
  synthPreset: SynthPreset;
  reverbMix: number;
  scaleIntervals: number[];
  chords: Array<{
    bassOffset: number;
    intervals: number[];
  }>;
  melody: Array<{
    step: number;
    scaleIndex: number;
    octaveOffset: number;
    durationSteps: number;
    velocity: number;
  }>;
  drumPattern: string[];
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function createNoiseBuffer(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const len = Math.floor(sampleRate * seconds);
  const buffer = ctx.createBuffer(1, len, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function createImpulseResponse(ctx: BaseAudioContext, decaySeconds: number): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * decaySeconds);
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const channelData = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      channelData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2.4);
    }
  }
  return impulse;
}

function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const format = 1; // PCM
  const bitDepth = 16;
  const length = buffer.length * numChannels * (bitDepth / 8);
  const wavBuffer = new ArrayBuffer(44 + length);
  const view = new DataView(wavBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + length, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, format, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * (bitDepth / 8), true);
  view.setUint16(32, numChannels * (bitDepth / 8), true);
  view.setUint16(34, bitDepth, true);
  writeString(36, 'data');
  view.setUint32(40, length, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([wavBuffer], { type: 'audio/wav' });
}

export async function renderScoreToWavUrl(
  score: AiMusicScore,
  durationSeconds = 16,
): Promise<{ audioUrl: string; duration: number }> {
  const sampleRate = 44100;
  const bpm = Math.max(65, Math.min(160, score.bpm || 108));
  const stepSec = 60 / bpm / 4; // 16th-note duration
  const loopSteps = 32;
  const totalLoops = Math.max(1, Math.round(durationSeconds / (loopSteps * stepSec)));
  const totalDuration = totalLoops * loopSteps * stepSec;

  const ctx = new OfflineAudioContext(2, Math.ceil(totalDuration * sampleRate), sampleRate);

  const master = ctx.createGain();
  master.gain.value = 0.72;
  master.connect(ctx.destination);

  const dryGain = ctx.createGain();
  dryGain.gain.value = 1 - Math.min(0.65, Math.max(0.1, score.reverbMix ?? 0.35)) * 0.45;
  dryGain.connect(master);

  const wetGain = ctx.createGain();
  wetGain.gain.value = Math.min(0.65, Math.max(0.1, score.reverbMix ?? 0.35));
  const convolver = ctx.createConvolver();
  convolver.buffer = createImpulseResponse(ctx, 1.9);
  convolver.connect(wetGain);
  wetGain.connect(master);

  const noiseBuf = createNoiseBuffer(ctx, 0.35);
  const scale =
    Array.isArray(score.scaleIntervals) && score.scaleIntervals.length > 0
      ? score.scaleIntervals
      : [0, 1, 4, 5, 7, 8, 10];
  const chords =
    Array.isArray(score.chords) && score.chords.length > 0
      ? score.chords
      : [
          { bassOffset: 0, intervals: [0, 4, 7] },
          { bassOffset: 1, intervals: [1, 5, 8] },
          { bassOffset: 5, intervals: [5, 8, 12] },
          { bassOffset: 0, intervals: [0, 4, 7] },
        ];
  const rootMidi = Math.max(36, Math.min(60, score.rootMidi || 45));
  const preset = score.synthPreset || 'dune_brass';

  for (let loop = 0; loop < totalLoops; loop++) {
    const loopStart = loop * loopSteps * stepSec;

    // 1) Chords + Deep Bass Drones
    const stepsPerChord = Math.max(4, Math.floor(loopSteps / chords.length));
    chords.forEach((ch, idx) => {
      const start = loopStart + idx * stepsPerChord * stepSec;
      const dur = stepsPerChord * stepSec;

      // Sub bass
      const bassOsc = ctx.createOscillator();
      const bassFilter = ctx.createBiquadFilter();
      const bassGain = ctx.createGain();
      bassOsc.type = preset === 'ion_pulse' ? 'sawtooth' : 'triangle';
      bassOsc.frequency.setValueAtTime(midiToFreq(rootMidi - 12 + (ch.bassOffset ?? 0)), start);
      bassFilter.type = 'lowpass';
      bassFilter.frequency.setValueAtTime(preset === 'dune_brass' ? 380 : 520, start);
      bassGain.gain.setValueAtTime(0.001, start);
      bassGain.gain.linearRampToValueAtTime(0.28, start + 0.08);
      bassGain.gain.exponentialRampToValueAtTime(0.001, start + dur * 0.98);
      bassOsc.connect(bassFilter);
      bassFilter.connect(bassGain);
      bassGain.connect(dryGain);
      bassOsc.start(start);
      bassOsc.stop(start + dur);

      // Atmospheric Pad Voices
      const intervals = Array.isArray(ch.intervals) && ch.intervals.length > 0 ? ch.intervals : [0, 4, 7];
      intervals.slice(0, 4).forEach((iv) => {
        const padOsc = ctx.createOscillator();
        const padFilter = ctx.createBiquadFilter();
        const padGain = ctx.createGain();
        padOsc.type = preset === 'solar_pad' ? 'sine' : 'sawtooth';
        padOsc.frequency.setValueAtTime(midiToFreq(rootMidi + iv), start);
        padOsc.detune.setValueAtTime((Math.random() - 0.5) * 10, start);
        padFilter.type = 'lowpass';
        padFilter.frequency.setValueAtTime(920, start);
        padFilter.frequency.linearRampToValueAtTime(1450, start + dur * 0.5);
        padFilter.frequency.linearRampToValueAtTime(750, start + dur);
        padGain.gain.setValueAtTime(0.001, start);
        padGain.gain.linearRampToValueAtTime(0.075, start + Math.min(0.4, dur * 0.25));
        padGain.gain.exponentialRampToValueAtTime(0.001, start + dur);
        padOsc.connect(padFilter);
        padFilter.connect(padGain);
        padGain.connect(dryGain);
        padGain.connect(convolver);
        padOsc.start(start);
        padOsc.stop(start + dur);
      });
    });

    // 2) Melody Lead
    for (const note of score.melody ?? []) {
      const step = Math.max(0, Math.min(loopSteps - 1, note.step ?? 0));
      const start = loopStart + step * stepSec;
      const dur = Math.max(1, Math.min(8, note.durationSteps ?? 2)) * stepSec;
      const sIdx = ((note.scaleIndex ?? 0) % scale.length + scale.length) % scale.length;
      const oct = Math.max(-1, Math.min(2, note.octaveOffset ?? 1));
      const midi = rootMidi + 12 * oct + scale[sIdx];
      const vel = Math.max(0.15, Math.min(1, note.velocity ?? 0.7));

      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type =
        preset === 'desert_oud'
          ? 'triangle'
          : preset === 'ion_pulse'
            ? 'square'
            : 'sawtooth';
      osc.frequency.setValueAtTime(midiToFreq(midi), start);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(preset === 'desert_oud' ? 2800 : 1900, start);
      filter.frequency.exponentialRampToValueAtTime(620, start + dur);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.16 * vel, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dryGain);
      gain.connect(convolver);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    }

    // 3) 16-Step Drum Pattern (repeated twice per 32-step loop)
    const drumSteps =
      Array.isArray(score.drumPattern) && score.drumPattern.length > 0
        ? score.drumPattern
        : ['kick', 'rest', 'hihat', 'rest', 'snare', 'rest', 'hihat', 'rest'];
    for (let s = 0; s < loopSteps; s++) {
      const token = (drumSteps[s % drumSteps.length] || 'rest').toLowerCase();
      const t = loopStart + s * stepSec;

      if (token.includes('kick')) {
        const kOsc = ctx.createOscillator();
        const kGain = ctx.createGain();
        kOsc.type = 'sine';
        kOsc.frequency.setValueAtTime(145, t);
        kOsc.frequency.exponentialRampToValueAtTime(38, t + 0.16);
        kGain.gain.setValueAtTime(0.45, t);
        kGain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
        kOsc.connect(kGain);
        kGain.connect(dryGain);
        kOsc.start(t);
        kOsc.stop(t + 0.22);
      }
      if (token.includes('snare')) {
        const sNoise = ctx.createBufferSource();
        sNoise.buffer = noiseBuf;
        const sFilter = ctx.createBiquadFilter();
        sFilter.type = 'bandpass';
        sFilter.frequency.setValueAtTime(1400, t);
        const sGain = ctx.createGain();
        sGain.gain.setValueAtTime(0.22, t);
        sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        sNoise.connect(sFilter);
        sFilter.connect(sGain);
        sGain.connect(dryGain);
        sGain.connect(convolver);
        sNoise.start(t);
        sNoise.stop(t + 0.16);
      }
      if (token.includes('hat')) {
        const hNoise = ctx.createBufferSource();
        hNoise.buffer = noiseBuf;
        const hFilter = ctx.createBiquadFilter();
        hFilter.type = 'highpass';
        hFilter.frequency.setValueAtTime(6200, t);
        const hGain = ctx.createGain();
        hGain.gain.setValueAtTime(0.09, t);
        hGain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
        hNoise.connect(hFilter);
        hFilter.connect(hGain);
        hGain.connect(dryGain);
        hNoise.start(t);
        hNoise.stop(t + 0.06);
      }
    }
  }

  const rendered = await ctx.startRendering();
  const wavBlob = audioBufferToWavBlob(rendered);
  return {
    audioUrl: URL.createObjectURL(wavBlob),
    duration: totalDuration,
  };
}
