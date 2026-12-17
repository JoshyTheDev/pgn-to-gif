// Connect the editor controls to the current game, board, and GIF download.
import { drawBoard, drawMove } from './board.js';
import { chessLoadError, fetchAvatars, fetchChessComPgn, parsePgn, startingBoard } from './game.js';
import { createGif } from './gif.js';
import { setupSettings } from './settings.js';

const $ = (id) => document.getElementById(id);
const canvas = $('board');
const context = canvas.getContext('2d');
const status = $('status');
const seek = $('seek');
const exportButton = $('export');
const preview = $('preview');
const download = $('download');
const players = ['White', 'Black'].map((side) => ({
  side,
  name: $(`name${side}`),
  avatar: $(`avatar${side}`),
  initial: $(`initial${side}`),
  clock: $(`clock${side}`),
}));
const gameControls = ['first', 'prev', 'play', 'next', 'last', 'seek'].map($);

// A new frames array identifies each import, including an invalid PGN that clears the board.
let frames = [];
let index = 0;
let hasClocks = false;
let timer;
let animationFrame;
let exporting = false;
let resultUrl;

const getStyle = setupSettings(() => {
  // A moving frame already reads the latest style on each repaint.
  if (!getStyle().animate) stopAnimation();
  if (animationFrame === undefined) drawCurrentPosition();
});

function drawCurrentPosition() {
  drawBoard(context, frames[index]?.board ?? startingBoard, getStyle());
}

function stopAnimation() {
  cancelAnimationFrame(animationFrame);
  animationFrame = undefined;
}

// Animate adjacent positions only so longer seeks jump straight to their destination.
function showPosition(next) {
  const previousIndex = index;
  index = Math.max(0, Math.min(frames.length - 1, next));
  const frame = frames[index];
  const reverse = index < previousIndex;
  const move = reverse ? frames[previousIndex]?.move : frame?.move;
  stopAnimation();
  if (getStyle().animate && Math.abs(index - previousIndex) === 1 && move) {
    let start;
    function tick(now) {
      start ??= now;
      const progress = Math.min((now - start) / 220, 1);
      if (progress < 1) {
        drawMove(context, frames[previousIndex], move, progress, getStyle(), { reverse });
        animationFrame = requestAnimationFrame(tick);
      } else {
        animationFrame = undefined;
        drawCurrentPosition();
      }
    }
    animationFrame = requestAnimationFrame(tick);
  } else {
    drawCurrentPosition();
  }

  $('moveLabel').textContent = frame?.label ?? 'Starting position';
  for (const [i, { clock }] of players.entries()) clock.textContent = frame?.clocks[i] || '—';
  seek.value = index;
  if (!exporting && frame) status.textContent = `Position ${index} of ${frames.length - 1}`;
}

function stopPlayback() {
  clearInterval(timer);
  timer = undefined;
  $('play').textContent = 'Play';
}

// Portraits are optional. Keep initials visible until the CORS-enabled image has loaded.
for (const { avatar, initial } of players) {
  avatar.crossOrigin = 'anonymous';
  avatar.addEventListener('load', () => {
    avatar.hidden = false;
    initial.hidden = true;
  });
}

async function showAvatars(names, gameFrames) {
  const urls = await fetchAvatars(names);
  if (frames !== gameFrames) return;
  for (const [i, url] of urls.entries()) {
    if (url) players[i].avatar.src = url;
  }
}

function clearDownload() {
  if (!resultUrl) return;
  preview.hidden = true;
  preview.removeAttribute('src');
  download.hidden = true;
  download.removeAttribute('href');
  URL.revokeObjectURL(resultUrl);
  resultUrl = undefined;
}

function loadGame(text, imported = false) {
  stopPlayback();
  clearDownload();
  let headers = {};
  let message;
  try {
    ({ positions: frames, headers } = parsePgn(text));
    if (imported) message = `Chess.com game loaded · Position 0 of ${frames.length - 1}`;
    else message = `Position 0 of ${frames.length - 1}`;
  } catch (error) {
    frames = [];
    message = error.message;
  }

  index = 0;
  hasClocks = frames.some((frame) => frame.clocks.some(Boolean));
  seek.max = Math.max(0, frames.length - 1);
  for (const control of gameControls) control.disabled = !frames.length;
  exportButton.disabled = exporting || !frames.length;
  const names = players.map(({ side }) => headers[side] || side);
  for (const [i, { side, name, avatar, initial, clock }] of players.entries()) {
    name.textContent = names[i];
    initial.textContent = names[i].trim().charAt(0).toUpperCase() || side[0];
    initial.hidden = false;
    avatar.hidden = true;
    avatar.removeAttribute('src');
    clock.hidden = !hasClocks;
  }
  showPosition(0);
  status.textContent = message;
  if (frames.length && (imported || /chess\.com/i.test(`${headers.Site || ''} ${headers.Link || ''}`))) {
    showAvatars(names, frames);
  }
}

const input = $('pgn');
input.addEventListener('paste', async (event) => {
  const pasted = event.clipboardData?.getData('text').trim();
  if (!pasted || input.readOnly) return;
  event.preventDefault();
  input.value = pasted;
  if (!/^https?:\/\/(?:www\.|m\.)?chess\.com(?:\/|$)/i.test(pasted)) {
    loadGame(pasted);
    return;
  }

  stopPlayback();
  input.readOnly = true;
  status.textContent = 'Fetching Chess.com game…';
  try {
    const pgn = await fetchChessComPgn(pasted);
    input.value = pgn;
    loadGame(pgn, true);
  } catch (error) {
    status.textContent = error.message;
  } finally {
    input.readOnly = false;
  }
});

$('first').addEventListener('click', () => showPosition(0));
$('prev').addEventListener('click', () => showPosition(index - 1));
$('next').addEventListener('click', () => showPosition(index + 1));
$('last').addEventListener('click', () => showPosition(frames.length - 1));
seek.addEventListener('input', () => showPosition(Number(seek.value)));
$('play').addEventListener('click', () => {
  if (timer !== undefined) {
    stopPlayback();
    return;
  }
  if (index === frames.length - 1) showPosition(0);
  $('play').textContent = 'Pause';
  timer = setInterval(() => showPosition((index + 1) % frames.length), 500);
});

exportButton.addEventListener('click', async () => {
  const gameFrames = frames;
  exporting = true;
  exportButton.disabled = true;
  status.textContent = 'Creating GIF…';
  try {
    // Capture the selected settings now. Discard the result if another game is imported.
    const blob = await createGif({
      frames: gameFrames,
      hasClocks,
      players: players.map(({ name, avatar }) => ({
        name: name.textContent,
        avatar: !avatar.hidden ? avatar : undefined,
      })),
      style: getStyle(),
      size: canvas.width,
    });
    if (frames !== gameFrames) return;
    clearDownload();
    resultUrl = URL.createObjectURL(blob);
    preview.src = download.href = resultUrl;
    preview.hidden = download.hidden = false;
    status.textContent = 'GIF ready';
  } catch (error) {
    if (frames === gameFrames) status.textContent = error.message;
  } finally {
    exporting = false;
    exportButton.disabled = !frames.length;
  }
});

$('themeToggle').addEventListener('click', () => {
  const root = document.documentElement;
  const dark = root.dataset.theme !== 'dark';
  root.dataset.theme = dark ? 'dark' : 'light';
  $('themeToggle').setAttribute('aria-label', `Switch to ${dark ? 'light' : 'dark'} theme`);
  $('moon').toggleAttribute('hidden', dark);
  $('sun').toggleAttribute('hidden', !dark);
});

drawCurrentPosition();
if (!startingBoard) status.textContent = chessLoadError;
