import type { GameEvent } from './game.ts';
import { load, save } from './storage.ts';

const VOLUME = 0.08;
const CRUNCH_VOLUME = 0.5;

// Slides from the pitch to the end
const tones = {
  gun: { pitch: 880, end: 220, seconds: 0.12 },
  machine: { pitch: 700, end: 260, seconds: 0.06 },
  spread: { pitch: 520, end: 130, seconds: 0.16 },
  laser: { pitch: 1900, end: 300, seconds: 0.25 },
  expire: { pitch: 440, end: 220, seconds: 0.2 },
  pickup: { pitch: 520, end: 1040, seconds: 0.18 },
  dent: { pitch: 1500, end: 1250, seconds: 0.07 },
  shield: { pitch: 300, end: 90, seconds: 0.35 },
  saucerFire: { pitch: 620, end: 310, seconds: 0.12 },
  jump: { pitch: 200, end: 1400, seconds: 0.3 },
  extra: { pitch: 880, end: 1320, seconds: 0.4 },
  wave: { pitch: 330, end: 660, seconds: 0.15 },
  high: { pitch: 82, end: 70, seconds: 0.1 },
  low: { pitch: 73, end: 62, seconds: 0.1 }
};

// A burst of noise that dies away, with everything above the pitch taken off
const crunches = {
  large: { pitch: 500, seconds: 0.5 },
  medium: { pitch: 900, seconds: 0.35 },
  small: { pitch: 1700, seconds: 0.2 },
  saucer: { pitch: 1200, seconds: 0.5 },
  ship: { pitch: 350, seconds: 1.1 }
};

const LONGEST = 1.1; // seconds, the ship's crunch

/** Sounds that go on for as long as something does */
export type Hum = 'thrust' | 'largeSaucer' | 'smallSaucer';
const HUM_VOLUMES: Record<Hum, number> = { thrust: 0.25, largeSaucer: 0.03, smallSaucer: 0.03 };

export class Sound {
  muted = load('muted') === true;
  /** Set from outside the game, from 0 to 1. Once set, it replaces the game's own on/off setting. */
  hostVolume: number | undefined;
  private context: AudioContext | undefined;
  private resting: ReturnType<typeof setTimeout> | undefined;
  private readonly hums = new Map<Hum, { gain: GainNode, level: number }>();

  /** Browsers only allow sound after a click or key press, so call this from one */
  unlock (): void {
    clearTimeout(this.resting);
    this.context ??= new AudioContext();
    this.context.resume().catch(() => { }); // closed while the browser was still holding sound back
  }

  /** Stops the audio, hums and all, once the sounds already playing are over. Call it when play stops; unlock() starts it again. */
  rest (): void {
    clearTimeout(this.resting);
    this.resting = setTimeout(() => { void this.context?.suspend(); }, LONGEST * 1000 + 200);
  }

  /** Lets go of the browser's audio when the game leaves the page. The next unlock() starts it again. */
  close (): void {
    clearTimeout(this.resting);
    void this.context?.close();
    this.context = undefined;
    this.hums.clear(); // they belong to the old context
  }

  toggle (): void {
    this.muted = !this.muted;
    save('muted', this.muted);
  }

  play (event: GameEvent): void {
    const { context, volume } = this;
    if (volume === 0 || context === undefined) {
      return;
    }
    if (event.type === 'rock') {
      this.crunch(context, crunches[event.size], volume);
    } else if (event.type === 'saucer' || event.type === 'ship') {
      this.crunch(context, crunches[event.type], volume);
    } else {
      const { pitch, end, seconds } = tones[event.type === 'beat' ? (event.high ? 'high' : 'low') : event.type === 'fire' ? event.weapon : event.type];
      const oscillator = new OscillatorNode(context, { type: 'square', frequency: pitch });
      const gain = new GainNode(context, { gain: VOLUME * volume });
      oscillator.connect(gain).connect(context.destination);
      oscillator.frequency.linearRampToValueAtTime(end, context.currentTime + seconds);
      oscillator.start();
      oscillator.stop(context.currentTime + seconds);
    }
  }

  /** Call with every change, or as often as every frame. They keep running, silently, once they've been heard. */
  hum (hum: Hum, on: boolean): void {
    const { context } = this;
    const level = on ? HUM_VOLUMES[hum] * this.volume : 0;
    let running = this.hums.get(hum);
    if (context === undefined || level === (running?.level ?? 0)) {
      return;
    }
    if (running === undefined) {
      running = { gain: new GainNode(context, { gain: 0 }), level: 0 };
      this.startHum(context, hum).connect(running.gain).connect(context.destination);
      this.hums.set(hum, running);
    }
    running.level = level;
    running.gain.gain.setTargetAtTime(level, context.currentTime, 0.02); // no click
  }

  private get volume (): number {
    return this.hostVolume ?? (this.muted ? 0 : 1);
  }

  private startHum (context: AudioContext, hum: Hum): AudioNode {
    if (hum === 'thrust') {
      const noise = new AudioBufferSourceNode(context, { buffer: makeNoise(context, 1), loop: true });
      noise.start();
      return noise.connect(new BiquadFilterNode(context, { type: 'lowpass', frequency: 260 }));
    }
    // A siren: one oscillator swings the pitch of another
    const [pitch, rate] = hum === 'largeSaucer' ? [330, 5] : [660, 8];
    const oscillator = new OscillatorNode(context, { type: 'square', frequency: pitch });
    const swing = new OscillatorNode(context, { type: 'triangle', frequency: rate });
    swing.connect(new GainNode(context, { gain: pitch / 4 })).connect(oscillator.frequency);
    swing.start();
    oscillator.start();
    return oscillator;
  }

  private crunch (context: AudioContext, { pitch, seconds }: { pitch: number, seconds: number }, volume: number): void {
    const noise = new AudioBufferSourceNode(context, { buffer: makeNoise(context, seconds, true) });
    const filter = new BiquadFilterNode(context, { type: 'lowpass', frequency: pitch });
    const gain = new GainNode(context, { gain: CRUNCH_VOLUME * volume });
    noise.connect(filter).connect(gain).connect(context.destination);
    noise.start();
  }
}

function makeNoise ({ sampleRate }: AudioContext, seconds: number, fades = false): AudioBuffer {
  const buffer = new AudioBuffer({ length: Math.ceil(seconds * sampleRate), sampleRate });
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = (Math.random() * 2 - 1) * (fades ? (1 - i / samples.length) ** 2 : 1);
  }
  return buffer;
}
