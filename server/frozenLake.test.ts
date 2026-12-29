import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FROZEN_LAKE_LEVELS,
  TileType,
  countCrystals,
  findShortestSolutionMoves,
  findTile,
  parseLevelGrid,
  simulateMove,
} from '../src/data/frozenLakeLevels.ts';

const VALID_TILES = new Set<string>(['S', 'G', 'I', 'H', 'R', 'C']);

test('all Frozen Lake levels have rectangular valid grids with one start and one goal', () => {
  assert.equal(FROZEN_LAKE_LEVELS.length, 5);

  for (const level of FROZEN_LAKE_LEVELS) {
    assert.ok(level.rows.length >= 5, `Level ${level.id} should have at least 5 rows`);
    const width = level.rows[0].length;
    let starts = 0;
    let goals = 0;

    for (const row of level.rows) {
      assert.equal(row.length, width, `Level ${level.id} must be rectangular`);
      for (const ch of row) {
        assert.ok(VALID_TILES.has(ch), `Level ${level.id} has invalid tile '${ch}'`);
        if (ch === 'S') starts += 1;
        if (ch === 'G') goals += 1;
      }
    }

    assert.equal(starts, 1, `Level ${level.id} must have exactly one start tile`);
    assert.equal(goals, 1, `Level ${level.id} must have exactly one goal tile`);

    const grid = parseLevelGrid(level);
    assert.ok(countCrystals(grid) >= 1, `Level ${level.id} should have at least one crystal`);
  }
});

test('all Frozen Lake levels are solvable in both relaxed and slippery modes', () => {
  for (const level of FROZEN_LAKE_LEVELS) {
    const relaxedMoves = findShortestSolutionMoves(level, 'relaxed');
    const slipperyMoves = findShortestSolutionMoves(level, 'slippery');

    assert.notEqual(
      relaxedMoves,
      null,
      `Level ${level.id} (${level.name}) must be solvable in relaxed mode`
    );
    assert.notEqual(
      slipperyMoves,
      null,
      `Level ${level.id} (${level.name}) must be solvable in slippery mode`
    );
  }
});

test('simulateMove respects rocks, boundaries, crystals, holes, and goal in both modes', () => {
  const sampleRows = [
    'SICIR',
    'IIHII',
    'IIIGR',
  ];
  const grid = sampleRows.map((row) => row.split('') as TileType[]);

  // Slippery slide right stops before rock and collects crystal
  const slideRight = simulateMove(grid, { row: 0, col: 0 }, 'right', 'slippery');
  assert.equal(slideRight.moved, true);
  assert.deepEqual(slideRight.end, { row: 0, col: 3 });
  assert.deepEqual(slideRight.collectedCrystals, [{ row: 0, col: 2 }]);
  assert.equal(slideRight.fellInHole, false);
  assert.equal(slideRight.reachedGoal, false);

  // Relaxed step moves exactly 1 tile
  const stepRight = simulateMove(grid, { row: 0, col: 0 }, 'right', 'relaxed');
  assert.deepEqual(stepRight.end, { row: 0, col: 1 });
  assert.equal(stepRight.path.length, 1);

  // Boundary clamp produces no-op
  const blockedLeft = simulateMove(grid, { row: 0, col: 0 }, 'left', 'slippery');
  assert.equal(blockedLeft.moved, false);
  assert.deepEqual(blockedLeft.end, { row: 0, col: 0 });

  // Sliding into hole stops immediately with fellInHole
  const intoHole = simulateMove(grid, { row: 0, col: 2 }, 'down', 'slippery');
  assert.equal(intoHole.fellInHole, true);
  assert.deepEqual(intoHole.end, { row: 1, col: 2 });

  // Reaching goal stops immediately with reachedGoal
  const toGoal = simulateMove(grid, { row: 2, col: 0 }, 'right', 'slippery');
  assert.equal(toGoal.reachedGoal, true);
  assert.deepEqual(toGoal.end, { row: 2, col: 3 });

  // findTile locates start and goal accurately
  assert.deepEqual(findTile(grid, 'S'), { row: 0, col: 0 });
  assert.deepEqual(findTile(grid, 'G'), { row: 2, col: 3 });
});

test('winning move sequences complete every crossing in both modes at par moves', () => {
  const dirs = ['up', 'down', 'left', 'right'] as const;

  for (const level of FROZEN_LAKE_LEVELS) {
    const grid = parseLevelGrid(level);
    const start = findTile(grid, 'S');

    for (const mode of ['relaxed', 'slippery'] as const) {
      const visited = new Set<string>([`${start.row},${start.col}`]);
      const queue: Array<{ pos: { row: number; col: number }; path: (typeof dirs)[number][] }> = [
        { pos: start, path: [] },
      ];
      let winningPath: (typeof dirs)[number][] | null = null;

      while (queue.length > 0 && !winningPath) {
        const item = queue.shift()!;
        for (const dir of dirs) {
          const sim = simulateMove(grid, item.pos, dir, mode);
          if (!sim.moved || sim.fellInHole) continue;
          const nextPath = [...item.path, dir];
          if (sim.reachedGoal) {
            winningPath = nextPath;
            break;
          }
          const key = `${sim.end.row},${sim.end.col}`;
          if (!visited.has(key)) {
            visited.add(key);
            queue.push({ pos: sim.end, path: nextPath });
          }
        }
      }

      assert.ok(winningPath, `Level ${level.id} must have a playable winning sequence in ${mode} mode`);
      const expectedPar = mode === 'relaxed' ? level.parMovesRelaxed : level.parMovesSlippery;
      assert.equal(
        winningPath.length,
        expectedPar,
        `Level ${level.id} (${mode}) parMoves should match shortest winning path`
      );

      // Replay winning path step-by-step
      let pos = start;
      let moves = 0;
      let reached = false;
      for (const dir of winningPath) {
        const sim = simulateMove(grid, pos, dir, mode);
        assert.equal(sim.moved, true);
        assert.equal(sim.fellInHole, false);
        pos = sim.end;
        moves += 1;
        reached = sim.reachedGoal;
      }
      assert.equal(reached, true);
      assert.equal(moves, expectedPar);
    }
  }
});
