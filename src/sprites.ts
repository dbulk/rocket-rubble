import { makeCanvas } from './canvas.ts';
import flame from './assets/flame.png';
import rock1 from './assets/rock1.png';
import rock2 from './assets/rock2.png';
import rock3 from './assets/rock3.png';
import rock4 from './assets/rock4.png';
import rock5 from './assets/rock5.png';
import rocket from './assets/rocket.png';
import saucer from './assets/saucer.png';

export const SPRITE_SIZE = 256; // pixels each way, for all but the flame

function load (url: string): HTMLImageElement {
  const image = new Image();
  image.src = url;
  return image;
}

/** Each is drawn around the middle of its picture */
export const loadSprites = () => ({
  /** Nose up */
  rocket: load(rocket),
  /** Only as big as the flame, pointing down */
  flame: load(flame),
  /** One for each shape, used for all three sizes. The radius is of a circle with the same area, in pixels. */
  rocks: [
    { image: load(rock1), radius: 113 },
    { image: load(rock2), radius: 128 },
    { image: load(rock3), radius: 108 },
    { image: load(rock4), radius: 111 },
    { image: load(rock5), radius: 109 }
  ],
  saucer: load(saucer)
});

export type Sprites = ReturnType<typeof loadSprites>;

/** The same rock in steel blue with a pale rim, so that it stands out by more than its color */
export function drawIron (image: HTMLImageElement, radius: number): HTMLCanvasElement {
  const { canvas, context } = makeCanvas(SPRITE_SIZE, SPRITE_SIZE);
  if (image.naturalWidth === 0) {
    return canvas; // it never loaded
  }
  const middle = SPRITE_SIZE / 2;
  context.drawImage(image, 0, 0, SPRITE_SIZE, SPRITE_SIZE);
  context.globalCompositeOperation = 'color';
  context.fillStyle = '#5f8fc0';
  context.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  context.globalCompositeOperation = 'destination-in';
  context.drawImage(image, 0, 0, SPRITE_SIZE, SPRITE_SIZE);
  context.globalCompositeOperation = 'source-over';
  context.beginPath();
  context.arc(middle, middle, radius - 6, 0, Math.PI * 2);
  context.strokeStyle = '#cfe4f7';
  context.lineWidth = 9;
  context.stroke();
  return canvas;
}
