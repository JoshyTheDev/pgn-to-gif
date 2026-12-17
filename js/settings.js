// Display choices and defaults shared by the controls, preview, and GIF export.
const themes = {
  green: ['Green', '#eeeed2', '#769656'],
  brown: ['Brown', '#f0d9b5', '#b58863'],
  blue: ['Blue', '#dee3e6', '#8ca2ad'],
  mono: ['Mono', '#f1f1f1', '#858585'],
};
const packs = { livius: 'Livius' };
const fonts = {
  system: ['System sans', '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'],
  serif: ['Serif', 'Georgia, "Times New Roman", serif'],
  mono: ['Monospace', 'ui-monospace, "SFMono-Regular", Consolas, monospace'],
};
const defaults = { theme: 'green', pack: 'livius', font: 'mono', animate: false };

export function setupSettings(onChange) {
  const boardArea = document.getElementById('boardArea');
  const themeList = document.getElementById('boardThemes');
  const pieceList = document.getElementById('piecePacks');
  const fontSelect = document.getElementById('fontSelect');
  const animate = document.getElementById('moveAnimation');
  const images = {};
  const settings = { ...defaults };

  // Native buttons handle Enter and Space. aria-pressed exposes the active choice.
  function addChoice(list, key, value, label, preview) {
    const button = document.createElement('button');
    button.type = 'button';
    button.value = value;
    button.setAttribute('aria-pressed', String(settings[key] === value));
    button.append(preview, label);
    button.addEventListener('click', () => {
      if (settings[key] === value) return;
      list.querySelector('[aria-pressed="true"]').setAttribute('aria-pressed', 'false');
      button.setAttribute('aria-pressed', 'true');
      settings[key] = value;
      applySettings();
      onChange();
    });
    list.append(button);
  }

  for (const [key, [label, ...colors]] of Object.entries(themes)) {
    const preview = document.createElement('span');
    preview.className = 'swatches';
    preview.setAttribute('aria-hidden', 'true');
    for (const color of colors) {
      const swatch = document.createElement('span');
      swatch.style.backgroundColor = color;
      preview.append(swatch);
    }
    addChoice(themeList, 'theme', key, label, preview);
  }

  // The preview images double as the canvas artwork, so each asset loads once.
  for (const [key, label] of Object.entries(packs)) {
    const preview = document.createElement('span');
    preview.className = 'piece-preview';
    images[key] = {};
    for (const color of ['w', 'b']) {
      const row = document.createElement('span');
      row.className = 'piece-row';
      preview.append(row);
      for (const type of 'kqrbnp') {
        const piece = color + type;
        const image = new Image();
        image.alt = '';
        image.src = new URL(`../assets/pieces/${key}/${piece}.svg`, import.meta.url).href;
        images[key][piece] = image;
        row.append(image);
      }
    }
    addChoice(pieceList, 'pack', key, label, preview);
    // The renderer falls back to Unicode for any image that fails to decode.
    Promise.allSettled(Object.values(images[key]).map((image) => image.decode())).then(() => {
      if (settings.pack === key) onChange();
    });
  }

  for (const [key, [label]] of Object.entries(fonts)) fontSelect.add(new Option(label, key));
  fontSelect.value = settings.font;
  fontSelect.addEventListener('change', () => {
    settings.font = fontSelect.value;
    applySettings();
  });
  animate.checked = settings.animate;
  animate.addEventListener('change', () => {
    settings.animate = animate.checked;
    onChange();
  });

  function applySettings() {
    const [, light, dark] = themes[settings.theme];
    pieceList.style.setProperty('--board-light', light);
    pieceList.style.setProperty('--board-dark', dark);
    boardArea.style.fontFamily = fonts[settings.font][1];
  }

  applySettings();
  return () => ({
    colors: themes[settings.theme].slice(1),
    images: images[settings.pack],
    font: fonts[settings.font][1],
    animate: settings.animate,
  });
}
