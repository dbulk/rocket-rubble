import { el, link, reducedMotion } from '@dbulk/game-shell';
import { Shell, type Content } from '@dbulk/game-shell/shell';
import { Drift } from './backdrop.ts';
import { Effects } from './effects.ts';
import { Game, type Input } from './game.ts';
import { Keys, Touches, action } from './input.ts';
import { LOGO } from './logo.ts';
import { Loop } from './loop.ts';
import { Renderer } from './renderer.ts';
import { FIELD, shapeField } from './space.ts';
import { makePads } from './touchpad.ts';
import { Sound } from './sound.ts';
import styles from './styles.ts';

const HELP = `Turn: ←/→ or A/D
Thrust: ↑ or W
Fire: Space
Hyperspace: ↓ or S, if you dare

Shoot saucers for powerups.`;
const TOUCH_HELP = `Shoot the rocks, and don't let them hit you.

Shoot saucers for powerups.
Hyperspace takes you anywhere, if you dare.`;

const REPO = 'https://github.com/dbulk/rocket-rubble';

const credits = (): Content => [
  el('p', {}, 'Made by ', link('Dave Bulkin', 'https://dave.bulkin.net'),
    '\nCode on ', link('GitHub', REPO), ', under the ', link('MIT license', `${REPO}/blob/main/LICENSE`),
    '\nArt includes AI-generated images, edited for the game, under ', link('its own license', `${REPO}/blob/main/LICENSE-ART.md`),
    '\nLogo lettering from ', link('Bungee', 'https://github.com/djrrb/Bungee'), ' by David Jonathan Ross')
];

const onButton = (event: Event): boolean => event.composedPath()[0] instanceof HTMLButtonElement;

const formatScore = (score: number): string => score.toLocaleString();

class GameElement extends Shell {
  private game = new Game(Date.now());
  private input: Input = {}; // since the last step, besides the keys held
  private time = 0; // played, in seconds
  private readonly loop = new Loop(
    (dt) => { this.step(dt); },
    (elapsed) => { this.time += elapsed; this.effects.step(elapsed, this.game.field); this.draw(); }
  );

  private readonly effects = new Effects(Math.random);
  private readonly keys = new Keys();
  private readonly touches = new Touches((code) => { this.press(code); }, (code) => { this.keys.release(code); });
  private readonly renderer = new Renderer();
  protected readonly sound = new Sound(this.volume);
  protected readonly logo = LOGO;
  protected readonly backdrop = new Drift(this.renderer.sprites);
  private readonly header = this.page.querySelector('header') as HTMLElement;
  private readonly touchscreen = matchMedia('(pointer: coarse)');

  constructor () {
    super({
      name: 'Rocket Rubble',
      prefix: 'rocket-rubble:',
      styles,
      countIn: true,
      scores: { board: 'main', format: formatScore, oldKey: 'best' } // best is from before v0.2.0
    });
    this.renderer.canvas.role = 'img';
    this.page.append(this.renderer.canvas, ...makePads(this.touches));
    void this.renderer.loaded.then(() => { this.draw(); this.backdrop.draw(); });
  }

  protected newGame (): void {
    this.game = new Game(Date.now(), this.game.field);
  }

  protected setPlaying (playing: boolean): void {
    if (playing) {
      this.loop.start();
    } else {
      this.loop.stop();
      this.sound.rest();
      this.keys.releaseAll(); // not when play starts, as they may be held from the count
      this.touches.clear();
    }
    this.hum();
    this.input = {};
  }

  protected helpContent (): Content {
    return [this.touchscreen.matches ? TOUCH_HELP : HELP];
  }

  protected creditsContent (): Content {
    return credits();
  }

  protected pauseContent (): Content {
    return this.helpContent();
  }

  protected listen (signal: AbortSignal): void {
    window.addEventListener('keyup', ({ code }) => { this.keys.release(code); }, { signal });
    window.addEventListener('blur', this.pause, { signal });
    this.touchscreen.addEventListener('change', this.fit, { signal });
    this.addEventListener('fullscreenchange', this.fit, { signal });
    const resizing = new ResizeObserver(this.fit);
    resizing.observe(this);
    resizing.observe(this.header); // it has no height until it's shown
    signal.addEventListener('abort', () => { resizing.disconnect(); });
    this.fit();
  }

  protected keyDown (event: KeyboardEvent): void {
    if (event.key === 'p' || event.key === 'P') {
      event.preventDefault();
      this.pause();
    } else if (event.code === 'Space' && onButton(event)) {
      return; // it presses the button
    } else if (this.press(event.code, event.repeat)) {
      event.preventDefault(); // no scrolling
    }
  }

  /** On a touchscreen or in fullscreen the field takes the shape of the box and fills it, with everything else on top. Otherwise it's always the same. */
  private readonly fit = (): void => {
    const { clientWidth, clientHeight, touchscreen } = this;
    const fills = touchscreen.matches || this.matches(':fullscreen');
    this.page.classList.toggle('fill', fills);
    this.page.classList.toggle('touch', touchscreen.matches);
    this.renderer.statusTop = fills ? this.header.offsetTop + this.header.offsetHeight + 4 : 0;
    if (!fills) {
      this.game.step(0, { field: FIELD });
    } else if (clientWidth > 0 && clientHeight > 0) {
      this.game.step(0, { field: shapeField(clientWidth / clientHeight) });
    }
    this.draw();
  };

  /** Returns whether the key does anything */
  private press (code: string, repeat = false): boolean {
    if (this.state !== 'playing' && this.state !== 'counting') {
      return false;
    }
    const once = action(code);
    if (once !== undefined && !repeat) {
      this.input = { ...this.input, [once]: true };
    }
    return this.keys.press(code) || once !== undefined;
  }

  private step (dt: number): void {
    const { game, input } = this;
    this.input = {};
    for (const event of game.step(dt, { ...this.keys.controls, ...input })) {
      this.sound.play(event);
      this.effects.react(event, reducedMotion());
    }
    if (game.over) {
      this.finish(`${formatScore(game.score)} points`, { score: game.score });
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
    const playing = this.state === 'playing';
    this.sound.hum('thrust', playing && ship?.thrusting === true);
    this.sound.hum('largeSaucer', playing && saucer?.size === 'large');
    this.sound.hum('smallSaucer', playing && saucer?.size === 'small');
  }
}

customElements.define('rocket-rubble', GameElement);
