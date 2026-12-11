export type DungeonRoomId = 'crossroads' | 'crystal' | 'fungal' | 'trials' | 'boss';

export interface PlatformRect {
  x: number;
  y: number;
  w: number;
  h: number;
  bounce?: boolean; // Fungal bouncy mushroom pad!
}

export interface SpikeRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface EnemySpawn {
  id: string;
  kind: 'beetle' | 'fly' | 'knight' | 'boss';
  x: number;
  y: number;
  hp: number;
  patrolMin: number;
  patrolMax: number;
}

export interface RelicAltar {
  id: 'doubleJump' | 'dash' | 'maskShard';
  x: number;
  y: number;
  title: string;
  emoji: string;
  desc: string;
}

export interface DungeonRoomDef {
  id: DungeonRoomId;
  name: string;
  subtitle: string;
  gridX: number;
  gridY: number;
  theme: 'crossroads' | 'crystal' | 'fungal' | 'trials' | 'boss';
  platforms: PlatformRect[];
  spikes: SpikeRect[];
  enemies: EnemySpawn[];
  bench?: { x: number; y: number };
  relic?: RelicAltar;
  exits: {
    left?: { to: DungeonRoomId; spawnX: number; spawnY: number };
    right?: { to: DungeonRoomId; spawnX: number; spawnY: number };
    up?: { to: DungeonRoomId; spawnX: number; spawnY: number; minX: number; maxX: number };
    down?: { to: DungeonRoomId; spawnX: number; spawnY: number; minX: number; maxX: number };
  };
}

export const DUNGEON_ROOMS: Record<DungeonRoomId, DungeonRoomDef> = {
  crossroads: {
    id: 'crossroads',
    name: '遗忘十字路',
    subtitle: 'FORGOTTEN CROSSROADS',
    gridX: 0,
    gridY: 0,
    theme: 'crossroads',
    bench: { x: 112, y: 312 },
    platforms: [
      // Ceiling & Left wall
      { x: 0, y: 0, w: 640, h: 24 },
      { x: 0, y: 24, w: 24, h: 336 },
      // Floor with center shaft opening (x=276..364 leads down to Fungal Wastes)
      { x: 0, y: 312, w: 276, h: 48 },
      { x: 364, y: 312, w: 276, h: 48 },
      // Right upper wall leaving doorway at y=220..312
      { x: 616, y: 24, w: 24, h: 196 },
      // Stepping ancient stone platforms
      { x: 190, y: 246, w: 76, h: 16 },
      { x: 380, y: 246, w: 86, h: 16 },
      { x: 266, y: 174, w: 110, h: 16 },
      { x: 482, y: 198, w: 96, h: 16 },
    ],
    spikes: [],
    enemies: [
      { id: 'cr_b1', kind: 'beetle', x: 430, y: 294, hp: 3, patrolMin: 380, patrolMax: 560 },
      { id: 'cr_f1', kind: 'fly', x: 320, y: 132, hp: 2, patrolMin: 240, patrolMax: 420 },
    ],
    exits: {
      right: { to: 'crystal', spawnX: 44, spawnY: 308 },
      down: { to: 'fungal', spawnX: 320, spawnY: 48, minX: 270, maxX: 370 },
    },
  },

  crystal: {
    id: 'crystal',
    name: '晶辉回廊',
    subtitle: 'CRYSTAL PEAK',
    gridX: 1,
    gridY: 0,
    theme: 'crystal',
    platforms: [
      { x: 0, y: 0, w: 640, h: 24 },
      { x: 616, y: 24, w: 24, h: 336 },
      // Left upper wall leaving entrance at y=220..312
      { x: 0, y: 24, w: 24, h: 196 },
      // Ground floor
      { x: 0, y: 312, w: 640, h: 48 },
      // Crystal ledges climbing up to the Monarch Wings altar!
      { x: 118, y: 254, w: 88, h: 16 },
      { x: 246, y: 204, w: 96, h: 16 },
      { x: 380, y: 158, w: 88, h: 16 },
      { x: 488, y: 120, w: 112, h: 18 },
      { x: 410, y: 258, w: 110, h: 16 },
    ],
    spikes: [
      { x: 224, y: 300, w: 96, h: 12 },
    ],
    enemies: [
      { id: 'cy_f1', kind: 'fly', x: 290, y: 148, hp: 3, patrolMin: 210, patrolMax: 370 },
      { id: 'cy_b1', kind: 'beetle', x: 450, y: 294, hp: 3, patrolMin: 350, patrolMax: 580 },
      { id: 'cy_f2', kind: 'fly', x: 440, y: 100, hp: 3, patrolMin: 360, patrolMax: 500 },
    ],
    relic: {
      id: 'doubleJump',
      x: 544,
      y: 102,
      title: '🦋 苍白之翼（二段跳）',
      emoji: '🦋',
      desc: '获得古代灵翼！在空中再次按 W / 空格 即可展开苍白双翼进行二段跳！',
    },
    exits: {
      left: { to: 'crossroads', spawnX: 590, spawnY: 308 },
    },
  },

  fungal: {
    id: 'fungal',
    name: '幽光菌林',
    subtitle: 'FUNGAL WASTES',
    gridX: 0,
    gridY: 1,
    theme: 'fungal',
    platforms: [
      // Ceiling with center shaft opening back up to Crossroads (x=276..364)
      { x: 0, y: 0, w: 276, h: 24 },
      { x: 364, y: 0, w: 276, h: 24 },
      { x: 0, y: 24, w: 24, h: 336 },
      // Right upper wall leaving exit to Hall of Trials at y=220..312
      { x: 616, y: 24, w: 24, h: 196 },
      // Ground floor
      { x: 0, y: 312, w: 640, h: 48 },
      // Bouncy purple mushroom trampoline pads!
      { x: 286, y: 274, w: 68, h: 16, bounce: true },
      { x: 286, y: 176, w: 68, h: 16, bounce: true },
      // Left elevated platform holding Mothwing Cloak (Dash!)
      { x: 44, y: 146, w: 132, h: 18 },
      { x: 192, y: 212, w: 72, h: 16 },
      // Right fungal ledges
      { x: 416, y: 244, w: 96, h: 16 },
      { x: 486, y: 176, w: 96, h: 16 },
    ],
    spikes: [
      { x: 88, y: 300, w: 74, h: 12 },
    ],
    enemies: [
      { id: 'fg_k1', kind: 'knight', x: 460, y: 290, hp: 5, patrolMin: 380, patrolMax: 580 },
      { id: 'fg_f1', kind: 'fly', x: 160, y: 100, hp: 3, patrolMin: 80, patrolMax: 240 },
    ],
    relic: {
      id: 'dash',
      x: 96,
      y: 128,
      title: '💨 暗影披风（冲刺）',
      emoji: '💨',
      desc: '获得暗影披风！按 K 或 Shift 键向前高速冲刺，并短暂穿越敌人攻击！',
    },
    exits: {
      up: { to: 'crossroads', spawnX: 320, spawnY: 294, minX: 270, maxX: 370 },
      right: { to: 'trials', spawnX: 44, spawnY: 308 },
    },
  },

  trials: {
    id: 'trials',
    name: '古代试炼厅',
    subtitle: 'HALL OF TRIALS',
    gridX: 1,
    gridY: 1,
    theme: 'trials',
    bench: { x: 544, y: 312 },
    platforms: [
      { x: 0, y: 0, w: 640, h: 24 },
      { x: 0, y: 24, w: 24, h: 196 },
      { x: 616, y: 24, w: 24, h: 196 },
      // Left & right ledges separated by wide spike chasm
      { x: 0, y: 312, w: 164, h: 48 },
      { x: 476, y: 312, w: 164, h: 48 },
      { x: 164, y: 334, w: 312, h: 26 },
      // Suspended trial pillars over spike pit
      { x: 214, y: 258, w: 58, h: 16 },
      { x: 314, y: 224, w: 64, h: 16 },
      { x: 406, y: 258, w: 54, h: 16 },
      // High secret ledge for Mask Shard (+1 Max HP!)
      { x: 266, y: 126, w: 112, h: 16 },
    ],
    spikes: [
      { x: 164, y: 322, w: 312, h: 12 },
    ],
    enemies: [
      { id: 'tr_f1', kind: 'fly', x: 250, y: 186, hp: 3, patrolMin: 180, patrolMax: 330 },
      { id: 'tr_f2', kind: 'fly', x: 390, y: 176, hp: 3, patrolMin: 320, patrolMax: 470 },
    ],
    relic: {
      id: 'maskShard',
      x: 322,
      y: 108,
      title: '🤍 古老面具碎片（生命上限 +1）',
      emoji: '🤍',
      desc: '面具容器得到了强化！你的最大生命值永久 +1 并完全恢复！',
    },
    exits: {
      left: { to: 'fungal', spawnX: 590, spawnY: 308 },
      right: { to: 'boss', spawnX: 54, spawnY: 308 },
    },
  },

  boss: {
    id: 'boss',
    name: '深渊守望者殿堂',
    subtitle: 'SANCTUM OF THE HOLLOW GUARDIAN',
    gridX: 2,
    gridY: 1,
    theme: 'boss',
    platforms: [
      { x: 0, y: 0, w: 640, h: 24 },
      { x: 616, y: 24, w: 24, h: 336 },
      { x: 0, y: 24, w: 24, h: 196 },
      { x: 0, y: 312, w: 640, h: 48 },
      // Two tactical side platforms for dodging Boss waves!
      { x: 106, y: 224, w: 96, h: 14 },
      { x: 438, y: 224, w: 96, h: 14 },
    ],
    spikes: [],
    enemies: [
      { id: 'hollow_guardian', kind: 'boss', x: 460, y: 270, hp: 24, patrolMin: 80, patrolMax: 560 },
    ],
    exits: {
      left: { to: 'trials', spawnX: 586, spawnY: 308 },
    },
  },
};
