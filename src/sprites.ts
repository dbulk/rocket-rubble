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
