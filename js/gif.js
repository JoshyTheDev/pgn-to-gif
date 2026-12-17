// Render replay frames into a GIF and manage the encoder's worker lifetime.
import { drawBoard, drawMove, playerHeight } from './board.js';

const workerScript = 'https://cdn.jsdelivr.net/npm/gif.js@0.2.0/dist/gif.worker.js';

export async function createGif({ frames, players, hasClocks, style, size }) {
  if (!window.GIF) throw new Error('Could not load the GIF encoder. Check your connection and reload.');
  const response = await fetch(workerScript, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error('Could not load the GIF encoder worker.');
  // Workers need a same-origin URL. Fetch the pinned CDN script and give it a blob URL.
  const workerUrl = URL.createObjectURL(new Blob([await response.text()], { type: 'text/javascript' }));
  let gif;
  try {
    await Promise.allSettled([
      ...Object.values(style.images),
      ...players.map(({ avatar }) => avatar).filter(Boolean),
    ].map((image) => image.decode()));

    const output = document.createElement('canvas');
    output.width = size;
    output.height = size + 2 * playerHeight;
    // Passing the context makes gif.js read pixels here instead of copying through its own canvas.
    const context = output.getContext('2d', { willReadFrequently: true });
    gif = new window.GIF({
      workers: 2, quality: 10, width: output.width, height: output.height,
      workerScript: workerUrl, repeat: 0,
    });

    for (const [index, frame] of frames.entries()) {
      const clocks = hasClocks ? frame.clocks : undefined;
      if (style.animate && frame.move) {
        // Three intermediate frames plus the final board keep each ply at 500 ms.
        for (let step = 1; step < 4; step++) {
          drawMove(context, frames[index - 1], frame.move, step / 4, style, { players, clocks });
          gif.addFrame(context, { copy: true, delay: 60 });
        }
      }
      drawBoard(context, frame.board, style, players, clocks);
      gif.addFrame(context, { copy: true, delay: style.animate && frame.move ? 320 : 500 });
    }

    return await new Promise((resolve, reject) => {
      gif.on('finished', resolve);
      gif.render();
      // gif.js 0.2.0 does not forward worker errors to its event emitter.
      for (const worker of [...gif.activeWorkers, ...gif.freeWorkers]) {
        worker.onerror = () => reject(new Error('The GIF encoder worker failed.'));
        worker.onmessageerror = worker.onerror;
      }
    });
  } finally {
    // gif.js retains idle workers for reuse. Each export has its own encoder.
    if (gif) {
      for (const worker of [...gif.activeWorkers, ...gif.freeWorkers]) worker.terminate();
    }
    URL.revokeObjectURL(workerUrl);
  }
}
