(() => {
  'use strict';

  const stages = [
    { name: 'Patch of grass', emoji: '🌱', short: 'Grass', plural: 'patches of grass' },
    { name: 'Sapling', emoji: '🌿', short: 'Sapling', plural: 'saplings' },
    { name: 'Climbing vine', emoji: '🍃', short: 'Vine', plural: 'vines' },
    { name: 'Lemon tree', emoji: '🍋', short: 'Lemon tree', plural: 'lemon trees' },
    { name: 'Spruce tree', emoji: '🌲', short: 'Spruce', plural: 'spruce trees' },
  ];
  const woodlandNames = ['The Meadow', 'The Fern Hollow', 'The Sunlit Grove', 'The Lemon Glade', 'The Evergreen Wilds'];
  const boardEl = document.querySelector('#board');
  const state = {
    level: 1,
    score: 0,
    target: 50,
    nextWorth: 1,
    cells: [],
    selected: null,
    sound: true,
    audio: null,
    toastTimer: null,
    dragStart: null,
    suppressClick: false,
  };

  const $ = (selector) => document.querySelector(selector);

  function boardSize() { return 9 + (state.level - 1) * 3; }
  function columnsFor(size) { return Math.ceil(Math.sqrt(size)); }
  function plantName(level) { return stages[level].short; }

  function newGame() {
    state.level = 1;
    state.score = 0;
    state.target = 50;
    state.nextWorth = 1;
    state.selected = null;
    const starters = [0, 0, 0, 0, 0, 1, 2];
    state.cells = Array(9).fill(null);
    const indices = shuffle([...state.cells.keys()]);
    starters.forEach((value, i) => { state.cells[indices[i]] = value; });
    render();
    showToast('A fresh little patch, just for you 🌱');
  }

  function shuffle(items) {
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  function render() {
    const size = boardSize();
    const cols = columnsFor(size);
    boardEl.style.setProperty('--cols', cols);
    boardEl.setAttribute('aria-rowcount', String(Math.ceil(size / cols)));
    boardEl.setAttribute('aria-colcount', String(cols));
    boardEl.innerHTML = '';

    state.cells.forEach((level, index) => {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = `cell ${level === null ? 'empty' : 'filled'}`;
      if (state.selected === index) cell.classList.add('selected');
      if (state.selected !== null && level !== null && level === state.cells[state.selected] && index !== state.selected) cell.classList.add('matchable');
      cell.dataset.index = String(index);
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('aria-label', level === null ? `Empty space ${index + 1}` : `${stages[level].name}, space ${index + 1}`);
      cell.setAttribute('aria-selected', String(state.selected === index));
      if (level === null) {
        cell.innerHTML = '<span class="empty-mark" aria-hidden="true">+</span>';
      } else {
        cell.draggable = true;
        cell.innerHTML = `<span class="level-number">${String(level + 1).padStart(2, '0')}</span><span class="plant" aria-hidden="true">${stages[level].emoji}</span><span class="plant-name">${stages[level].short}</span>`;
      }
      boardEl.appendChild(cell);
    });

    $('#levelValue').textContent = String(state.level).padStart(2, '0');
    $('#levelName').textContent = woodlandNames[Math.min(state.level - 1, woodlandNames.length - 1)];
    $('#scoreValue').textContent = formatNumber(state.score);
    $('#targetValue').textContent = formatNumber(state.target);
    $('#nextValue').textContent = `${formatNumber(state.nextWorth)} ${state.nextWorth === 1 ? 'pt' : 'pts'}`;
    const progress = Math.min(100, Math.round(state.score / state.target * 100));
    $('#progressFill').style.width = `${progress}%`;
    $('#progressMarker').style.left = `${progress}%`;
    $('#progressPercent').textContent = `${progress}%`;
    const filled = state.cells.filter((cell) => cell !== null).length;
    $('#tileCount').textContent = `${filled} / ${size} spaces`;
    $('#boardHint').innerHTML = state.selected === null
      ? '<span class="hint-sparkle">✦</span> Select two matching plants to merge'
      : '<span class="hint-sparkle">✦</span> Now choose its matching plant';
    renderRecipe();
  }

  function renderRecipe() {
    const active = Math.min(4, Math.floor((state.level - 1) / 2));
    $('#recipeList').innerHTML = stages.map((stage, index) => `
      <div class="recipe-item ${index === active ? 'active' : ''}">
        <span class="recipe-emoji">${stage.emoji}</span><span class="recipe-name">${stage.plural}</span><span class="recipe-level">${String(index + 1).padStart(2, '0')}</span>
      </div>`).join('');
  }

  function formatNumber(value) {
    if (value >= 1e9) return `${(value / 1e9).toFixed(1)}b`;
    if (value >= 1e6) return `${(value / 1e6).toFixed(1)}m`;
    if (value >= 1e4) return `${(value / 1e3).toFixed(1)}k`;
    return String(value);
  }

  function handleCell(index) {
    const value = state.cells[index];
    if (state.selected === null) {
      if (value !== null) {
        state.selected = index;
        render();
      }
      return;
    }
    if (state.selected === index) {
      state.selected = null;
      render();
      return;
    }
    const first = state.selected;
    if (value !== null && value === state.cells[first]) {
      merge(first, index);
      return;
    }
    if (value !== null) {
      state.selected = index;
      render();
    } else {
      state.selected = null;
      render();
    }
  }

  function merge(from, into) {
    const level = state.cells[from];
    if (level === null || state.cells[into] !== level) return;
    state.cells[from] = null;
    state.cells[into] = Math.min(level + 1, stages.length - 1);
    const points = state.nextWorth;
    state.score += points;
    state.nextWorth *= 2;
    state.selected = null;
    const destination = boardEl.querySelector(`[data-index="${into}"]`);
    if (destination) destination.classList.add('pop');
    playChime(level);
    spawnGrass();
    render();
    showToast(level === stages.length - 1
      ? `A little spruce grove! +${formatNumber(points)} ${points === 1 ? 'point' : 'points'}`
      : `${stages[level + 1].name} grown! +${formatNumber(points)} ${points === 1 ? 'point' : 'points'}`);

    if (state.score >= state.target) {
      window.setTimeout(advanceLevel, 720);
    }
  }

  function spawnGrass() {
    const empty = state.cells.map((value, index) => value === null ? index : -1).filter((index) => index >= 0);
    if (empty.length) {
      const index = empty[Math.floor(Math.random() * empty.length)];
      state.cells[index] = 0;
    }
  }

  function advanceLevel() {
    if (state.score < state.target) return;
    const completeLevel = state.level;
    state.level += 1;
    state.target += 5;
    state.score = 0;
    state.nextWorth = 1;
    const oldSize = state.cells.length;
    state.cells.length = boardSize();
    for (let i = oldSize; i < state.cells.length; i++) state.cells[i] = null;
    // New woodland arrives with a few new grassy clearings to get things moving.
    const available = state.cells.map((value, index) => value === null ? index : -1).filter((index) => index >= 0);
    shuffle(available).slice(0, Math.min(3, available.length)).forEach((index) => { state.cells[index] = 0; });
    state.selected = null;
    render();
    showToast(`Level ${completeLevel} complete — welcome to ${woodlandNames[Math.min(state.level - 1, woodlandNames.length - 1)]}!`);
  }

  function showToast(message) {
    const toast = $('#toast');
    toast.textContent = message;
    toast.classList.add('show');
    window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(() => toast.classList.remove('show'), 1900);
  }

  function playChime(level) {
    if (!state.sound) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      if (!state.audio) state.audio = new AudioContext();
      if (state.audio.state === 'suspended') state.audio.resume();
      const now = state.audio.currentTime;
      const notes = [523.25, 659.25, 783.99];
      const oscillator = state.audio.createOscillator();
      const gain = state.audio.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(notes[Math.min(level, 2)], now);
      oscillator.frequency.exponentialRampToValueAtTime(notes[Math.min(level + 1, 2)] * 1.25, now + .14);
      gain.gain.setValueAtTime(.0001, now);
      gain.gain.exponentialRampToValueAtTime(.055, now + .018);
      gain.gain.exponentialRampToValueAtTime(.0001, now + .28);
      oscillator.connect(gain); gain.connect(state.audio.destination);
      oscillator.start(now); oscillator.stop(now + .29);
    } catch (_) { /* Audio is an optional flourish; gameplay never depends on it. */ }
  }

  boardEl.addEventListener('click', (event) => {
    if (state.suppressClick) { state.suppressClick = false; return; }
    const cell = event.target.closest('.cell');
    if (cell) handleCell(Number(cell.dataset.index));
  });

  boardEl.addEventListener('dragstart', (event) => {
    const cell = event.target.closest('.cell.filled');
    if (!cell) { event.preventDefault(); return; }
    state.dragStart = Number(cell.dataset.index);
    event.dataTransfer?.setData('text/plain', String(state.dragStart));
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  });
  boardEl.addEventListener('dragover', (event) => {
    if (event.target.closest('.cell')) event.preventDefault();
  });
  boardEl.addEventListener('drop', (event) => {
    event.preventDefault();
    const cell = event.target.closest('.cell');
    if (!cell) return;
    const from = state.dragStart ?? Number(event.dataTransfer?.getData('text/plain'));
    const into = Number(cell.dataset.index);
    if (Number.isInteger(from) && state.cells[from] !== null && state.cells[from] === state.cells[into] && from !== into) merge(from, into);
    state.dragStart = null;
  });
  boardEl.addEventListener('dragend', () => { state.dragStart = null; });

  let pointerOrigin = null;
  boardEl.addEventListener('pointerdown', (event) => {
    const cell = event.target.closest('.cell.filled');
    if (!cell || event.pointerType === 'mouse') return;
    pointerOrigin = { index: Number(cell.dataset.index), x: event.clientX, y: event.clientY, moved: false };
  });
  boardEl.addEventListener('pointermove', (event) => {
    if (!pointerOrigin) return;
    if (Math.hypot(event.clientX - pointerOrigin.x, event.clientY - pointerOrigin.y) > 12) pointerOrigin.moved = true;
  });
  boardEl.addEventListener('pointerup', (event) => {
    if (!pointerOrigin) return;
    const origin = pointerOrigin;
    pointerOrigin = null;
    if (!origin.moved) return;
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('.cell');
    if (!target) return;
    const into = Number(target.dataset.index);
    if (into !== origin.index && state.cells[origin.index] !== null && state.cells[origin.index] === state.cells[into]) {
      state.suppressClick = true;
      merge(origin.index, into);
      window.setTimeout(() => { state.suppressClick = false; }, 0);
    }
  });
  boardEl.addEventListener('pointercancel', () => { pointerOrigin = null; });

  const modal = $('#modalBackdrop');
  function openHelp() { modal.hidden = false; $('#modalDone').focus(); }
  function closeHelp() { modal.hidden = true; $('#helpBtn').focus(); }
  $('#helpBtn').addEventListener('click', openHelp);
  $('#modalClose').addEventListener('click', closeHelp);
  $('#modalDone').addEventListener('click', closeHelp);
  modal.addEventListener('click', (event) => { if (event.target === modal) closeHelp(); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !modal.hidden) closeHelp(); });
  $('#restartBtn').addEventListener('click', () => {
    if (window.confirm('Start over with a fresh grove? Your current level progress will be lost.')) newGame();
  });
  $('#soundBtn').addEventListener('click', () => {
    state.sound = !state.sound;
    $('#soundBtn').textContent = state.sound ? '♫' : '♪';
    $('#soundBtn').title = state.sound ? 'Sound on' : 'Sound off';
    $('#soundBtn').setAttribute('aria-label', state.sound ? 'Turn sound off' : 'Turn sound on');
    showToast(state.sound ? 'Forest sounds on' : 'Forest sounds off');
  });

  newGame();
})();
