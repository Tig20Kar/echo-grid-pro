const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const levelDisplay = document.getElementById('level-display');
const livesDisplay = document.getElementById('lives-display');
const movesDisplay = document.getElementById('moves-display');
const parDisplay = document.getElementById('par-display');
const bestStarsDisplay = document.getElementById('best-stars-display');
const levelModal = document.getElementById('levelModal');
const levelGrid = document.getElementById('levelGrid');
const totalStarsBadge = document.getElementById('totalStarsBadge');
const startScreen = document.getElementById('startScreen');
const hintBanner = document.getElementById('hintBanner');
const muteBtn = document.getElementById('muteBtn');
const winScreen = document.getElementById('winScreen');
const victoryStars = document.getElementById('victoryStars');
const victorySummary = document.getElementById('victorySummary');
const nextLevelBtn = document.getElementById('nextLevelBtn');

const MAX_LIVES = 3;


function startDailyChallenge() {
  const now = new Date();
  const stamp = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  let hash = 0; for (const ch of stamp) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const idx = hash % LEVELS.length;
  loadLevel(idx);
  dailyMode = true;
  dailyChallengeDate = stamp;
  isStartOpen = false;
  startScreen.classList.remove('open');
  hintBanner.textContent = `📅 Daily Challenge · ${stamp} · Այսօրվա մակարդակ #${idx+1}`;
}
function playLastReplay() {
  const rawLevel = localStorage.getItem('echoGridLastReplayLevel');
  const idx = Number(rawLevel);
  if (rawLevel === null || !Number.isInteger(idx) || idx < 0 || idx >= LEVELS.length) {
    hintBanner.textContent = 'Replay դեռ չկա․ ավարտիր որևէ մակարդակ՝ խաղը պահպանելու համար։'; return;
  }
  let data;
  try { data = JSON.parse(localStorage.getItem(`echoGridReplay_${idx}`) || 'null'); } catch(e) {}
  if (!data || !Array.isArray(data.moves) || !data.moves.length) {
    hintBanner.textContent = 'Պահպանված Replay չի գտնվել։'; return;
  }
  clearTimeout(replayTimer);
  loadLevel(idx);
  isStartOpen = false; startScreen.classList.remove('open');
  isReplaying = true;
  hintBanner.textContent = `▶ Replay · Մակարդակ #${idx+1}`;
  let i = 0;
  const step = () => {
    if (i >= data.moves.length || isWon || isGameOver) { isReplaying = false; return; }
    const m = data.moves[i++];
    movePlayers(m.dx, m.dy);
    replayTimer = setTimeout(step, reduceMotion ? 80 : 360);
  };
  replayTimer = setTimeout(step, 250);
}
function openSettings() {
  const screen = document.getElementById('settingsScreen');
  document.getElementById('soundSetting').checked = !isMuted;
  document.getElementById('motionSetting').checked = reduceMotion;
  document.getElementById('hapticsSetting').checked = hapticsEnabled;
  screen.classList.add('open'); screen.setAttribute('aria-hidden','false');
}
function closeSettings() {
  const screen = document.getElementById('settingsScreen');
  screen.classList.remove('open'); screen.setAttribute('aria-hidden','true');
}
function saveSettings() {
  isMuted = !document.getElementById('soundSetting').checked;
  reduceMotion = document.getElementById('motionSetting').checked;
  hapticsEnabled = document.getElementById('hapticsSetting').checked;
  localStorage.setItem('echoGridMuted', String(isMuted));
  localStorage.setItem('echoGridReduceMotion', String(reduceMotion));
  localStorage.setItem('echoGridHaptics', String(hapticsEnabled));
  updateMuteUI(); closeSettings();
}
function mobileMove(dx,dy) {
  if (hapticsEnabled && navigator.vibrate) navigator.vibrate(12);
  movePlayers(dx,dy);
}
window.startDailyChallenge = startDailyChallenge;
window.playLastReplay = playLastReplay;
window.openSettings = openSettings;
window.closeSettings = closeSettings;
window.saveSettings = saveSettings;
window.mobileMove = mobileMove;

// --- Ձայնային սինթեզատոր և Mute ---
let isMuted = localStorage.getItem('echoGridMuted') === 'true';
const AudioContextClass = window.AudioContext || window.webkitAudioContext;
const audioCtx = AudioContextClass ? new AudioContextClass() : null;

function updateMuteUI() {
  muteBtn.textContent = isMuted ? '🔇 Անջատված' : '🔊 Ձայն';
  muteBtn.classList.toggle('muted', isMuted);
}

function toggleMute() {
  isMuted = !isMuted;
  localStorage.setItem('echoGridMuted', String(isMuted));
  updateMuteUI();
  if (!isMuted) playTone(440, 'sine', 0.06, 0.08);
}

function playTone(freq, type = 'sine', duration = 0.08, vol = 0.1) {
  if (isMuted || !audioCtx) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  gain.gain.setValueAtTime(vol, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

function playBombSound() {
  playTone(140, 'sawtooth', 0.2, 0.14);
  setTimeout(() => playTone(85, 'square', 0.22, 0.12), 70);
}

function playTeleportSound() {
  playTone(587.33, 'sine', 0.09, 0.09);
  setTimeout(() => playTone(880, 'triangle', 0.12, 0.09), 60);
}

// --- Վիճակ և պահպանում ---
let bestStars = {};
try {
  const savedStars = JSON.parse(localStorage.getItem('echoGridStars') || '{}');
  if (savedStars && typeof savedStars === 'object' && !Array.isArray(savedStars)) {
    bestStars = savedStars;
  }
} catch (error) {
  bestStars = {};
}

let currentLevelIdx = 0;
let activeLevel = null;
let isCustomTesting = false;
let grid = [];
let entities = [];
let history = [];
let moves = 0;
let lives = MAX_LIVES;
let hintIndex = 0;
let isWon = false;
let isGameOver = false;
let earnedStars = 0;
let overlayAlpha = 0;
let shakeTime = 0;
let flashAlpha = 0;
let isStartOpen = true;
let isLevelSelectOpen = false;
let autoTimer = null;
let particles = [];
let goalBurstTriggered = {};
let hasKey = false;
let moveLog = [];
let replayTimer = null;
let isReplaying = false;
let reduceMotion = localStorage.getItem('echoGridReduceMotion') === 'true';
let hapticsEnabled = localStorage.getItem('echoGridHaptics') === 'true';
let dailyMode = false;
let dailyChallengeDate = null;

function formatStars(count) {
  return '★'.repeat(count) + '☆'.repeat(Math.max(0, 3 - count));
}

function formatLives(count) {
  return '♥'.repeat(Math.max(0, count)) + '♡'.repeat(Math.max(0, MAX_LIVES - count));
}

function calculateStars(playerMoves, par) {
  if (playerMoves <= par) return 3;
  if (playerMoves <= par + 2) return 2;
  return 1;
}

function getTotalStars() {
  let sum = 0;
  for (let i = 0; i < LEVELS.length; i++) {
    sum += bestStars[i] || 0;
  }
  return sum;
}

// --- Մեկնարկային էկրան և մակարդակների ընտրություն ---
function startGame() {
  isStartOpen = false;
  startScreen.classList.remove('open');
  const savedLevel = Number.parseInt(localStorage.getItem('echoGridLastLevel') || '0', 10);
  if (Number.isInteger(savedLevel) && savedLevel >= 0 && savedLevel < LEVELS.length && savedLevel !== currentLevelIdx) {
    loadLevel(savedLevel);
  }
  playTone(523.25, 'sine', 0.1, 0.1);
}

function openLevelsFromStart() {
  isStartOpen = false;
  startScreen.classList.remove('open');
  toggleLevelSelect(true);
}

function renderLevelSelect() {
  totalStarsBadge.textContent = `★ ${getTotalStars()} / ${LEVELS.length * 3}`;
  levelGrid.innerHTML = '';

  const chapterSize = 10;
  const chapterNames = ['Հիմունքներ', 'Սառույց և ռումբեր', 'Տելեպորտներ', 'Բազմաֆիգուր մարտահրավերներ', 'Վարպետության փորձություն'];
  for (let start = 0; start < LEVELS.length; start += chapterSize) {
    const end = Math.min(start + chapterSize, LEVELS.length);
    const chapterStars = LEVELS.slice(start, end).reduce((sum, _, offset) => sum + (bestStars[start + offset] || 0), 0);
    const chapterDone = LEVELS.slice(start, end).filter((_, offset) => (bestStars[start + offset] || 0) > 0).length;
    const heading = document.createElement('div');
    heading.className = 'chapter-heading';
    heading.innerHTML = `<span>ԳԼՈՒԽ ${Math.floor(start / chapterSize) + 1} · ${chapterNames[Math.floor(start / chapterSize)] || 'Նոր մարտահրավերներ'}</span><span class="chapter-meta">${chapterDone}/${end - start} · ★ ${chapterStars}/${(end - start) * 3}</span>`;
    levelGrid.appendChild(heading);

    for (let idx = start; idx < end; idx++) {
      const lvl = LEVELS[idx];
      const stars = bestStars[idx] || 0;
      const card = document.createElement('div');
      card.className = `level-card${idx === currentLevelIdx ? ' active' : ''}${stars > 0 ? ' completed' : ''}`;
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');
      card.setAttribute('aria-label', `Մակարդակ ${idx + 1}, ${stars} աստղ`);
      card.onclick = () => selectLevel(idx);
      card.onkeydown = (event) => { if (event.key === 'Enter' || event.key === ' ') selectLevel(idx); };
      const countBadge = lvl.pieces && lvl.pieces.length > 2 ? ` · ${lvl.pieces.length}x` : '';
      card.innerHTML = `
        <span class="level-num">#${idx + 1}${countBadge}</span>
        <span class="level-stars">${formatStars(stars)}</span>
        <span class="level-par">Գնահատական՝ ${stars}/3 · Par: ${lvl.par}</span>
      `;
      levelGrid.appendChild(card);
    }
  }
}

function toggleLevelSelect(forceState) {
  if (isStartOpen) return;
  isLevelSelectOpen = typeof forceState === 'boolean' ? forceState : !isLevelSelectOpen;
  levelModal.classList.toggle('open', isLevelSelectOpen);
  if (isLevelSelectOpen) renderLevelSelect();
}

function selectLevel(idx) {
  clearTimeout(autoTimer);
  loadLevel(idx);
  toggleLevelSelect(false);
  playTone(360, 'sine', 0.08, 0.08);
}

function resetProgress() {
  if (!confirm('Վստա՞հ ես, որ ցանկանում ես զրոյացնել ամբողջ առաջընթացը։')) return;
  bestStars = {};
  localStorage.removeItem('echoGridStars');
  localStorage.removeItem('echoGridLastLevel');
  loadLevel(0);
  updateUI();
  renderLevelSelect();
  playTone(220, 'triangle', 0.1, 0.08);
}

// --- Հուշման համակարգ ---
function useHint() {
  if (isStartOpen || isLevelSelectOpen || isWon || isGameOver) return;
  const lvl = activeLevel || LEVELS[currentLevelIdx];
  const hints = lvl.hints || [];
  if (hints.length === 0 && !lvl.deepHint) return;

  const hasTeleport = lvl.grid.some(row => row.some(cell => [6, 7, 10, 11].includes(cell)));
  const hasIce = lvl.grid.some(row => row.includes(4));
  const hasBombs = lvl.grid.some(row => row.includes(5));
  const hasDoor = lvl.grid.some(row => row.includes(13));
  const hasFragile = lvl.grid.some(row => row.includes(14));
  const mechanicsHint = [
    hasTeleport ? 'Պորտալը կարող է փոխել ֆիգուրի դիրքը՝ առանց լրացուցիչ քայլի։' : '',
    hasIce ? 'Սառույցի վրա ֆիգուրը շարունակում է սահել նույն ուղղությամբ։' : '',
    hasBombs ? 'Ռումբին դիպչելը կորցնում է մեկ կյանք․ նախապես հաշվիր կանգառի վայրը։' : '',
    hasDoor ? 'Բանալին ընդհանուր է․ այն վերցնելուց հետո փակ դուռը բացվում է։' : '',
    hasFragile ? 'Փխրուն սալիկը փլվում է, երբ ֆիգուրը հեռանում է նրանից։' : ''
  ].filter(Boolean);
  const stages = [
    hints[0] || 'Նախ համեմատիր ֆիգուրների մեկնարկային դիրքերն ու նպատակները։',
    hints[1] || mechanicsHint[0] || 'Հաշվիր, թե ինչպես է յուրաքանչյուր ֆիգուր արձագանքում նույն ուղղության հրամանին։',
    lvl.deepHint || hints[2] || (mechanicsHint.slice(1).join(' ') || 'Փորձիր մի քանի քայլ առաջ պլանավորել, իսկ սխալի դեպքում օգտագործիր Undo։')
  ];

  if (hintIndex >= stages.length) {
    hintBanner.textContent = '💡 Բոլոր հուշումները արդեն բացված են։ Փորձիր կիրառել դրանք։';
    playTone(440, 'sine', 0.06, 0.05);
    return;
  }

  const stage = hintIndex + 1;
  hintBanner.textContent = `💡 Հուշում ${stage}/3 — ${['Ուղղություն', 'Մեխանիկա', 'Մտածելու հաջորդ քայլ'][hintIndex]}: ${stages[hintIndex]}`;
  hintIndex++;
  playTone(587.33, 'sine', 0.08, 0.08);
}

// --- Ֆիգուրների նորմալացում ---
function buildEntitiesFromLevel(lvl) {
  if (Array.isArray(lvl.pieces) && lvl.pieces.length > 0) {
    return lvl.pieces.map((pc, idx) => ({
      id: pc.id || `piece_${idx}`,
      shape: pc.shape || 'square',
      color: pc.color || '#38bdf8',
      glow: pc.glow || 'rgba(56, 189, 248, 0.5)',
      goalCell: pc.goalCell ?? 2,
      rule: pc.rule || 'same',
      x: pc.x,
      y: pc.y,
      renderX: pc.x,
      renderY: pc.y,
      squashX: 1,
      squashY: 1
    }));
  }

  return [
    {
      id: 'p1',
      shape: 'square',
      color: '#38bdf8',
      glow: 'rgba(56, 189, 248, 0.5)',
      goalCell: 2,
      rule: 'same',
      x: lvl.p1.x,
      y: lvl.p1.y,
      renderX: lvl.p1.x,
      renderY: lvl.p1.y,
      squashX: 1,
      squashY: 1
    },
    {
      id: 'p2',
      shape: 'circle',
      color: '#fb923c',
      glow: 'rgba(251, 146, 60, 0.5)',
      goalCell: 3,
      rule: 'opposite',
      x: lvl.p2.x,
      y: lvl.p2.y,
      renderX: lvl.p2.x,
      renderY: lvl.p2.y,
      squashX: 1,
      squashY: 1
    }
  ];
}

function getDirForRule(rule, dx, dy) {
  switch (rule) {
    case 'opposite':
      return { dx: -dx, dy: -dy };
    case 'perpCW':
      return { dx: dy, dy: -dx };
    case 'perpCCW':
      return { dx: -dy, dy: dx };
    case 'same':
    default:
      return { dx, dy };
  }
}

// --- Մակարդակի բեռնում և շարժում ---
function loadLevel(index) {
  clearTimeout(autoTimer);
  clearTimeout(replayTimer);
  replayTimer = null;
  isReplaying = false;
  currentLevelIdx = ((index % LEVELS.length) + LEVELS.length) % LEVELS.length;
  const lvl = LEVELS[currentLevelIdx];
  activeLevel = lvl;
  isCustomTesting = false;
  grid = lvl.grid.map(row => [...row]);
  hasKey = false;
  entities = buildEntitiesFromLevel(lvl);
  particles = [];
  goalBurstTriggered = {};
  history = [];
  moveLog = [];
  dailyMode = false;
  dailyChallengeDate = null;
  moves = 0;
  lives = MAX_LIVES;
  hintIndex = 0;
  hintBanner.textContent = '';
  isWon = false;
  isGameOver = false;
  earnedStars = 0;
  overlayAlpha = 0;
  winScreen.classList.remove('open');
  localStorage.setItem('echoGridLastLevel', String(currentLevelIdx));
  updateUI();
  if (isLevelSelectOpen) renderLevelSelect();
}

function startCustomLevel(level) {
  clearTimeout(autoTimer);
  clearTimeout(replayTimer);
  replayTimer = null;
  isReplaying = false;
  activeLevel = JSON.parse(JSON.stringify(level));
  isCustomTesting = true;
  currentLevelIdx = -1;
  grid = activeLevel.grid.map(row => [...row]);
  hasKey = false;
  entities = buildEntitiesFromLevel(activeLevel);
  particles = []; goalBurstTriggered = {}; history = []; moveLog = []; dailyMode = false; dailyChallengeDate = null; moves = 0; lives = MAX_LIVES;
  hintIndex = 0; hintBanner.textContent = ''; isWon = false; isGameOver = false;
  earnedStars = 0; overlayAlpha = 0; winScreen.classList.remove('open');
  startScreen.classList.remove('open'); isStartOpen = false;
  levelModal.classList.remove('open'); isLevelSelectOpen = false;
  updateUI();
}

window.startCustomLevelFromEngine = startCustomLevel;

function updateUI() {
  const lvl = activeLevel || LEVELS[currentLevelIdx];
  const saved = isCustomTesting ? 0 : (bestStars[currentLevelIdx] || 0);
  levelDisplay.textContent = isCustomTesting ? `Սեփական մակարդակ` : `${currentLevelIdx + 1} / ${LEVELS.length}`;
  livesDisplay.textContent = formatLives(lives);
  movesDisplay.textContent = moves;
  parDisplay.textContent = lvl.par;
  bestStarsDisplay.textContent = formatStars(saved);
}

function isPassable(x, y) {
  if (y < 0 || y >= grid.length || x < 0 || x >= grid[0].length) return false;
  const cell = grid[y][x];
  if (cell === 13) return hasKey;
  return cell !== 1 && cell !== 5 && cell !== 15;
}

function isBomb(x, y) {
  if (y < 0 || y >= grid.length || x < 0 || x >= grid[0].length) return false;
  return grid[y][x] === 5;
}

function findTeleportPair(x, y, type) {
  const targetType = type === 6 ? 7 : type === 7 ? 6 : 11;
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[0].length; c++) {
      if (grid[r][c] === targetType && !(c === x && r === y)) {
        return { x: c, y: r };
      }
    }
  }
  return null;
}

function stepEntity(startX, startY, dx, dy) {
  let x = startX;
  let y = startY;
  let teleported = false;

  const firstX = x + dx;
  const firstY = y + dy;

  if (isBomb(firstX, firstY)) {
    return { x, y, moved: false, hitBomb: true, teleported: false };
  }

  if (!isPassable(firstX, firstY)) {
    return { x, y, moved: false, hitBomb: false, teleported: false };
  }

  x = firstX;
  y = firstY;
  let hitBomb = false;
  const pickedKeys = [];
  if (grid[y][x] === 12) pickedKeys.push({ x, y });

  const slideStep = () => {
    while (grid[y][x] === 4) {
      const nextX = x + dx;
      const nextY = y + dy;
      if (isBomb(nextX, nextY)) {
        hitBomb = true;
        break;
      }
      if (!isPassable(nextX, nextY)) {
        break;
      }
      x = nextX;
      y = nextY;
      if (grid[y][x] === 12) pickedKeys.push({ x, y });
    }
  };

  slideStep();

  if (!hitBomb && (grid[y][x] === 6 || grid[y][x] === 7 || grid[y][x] === 10)) {
    const dest = findTeleportPair(x, y, grid[y][x]);
    if (dest) {
      x = dest.x;
      y = dest.y;
      teleported = true;
      if (grid[y][x] === 4) {
        slideStep();
      }
    }
  }

  return { x, y, moved: (x !== startX || y !== startY), hitBomb, teleported, pickedKeys };
}

function spawnBurstAtCell(gx, gy, color, count = 18) {
  const padding = 24;
  const tileSize = (canvas.width - padding * 2) / grid[0].length;
  const cx = padding + gx * tileSize + tileSize / 2;
  const cy = padding + gy * tileSize + tileSize / 2;

  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.18;
    const speed = 1.1 + Math.random() * 2.5;
    particles.push({
      x: cx, y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 26 + Math.random() * 12,
      maxLife: 38,
      size: 2 + Math.random() * 2.5,
      color
    });
  }
}

function triggerPortalArrivalEffects() {
  entities.forEach((ent) => {
    const cell = grid[ent.y]?.[ent.x];
    if (cell === ent.goalCell && !goalBurstTriggered[ent.id]) {
      goalBurstTriggered[ent.id] = true;
      spawnBurstAtCell(ent.x, ent.y, ent.color);
      playTone(680, 'sine', 0.11, 0.07);
    }
  });
}

function movePlayers(dx, dy) {
  if (isStartOpen || isWon || isGameOver || isLevelSelectOpen) return;

  const prevState = {
    positions: entities.map(e => ({ x: e.x, y: e.y })),
    grid: grid.map(row => [...row]),
    hasKey,
    lives,
    moves
  };

  const results = entities.map((ent) => {
    const dir = getDirForRule(ent.rule, dx, dy);
    return stepEntity(ent.x, ent.y, dir.dx, dir.dy);
  });

  const bombTouched = results.some(r => r.hitBomb);
  const anyMoved = results.some(r => r.moved);
  const anyTeleported = results.some(r => r.teleported);

  if (!anyMoved && !bombTouched) {
    playTone(140, 'sawtooth', 0.06, 0.05);
    return;
  }

  history.push(prevState);
  if (!isReplaying) moveLog.push({ dx, dy });

  if (anyMoved) {
    const oldPositions = entities.map(e => ({ x: e.x, y: e.y }));
    results.forEach((res, idx) => {
      const ent = entities[idx];
      ent.x = res.x;
      ent.y = res.y;

      if (res.teleported) {
        ent.renderX = ent.x;
        ent.renderY = ent.y;
        spawnBurstAtCell(ent.x, ent.y, ent.color, 14);
      }

      const dir = getDirForRule(ent.rule, dx, dy);
      if (dir.dx !== 0) {
        ent.squashX = 1.2;
        ent.squashY = 0.84;
      } else if (dir.dy !== 0) {
        ent.squashX = 0.84;
        ent.squashY = 1.2;
      }
    });

    const collectedKeys = results.flatMap(result => result.pickedKeys || []);
    if (collectedKeys.length > 0) {
      hasKey = true;
      collectedKeys.forEach(pos => { if (grid[pos.y]?.[pos.x] === 12) grid[pos.y][pos.x] = 0; });
      playTone(880, 'sine', 0.12, 0.1);
    }

    oldPositions.forEach(pos => {
      if (grid[pos.y]?.[pos.x] === 14 && !entities.some(ent => ent.x === pos.x && ent.y === pos.y)) {
        grid[pos.y][pos.x] = 15;
        spawnBurstAtCell(pos.x, pos.y, '#fb7185', 8);
      }
    });

    moves++;
    triggerPortalArrivalEffects();
  }

  if (bombTouched) {
    lives = Math.max(0, lives - 1);
    shakeTime = 14;
    flashAlpha = 0.45;
    playBombSound();
    updateUI();

    if (lives === 0) {
      isGameOver = true;
      autoTimer = setTimeout(() => {
        // Custom levels use index -1; never route their retry to a built-in level.
        if (isCustomTesting && activeLevel) {
          startCustomLevel(activeLevel);
        } else {
          loadLevel(currentLevelIdx);
        }
      }, 1200);
      return;
    }
  } else if (anyTeleported) {
    playTeleportSound();
  } else {
    const slidOnIce = entities.some(e => grid[e.y][e.x] === 4);
    playTone(slidOnIce ? 440 : 320, slidOnIce ? 'sine' : 'triangle', 0.08, 0.08);
  }

  updateUI();
  checkWin();
}

function undoMove() {
  if (isStartOpen || history.length === 0 || isWon || isGameOver || isLevelSelectOpen) return;
  const last = history.pop();
  if (moveLog.length) moveLog.pop();
  last.positions.forEach((pos, idx) => {
    if (entities[idx]) {
      entities[idx].x = pos.x;
      entities[idx].y = pos.y;
    }
  });
  grid = last.grid.map(row => [...row]);
  hasKey = last.hasKey;
  lives = last.lives;
  moves = last.moves;
  updateUI();
  playTone(240, 'sine', 0.07, 0.08);
}

function restartLevel() {
  if (isStartOpen || isLevelSelectOpen) return;
  if (isCustomTesting) { if (activeLevel && window.startCustomLevel) window.startCustomLevel(activeLevel); return; }
  loadLevel(currentLevelIdx);
  playTone(200, 'sine', 0.1, 0.08);
}

function checkWin() {
  const allOnGoals = entities.every(ent => grid[ent.y]?.[ent.x] === ent.goalCell);

  if (allOnGoals) {
    isWon = true;
    const par = (activeLevel || LEVELS[currentLevelIdx]).par;
    earnedStars = calculateStars(moves, par);
    const prevBest = isCustomTesting ? 0 : (bestStars[currentLevelIdx] || 0);
    if (!isCustomTesting && earnedStars > prevBest) {
      bestStars[currentLevelIdx] = earnedStars;
      localStorage.setItem('echoGridStars', JSON.stringify(bestStars));
    }
    updateUI();
    if (!isCustomTesting && !isReplaying) {
      try {
        if (dailyMode && dailyChallengeDate) {
          localStorage.setItem(`echoGridDaily_${dailyChallengeDate}`, JSON.stringify({ level: currentLevelIdx, moves, stars: earnedStars }));
        }
        const replayKey = `echoGridReplay_${currentLevelIdx}`;
        localStorage.setItem(replayKey, JSON.stringify({ date: new Date().toISOString(), moves: moveLog }));
        localStorage.setItem('echoGridLastReplayLevel', String(currentLevelIdx));
      } catch (e) {}
    }
    if (isLevelSelectOpen) renderLevelSelect();

    victoryStars.textContent = formatStars(earnedStars);
    const rating = earnedStars === 3 ? 'Գերազանց' : earnedStars === 2 ? 'Լավ' : 'Ավարտված';
    victorySummary.textContent = isCustomTesting ? `Սեփական մակարդակ · Քայլեր՝ ${moves} · Par՝ ${par}` : `${dailyMode ? 'Daily Challenge · ' : ''}Քայլեր՝ ${moves} · Par՝ ${par} · Գնահատական՝ ${rating} ${formatStars(earnedStars)} · Լավագույն՝ ${formatStars(bestStars[currentLevelIdx] || earnedStars)}`;
    nextLevelBtn.textContent = isCustomTesting ? 'Վերադառնալ Editor →' : (currentLevelIdx === LEVELS.length - 1 ? 'Խաղի ավարտ →' : 'Հաջորդ մակարդակ →');
    winScreen.classList.add('open');

    playTone(523.25, 'sine', 0.15, 0.12);
    setTimeout(() => playTone(659.25, 'sine', 0.15, 0.12), 100);
    setTimeout(() => playTone(783.99, 'sine', 0.3, 0.15), 200);

  }
}

function nextLevel() {
  if (isCustomTesting) { if (window.exitCustomTest) window.exitCustomTest(); return; }
  if (currentLevelIdx === LEVELS.length - 1) {
    winScreen.classList.remove('open');
    toggleLevelSelect(true);
    return;
  }
  loadLevel(currentLevelIdx + 1);
}

function replayLevel() {
  if (isCustomTesting) { if (activeLevel && window.startCustomLevel) window.startCustomLevel(activeLevel); return; }
  loadLevel(currentLevelIdx);
}

function closeWinToLevels() {
  winScreen.classList.remove('open');
  toggleLevelSelect(true);
}

// --- Կառավարում ---
window.addEventListener('keydown', (e) => {
  if (document.getElementById('editorScreen')?.classList.contains('open')) return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
    e.preventDefault();
  }
  if (isStartOpen && (e.key === 'Enter' || e.key === ' ')) {
    startGame();
    return;
  }
  if (e.key === 'm' || e.key === 'M') {
    toggleMute();
    return;
  }
  if (e.key === 'h' || e.key === 'H') {
    useHint();
    return;
  }
  if (e.key === 'l' || e.key === 'L') {
    toggleLevelSelect();
    return;
  }
  if (e.key === 'Escape' && isLevelSelectOpen) {
    toggleLevelSelect(false);
    return;
  }
  switch (e.key) {
    case 'ArrowUp': case 'w': case 'W': movePlayers(0, -1); break;
    case 'ArrowDown': case 's': case 'S': movePlayers(0, 1); break;
    case 'ArrowLeft': case 'a': case 'A': movePlayers(-1, 0); break;
    case 'ArrowRight': case 'd': case 'D': movePlayers(1, 0); break;
    case 'z': case 'Z': undoMove(); break;
    case 'r': case 'R': restartLevel(); break;
  }
});

let touchStartX = 0, touchStartY = 0;

canvas.addEventListener('touchstart', e => {
  if (!e.touches || e.touches.length === 0) return;
  touchStartX = e.touches[0].clientX;
  touchStartY = e.touches[0].clientY;
}, { passive: true });

canvas.addEventListener('touchmove', e => {
  if (isStartOpen || isLevelSelectOpen) return;
  if (e.cancelable) e.preventDefault();
}, { passive: false });

canvas.addEventListener('touchend', e => {
  if (!e.changedTouches || e.changedTouches.length === 0) return;
  const dx = e.changedTouches[0].clientX - touchStartX;
  const dy = e.changedTouches[0].clientY - touchStartY;
  if (Math.abs(dx) < 25 && Math.abs(dy) < 25) return;
  if (Math.abs(dx) > Math.abs(dy)) {
    movePlayers(dx > 0 ? 1 : -1, 0);
  } else {
    movePlayers(0, dy > 0 ? 1 : -1);
  }
}, { passive: true });

// --- Գրաֆիկա ---
function drawRoundedRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function drawTrianglePath(size) {
  const h = size * 0.866;
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.62);
  ctx.lineTo(size * 0.58, h * 0.44);
  ctx.lineTo(-size * 0.58, h * 0.44);
  ctx.closePath();
}

function drawBomb(x, y, tileSize) {
  ctx.fillStyle = '#4c0519';
  drawRoundedRect(x + 3, y + 3, tileSize - 6, tileSize - 6, 8);

  const cx = x + tileSize / 2;
  const cy = y + tileSize / 2 + 2;
  const radius = tileSize * 0.24;

  ctx.fillStyle = '#1e1b2e';
  ctx.strokeStyle = '#f43f5e';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#fda4af';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx + radius * 0.5, cy - radius * 0.7);
  ctx.lineTo(cx + radius * 0.95, cy - radius * 1.25);
  ctx.stroke();

  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(cx + radius * 1.0, cy - radius * 1.3, 3, 0, Math.PI * 2);
  ctx.fill();
}

const GOAL_STYLES = {
  2: { color: '#38bdf8', glow: 'rgba(56, 189, 248, 0.55)', tint: 'rgba(56, 189, 248, 0.18)', shape: 'square' },
  3: { color: '#fb923c', glow: 'rgba(251, 146, 60, 0.55)', tint: 'rgba(251, 146, 60, 0.18)', shape: 'circle' },
  8: { color: '#a3e635', glow: 'rgba(163, 230, 53, 0.55)', tint: 'rgba(163, 230, 53, 0.18)', shape: 'triangle' },
  9: { color: '#f472b6', glow: 'rgba(244, 114, 182, 0.55)', tint: 'rgba(244, 114, 182, 0.18)', shape: 'triangleAlt' }
};

function drawGoalMarker(x, y, tileSize, cellCode, isActive, pulse) {
  const cfg = GOAL_STYLES[cellCode];
  if (!cfg) return;

  ctx.save();
  if (isActive) {
    ctx.fillStyle = cfg.tint;
    drawRoundedRect(x + 4, y + 4, tileSize - 8, tileSize - 8, 8);
    ctx.shadowColor = cfg.glow;
    ctx.shadowBlur = 16 + pulse * 8;
  }

  const scale = isActive ? 1 + pulse * 0.08 : 1;
  const cx = x + tileSize / 2;
  const cy = y + tileSize / 2;

  ctx.strokeStyle = cfg.color;
  ctx.lineWidth = isActive ? 3.5 : 2.5;
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  if (cfg.shape === 'square') {
    const half = tileSize * 0.25;
    ctx.strokeRect(-half, -half, half * 2, half * 2);
  } else if (cfg.shape === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, tileSize * 0.26, 0, Math.PI * 2);
    ctx.stroke();
  } else if (cfg.shape === 'triangle') {
    drawTrianglePath(tileSize * 0.62);
    ctx.stroke();
  } else if (cfg.shape === 'triangleAlt') {
    ctx.rotate(Math.PI);
    drawTrianglePath(tileSize * 0.62);
    ctx.stroke();
  }

  ctx.restore();
}

function drawRoundTeleporter(x, y, tileSize, type, pulse) {
  const isA = type === 6;
  const mainColor = isA ? '#c084fc' : '#34d399';
  const ringColor = isA ? '#a855f7' : '#10b981';
  const bgTint = isA ? 'rgba(168, 85, 247, 0.14)' : 'rgba(16, 185, 129, 0.14)';
  const glowColor = isA ? 'rgba(192, 132, 252, 0.55)' : 'rgba(52, 211, 153, 0.55)';

  ctx.save();
  ctx.fillStyle = '#0f172a';
  drawRoundedRect(x + 3, y + 3, tileSize - 6, tileSize - 6, 8);
  ctx.fillStyle = bgTint;
  drawRoundedRect(x + 3, y + 3, tileSize - 6, tileSize - 6, 8);

  const pad = 4;
  const cornerLen = Math.max(7, tileSize * 0.2);
  const right = x + tileSize - pad;
  const bottom = y + tileSize - pad;
  const left = x + pad;
  const top = y + pad;

  ctx.strokeStyle = mainColor;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(left, top + cornerLen); ctx.lineTo(left, top); ctx.lineTo(left + cornerLen, top);
  ctx.moveTo(right - cornerLen, top); ctx.lineTo(right, top); ctx.lineTo(right, top + cornerLen);
  ctx.moveTo(right, bottom - cornerLen); ctx.lineTo(right, bottom); ctx.lineTo(right - cornerLen, bottom);
  ctx.moveTo(left + cornerLen, bottom); ctx.lineTo(left, bottom); ctx.lineTo(left, bottom - cornerLen);
  ctx.stroke();

  const cx = x + tileSize / 2;
  const cy = y + tileSize / 2;
  const outerR = tileSize * (0.28 + pulse * 0.03);
  const innerR = tileSize * 0.11;

  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 12 + pulse * 6;

  ctx.strokeStyle = ringColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = mainColor;
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawOneWayPortal(x, y, tileSize, isExit, pulse) {
  const cx = x + tileSize / 2;
  const cy = y + tileSize / 2;
  const color = isExit ? '#22d3ee' : '#e879f9';
  ctx.save();
  ctx.fillStyle = isExit ? 'rgba(34, 211, 238, 0.10)' : 'rgba(232, 121, 249, 0.12)';
  drawRoundedRect(x + 4, y + 4, tileSize - 8, tileSize - 8, 8);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.shadowColor = color;
  ctx.shadowBlur = 10 + pulse * 8;
  ctx.beginPath();
  ctx.arc(cx, cy, tileSize * (0.27 + pulse * 0.02), 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = color;
  ctx.font = `bold ${Math.max(13, tileSize * 0.42)}px Segoe UI, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isExit ? '↓' : '→', cx, cy - 1);
  ctx.restore();
}

function drawKey(x, y, tileSize) {
  const cx = x + tileSize / 2;
  const cy = y + tileSize / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(251, 191, 36, 0.55)';
  ctx.shadowBlur = 10;
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = Math.max(2.5, tileSize * 0.07);
  ctx.beginPath();
  ctx.arc(cx - tileSize * 0.08, cy - tileSize * 0.06, tileSize * 0.15, 0, Math.PI * 2);
  ctx.moveTo(cx + tileSize * 0.06, cy + tileSize * 0.06);
  ctx.lineTo(cx + tileSize * 0.27, cy + tileSize * 0.27);
  ctx.lineTo(cx + tileSize * 0.18, cy + tileSize * 0.36);
  ctx.moveTo(cx + tileSize * 0.19, cy + tileSize * 0.19);
  ctx.lineTo(cx + tileSize * 0.10, cy + tileSize * 0.28);
  ctx.stroke();
  ctx.restore();
}

function drawDoor(x, y, tileSize, open) {
  ctx.save();
  ctx.fillStyle = open ? 'rgba(74, 222, 128, 0.10)' : 'rgba(245, 158, 11, 0.12)';
  drawRoundedRect(x + 4, y + 4, tileSize - 8, tileSize - 8, 7);
  ctx.strokeStyle = open ? '#4ade80' : '#f59e0b';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(x + tileSize * 0.29, y + tileSize * 0.18, tileSize * 0.42, tileSize * 0.64);
  ctx.fillStyle = open ? '#4ade80' : '#fbbf24';
  ctx.beginPath();
  ctx.arc(x + tileSize * 0.61, y + tileSize * 0.51, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFragileTile(x, y, tileSize, collapsed) {
  ctx.save();
  ctx.fillStyle = collapsed ? '#3f1d2b' : '#3b2638';
  drawRoundedRect(x + 3, y + 3, tileSize - 6, tileSize - 6, 7);
  ctx.strokeStyle = collapsed ? '#9f1239' : '#fb7185';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + tileSize * 0.28, y + tileSize * 0.2);
  ctx.lineTo(x + tileSize * 0.46, y + tileSize * 0.45);
  ctx.lineTo(x + tileSize * 0.36, y + tileSize * 0.62);
  ctx.moveTo(x + tileSize * 0.46, y + tileSize * 0.45);
  ctx.lineTo(x + tileSize * 0.72, y + tileSize * 0.75);
  ctx.stroke();
  ctx.restore();
}

function drawEntityShape(ent, tileSize) {
  const cx = 24 + ent.renderX * tileSize + tileSize / 2;
  const cy = 24 + ent.renderY * tileSize + tileSize / 2;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(ent.squashX, ent.squashY);
  ctx.shadowColor = ent.glow;
  ctx.shadowBlur = 15;
  ctx.fillStyle = ent.color;

  if (ent.shape === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, tileSize * 0.31, 0, Math.PI * 2);
    ctx.fill();
  } else if (ent.shape === 'triangle') {
    drawTrianglePath(tileSize * 0.68);
    ctx.fill();
  } else if (ent.shape === 'triangleAlt') {
    ctx.rotate(Math.PI);
    drawTrianglePath(tileSize * 0.68);
    ctx.fill();
  } else {
    drawRoundedRect(-tileSize * 0.31, -tileSize * 0.31, tileSize * 0.62, tileSize * 0.62, 10);
  }

  ctx.restore();
}

function render(now = 0) {
  ctx.save();
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (shakeTime > 0) {
    const mag = shakeTime * 0.45;
    ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    shakeTime--;
  }

  const rows = grid.length;
  const cols = grid[0].length;
  const padding = 24;
  const tileSize = (canvas.width - padding * 2) / cols;
  const pulse = (Math.sin(now * 0.008) + 1) * 0.5;

  entities.forEach((ent) => {
    const easing = reduceMotion ? 1 : 0.28;
    ent.renderX += (ent.x - ent.renderX) * easing;
    ent.renderY += (ent.y - ent.renderY) * easing;
    ent.squashX += (1 - ent.squashX) * 0.22;
    ent.squashY += (1 - ent.squashY) * 0.22;
  });

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = padding + c * tileSize;
      const y = padding + r * tileSize;
      const cell = grid[r][c];

      if (cell === 1) {
        ctx.fillStyle = '#334155';
        drawRoundedRect(x + 2, y + 2, tileSize - 4, tileSize - 4, 8);
      } else if (cell === 4) {
        ctx.fillStyle = '#164e63';
        drawRoundedRect(x + 3, y + 3, tileSize - 6, tileSize - 6, 8);
        ctx.strokeStyle = 'rgba(103, 232, 249, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + tileSize * 0.28, y + tileSize * 0.35);
        ctx.lineTo(x + tileSize * 0.72, y + tileSize * 0.65);
        ctx.moveTo(x + tileSize * 0.65, y + tileSize * 0.28);
        ctx.lineTo(x + tileSize * 0.78, y + tileSize * 0.4);
        ctx.stroke();
      } else if (cell === 5) {
        drawBomb(x, y, tileSize);
      } else if (cell === 6 || cell === 7) {
        drawRoundTeleporter(x, y, tileSize, cell, pulse);
      } else if (cell === 10 || cell === 11) {
        drawOneWayPortal(x, y, tileSize, cell === 11, pulse);
      } else if (cell === 12) {
        ctx.fillStyle = '#0f172a';
        drawRoundedRect(x + 3, y + 3, tileSize - 6, tileSize - 6, 8);
        drawKey(x, y, tileSize);
      } else if (cell === 13) {
        drawDoor(x, y, tileSize, hasKey);
      } else if (cell === 14 || cell === 15) {
        drawFragileTile(x, y, tileSize, cell === 15);
      } else {
        ctx.fillStyle = '#0f172a';
        drawRoundedRect(x + 3, y + 3, tileSize - 6, tileSize - 6, 8);
        if (GOAL_STYLES[cell]) {
          const isActive = entities.some(ent => ent.x === c && ent.y === r && ent.goalCell === cell);
          drawGoalMarker(x, y, tileSize, cell, isActive, pulse);
        }
      }
    }
  }

  entities.forEach(ent => drawEntityShape(ent, tileSize));

  for (let i = particles.length - 1; i >= 0; i--) {
    const particle = particles[i];
    particle.x += particle.vx;
    particle.y += particle.vy;
    particle.vx *= 0.96;
    particle.vy *= 0.96;
    particle.life--;
    if (particle.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;

  if (flashAlpha > 0) {
    ctx.fillStyle = `rgba(244, 63, 94, ${flashAlpha})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    flashAlpha = Math.max(0, flashAlpha - 0.04);
  }

  if (isGameOver) {
    overlayAlpha = Math.min(overlayAlpha + 0.08, 0.88);
    ctx.fillStyle = `rgba(15, 23, 42, ${overlayAlpha})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#f43f5e';
    ctx.font = 'bold 28px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ԿՅԱՆՔԵՐԸ ՎԵՐՋԱՑԱՆ!', canvas.width / 2, canvas.height / 2 - 10);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '15px Segoe UI, sans-serif';
    ctx.fillText('Մակարդակը սկսվում է նորից...', canvas.width / 2, canvas.height / 2 + 24);
  } else if (isWon) {
    overlayAlpha = Math.min(overlayAlpha + 0.08, 0.88);
    ctx.fillStyle = `rgba(15, 23, 42, ${overlayAlpha})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  ctx.restore();
  requestAnimationFrame(render);
}

updateMuteUI();
const initialSavedLevel = Number.parseInt(localStorage.getItem('echoGridLastLevel') || '0', 10);
loadLevel(Number.isInteger(initialSavedLevel) && initialSavedLevel >= 0 && initialSavedLevel < LEVELS.length ? initialSavedLevel : 0);
render();