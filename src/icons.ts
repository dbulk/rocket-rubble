import { makeCanvas } from './canvas.ts';
import { POWERUPS, type PowerupType } from './weapons.ts';

const SIZE = 32;

/** A line through these points, around the middle */
type Line = ReadonlyArray<readonly [x: number, y: number]>;

const LINES: Readonly<Record<PowerupType, readonly Line[]>> = {
  machine: [[[0, -8], [0, -5]], [[0, -1.5], [0, 1.5]], [[0, 5], [0, 8]]],
  spread: [[[0, 7], [0, -8]], [[0, 7], [-7, -5]], [[0, 7], [7, -5]]],
  laser: [[[-6, 8], [6, -8]]],
  shield: [[[0, -8], [7, -5], [6, 3], [0, 8], [-6, 3], [-7, -5], [0, -8]]]
};

/** What each powerup looks like, told apart by its shape as well as its color */
export function drawIcons (): Record<PowerupType, HTMLCanvasElement> {
  const draw = (type: PowerupType): HTMLCanvasElement => {
    const { canvas, context } = makeCanvas(SIZE, SIZE);
    context.translate(SIZE / 2, SIZE / 2);
    context.beginPath();
    context.arc(0, 0, SIZE / 2 - 2, 0, Math.PI * 2);
    context.fillStyle = '#1d2440';
    context.fill();
    context.strokeStyle = POWERUPS[type].color;
    context.lineWidth = 2.5;
    context.stroke();
    context.lineWidth = 3;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    for (const line of LINES[type]) {
      context.beginPath();
      line.forEach(([x, y]) => { context.lineTo(x, y); });
      context.stroke();
    }
    return canvas;
  };
  return { machine: draw('machine'), spread: draw('spread'), laser: draw('laser'), shield: draw('shield') };
}
