// Parse PGN into replay positions and retrieve public Chess.com games.
// Keep the controls available if the CDN is unreachable so the page can explain the failure.
const { Chess } = await import('https://cdn.jsdelivr.net/npm/chess.js@1.4.0/dist/esm/chess.js')
  .catch(() => ({}));
export const chessLoadError = 'Could not load the PGN reader. Check your connection and reload.';

function formatClock(value) {
  const parts = value.split(':');
  if (parts.length !== 3) return value;
  const [hours, minutes, seconds] = parts;
  const sec = String(Math.floor(Number(seconds))).padStart(2, '0');
  return Number(hours) ? `${hours}:${minutes}:${sec}` : `${Number(minutes)}:${sec}`;
}

export const startingBoard = Chess ? new Chess().board() : null;

export function parsePgn(text) {
  if (!Chess) throw new Error(chessLoadError);
  const game = new Chess();
  try {
    game.loadPgn(text);
  } catch {
    throw new Error('Invalid PGN. Check the pasted game and try again.');
  }
  const moves = game.history({ verbose: true });
  if (!moves.length) throw new Error('This PGN has no moves.');
  const headers = game.getHeaders();
  // Start from the game's FEN so composed positions and Black-to-move games work.
  const replay = new Chess(moves[0].before);
  const comments = new Map(game.getComments().map(({ fen, comment }) => [fen, comment]));
  // A clock annotation updates only the player who just moved.
  const clocks = ['', ''];
  const positions = [{ board: replay.board(), clocks: clocks.slice(), label: 'Starting position' }];
  for (const move of moves) {
    replay.move({ from: move.from, to: move.to, promotion: move.promotion });
    const comment = comments.get(move.after) || '';
    const clock = comment.match(/\[%clk\s+([^\]]+)\]/);
    if (clock) clocks[move.color === 'w' ? 0 : 1] = formatClock(clock[1].trim());
    const number = Number(move.before.split(' ')[5]) || Math.ceil(positions.length / 2);
    positions.push({
      board: replay.board(), clocks: clocks.slice(),
      label: `${number}${move.color === 'w' ? '.' : '…'} ${move.san}`, move,
    });
  }
  return { positions, headers };
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function extractPgn(data) {
  if (typeof data === 'string') {
    if (/\[Event\s+"/i.test(data)) return data;
    return extractPgn(parseJson(data));
  }
  if (data?.contents || data?.content) return extractPgn(data.contents || data.content);
  return [data?.pgn, data?.game?.pgn, data?.game?.pgnText, data?.data?.pgn]
    .find((value) => typeof value === 'string' && /\[Event\s+"/i.test(value)) || '';
}

async function fetchJson(endpoint) {
  // The public API supports CORS. The website callback often needs a relay.
  const relay = `https://r.jina.ai/${endpoint}`;
  const routes = [
    ...(endpoint.startsWith('https://api.chess.com/') ? [endpoint, relay] : [relay, endpoint]),
    `https://api.allorigins.win/raw?url=${encodeURIComponent(endpoint)}`,
  ];
  for (const route of routes) {
    try {
      const response = await fetch(route, { signal: AbortSignal.timeout(10000) });
      if (!response.ok) continue;
      const text = await response.text();
      const data = parseJson(text);
      if (data) return data;
      const pgn = extractPgn(text);
      if (pgn) return { pgn };
    } catch {
      // CORS or proxy failures do not rule out the other routes.
    }
  }
  throw new Error('Chess.com endpoint unavailable');
}

export async function fetchChessComPgn(input) {
  let url;
  try {
    url = new URL(input);
  } catch {
    throw new Error('Enter a valid Chess.com game URL');
  }
  if (!['chess.com', 'www.chess.com', 'm.chess.com'].includes(url.hostname.toLowerCase())) {
    throw new Error('Only Chess.com game URLs are supported');
  }
  const match = /\/(?:analysis\/)?game\/(live|daily)\/(\d+)(?:\/|$)/i.exec(url.pathname);
  if (!match) throw new Error('Use a Chess.com live or daily game URL');
  const [, kind, id] = match;
  let game;
  try {
    game = await fetchJson(`https://www.chess.com/callback/${kind}/game/${id}`);
    const pgn = extractPgn(game);
    if (pgn) return pgn;
  } catch {
    // The public archive may still have the game if this route fails.
  }
  // The callback can return metadata without PGN. Use it to locate the monthly archive.
  const metadata = game?.game || game || {};
  const headers = metadata.pgnHeaders || {};
  const date = /^(\d{4})[.\-/](\d{1,2})/.exec(String(headers.Date || ''));
  const end = new Date(Number(metadata.endTime) * 1000);
  const archiveDate = date
    ? [date[1], date[2].padStart(2, '0')]
    : Number.isNaN(end.getTime()) ? null : end.toISOString().slice(0, 7).split('-');
  if (archiveDate) {
    for (const player of [headers.White, headers.Black].filter(Boolean)) {
      try {
        const archive = await fetchJson(`https://api.chess.com/pub/player/${encodeURIComponent(player)}/games/${archiveDate[0]}/${archiveDate[1]}`);
        const archived = archive.games?.find((item) => new RegExp(`/${id}(?:[/?#]|$)`).test(item.url || ''));
        if (archived?.pgn) return archived.pgn.trim();
      } catch {
        // Either player's archive may list the game.
      }
    }
  }
  try {
    const pgn = extractPgn(await fetchJson(`https://api.chess.com/pub/game/${id}`));
    if (pgn) return pgn;
  } catch {
    // Use one final message instead of relay-specific errors.
  }
  throw new Error('Could not fetch that game. On Chess.com, use Share → PGN and paste it instead');
}

export function fetchAvatars(names) {
  return Promise.all(names.map(async (name) => {
    try {
      const profile = await fetchJson(`https://api.chess.com/pub/player/${encodeURIComponent(name)}`);
      return /^https?:\/\//i.test(profile.avatar || '') ? profile.avatar : '';
    } catch {
      // Player portraits are optional; keep the initials.
      return '';
    }
  }));
}
