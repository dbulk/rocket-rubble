export const RESOLUTION = 2; // canvas pixels per field unit, to stay sharp on dense screens

/** Sizes are in field units. Setting them clears the canvas and all its settings. */
export function sizeCanvas (context: CanvasRenderingContext2D, width: number, height: number): void {
  context.canvas.width = width * RESOLUTION;
  context.canvas.height = height * RESOLUTION;
  context.scale(RESOLUTION, RESOLUTION);
}

export function makeCanvas (width: number, height: number): { canvas: HTMLCanvasElement, context: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (context === null) {
    throw new Error('This browser has no 2D canvas');
  }
  sizeCanvas(context, width, height);
  return { canvas, context };
}
