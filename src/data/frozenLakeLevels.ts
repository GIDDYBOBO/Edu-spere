export type TileType = 'S' | 'G' | 'I' | 'H' | 'R' | 'C';
export type FrozenLakeMode = 'relaxed' | 'slippery';
export type Direction = 'up' | 'down' | 'left' | 'right';

export interface GridPoint {
  row: number;
  col: number;
}

export interface FrozenLakeLevel {
  id: number;
  name: string;
  subtitle: string;
  parMovesRelaxed: number;
  parMovesSlippery: number;
  rows: string[];
}

export const DIRECTION_DELTAS: Record<Direction, GridPoint> = {
  up: { row: -1, col: 0 },
  down: { row: 1, col: 0 },
  left: { row: 0, col: -1 },
  right: { row: 0, col: 1 },
};

// Every level is verified solvable in BOTH Relaxed and Slippery Ice modes by server/frozenLake.test.ts.
export const FROZEN_LAKE_LEVELS: FrozenLakeLevel[] = [
  {
    id: 1,
    name: 'Frost Meadow',
    subtitle: 'A calm crossing along the morning shore.',
    parMovesRelaxed: 8,
    parMovesSlippery: 5,
    rows: [
      'SIIRI',
      'HRIHI',
      'IHIII',
      'CCIIR',
      'IIRIG',
    ],
  },
  {
    id: 2,
    name: 'Whispering Pines',
    subtitle: 'Use snowbanks to steady your glide across the bend.',
    parMovesRelaxed: 10,
    parMovesSlippery: 7,
    rows: [
      'SRCIII',
      'IIIIRH',
      'RIIHII',
      'RIIIII',
      'IHICII',
      'IHRHIG',
    ],
  },
  {
    id: 3,
    name: 'Starlight Crossing',
    subtitle: 'Thread the open water with patience and clean turns.',
    parMovesRelaxed: 10,
    parMovesSlippery: 7,
    rows: [
      'SHRIHH',
      'IHIIRR',
      'CIICIR',
      'IIICII',
      'IIIRII',
      'RIHHIG',
    ],
  },
  {
    id: 4,
    name: 'Lantern Ridge',
    subtitle: 'A wider cove with shimmering crystals along the ridge.',
    parMovesRelaxed: 12,
    parMovesSlippery: 8,
    rows: [
      'SIHIHIR',
      'ICIRIIH',
      'RIIRIHH',
      'IIRIIHI',
      'ICIRHHI',
      'IRIIIII',
      'IIICIIG',
    ],
  },
  {
    id: 5,
    name: 'Alpine Summit',
    subtitle: 'Final twilight crossing to the warm lakeside cabin.',
    parMovesRelaxed: 12,
    parMovesSlippery: 9,
    rows: [
      'SIICIIR',
      'RIIIICH',
      'CIIIIIH',
      'IIIIRRI',
      'RIIICIR',
      'HIIRHIR',
      'IHIRHIG',
    ],
  },
];

export function parseLevelGrid(level: FrozenLakeLevel): TileType[][] {
  return level.rows.map((row) => row.split('') as TileType[]);
}

export function findTile(grid: TileType[][], target: TileType): GridPoint {
  for (let row = 0; row < grid.length; row += 1) {
    for (let col = 0; col < grid[row].length; col += 1) {
      if (grid[row][col] === target) {
        return { row, col };
      }
    }
  }
  return { row: 0, col: 0 };
}

export function countCrystals(grid: TileType[][]): number {
  let total = 0;
  for (const row of grid) {
    for (const tile of row) {
      if (tile === 'C') total += 1;
    }
  }
  return total;
}

export interface MoveSimulationResult {
  end: GridPoint;
  path: GridPoint[];
  collectedCrystals: GridPoint[];
  fellInHole: boolean;
  reachedGoal: boolean;
  moved: boolean;
}

export function simulateMove(
  grid: TileType[][],
  start: GridPoint,
  direction: Direction,
  mode: FrozenLakeMode
): MoveSimulationResult {
  const height = grid.length;
  const width = grid[0]?.length ?? 0;
  const delta = DIRECTION_DELTAS[direction];

  const path: GridPoint[] = [];
  const collectedCrystals: GridPoint[] = [];
  let currentRow = start.row;
  let currentCol = start.col;

  const maxSteps = mode === 'relaxed' ? 1 : Math.max(height, width) + 1;

  for (let step = 0; step < maxSteps; step += 1) {
    const nextRow = currentRow + delta.row;
    const nextCol = currentCol + delta.col;

    if (nextRow < 0 || nextRow >= height || nextCol < 0 || nextCol >= width) {
      break;
    }
    const tile = grid[nextRow][nextCol];
    if (tile === 'R') {
      break;
    }

    currentRow = nextRow;
    currentCol = nextCol;
    path.push({ row: currentRow, col: currentCol });

    if (tile === 'C') {
      collectedCrystals.push({ row: currentRow, col: currentCol });
    }
    if (tile === 'H') {
      return {
        end: { row: currentRow, col: currentCol },
        path,
        collectedCrystals,
        fellInHole: true,
        reachedGoal: false,
        moved: true,
      };
    }
    if (tile === 'G') {
      return {
        end: { row: currentRow, col: currentCol },
        path,
        collectedCrystals,
        fellInHole: false,
        reachedGoal: true,
        moved: true,
      };
    }
  }

  return {
    end: { row: currentRow, col: currentCol },
    path,
    collectedCrystals,
    fellInHole: false,
    reachedGoal: false,
    moved: path.length > 0,
  };
}

export function findShortestSolutionMoves(
  level: FrozenLakeLevel,
  mode: FrozenLakeMode
): number | null {
  const grid = parseLevelGrid(level);
  const start = findTile(grid, 'S');
  const visited = new Set<string>([`${start.row},${start.col}`]);
  const queue: Array<{ pos: GridPoint; moves: number }> = [{ pos: start, moves: 0 }];
  const dirs: Direction[] = ['up', 'down', 'left', 'right'];

  while (queue.length > 0) {
    const item = queue.shift()!;
    for (const dir of dirs) {
      const sim = simulateMove(grid, item.pos, dir, mode);
      if (!sim.moved || sim.fellInHole) continue;
      if (sim.reachedGoal) return item.moves + 1;
      const key = `${sim.end.row},${sim.end.col}`;
      if (!visited.has(key)) {
        visited.add(key);
        queue.push({ pos: sim.end, moves: item.moves + 1 });
      }
    }
  }
  return null;
}
