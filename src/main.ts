import { el, reducedMotion } from './dom.ts';
import { Effects } from './effects.ts';
import { Game } from './game.ts';
import { Keys, Touches, action } from './input.ts';
import { Loop } from './loop.ts';
import { seeded } from './random.ts';
import { Renderer } from './renderer.ts';
import { Scoreboard } from './scoreboard.ts';
import { MyScores, type Scores } from './scores.ts';
import { FIELD, shapeField } from './space.ts';
import { Sound } from './sound.ts';
import styles from './styles.ts';
import { makePads } from './touchpad.ts';

const TITLE = 'Rocket Rubble';
const HELP = `Turn: ←/→ or A/D
Thrust: ↑ or W
Fire: Space
Hyperspace: ↓ or S, if you dare

Shoot saucers for powerups.`;
const TOUCH_HELP = `Shoot the rocks, and don't let them hit you.

Shoot saucers for powerups.
Hyperspace takes you anywhere, if you dare.`;

const BOARD = 'main'; // the only one
const HEADER = 50; // pixels, where it's over the game

const DIALOG_DELAY = 400; // ms before its buttons work, as a key may have been meant for the rocket

const onButton = (event: Event): boolean => event.composedPath()[0] instanceof HTMLButtonElement;

const formatScore = (score: number): string => score.toLocaleString();

class GameElement extends HTMLElement {
  static readonly observedAttributes = ['effects-volume'];
  /** The sounds a page around the game can set the volume of, each with an attribute such as effects-volume */
  readonly channels = ['effects'] as const;

  /** Set by a page that keeps public scores. Without it, there are only the player's own. */
  scores: Scores | undefined = undefined;

  private game = new Game(seeded(Date.now()));
  private started = false; // whether this game has been played at all
  private readonly mine = new MyScores();
  private time = 0; // played, in seconds
  private dialogOpened = 0;
  private readonly loop = new Loop(
    (dt) => { this.step(dt); },
    (elapsed) => { this.time += elapsed; this.effects.step(elapsed, this.game.field); this.draw(); }
  );

  private readonly effects = new Effects(Math.random);
  private readonly keys = new Keys();
  private readonly touches = new Touches((code) => { this.press(code); }, (code) => { this.keys.release(code); });
  private readonly renderer = new Renderer();
  private readonly sound = new Sound();
  private readonly soundButton = this.button('', () => { this.sound.toggle(); this.showSound(); });
  private readonly pauseButton = this.button('Pause', () => { this.pause(); });
  private readonly page = el('div', { className: 'page' },
    el('header', {}, el('h1', {}, TITLE), this.soundButton, this.pauseButton),
    this.renderer.canvas,
    ...makePads(this.touches)
  );

  private readonly dialog = el('dialog');
  private readonly touchscreen = matchMedia('(pointer: coarse)');
  private readonly resizing = new ResizeObserver(() => { this.fit(); });

  constructor () {
    super();
    this.renderer.canvas.role = 'img';
    this.attachShadow({ mode: 'open' }).append(el('style', {}, styles), this.page, this.dialog);
    // Play goes on however the dialog was closed, by its button or the Escape key
    this.dialog.addEventListener('close', () => { this.play(); });
    this.showSound();
    void this.renderer.loaded.then(() => { this.draw(); });
  }

  connectedCallback (): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.pause);
    document.addEventListener('visibilitychange', this.pause);
    this.touchscreen.addEventListener('change', this.fit);
    this.addEventListener('fullscreenchange', this.fit);
    this.resizing.observe(this);
    this.fit();
    this.showDialog(TITLE, [this.help, this.button('High Scores', () => { this.showScores(); }, 'other')], 'Play');
  }

  disconnectedCallback (): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.pause);
    document.removeEventListener('visibilitychange', this.pause);
    this.touchscreen.removeEventListener('change', this.fit);
    this.removeEventListener('fullscreenchange', this.fit);
    this.resizing.disconnect();
    this.setPlaying(false);
    this.sound.close();
  }

  /** A page that sets effects-volume, from 0 to 1, takes over from the game's own sound button */
  attributeChangedCallback (_name: string, _old: string | null, value: string | null): void {
    const volume = value === null ? NaN : Number(value);
    this.sound.hostVolume = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : undefined;
    this.soundButton.hidden = this.sound.hostVolume !== undefined;
  }

  /** On a touchscreen or in fullscreen the field takes the shape of the box and fills it, with everything else on top. Otherwise it's always the same. */
  private readonly fit = (): void => {
    const { clientWidth, clientHeight, touchscreen } = this;
    const fills = touchscreen.matches || this.matches(':fullscreen');
    this.page.classList.toggle('fill', fills);
    this.page.classList.toggle('touch', touchscreen.matches);
    this.renderer.statusTop = fills ? HEADER : 0;
    if (!fills) {
      this.game.resize(FIELD);
    } else if (clientWidth > 0 && clientHeight > 0) {
      this.game.resize(shapeField(clientWidth / clientHeight));
    }
    this.draw();
  };

  private get help (): string {
    return this.touchscreen.matches ? TOUCH_HELP : HELP;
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

  /** Escape does nothing then, as it would lose the public score. The dialog's own button still skips it. */
  private get askingInitials (): boolean {
    return this.dialog.querySelector('.scores form') !== null;
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.dialog.open && event.key === 'Escape' && this.ownsKey(event)) {
      event.preventDefault();
      if (this.dialogReady && !this.askingInitials) {
        this.dialog.close();
      }
      return;
    }
    if (!this.loop.running || event.ctrlKey || event.metaKey || event.altKey || !this.ownsKey(event)) {
      return;
    }
    if (event.key === 'p' || event.key === 'P' || event.key === 'Escape') {
      event.preventDefault(); // or the same Escape closes the dialog it opens
      this.pause();
    } else if (event.code === 'Space' && onButton(event)) {
      return; // it presses the button
    } else if (this.press(event.code, event.repeat)) {
      event.preventDefault(); // no scrolling
    }
  };

  /** Returns whether the key does anything */
  private press (code: string, repeat = false): boolean {
    if (!this.loop.running) {
      return false;
    }
    const once = action(code);
    if (once !== undefined && !repeat) {
      this.game[once]();
    }
    return this.keys.press(code) || once !== undefined;
  }

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.keys.release(event.code);
  };

  private play (): void {
    if (!this.isConnected) {
      return;
    }
    if (this.game.over) {
      this.game = new Game(seeded(Date.now()), this.game.field);
      this.started = false;
    }
    if (!this.started) {
      this.started = true;
      this.mine.refresh(); // the best is shown during play
      this.scores?.start();
    }
    // The dialog gives focus back to the button that opened it, where Space would press it instead of firing
    (this.shadowRoot?.activeElement as HTMLElement | null)?.blur();
    this.sound.unlock();
    this.setPlaying(true);
  }

  private readonly pause = (): void => {
    if (this.loop.running) {
      this.showDialog('Paused', [this.help], 'Resume');
    }
  };

  private step (dt: number): void {
    const { game } = this;
    for (const event of game.step(dt, this.keys.controls)) {
      this.sound.play(event);
      this.effects.react(event, reducedMotion());
    }
    if (game.over) {
      this.showResult();
    }
  }

  private draw (): void {
    const { game } = this;
    this.renderer.draw(game, this.effects, this.mine.best, this.time);
    this.hum();
    const label = `A rocket among drifting rocks. Wave ${game.wave}, rockets ${game.ships}`;
    if (this.renderer.canvas.ariaLabel !== label) {
      this.renderer.canvas.ariaLabel = label;
    }
  }

  private hum (): void {
    const { ship, saucer } = this.game;
    const { running } = this.loop;
    this.sound.hum('thrust', running && ship?.thrusting === true);
    this.sound.hum('largeSaucer', running && saucer?.size === 'large');
    this.sound.hum('smallSaucer', running && saucer?.size === 'small');
  }

  private showResult (): void {
    const { score } = this.game;
    this.mine.refresh();
    const { best } = this.mine;
    const board = this.scoreboard(this.mine.add(score, Date.now()));
    this.showDialog(`${formatScore(score)} points`, [score > best ? 'Your best yet!' : `Your best is ${formatScore(best)}.`, board.element], 'Play Again');
    if (this.scores !== undefined) {
      void board.connect(this.scores, score);
    }
  }

  private showScores (): void {
    this.mine.refresh();
    const board = this.scoreboard(-1);
    this.showDialog('High Scores', [board.element], 'Play');
    if (this.scores !== undefined) {
      void board.connect(this.scores);
    }
  }

  private scoreboard (place: number): Scoreboard {
    return new Scoreboard({ mine: this.mine.entries, place, format: formatScore, board: BOARD });
  }

  private setPlaying (playing: boolean): void {
    if (playing) {
      this.loop.start();
    } else {
      this.loop.stop();
      this.sound.rest();
    }
    this.hum();
    this.keys.releaseAll();
    this.touches.clear();
    this.page.inert = !playing && this.dialog.open;
    this.page.classList.toggle('playing', playing);
    this.pauseButton.disabled = !playing;
  }

  private get dialogReady (): boolean {
    return performance.now() - this.dialogOpened > DIALOG_DELAY;
  }

  private showDialog (title: string, content: Array<string | HTMLElement>, label: string): void {
    this.setPlaying(false);
    const close = this.button(label, () => {
      if (this.dialogReady) {
        this.dialog.close();
      }
    }, 'primary');
    this.dialog.ariaLabel = title;
    this.dialog.replaceChildren(
      el('h2', {}, title),
      ...content.map((part) => typeof part === 'string' ? el('p', {}, part) : part),
      close
    );
    // Not modal, which would shut off the whole page around the game as well
    this.dialog.show();
    this.page.inert = true;
    this.dialogOpened = performance.now();
    close.focus(); // not the first button in it, such as High Scores
  }

  private showSound (): void {
    this.soundButton.textContent = this.sound.muted ? 'Sound: Off' : 'Sound: On';
  }
}

customElements.define('rocket-rubble', GameElement);
