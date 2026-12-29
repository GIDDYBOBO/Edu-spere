import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp, NavigationTab } from '../context/AppContext';
import {
  FROZEN_LAKE_LEVELS,
  FrozenLakeMode,
  Direction,
  GridPoint,
  countCrystals,
  findTile,
  parseLevelGrid,
  simulateMove,
} from '../data/frozenLakeLevels';
import { frozenLakeAudio } from '../utils/frozenLakeAudio';
import frozenLakeBanner from '../assets/images/frozen_lake_banner_1798543501070.jpg';
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  ArrowRight,
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  CheckCircle2,
  Snowflake,
  Trophy,
  Compass,
  Home,
} from 'lucide-react';

type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'ROUND_SUMMARY' | 'GAME_OVER';

const STORAGE_KEY = 'edusphere_frozen_lake_progress_v1';

interface StoredProgress {
  bestScore: number;
  completedLevels: number[];
  soundEnabled: boolean;
  preferredMode: FrozenLakeMode;
}

const DEFAULT_PROGRESS: StoredProgress = {
  bestScore: 0,
  completedLevels: [],
  soundEnabled: true,
  preferredMode: 'slippery',
};

function loadProgress(): StoredProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<StoredProgress>;
    return {
      bestScore: typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore) ? parsed.bestScore : 0,
      completedLevels: Array.isArray(parsed.completedLevels)
        ? parsed.completedLevels.filter((n): n is number => typeof n === 'number')
        : [],
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      preferredMode: parsed.preferredMode === 'relaxed' ? 'relaxed' : 'slippery',
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

function saveProgress(next: StoredProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or privacy-mode errors cleanly.
  }
}

const TAB_LABELS: Partial<Record<NavigationTab, string>> = {
  home: 'Home',
  dashboard: 'Student Dashboard',
  schools: 'Explore Schools',
  career_guide: 'AI Career Guide',
  admissions: 'Admissions & JAMB',
  scholarships: 'Scholarships',
  news: 'Education News',
  rankings: 'Rankings',
  academy: 'Learning Academy',
  rewards: 'EduWallet',
  resources: 'Resources',
  community: 'Community',
  students: 'Students & Lecturers',
  profile: 'My Profile',
};

const TravelerSvg: React.FC = () => (
  <svg viewBox="0 0 48 48" className="w-[78%] h-[78%] drop-shadow-sm" aria-hidden="true">
    {/* Soft ground shadow */}
    <ellipse cx="24" cy="40" rx="11" ry="3.5" fill="#0f172a" opacity="0.22" />
    {/* Teal winter parka body */}
    <path
      d="M15 37 C15 26 33 26 33 37 C33 39.5 15 39.5 15 37 Z"
      fill="#0f766e"
      stroke="#0f172a"
      strokeWidth="1.5"
    />
    {/* Warm amber scarf */}
    <rect x="17" y="23.5" width="14" height="5" rx="2.5" fill="#f59e0b" stroke="#0f172a" strokeWidth="1.3" />
    <path d="M27 26 L31 33 L27.5 34.2 L24.5 28 Z" fill="#d97706" stroke="#0f172a" strokeWidth="1.1" />
    {/* Face */}
    <circle cx="24" cy="18.5" r="7.5" fill="#fde6d2" stroke="#0f172a" strokeWidth="1.4" />
    {/* Knit winter beanie */}
    <path d="M16 17.5 C16.5 9.5 31.5 9.5 32 17.5 Z" fill="#1e293b" stroke="#0f172a" strokeWidth="1.4" />
    <rect x="15.5" y="15" width="17" height="3.5" rx="1.75" fill="#334155" />
    <circle cx="24" cy="9.5" r="2.7" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.2" />
    {/* Eyes */}
    <circle cx="21.5" cy="19.5" r="1.1" fill="#0f172a" />
    <circle cx="26.5" cy="19.5" r="1.1" fill="#0f172a" />
    {/* Rosy cheeks */}
    <circle cx="19.3" cy="21" r="1.2" fill="#fb7185" opacity="0.45" />
    <circle cx="28.7" cy="21" r="1.2" fill="#fb7185" opacity="0.45" />
  </svg>
);

const CabinGoalSvg: React.FC = () => (
  <svg viewBox="0 0 48 48" className="w-[82%] h-[82%]" aria-hidden="true">
    <ellipse cx="24" cy="40.5" rx="15" ry="3.5" fill="#f59e0b" opacity="0.28" />
    {/* Cabin timber walls */}
    <rect x="11" y="21" width="26" height="18" rx="1.5" fill="#78350f" stroke="#451a03" strokeWidth="1.4" />
    {/* Glowing warm window */}
    <rect x="15" y="26" width="7" height="6.5" rx="1" fill="#fde68a" stroke="#b45309" strokeWidth="1.1" />
    <line x1="18.5" y1="26" x2="18.5" y2="32.5" stroke="#b45309" strokeWidth="1" />
    {/* Door */}
    <rect x="26.5" y="27" width="6.5" height="12" rx="1" fill="#92400e" stroke="#451a03" strokeWidth="1.2" />
    <circle cx="31.5" cy="33" r="0.85" fill="#fcd34d" />
    {/* Snow-covered roof */}
    <path d="M7 22 L24 9 L41 22 Z" fill="#e2e8f0" stroke="#475569" strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M10 22 L24 11.5 L38 22" fill="none" stroke="#f8fafc" strokeWidth="2.5" strokeLinecap="round" />
    {/* Chimney */}
    <rect x="30" y="10" width="4.5" height="6" fill="#64748b" stroke="#334155" strokeWidth="1" />
  </svg>
);

const RockSvg: React.FC = () => (
  <svg viewBox="0 0 48 48" className="w-[78%] h-[78%]" aria-hidden="true">
    <ellipse cx="24" cy="38" rx="15" ry="4" fill="#0f172a" opacity="0.2" />
    <path
      d="M9 36 L13 18 L24 12 L36 19 L39 36 Z"
      fill="#475569"
      stroke="#1e293b"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path
      d="M12.5 21 L24 12 L35.5 20 L30 22 L23 19 L17 23 Z"
      fill="#f8fafc"
      stroke="#cbd5e1"
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
  </svg>
);

const IceHoleSvg: React.FC = () => (
  <svg viewBox="0 0 48 48" className="w-[82%] h-[82%]" aria-hidden="true">
    <ellipse cx="24" cy="25" rx="16.5" ry="12" fill="#e0f2fe" stroke="#94a3b8" strokeWidth="1.2" />
    <ellipse cx="24" cy="25.5" rx="13.5" ry="9.5" fill="#0c4a6e" />
    <ellipse cx="24" cy="26.5" rx="10" ry="6.5" fill="#082f49" />
    <path d="M16 25 C19 23.2 22 23.2 25 25 C28 26.8 30 26.8 32 25" fill="none" stroke="#38bdf8" strokeWidth="1.2" opacity="0.7" strokeLinecap="round" />
    <path d="M19 29 L29 29" stroke="#7dd3fc" strokeWidth="1" opacity="0.45" strokeLinecap="round" />
  </svg>
);

const CrystalSvg: React.FC = () => (
  <svg viewBox="0 0 48 48" className="w-[64%] h-[64%]" aria-hidden="true">
    <polygon
      points="24,8 34,24 24,40 14,24"
      fill="#0d9488"
      stroke="#0f766e"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <polygon points="24,11 30,24 24,35 24,24" fill="#5eead4" opacity="0.85" />
    <circle cx="20.5" cy="19" r="1.5" fill="#f0fdfa" />
  </svg>
);

export const PlayRechargeView: React.FC = () => {
  const { previousTab, setCurrentTab } = useApp();
  const returnTarget: NavigationTab =
    previousTab && previousTab !== 'play' && previousTab !== 'admin' ? previousTab : 'dashboard';
  const returnLabel = TAB_LABELS[returnTarget] || 'EduSphere';

  const [initialProgress] = useState<StoredProgress>(() => loadProgress());
  const [progress, setProgress] = useState<StoredProgress>(initialProgress);
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [levelIndex, setLevelIndex] = useState<number>(0);
  const [mode, setMode] = useState<FrozenLakeMode>(initialProgress.preferredMode);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(initialProgress.soundEnabled);
  const [bannerError, setBannerError] = useState<boolean>(false);

  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) => setReducedMotion(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    frozenLakeAudio.setEnabled(soundEnabled);
  }, [soundEnabled]);

  const currentLevel = FROZEN_LAKE_LEVELS[levelIndex] || FROZEN_LAKE_LEVELS[0];
  const grid = useMemo(() => parseLevelGrid(currentLevel), [currentLevel]);
  const startPoint = useMemo(() => findTile(grid, 'S'), [grid]);
  const totalCrystals = useMemo(() => countCrystals(grid), [grid]);

  const [playerPos, setPlayerPos] = useState<GridPoint>(startPoint);
  const [collectedKeys, setCollectedKeys] = useState<Set<string>>(() => new Set());
  const [moves, setMoves] = useState<number>(0);
  const [score, setScore] = useState<number>(0);
  const [lastRoundScore, setLastRoundScore] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const resetLevel = useCallback(
    (targetIndex: number, keepPlaying: boolean) => {
      const level = FROZEN_LAKE_LEVELS[targetIndex] || FROZEN_LAKE_LEVELS[0];
      const nextGrid = parseLevelGrid(level);
      setLevelIndex(targetIndex);
      setPlayerPos(findTile(nextGrid, 'S'));
      setCollectedKeys(new Set());
      setMoves(0);
      setStatusMessage('');
      setGameState(keepPlaying ? 'PLAYING' : 'TITLE_MENU');
    },
    []
  );

  const startGame = (idx = levelIndex) => {
    setScore(0);
    resetLevel(idx, true);
  };

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      frozenLakeAudio.setEnabled(next);
      setProgress((old) => {
        const updated = { ...old, soundEnabled: next };
        saveProgress(updated);
        return updated;
      });
      return next;
    });
  }, []);

  const handleModeChange = (nextMode: FrozenLakeMode) => {
    setMode(nextMode);
    setProgress((old) => {
      const updated = { ...old, preferredMode: nextMode };
      saveProgress(updated);
      return updated;
    });
    if (gameState === 'PLAYING' || gameState === 'PAUSED') {
      resetLevel(levelIndex, true);
    }
  };

  const executeMove = useCallback(
    (direction: Direction) => {
      if (gameState !== 'PLAYING') return;
      const sim = simulateMove(grid, playerPos, direction, mode);

      if (!sim.moved) {
        frozenLakeAudio.playBump();
        return;
      }

      const nextCollected = new Set(collectedKeys);
      let newlyCollected = 0;
      for (const pt of sim.collectedCrystals) {
        const key = `${pt.row},${pt.col}`;
        if (!nextCollected.has(key)) {
          nextCollected.add(key);
          newlyCollected += 1;
        }
      }

      setPlayerPos(sim.end);
      setCollectedKeys(nextCollected);
      setMoves((m) => m + 1);

      if (newlyCollected > 0) {
        frozenLakeAudio.playCrystal();
      } else if (!sim.fellInHole && !sim.reachedGoal) {
        frozenLakeAudio.playSlide();
      }

      if (sim.fellInHole) {
        frozenLakeAudio.playSplash();
        setStatusMessage('You slipped into open water. Try a different angle across the snowbanks.');
        setGameState('GAME_OVER');
        return;
      }

      if (sim.reachedGoal) {
        frozenLakeAudio.playWin();
        const nextMoves = moves + 1;
        const par = mode === 'relaxed' ? currentLevel.parMovesRelaxed : currentLevel.parMovesSlippery;
        const efficiencyBonus = Math.max(0, (par + 4 - nextMoves) * 15);
        const crystalBonus = nextCollected.size * 50;
        const stagePoints = 100 + efficiencyBonus + crystalBonus;
        const totalScore = score + stagePoints;

        setLastRoundScore(stagePoints);
        setScore(totalScore);
        setStatusMessage(`Warm cabin reached in ${nextMoves} moves.`);
        setGameState('ROUND_SUMMARY');

        setProgress((prev) => {
          const completed = prev.completedLevels.includes(currentLevel.id)
            ? prev.completedLevels
            : [...prev.completedLevels, currentLevel.id];
          const updated: StoredProgress = {
            ...prev,
            bestScore: Math.max(prev.bestScore, totalScore),
            completedLevels: completed,
          };
          saveProgress(updated);
          return updated;
        });
      }
    },
    [collectedKeys, currentLevel, gameState, grid, mode, moves, playerPos, score]
  );

  // Keyboard controls
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }

      if (event.key === 'm' || event.key === 'M') {
        toggleSound();
        return;
      }
      if (event.key === 'r' || event.key === 'R') {
        if (gameState !== 'TITLE_MENU') {
          resetLevel(levelIndex, true);
        }
        return;
      }
      if (event.key === 'p' || event.key === 'P') {
        if (gameState === 'PLAYING') setGameState('PAUSED');
        else if (gameState === 'PAUSED') setGameState('PLAYING');
        return;
      }

      if (gameState !== 'PLAYING') return;

      const keyMap: Record<string, Direction> = {
        ArrowUp: 'up',
        ArrowDown: 'down',
        ArrowLeft: 'left',
        ArrowRight: 'right',
        w: 'up',
        W: 'up',
        s: 'down',
        S: 'down',
        a: 'left',
        A: 'left',
        d: 'right',
        D: 'right',
      };
      const dir = keyMap[event.key];
      if (dir) {
        event.preventDefault();
        executeMove(dir);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [executeMove, gameState, levelIndex, resetLevel, toggleSound]);

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || gameState !== 'PLAYING') return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    if (Math.max(absX, absY) < 28) return;
    if (absX > absY) {
      executeMove(dx > 0 ? 'right' : 'left');
    } else {
      executeMove(dy > 0 ? 'down' : 'up');
    }
  };

  const handleTileClick = (row: number, col: number) => {
    if (gameState !== 'PLAYING') return;
    const dr = row - playerPos.row;
    const dc = col - playerPos.col;
    if (dr === 0 && dc === 0) return;
    if (Math.abs(dr) >= Math.abs(dc)) {
      executeMove(dr > 0 ? 'down' : 'up');
    } else {
      executeMove(dc > 0 ? 'right' : 'left');
    }
  };

  const handleNextLevel = () => {
    const nextIdx = (levelIndex + 1) % FROZEN_LAKE_LEVELS.length;
    if (nextIdx === 0) {
      setScore(0);
    }
    resetLevel(nextIdx, true);
  };

  const rowsCount = grid.length;
  const colsCount = grid[0]?.length ?? 5;
  const tileWidthPct = 100 / colsCount;
  const tileHeightPct = 100 / rowsCount;

  return (
    <div className="view-shell">
      <div className="app-container max-w-5xl mx-auto space-y-6">
        {/* Return Navigation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setCurrentTab(returnTarget)}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to {returnLabel}</span>
          </button>

          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="font-semibold text-slate-800">Play &amp; Recharge</span>
            <span aria-hidden="true">·</span>
            <span>Frozen Lake</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {progress.completedLevels.length}/{FROZEN_LAKE_LEVELS.length} cleared
            </span>
          </div>
        </div>

        {/* TITLE / INTRO SCREEN */}
        {gameState === 'TITLE_MENU' && (
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            <div className="relative h-56 sm:h-72 bg-slate-900 overflow-hidden">
              {!bannerError ? (
                <img
                  src={frozenLakeBanner}
                  alt="Frozen alpine lake leading toward a glowing lakeside cabin"
                  referrerPolicy="no-referrer"
                  onError={() => setBannerError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-slate-900 via-teal-900 to-sky-900 flex items-center justify-center">
                  <Snowflake className="w-12 h-12 text-sky-200/70" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent flex items-end p-6 sm:p-8">
                <div className="max-w-xl space-y-2 text-white">
                  <div className="text-xs font-medium text-teal-300 tracking-wide">
                    Study Break · Interactive Puzzle
                  </div>
                  <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-balance">
                    Frozen Lake
                  </h1>
                  <p className="text-sm text-slate-200 leading-relaxed">
                    Cross the shimmering alpine lake to reach the warm cabin. Take a calm five-minute break between study sessions.
                  </p>
                </div>
              </div>
            </div>

            <div className="p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 space-y-5">
                <div className="space-y-2">
                  <h2 className="text-sm font-bold text-slate-900">How to Play</h2>
                  <ul className="text-xs text-slate-600 space-y-1.5 leading-relaxed list-disc list-inside">
                    <li>Use <strong>Arrow keys</strong>, <strong>WASD</strong>, swipe gestures, or tap a direction on the lake to move.</li>
                    <li>In <strong>Slippery Ice</strong> mode, you glide across the ice until reaching a snowbank rock or the shoreline.</li>
                    <li>In <strong>Relaxed</strong> mode, you step calmly one tile at a time.</li>
                    <li>Avoid open water holes and collect frost crystals on your way to the warm cabin.</li>
                  </ul>
                </div>

                {/* Mode Selector */}
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-slate-700 block">Movement Style</span>
                  <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => handleModeChange('slippery')}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                        mode === 'slippery'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Slippery Ice
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModeChange('relaxed')}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                        mode === 'relaxed'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Relaxed Steps
                    </button>
                  </div>
                </div>

                {/* Stage Selector */}
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-slate-700 block">Choose a Crossing</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {FROZEN_LAKE_LEVELS.map((lvl, idx) => {
                      const done = progress.completedLevels.includes(lvl.id);
                      const selected = idx === levelIndex;
                      return (
                        <button
                          key={lvl.id}
                          type="button"
                          onClick={() => setLevelIndex(idx)}
                          className={`p-3 rounded-lg border text-left transition-colors flex items-center justify-between gap-2 ${
                            selected
                              ? 'border-teal-700 bg-teal-50/70'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <div className="text-xs font-bold text-slate-900">
                              {lvl.id}. {lvl.name}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                              {lvl.rows.length}×{lvl.rows[0].length} grid
                            </div>
                          </div>
                          {done && (
                            <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" aria-label="Cleared" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Best Score</span>
                  <span className="font-mono tabular-nums font-bold text-slate-900 flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5 text-amber-600" />
                    {progress.bestScore}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs border-t border-slate-200 pt-3">
                  <span className="text-slate-500">Sound Effects</span>
                  <button
                    type="button"
                    onClick={toggleSound}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-800 font-semibold hover:bg-slate-100"
                  >
                    {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-teal-700" /> : <VolumeX className="w-3.5 h-3.5 text-slate-500" />}
                    <span>{soundEnabled ? 'On' : 'Muted'}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => startGame(levelIndex)}
                  className="w-full py-3 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Start Game</span>
                </button>

                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Progress and best score are saved locally in this browser only and do not affect your EduSphere account or EDU rewards.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ACTIVE GAMEPLAY / PAUSED / SUMMARY / GAME OVER */}
        {gameState !== 'TITLE_MENU' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left / Main Game Board */}
            <div className="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4">
              {/* Compact Unobtrusive HUD */}
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-200 border-b border-slate-800 pb-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums">
                  <span className="font-sans font-bold text-white">
                    {currentLevel.id}. {currentLevel.name}
                  </span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span>Moves: <strong className="text-white">{moves}</strong></span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span>Crystals: <strong className="text-teal-300">{collectedKeys.size}/{totalCrystals}</strong></span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span>Score: <strong className="text-amber-300">{score}</strong></span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={toggleSound}
                    aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
                  >
                    {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setGameState(gameState === 'PAUSED' ? 'PLAYING' : 'PAUSED')}
                    aria-label={gameState === 'PAUSED' ? 'Resume game' : 'Pause game'}
                    disabled={gameState === 'ROUND_SUMMARY' || gameState === 'GAME_OVER'}
                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40 transition-colors"
                  >
                    {gameState === 'PAUSED' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => resetLevel(levelIndex, true)}
                    aria-label="Restart level"
                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Lake Grid Arena */}
              <div
                className="relative mx-auto w-full max-w-[490px] aspect-square rounded-xl p-2 bg-gradient-to-br from-sky-200/90 via-cyan-100 to-teal-100 border-2 border-slate-700 select-none touch-none"
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
                role="application"
                aria-label={`Frozen Lake board, stage ${currentLevel.id}: ${currentLevel.name}`}
              >
                <div
                  className="relative w-full h-full grid gap-1"
                  style={{
                    gridTemplateColumns: `repeat(${colsCount}, minmax(0, 1fr))`,
                    gridTemplateRows: `repeat(${rowsCount}, minmax(0, 1fr))`,
                  }}
                >
                  {grid.map((rowTiles, rIdx) =>
                    rowTiles.map((tile, cIdx) => {
                      const isCollected = collectedKeys.has(`${rIdx},${cIdx}`);
                      const isStart = tile === 'S';
                      return (
                        <button
                          key={`${rIdx}-${cIdx}`}
                          type="button"
                          disabled={gameState !== 'PLAYING'}
                          onClick={() => handleTileClick(rIdx, cIdx)}
                          aria-label={
                            tile === 'H'
                              ? 'Open water hole'
                              : tile === 'R'
                              ? 'Snowbank rock'
                              : tile === 'G'
                              ? 'Warm cabin goal'
                              : tile === 'C' && !isCollected
                              ? 'Frost crystal'
                              : 'Frozen ice tile'
                          }
                          className={`relative rounded-lg flex items-center justify-center overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
                            tile === 'H'
                              ? 'bg-sky-200/70'
                              : tile === 'G'
                              ? 'bg-amber-50 border border-amber-300'
                              : isStart
                              ? 'bg-white/95 border border-slate-300'
                              : 'bg-gradient-to-br from-white/90 to-sky-100/85 border border-sky-200/90 hover:brightness-95'
                          }`}
                        >
                          {/* Subtle ice sheen line */}
                          {(tile === 'I' || tile === 'C') && (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-x-1 top-1 h-1 rounded-full bg-white/70"
                            />
                          )}
                          {tile === 'H' && <IceHoleSvg />}
                          {tile === 'R' && <RockSvg />}
                          {tile === 'G' && <CabinGoalSvg />}
                          {tile === 'C' && !isCollected && <CrystalSvg />}
                        </button>
                      );
                    })
                  )}

                  {/* Player Character Overlay (compositor-only transform) */}
                  <div
                    className={`pointer-events-none absolute top-0 left-0 flex items-center justify-center ${
                      reducedMotion ? '' : 'transition-transform duration-150 ease-out'
                    }`}
                    style={{
                      width: `${tileWidthPct}%`,
                      height: `${tileHeightPct}%`,
                      transform: `translate(${playerPos.col * 100}%, ${playerPos.row * 100}%)`,
                    }}
                  >
                    <TravelerSvg />
                  </div>
                </div>

                {/* Overlay States: Paused / Victory / Fell in Hole */}
                {gameState === 'PAUSED' && (
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Game paused"
                    className="absolute inset-0 bg-slate-950/75 backdrop-blur-[2px] rounded-xl flex items-center justify-center p-4"
                  >
                    <div className="bg-white rounded-xl p-6 max-w-xs w-full text-center space-y-4 shadow-xl">
                      <h2 className="text-lg font-bold text-slate-900">Paused</h2>
                      <p className="text-xs text-slate-600">Take a breath. Your position is held.</p>
                      <div className="flex flex-col gap-2">
                        <button
                          type="button"
                          onClick={() => setGameState('PLAYING')}
                          className="w-full py-2.5 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
                        >
                          Resume
                        </button>
                        <button
                          type="button"
                          onClick={() => setGameState('TITLE_MENU')}
                          className="w-full py-2.5 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
                        >
                          Stage Menu
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {gameState === 'GAME_OVER' && (
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Crossing ended"
                    className="absolute inset-0 bg-slate-950/75 backdrop-blur-[2px] rounded-xl flex items-center justify-center p-4"
                  >
                    <div className="bg-white rounded-xl p-6 max-w-xs w-full text-center space-y-4 shadow-xl">
                      <h2 className="text-lg font-bold text-slate-900">Splash!</h2>
                      <p className="text-xs text-slate-600 leading-relaxed">{statusMessage}</p>
                      <button
                        type="button"
                        onClick={() => resetLevel(levelIndex, true)}
                        className="w-full py-2.5 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Try Again</span>
                      </button>
                    </div>
                  </div>
                )}

                {gameState === 'ROUND_SUMMARY' && (
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Crossing complete"
                    className="absolute inset-0 bg-slate-950/75 backdrop-blur-[2px] rounded-xl flex items-center justify-center p-4"
                  >
                    <div className="bg-white rounded-xl p-6 max-w-xs w-full text-center space-y-4 shadow-xl">
                      <div className="w-10 h-10 rounded-full bg-teal-50 text-teal-700 flex items-center justify-center mx-auto">
                        <Home className="w-5 h-5" />
                      </div>
                      <div className="space-y-1">
                        <h2 className="text-lg font-bold text-slate-900">Crossing Complete</h2>
                        <p className="text-xs text-slate-600">{statusMessage}</p>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 border border-slate-200 rounded-lg p-3 font-mono tabular-nums">
                        <div>
                          <span className="block text-[11px] font-sans text-slate-500">Stage Pts</span>
                          <strong className="text-teal-700">+{lastRoundScore}</strong>
                        </div>
                        <div>
                          <span className="block text-[11px] font-sans text-slate-500">Crystals</span>
                          <strong className="text-slate-900">
                            {collectedKeys.size}/{totalCrystals}
                          </strong>
                        </div>
                      </div>
                      <div className="flex flex-col gap-2">
                        <button
                          type="button"
                          onClick={handleNextLevel}
                          className="w-full py-2.5 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
                        >
                          {levelIndex < FROZEN_LAKE_LEVELS.length - 1 ? 'Next Crossing' : 'Play Again'}
                        </button>
                        <button
                          type="button"
                          onClick={() => resetLevel(levelIndex, true)}
                          className="w-full py-2 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
                        >
                          Replay Stage
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Mobile & Click D-Pad Controls (48px+ touch targets) */}
              <div className="flex flex-col items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => executeMove('up')}
                  disabled={gameState !== 'PLAYING'}
                  aria-label="Move up"
                  className="w-12 h-12 rounded-xl bg-slate-800 hover:bg-slate-700 active:bg-teal-700 text-white flex items-center justify-center disabled:opacity-40 transition-colors"
                >
                  <ArrowUp className="w-5 h-5" />
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => executeMove('left')}
                    disabled={gameState !== 'PLAYING'}
                    aria-label="Move left"
                    className="w-12 h-12 rounded-xl bg-slate-800 hover:bg-slate-700 active:bg-teal-700 text-white flex items-center justify-center disabled:opacity-40 transition-colors"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => executeMove('down')}
                    disabled={gameState !== 'PLAYING'}
                    aria-label="Move down"
                    className="w-12 h-12 rounded-xl bg-slate-800 hover:bg-slate-700 active:bg-teal-700 text-white flex items-center justify-center disabled:opacity-40 transition-colors"
                  >
                    <ArrowDown className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => executeMove('right')}
                    disabled={gameState !== 'PLAYING'}
                    aria-label="Move right"
                    className="w-12 h-12 rounded-xl bg-slate-800 hover:bg-slate-700 active:bg-teal-700 text-white flex items-center justify-center disabled:opacity-40 transition-colors"
                  >
                    <ArrowRight className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Right Sidebar: Controls, Legend & Quick Stage Switch */}
            <aside className="lg:col-span-4 space-y-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Compass className="w-4 h-4 text-teal-700" />
                    <span>{currentLevel.name}</span>
                  </h2>
                  <span className="font-mono tabular-nums text-slate-500">
                    Best: <strong className="text-slate-900">{progress.bestScore}</strong>
                  </span>
                </div>
                <p className="text-slate-600 leading-relaxed">{currentLevel.subtitle}</p>

                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <span className="font-semibold text-slate-700 block">Mode</span>
                  <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-full">
                    <button
                      type="button"
                      onClick={() => handleModeChange('slippery')}
                      className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                        mode === 'slippery' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      Slippery
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModeChange('relaxed')}
                      className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                        mode === 'relaxed' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      Relaxed
                    </button>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100 text-slate-600">
                  <span className="font-semibold text-slate-700 block">Lake Legend</span>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded bg-sky-100 border border-sky-200 flex items-center justify-center shrink-0">
                        <RockSvg />
                      </span>
                      <span>Rock bumper</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded bg-sky-100 border border-sky-200 flex items-center justify-center shrink-0">
                        <IceHoleSvg />
                      </span>
                      <span>Open water</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded bg-sky-100 border border-sky-200 flex items-center justify-center shrink-0">
                        <CrystalSvg />
                      </span>
                      <span>Crystal (+50)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                        <CabinGoalSvg />
                      </span>
                      <span>Warm cabin</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <span className="font-semibold text-slate-700 block">Shortcuts</span>
                  <p className="text-[11px] text-slate-500">
                    Arrow / WASD move · R restart · P pause · M mute
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setGameState('TITLE_MENU')}
                  className="w-full py-2 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold"
                >
                  Back to Intro &amp; Stages
                </button>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
};
