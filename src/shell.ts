import { el } from './dom.ts';
import { Scoreboard } from './scoreboard.ts';
import { MyScores, type Scores } from './scores.ts';
import { Sound } from './sound.ts';
import styles from './styles.ts';

const BOARD = 'main'; // the only one
const DIALOG_DELAY = 400; // ms before it can be closed, as a click or key may have been meant for the game

/** A stop between levels is a pause too. A dialog is open in every state but playing. */
export type State = 'title' | 'playing' | 'paused' | 'over';

export type Content = Array<string | HTMLElement>;

interface Dialog {
  readonly title: string
  readonly content: Content
  /** On the button that closes it */
  readonly action: string
  /** What happens once it's closed, by its button or the Escape key */
  readonly onClose: () => void
  /** Whether Escape closes it at the moment. It always does if this is left out. */
  readonly canEscape?: () => boolean
}

/** Everything around the rules that isn't about one game: starting, pausing and ending, dialogs, volume and scores */
export abstract class Shell extends HTMLElement {
  static readonly observedAttributes = ['effects-volume'];
  /** The sounds a page around the game can set the volume of, each with an attribute such as effects-volume */
  readonly channels = ['effects'] as const;

  /** Set by a page that keeps public scores. Without it, there are only the player's own. */
  scores: Scores | undefined = undefined;

  protected state: State = 'title';
  protected readonly mine = new MyScores();
  protected readonly sound = new Sound();
  /** Starts with the header. The game adds the rest. */
  protected readonly page: HTMLElement;
  private readonly heading: string;
  private readonly soundButton = this.button('', () => { this.sound.toggle(); this.showSound(); });
  private readonly pauseButton = this.button('Pause', () => { this.pause(); });
  private readonly dialog = el('dialog');
  private shown: Dialog | undefined; // in the dialog
  private shownAt = 0;
  private connection = new AbortController(); // ends when the game leaves the page

  constructor (title: string) {
    super();
    this.heading = title;
    this.page = el('div', { className: 'page' }, el('header', {}, el('h1', {}, title), this.soundButton, this.pauseButton));
    this.attachShadow({ mode: 'open' }).append(el('style', {}, styles), this.page, this.dialog);
    this.showSound();
  }

  /** Replaces the one that's over */
  protected abstract newGame (): void;
  /** Called with every change of state. Whatever moves should do so only while it's playing. */
  protected abstract setPlaying (playing: boolean): void;
  protected abstract titleContent (): Content;
  protected abstract pauseContent (): Content;
  protected abstract formatScore (score: number): string;
  /** Adds what the game listens to outside itself, with the signal, which removes it when the game leaves the page */
  protected listen? (signal: AbortSignal): void;
  /** Called with keys meant for the game, while it's playing. Escape pauses without it. */
  protected keyDown? (event: KeyboardEvent): void;

  connectedCallback (): void {
    this.connection = new AbortController();
    const { signal } = this.connection;
    window.addEventListener('keydown', this.onKeyDown, { signal });
    document.addEventListener('visibilitychange', this.pause, { signal });
    this.listen?.(signal);
    if (this.dialog.open) { // it's back, and carries on from where it was
      this.focusAction();
    } else {
      this.enter('title');
      this.showTitle();
    }
  }

  disconnectedCallback (): void {
    this.pause();
    this.connection.abort();
    this.sound.close();
  }

  /** A page that sets effects-volume, from 0 to 1, takes over from the game's own sound button */
  attributeChangedCallback (_name: string, _old: string | null, value: string | null): void {
    const volume = value === null ? NaN : Number(value);
    this.sound.hostVolume = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : undefined;
    this.soundButton.hidden = this.sound.hostVolume !== undefined;
  }

  protected button (label: string, onClick: () => void, className = ''): HTMLButtonElement {
    const button = el('button', { type: 'button', className }, label);
    button.addEventListener('click', onClick);
    return button;
  }

  protected readonly pause = (): void => {
    if (this.state === 'playing') {
      this.interrupt('Paused', this.pauseContent(), 'Resume');
    }
  };

  /** Pauses with a message of the game's own, such as between levels */
  protected interrupt (title: string, content: Content, action: string): void {
    this.enter('paused');
    this.showDialog({ title, content, action, onClose: () => { this.play(); } });
  }

  /** Ends the game and shows how it went. The note goes before the player's best. */
  protected finish (score: number, title: string, note = ''): void {
    this.enter('over');
    this.mine.refresh();
    const { best } = this.mine;
    const board = this.scoreboard(this.mine.add(score, Date.now()));
    this.showDialog({
      title,
      content: [note + (score > best ? 'Your best yet!' : `Your best is ${this.formatScore(best)}.`), board.element],
      action: 'Play Again',
      onClose: () => { this.play(); },
      // Not while it asks for initials, as that would lose the public score. The button still skips them.
      canEscape: () => board.element.querySelector('form') === null
    });
    if (this.scores !== undefined) {
      void board.connect(this.scores, score);
    }
  }

  /** Whether the dialog has been open for long enough that a click is meant for it */
  protected get dialogReady (): boolean {
    return performance.now() - this.shownAt > DIALOG_DELAY;
  }

  private play (): void {
    if (this.state === 'over') {
      this.newGame();
    }
    if (this.state !== 'paused') {
      this.mine.refresh(); // a game may show the best during play
      this.scores?.start();
    }
    // The dialog gives focus back to the button that opened it, where Space would press it instead of playing
    (this.shadowRoot?.activeElement as HTMLElement | null)?.blur();
    this.sound.unlock();
    this.enter('playing');
  }

  private enter (state: State): void {
    this.state = state;
    const playing = state === 'playing';
    this.page.inert = !playing;
    this.page.classList.toggle('playing', playing);
    this.pauseButton.disabled = !playing;
    this.setPlaying(playing);
  }

  /** Keys typed into the page around the game, such as on its controls, are left alone */
  private ownsKey ({ target }: KeyboardEvent): boolean {
    return target === this || target === document.body || target === document.documentElement;
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (!this.ownsKey(event)) {
      return;
    }
    if (this.state !== 'playing') {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (this.shown?.canEscape?.() !== false) {
          this.closeDialog();
        }
      }
    } else if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.pause();
    } else {
      this.keyDown?.(event);
    }
  };

  private showTitle (): void {
    this.showDialog({
      title: this.heading,
      content: [...this.titleContent(), this.button('High Scores', () => { this.showScores(); }, 'other')],
      action: 'Play',
      onClose: () => { this.play(); }
    });
  }

  private showScores (): void {
    this.mine.refresh();
    const board = this.scoreboard(-1);
    this.showDialog({ title: 'High Scores', content: [board.element], action: 'Play', onClose: () => { this.play(); } });
    if (this.scores !== undefined) {
      void board.connect(this.scores);
    }
  }

  private scoreboard (place: number): Scoreboard {
    return new Scoreboard({ mine: this.mine.entries, place, format: (score) => this.formatScore(score), board: BOARD });
  }

  private showDialog (dialog: Dialog): void {
    const { title, content, action } = dialog;
    this.shown = dialog;
    this.shownAt = performance.now();
    this.dialog.ariaLabel = title;
    this.dialog.replaceChildren(
      el('h2', {}, title),
      ...content.map((part) => typeof part === 'string' ? el('p', {}, part) : part),
      this.button(action, () => { this.closeDialog(); }, 'primary')
    );
    // Not modal, which would shut off the whole page around the game as well
    this.dialog.show();
    this.focusAction();
  }

  private closeDialog (): void {
    if (this.dialogReady) {
      this.dialog.close();
      this.shown?.onClose();
    }
  }

  /** Not the first button in the dialog, such as High Scores */
  private focusAction (): void {
    this.dialog.querySelector<HTMLElement>(':scope > .primary')?.focus();
  }

  private showSound (): void {
    this.soundButton.textContent = this.sound.muted ? 'Sound: Off' : 'Sound: On';
  }
}
