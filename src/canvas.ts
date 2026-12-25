const { width, height } = window.screen;
/** Canvas pixels per field unit: 2, or 3 where a field of 800 by 600 filling the screen would need more to stay sharp */
export const RESOLUTION = Math.min(width / 800, height / 600) * window.devicePixelRatio > 2.1 ? 3 : 2;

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
