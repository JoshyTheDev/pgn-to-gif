// Draw a position or an in-between move on a White-at-bottom canvas.

const glyphs = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
};

function drawPiece(context, piece, x, y, size, images) {
  const image = images[piece.color + piece.type];
  if (image?.complete && image.naturalWidth) {
    context.drawImage(image, x + size * 0.06, y + size * 0.06, size * 0.88, size * 0.88);
    return;
  }
  context.fillStyle = piece.color === 'w' ? '#fff' : '#171717';
  context.font = `${size * 0.78}px "DejaVu Sans", "Segoe UI Symbol", serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(glyphs[piece.color][piece.type], x + size * 0.5, y + size * 0.53);
}

export const playerHeight = 36;

// The preview uses DOM player rows. GIF frames draw the rows into the same canvas as the board.
export function drawBoard(context, board, { colors, images, font }, players, clocks) {
  const size = context.canvas.width / 8;
  const offset = players ? playerHeight : 0;
  const [light, dark] = colors;
  if (players) {
    context.fillStyle = '#171717';
    context.fillRect(0, 0, context.canvas.width, offset);
    context.fillStyle = '#f1f1f1';
    context.fillRect(0, context.canvas.height - offset, context.canvas.width, offset);
    const drawPlayer = ({ name, avatar }, side, clock, y, color) => {
      if (avatar?.complete && avatar.naturalWidth) {
        context.drawImage(avatar, 8, y - 12, 24, 24);
      } else {
        context.fillStyle = '#bbb';
        context.fillRect(8, y - 12, 24, 24);
        context.fillStyle = '#111';
        context.font = `12px ${font}`;
        context.textAlign = 'center';
        context.fillText(name.trim().charAt(0).toUpperCase() || side[0], 20, y);
      }
      context.fillStyle = color;
      context.font = `700 16px ${font}`;
      context.textAlign = 'left';
      context.textBaseline = 'middle';
      context.fillText(name, 40, y, context.canvas.width * 0.52);
      if (clocks) {
        context.font = `16px ${font}`;
        context.textAlign = 'right';
        context.fillText(clock || '—', context.canvas.width - 8, y);
      }
    };
    context.textBaseline = 'middle';
    drawPlayer(players[1], 'Black', clocks?.[1], offset / 2, '#fff');
    drawPlayer(players[0], 'White', clocks?.[0], context.canvas.height - offset / 2, '#111');
  }
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      context.fillStyle = (row + col) % 2 ? dark : light;
      context.fillRect(col * size, offset + row * size, size, size);
      const piece = board?.[row][col];
      if (!piece) continue;
      drawPiece(context, piece, col * size, offset + row * size, size, images);
    }
  }
}

// Algebraic files increase across the canvas, while ranks decrease down it.
function square(name) {
  return ['abcdefgh'.indexOf(name[0]), 8 - Number(name[1])];
}

export function drawMove(context, previousFrame, move, progress, style, { reverse = false, players, clocks } = {}) {
  const size = context.canvas.width / 8;
  const offset = players ? playerHeight : 0;
  const from = reverse ? move.to : move.from;
  const to = reverse ? move.from : move.to;
  const pieceAt = (name) => {
    const [col, row] = square(name);
    return previousFrame.board[row][col];
  };
  const movers = [{ from, to, piece: pieceAt(from) }];
  // Castling moves the rook as well as the king.
  const castleSide = move.flags.includes('k') ? 'king' : move.flags.includes('q') ? 'queen' : '';
  if (castleSide) {
    const rank = move.from[1];
    const rookFrom = `${castleSide === 'king' ? 'h' : 'a'}${rank}`;
    const rookTo = `${castleSide === 'king' ? 'f' : 'd'}${rank}`;
    const rookStart = reverse ? rookTo : rookFrom;
    movers.push({
      from: rookStart,
      to: reverse ? rookFrom : rookTo,
      piece: pieceAt(rookStart),
    });
  }
  // Remove moving pieces and captures before drawing the interpolated pieces on top.
  const board = previousFrame.board.map((row) => row.slice());
  for (const mover of movers) {
    const [col, row] = square(mover.from);
    board[row][col] = null;
  }
  if (!reverse && move.captured) {
    const captured = move.flags.includes('e') ? `${move.to[0]}${move.from[1]}` : move.to;
    const [col, row] = square(captured);
    board[row][col] = null;
  }
  drawBoard(context, board, style, players, clocks);
  for (const mover of movers) {
    if (!mover.piece) continue;
    const [fromCol, fromRow] = square(mover.from);
    const [toCol, toRow] = square(mover.to);
    const x = (fromCol + (toCol - fromCol) * progress) * size;
    const y = offset + (fromRow + (toRow - fromRow) * progress) * size;
    drawPiece(context, mover.piece, x, y, size, style.images);
  }
}
