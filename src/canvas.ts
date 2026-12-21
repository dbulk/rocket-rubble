export const RESOLUTION = 2; // canvas pixels per field unit, to stay sharp on dense screens

export function makeCanvas (width: number, height: number): { canvas: HTMLCanvasElement, context: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = width * RESOLUTION;
  canvas.height = height * RESOLUTION;
  const context = canvas.getContext('2d');
  if (context === null) {
    throw new Error('This browser has no 2D canvas');
  }
  context.scale(RESOLUTION, RESOLUTION);
  return { canvas, context };
}
