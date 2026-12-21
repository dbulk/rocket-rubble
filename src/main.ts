import { el, reducedMotion } from './dom.ts';
import { COUNT, Game } from './game.ts';
import { seeded } from './random.ts';
import { Sound } from './sound.ts';
import { load, save } from './storage.ts';
import styles from './styles.ts';

const TITLE = 'Game Template';

const formatTime = (seconds: number): string => `${seconds.toFixed(1)} s`;

class GameElement extends HTMLElement {
  static readonly observedAttributes = ['effects-volume'];
  /** The sounds a page around the game can set the volume of, each with an attribute such as effects-volume */
  readonly channels = ['effects'] as const;

  private game = new Game(seeded(Date.now()));
  private playing = false;
  private lastFrame = 0;

  private readonly sound = new Sound();
  private readonly soundButton = this.button('', () => { this.sound.toggle(); this.showSound(); });
  private readonly pauseButton = this.button('Pause', () => { this.pause(); });
  private readonly time = el('p', { className: 'time' });
  private readonly board = el('div', { className: 'board' });
  private readonly page = el('div', { className: 'page' },
    el('header', {}, el('h1', {}, TITLE), this.soundButton, this.pauseButton),
    this.time,
    this.board
  );

  private readonly dialog = el('dialog');

  constructor () {
    super();
    this.attachShadow({ mode: 'open' }).append(el('style', {}, styles), this.page, this.dialog);
    // Play goes on however the dialog was closed, by its button or the Escape key
    this.dialog.addEventListener('close', () => { this.play(); });
    this.showSound();
  }

  connectedCallback (): void {
    window.addEventListener('keydown', this.onKeyDown);
    document.addEventListener('visibilitychange', this.pause);
    this.newGame();
    this.showDialog(TITLE, `Tap 1 to ${COUNT} in order, as fast as you can.`, 'Play');
  }

  disconnectedCallback (): void {
    window.removeEventListener('keydown', this.onKeyDown);
    document.removeEventListener('visibilitychange', this.pause);
    this.playing = false;
  }

  /** A page that sets effects-volume, from 0 to 1, takes over from the game's own sound button */
  attributeChangedCallback (_name: string, _old: string | null, value: string | null): void {
    const volume = value === null ? NaN : Number(value);
    this.sound.hostVolume = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : undefined;
    this.soundButton.hidden = this.sound.hostVolume !== undefined;
  }

  private button (label: string, onClick: () => void, className = ''): HTMLButtonElement {
    const button = el('button', { type: 'button', className }, label);
    button.addEventListener('click', onClick);
    return button;
  }

  /** Keys typed into the page around the game, such as on its controls, are left alone */
  private ownsKey ({ target }: KeyboardEvent): boolean {
    return target === this || target === document.body || target === document.documentElement;
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || !this.ownsKey(event)) {
      return;
    }
    if (this.dialog.open) {
      event.preventDefault();
      this.dialog.close();
    } else if (this.playing) {
      event.preventDefault();
      this.pause();
    }
  };

  private newGame (): void {
    this.game = new Game(seeded(Date.now()));
    this.board.replaceChildren(...this.game.numbers.map((number) => {
      const button = this.button(String(number), () => { this.tap(number, button); });
      return button;
    }));
    this.showTime();
  }

  private play (): void {
    if (!this.isConnected) {
      return;
    }
    if (this.game.won) {
      this.newGame();
    }
    this.setPlaying(true);
    this.lastFrame = performance.now();
    requestAnimationFrame(this.frame);
  }

  private readonly pause = (): void => {
    if (this.playing) {
      this.showDialog('Paused', '', 'Resume');
    }
  };

  private readonly frame = (now: number): void => {
    if (!this.playing) {
      return;
    }
    this.game.step(Math.max(0, now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.showTime();
    requestAnimationFrame(this.frame);
  };

  private tap (number: number, button: HTMLButtonElement): void {
    this.sound.unlock();
    const event = this.game.tap(number);
    if (event === null) {
      return;
    }
    this.sound.play(event);
    if (event === 'wrong') {
      if (!reducedMotion()) {
        button.animate({ translate: ['0', '-6px', '6px', '0'] }, 150);
      }
      return;
    }
    button.ariaDisabled = 'true';
    if (event === 'won') {
      this.showResult();
    }
  }

  private showResult (): void {
    const { time } = this.game;
    const best = load('best');
    const isBest = typeof best !== 'number' || time < best;
    if (isBest) {
      save('best', time);
    }
    this.showDialog(formatTime(time), isBest ? 'Your best time!' : `Your best is ${formatTime(best)}.`, 'Play Again');
  }

  private setPlaying (playing: boolean): void {
    this.playing = playing;
    this.page.inert = !playing;
    this.board.classList.toggle('covered', !playing); // no planning ahead while the clock is stopped
    this.pauseButton.disabled = !playing;
  }

  private showDialog (title: string, text: string, action: string): void {
    this.setPlaying(false);
    this.dialog.ariaLabel = title;
    this.dialog.replaceChildren(
      el('h2', {}, title),
      ...(text === '' ? [] : [el('p', {}, text)]),
      this.button(action, () => { this.dialog.close(); }, 'primary')
    );
    // Not modal, which would shut off the whole page around the game as well
    this.dialog.show();
  }

  private showTime (): void {
    this.time.textContent = formatTime(this.game.time);
  }

  private showSound (): void {
    this.soundButton.textContent = this.sound.muted ? 'Sound: Off' : 'Sound: On';
  }
}

customElements.define('template-game', GameElement);
