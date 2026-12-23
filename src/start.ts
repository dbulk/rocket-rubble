import { el } from './dom.ts';

export type Content = Array<string | HTMLElement>;

/** What moves behind the start screen */
export interface Backdrop {
  readonly element: HTMLElement
  /** Called with the element on the page. It may be running already. */
  start: () => void
  stop: () => void
}

interface Options {
  readonly name: string
  /** Markup to show instead of the name */
  readonly logo: string | undefined
  readonly backdrop: Backdrop | undefined
  readonly onPlay: () => void
  /** What opens inside the screen, by the label of its button. Made each time it's opened. */
  readonly pages: Readonly<Record<string, () => Content>>
}

/** Texts become paragraphs */
export const parts = (content: Content): HTMLElement[] =>
  content.map((part) => typeof part === 'string' ? el('p', {}, part) : part);

/** What a game opens on. It fills the game's box, with Play always in the same place. */
export class StartScreen {
  readonly element = el('div', { className: 'start' });
  private readonly backdrop: Backdrop | undefined;
  private readonly main: HTMLElement;
  private readonly play: HTMLButtonElement;
  private opened: { page: HTMLElement, back: HTMLButtonElement, from: HTMLButtonElement } | undefined;

  constructor ({ name, logo, backdrop, onPlay, pages }: Options) {
    this.backdrop = backdrop;
    this.play = makeButton('Play', onPlay, 'play');
    const title = el('h1', { ariaLabel: name });
    if (logo === undefined) {
      title.textContent = name;
    } else {
      title.innerHTML = logo;
    }
    const links = Object.entries(pages).map(([label, content]) => {
      const link = makeButton(label, () => { this.open(label, content(), link); });
      return link;
    });
    this.main = el('div', { className: 'main' },
      el('div', { className: 'top' }, title, el('p', {}, 'by Dave Bulkin')),
      this.play,
      el('div', { className: 'links' }, ...links));
    this.element.append(...backdrop === undefined ? [] : [backdrop.element], this.main);
  }

  show (): void {
    this.element.hidden = false;
    this.backdrop?.start();
  }

  hide (): void {
    this.element.hidden = true;
    this.stop();
  }

  /** Stops what moves, such as when the game leaves the page */
  stop (): void {
    this.backdrop?.stop();
  }

  focus (): void {
    (this.opened?.back ?? this.play).focus();
  }

  /** Closes what's open inside the screen. Returns whether anything was. */
  back (): boolean {
    if (this.opened === undefined) {
      return false;
    }
    const { page, from } = this.opened;
    this.opened = undefined;
    page.remove();
    this.main.inert = false;
    from.focus();
    return true;
  }

  private open (label: string, content: Content, from: HTMLButtonElement): void {
    const back = makeButton('Back', () => { this.back(); });
    const page = el('section', { className: 'sub', ariaLabel: label }, el('h2', {}, label), ...parts(content), back);
    this.opened = { page, back, from };
    this.main.inert = true;
    this.element.append(page);
    back.focus({ preventScroll: true }); // it's under a long table, which is read from the top
  }
}

function makeButton (label: string, onClick: () => void, className = ''): HTMLButtonElement {
  const button = el('button', { type: 'button', className }, label);
  button.addEventListener('click', onClick);
  return button;
}
