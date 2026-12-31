import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Lightbulb, RotateCcw, Sparkles, Trophy, Undo2, X } from 'lucide-react';
import { type CharacterConfig } from '../lib/character';
import { soundEngine } from '../lib/sound';
import { EDITION } from '../lib/editionConfig';
import { PixelArcadeCartridgeIcon } from './PixelArcadeIcons';
import { PixelUiIcon } from './PixelUiIcons';
import { StorySpeakerPortrait } from './PixelPortrait';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from '../lib/townEconomy';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';

export interface FurryGomokuModalProps {
  open: boolean;
  character: CharacterConfig;
  onClose: () => void;
}

type OpponentId = 'puppy' | 'fox' | 'cat';
type ActiveStone = 1 | 2; // 1 = black, 2 = white
type PlayerSide = 'black' | 'white';
type GameStatus = 'playing' | 'player_won' | 'ai_won' | 'draw';

interface MoveRecord {
  row: number;
  col: number;
  stone: ActiveStone;
  placedAt: number;
}

interface Coord {
  row: number;
  col: number;
}

interface GomokuStats {
  totalWins: number;
  totalLosses: number;
  totalDraws: number;
  currentStreak: number;
  bestStreak: number;
  winsByOpponent: Record<OpponentId, number>;
}

interface OpponentSpeechBank {
  opening: readonly string[];
  playerThreat4: readonly string[];
  playerThreat3: readonly string[];
  aiThreat: readonly string[];
  midgame: readonly string[];
  undo: readonly string[];
  hint: readonly string[];
  playerWon: readonly string[];
  aiWon: readonly string[];
  draw: readonly string[];
}

interface OpponentConfig {
  readonly id: OpponentId;
  readonly name: string;
  readonly shortName: string;
  readonly tierLabel: '休闲' | '进阶' | '棋圣';
  readonly searchDepth: 1 | 2;
  readonly attackWeight: number;
  readonly defenseWeight: number;
  readonly searchSpec: string;
  readonly stars: string;
  readonly reward: number;
  readonly titleDesc: string;
  readonly accentRing: string;
  readonly badgeClass: string;
  readonly activeTabClass: string;
  readonly avatarBg: string;
  readonly speech: OpponentSpeechBank;
}

const BOARD_SIZE = 15;
const CELL_COUNT = BOARD_SIZE * BOARD_SIZE;

const GOMOKU_GRAD_CACHE_MAX = 128;
const gomokuGradCache = new WeakMap<CanvasRenderingContext2D, Map<string, CanvasGradient>>();

function getCachedGomokuGrad(
  ctx: CanvasRenderingContext2D,
  key: string,
  create: () => CanvasGradient
): CanvasGradient {
  let map = gomokuGradCache.get(ctx);
  if (!map) {
    map = new Map();
    gomokuGradCache.set(ctx, map);
  }
  const hit = map.get(key);
  if (hit) return hit;
  if (map.size >= GOMOKU_GRAD_CACHE_MAX) {
    const firstKey = map.keys().next().value;
    if (firstKey !== undefined) map.delete(firstKey);
  }
  const grad = create();
  map.set(key, grad);
  return grad;
}

function fillRectBorder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  t: number,
  color: string
): void {
  const ox = Math.round(x);
  const oy = Math.round(y);
  const ow = Math.round(w);
  const oh = Math.round(h);
  const bt = Math.max(1, Math.round(t));
  if (ow <= 0 || oh <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(ox, oy, ow, bt);
  if (oh > bt) {
    ctx.fillRect(ox, oy + oh - bt, ow, bt);
  }
  const sideH = oh - bt * 2;
  if (sideH > 0) {
    ctx.fillRect(ox, oy + bt, bt, sideH);
    if (ow > bt) {
      ctx.fillRect(ox + ow - bt, oy + bt, bt, sideH);
    }
  }
}
const STATS_STORAGE_KEY = 'dongdong_gomoku_stats_v1';
const AI_THINK_DELAY_MS = 240;
const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'] as const;
const STAR_POINTS: ReadonlyArray<readonly [number, number]> = [
  [3, 3],
  [3, 11],
  [7, 7],
  [11, 3],
  [11, 11],
];
const DIRECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

const OPPONENTS: readonly OpponentConfig[] = [
  {
    id: 'puppy',
    name: '软萌柴犬学徒',
    shortName: '柴犬学徒',
    tierLabel: '休闲',
    searchDepth: 1,
    attackWeight: 1.0,
    defenseWeight: 0.78,
    searchSpec: '1层推演 · 轻防守',
    stars: '★☆☆',
    reward: 20,
    titleDesc: '会挡住明显四连，但偶尔会晃着尾巴走几步软萌休闲棋~',
    accentRing: 'border-amber-400/70',
    badgeClass: 'bg-amber-950/80 text-amber-200 border-amber-400/60',
    activeTabClass: 'from-amber-500/35 to-orange-600/30 border-amber-300 text-amber-100',
    avatarBg: 'from-amber-400/30 to-orange-500/30 border-amber-300/70',
    speech: {
      opening: [
        '汪呜！我是阿柴学徒，请多指教呀，我会认真数五颗棋子的！',
        '摇摇尾巴开局咯～听说先把中间占住会很厉害对吧？',
      ],
      playerThreat4: [
        '哇啊啊！四颗连起来了！柴犬雷达哔哔响，快堵住！',
        '嗷呜！差点被你一招秒掉，阿柴赶紧伸爪子挡一下！',
      ],
      playerThreat3: [
        '咦？你这三颗棋子闪闪发光的，是不是有大阴谋呀？',
        '唔唔，感觉有点危险……阿柴歪头思考中！',
      ],
      aiThreat: [
        '嘿嘿！阿柴也连出好长一排啦，你发现了吗汪？',
        '看招！柴犬肉垫冲锋棋！',
      ],
      midgame: [
        '哒哒哒～木棋盘敲起来声音真好听呀！',
        '这步下在这里，看起来像不像一根小骨头？',
        '嗯嗯，我记住师傅说的话了：棋子挨在一起更暖和！',
      ],
      undo: [
        '好呀好呀，阿柴把爪爪缩回来，这步不算数汪！',
        '没关系，友好切磋嘛～随时都可以重来一步！',
      ],
      hint: [
        '偷偷请星穹棋圣指点了一下哦？阿柴假装没看见！',
        '哇，棋盘上亮起小星星了！我也想学那一招！',
      ],
      playerWon: [
        '呜哇你太厉害啦！阿柴甘拜下风，这袋蜜罐币送给你！',
        '拍爪鼓掌！你下得像星光一样漂亮，下次还要陪我玩哦！',
      ],
      aiWon: [
        '耶！！阿柴居然赢了？！尾巴要摇成螺旋桨啦！再来一局吧！',
        '汪哈哈！今天手气超好，你要不要再挑战我一次？',
      ],
      draw: [
        '棋盘都摆满啦！我们居然平手，好神奇呀！',
      ],
    },
  },
  {
    id: 'fox',
    name: '睿智银狐棋手',
    shortName: '银狐棋手',
    tierLabel: '进阶',
    searchDepth: 1,
    attackWeight: 1.06,
    defenseWeight: 1.12,
    searchSpec: '战术攻防 · 严防双三',
    stars: '★★☆',
    reward: 45,
    titleDesc: '精通活三、冲四与双活三棋形，攻守兼备的茶馆常胜军。',
    accentRing: 'border-sky-400/70',
    badgeClass: 'bg-sky-950/80 text-sky-200 border-sky-400/60',
    activeTabClass: 'from-sky-500/35 to-indigo-600/30 border-sky-300 text-sky-100',
    avatarBg: 'from-sky-400/30 to-indigo-500/30 border-sky-300/70',
    speech: {
      opening: [
        '星茶已沏好。银狐可不会放过任何一处活三漏洞哦。',
        '欢迎落座，让我们在这方木纹星盘上好好切磋一番吧。',
      ],
      playerThreat4: [
        '凌厉的冲四！好险，差点就让你撕开防线了。',
        '哼哼，想用四连逼宫？这手防守我早就留好了。',
      ],
      playerThreat3: [
        '漂亮的活三布局！看来我必须先回防一步了。',
        '嗅到了双三杀气的味道……银狐耳朵竖起来了。',
      ],
      aiThreat: [
        '这步棋暗藏双线攻势，阁下打算先防哪一边呢？',
        '银狐轻笑一声——棋局的主动权归我了。',
      ],
      midgame: [
        '落子声清脆，局势正在悄然向中腹倾斜。',
        '好棋，双方势力犬牙交错，正是有趣的时候。',
        '让我看看……斜线上的星位似乎还留着伏笔。',
      ],
      undo: [
        '落子悔一步，茶馆规矩允许～请重新斟酌吧。',
        '哦？发现更好的手筋了？银狐静候你的新变化。',
      ],
      hint: [
        '借用星辰棋眼也不错，看穿要点本身就是进步。',
        '嗯，那颗星标确实是眼下最犀利的急所。',
      ],
      playerWon: [
        '精彩绝伦的连珠！银狐心服口服，蜜罐奖赏奉上。',
        '你的算路比我想象中更深沉，这局赢得漂亮！',
      ],
      aiWon: [
        '承让了～刚才那记组合冲四正是银狐的拿手好戏。',
        '棋差一招，不必气馁，复盘再战定能扳回一城！',
      ],
      draw: [
        '满盘激战竟成和棋，阁下的韧性令人赞叹。',
      ],
    },
  },
  {
    id: 'cat',
    name: '玄猫星穹棋圣',
    shortName: '玄猫棋圣',
    tierLabel: '棋圣',
    searchDepth: 2,
    attackWeight: 1.14,
    defenseWeight: 1.24,
    searchSpec: '2层博弈 · 严密算路',
    stars: '★★★',
    reward: 85,
    titleDesc: '两步推演与威胁空间剪枝！善造双三、四三绝杀，滴水不漏。',
    accentRing: 'border-violet-400/75',
    badgeClass: 'bg-violet-950/85 text-violet-200 border-violet-400/65',
    activeTabClass: 'from-violet-500/40 to-fuchsia-600/30 border-violet-300 text-violet-100',
    avatarBg: 'from-violet-500/35 to-fuchsia-600/30 border-violet-300/75',
    speech: {
      opening: [
        '喵……星轨已定。想在玄猫手下连成五星，可得步步精准。',
        '来吧旅人。我的星穹棋眼，已看穿接下来两手的全部变化。',
      ],
      playerThreat4: [
        '哦？竟能逼出我的应手，你的剑锋很利。',
        '精准的四连压迫……不过，反击的契机也暴露了。',
      ],
      playerThreat3: [
        '不错的活三，但可惜仍在星穹推演的掌心之中。',
        '有点意思，你试图构筑交叉杀阵吗？让我先手拆解。',
      ],
      aiThreat: [
        '星落无声——此手之后，胜负天平已经倾倒。',
        '四三绝杀的星线已然成形，你还能找到解药吗？喵。',
      ],
      midgame: [
        '落子如星，每一颗都在编织看不见的银河网。',
        '你的棋风很沉稳，但我已在中腹埋下了伏星。',
        '静观其变……真正的杀招往往藏在斜向一格之外。',
      ],
      undo: [
        '时光回溯吗？星穹允许凡人改写命运一次。',
        '无妨，就算退回一步，星轨依然由我主宰。',
      ],
      hint: [
        '哦？竟向我的星辰分身求教？那一步确实不坏。',
        '星标已指明正道，但后续的缠斗还得靠你自己。',
      ],
      playerWon: [
        '……喵！你竟然斩断了星穹棋阵！这 85 枚蜜罐币，你当之无愧！',
        `不可思议的绝妙手！玄猫棋圣愿称你为${EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}的五子棋宗师！`,
      ],
      aiWon: [
        '星线贯通，五子成芒。磨砺棋艺再来挑战星穹吧！',
        '这一手早在两步之前便已注定。要再来一局破局吗？',
      ],
      draw: [
        '二百二十五格皆落星辰，竟未分高下……你是真正可敬的对手。',
      ],
    },
  },
];

const OPPONENT_MAP: Record<OpponentId, OpponentConfig> = {
  puppy: OPPONENTS[0],
  fox: OPPONENTS[1],
  cat: OPPONENTS[2],
};

function pickRandom<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

function formatCoord(row: number, col: number): string {
  return `${COL_LABELS[col]}${BOARD_SIZE - row}`;
}

function createEmptyStats(): GomokuStats {
  return {
    totalWins: 0,
    totalLosses: 0,
    totalDraws: 0,
    currentStreak: 0,
    bestStreak: 0,
    winsByOpponent: { puppy: 0, fox: 0, cat: 0 },
  };
}

function loadGomokuStats(): GomokuStats {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return createEmptyStats();
    const raw = window.localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return createEmptyStats();
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return createEmptyStats();
    }
    const obj = parsed as Record<string, unknown>;
    const getOwn = (rec: Record<string, unknown>, key: string) =>
      Object.prototype.hasOwnProperty.call(rec, key) ? rec[key] : undefined;
    const toInt = (v: unknown) =>
      typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
    const rawByOpp = getOwn(obj, 'winsByOpponent');
    const byOpp =
      rawByOpp && typeof rawByOpp === 'object' && !Array.isArray(rawByOpp)
        ? (rawByOpp as Record<string, unknown>)
        : {};
    return {
      totalWins: toInt(getOwn(obj, 'totalWins')),
      totalLosses: toInt(getOwn(obj, 'totalLosses')),
      totalDraws: toInt(getOwn(obj, 'totalDraws')),
      currentStreak: toInt(getOwn(obj, 'currentStreak')),
      bestStreak: toInt(getOwn(obj, 'bestStreak')),
      winsByOpponent: {
        puppy: toInt(getOwn(byOpp, 'puppy')),
        fox: toInt(getOwn(byOpp, 'fox')),
        cat: toInt(getOwn(byOpp, 'cat')),
      },
    };
  } catch {
    return createEmptyStats();
  }
}

function saveGomokuStats(stats: GomokuStats): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
    return true;
  } catch {
    // ignore storage quota errors
    return false;
  }
}

// ============================================================================
// Gomoku Core Engine & 3-Tier Furry AI (Fast Uint8Array, < 35ms Master Search)
// ============================================================================

function idx(row: number, col: number): number {
  return row * BOARD_SIZE + col;
}

function inBounds(row: number, col: number): boolean {
  return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
}

function findWinningLine(board: Uint8Array, row: number, col: number, stone: ActiveStone): Coord[] | null {
  for (const [dr, dc] of DIRECTIONS) {
    const line: Coord[] = [{ row, col }];
    let r = row - dr;
    let c = col - dc;
    while (inBounds(r, c) && board[idx(r, c)] === stone) {
      line.unshift({ row: r, col: c });
      r -= dr;
      c -= dc;
    }
    r = row + dr;
    c = col + dc;
    while (inBounds(r, c) && board[idx(r, c)] === stone) {
      line.push({ row: r, col: c });
      r += dr;
      c += dc;
    }
    if (line.length >= 5) {
      return line;
    }
  }
  return null;
}

// Reusable 9-cell scratch buffer for zero-allocation tactical axis analysis
const AXIS_BUF = new Int8Array(9);

function axisHasFive(buf: Int8Array): boolean {
  let run = 0;
  for (let i = 0; i < 9; i++) {
    if (buf[i] === 1) {
      run++;
      if (run >= 5) return true;
    } else {
      run = 0;
    }
  }
  return false;
}

function axisCountImmediateWins(buf: Int8Array): number {
  let wins = 0;
  for (let i = 0; i < 9; i++) {
    if (buf[i] !== 0) continue;
    // Quick adjacency filter
    const adj = (i > 0 && buf[i - 1] === 1) || (i < 8 && buf[i + 1] === 1);
    if (!adj) continue;
    buf[i] = 1;
    if (axisHasFive(buf)) wins++;
    buf[i] = 0;
    if (wins >= 2) return 2;
  }
  return wins;
}

interface PointThreatProfile {
  score: number;
  fives: number;
  openFours: number;
  halfFours: number;
  openThrees: number;
  halfThrees: number;
  openTwos: number;
  halfTwos: number;
}

/**
 * Evaluates the exact tactical strength of placing `stone` at `(row, col)`.
 * Recognizes solid & 1-gap Five, Open-4, Half-4, Double-4, 4-3 Fork, Open-3, Double-3,
 * Half-3, Open-2, and Half-2 across all 4 axes.
 */
function evaluatePoint(board: Uint8Array, row: number, col: number, stone: ActiveStone): PointThreatProfile {
  let fives = 0;
  let openFours = 0;
  let halfFours = 0;
  let openThrees = 0;
  let halfThrees = 0;
  let openTwos = 0;
  let halfTwos = 0;

  for (let d = 0; d < 4; d++) {
    const dr = DIRECTIONS[d][0];
    const dc = DIRECTIONS[d][1];

    // Fill 9-cell window centered at index 4
    AXIS_BUF[4] = 1;
    for (let k = -4; k <= 4; k++) {
      if (k === 0) continue;
      const nr = row + dr * k;
      const nc = col + dc * k;
      if (!inBounds(nr, nc)) {
        AXIS_BUF[4 + k] = 2;
      } else {
        const v = board[idx(nr, nc)];
        AXIS_BUF[4 + k] = v === stone ? 1 : v === 0 ? 0 : 2;
      }
    }

    if (axisHasFive(AXIS_BUF)) {
      fives++;
      continue;
    }

    const winSpots = axisCountImmediateWins(AXIS_BUF);
    if (winSpots >= 2) {
      openFours++;
      continue;
    }
    if (winSpots === 1) {
      halfFours++;
      continue;
    }

    // Check Open-3 (an empty cell within [1..7] that upgrades this axis into an Open-4)
    let foundOpen3 = false;
    let foundHalf3 = false;
    for (let i = 1; i <= 7; i++) {
      if (AXIS_BUF[i] !== 0) continue;
      if (AXIS_BUF[i - 1] !== 1 && AXIS_BUF[i + 1] !== 1) continue;
      AXIS_BUF[i] = 1;
      const nextWins = axisCountImmediateWins(AXIS_BUF);
      AXIS_BUF[i] = 0;
      if (nextWins >= 2) {
        foundOpen3 = true;
        break;
      } else if (nextWins === 1) {
        foundHalf3 = true;
      }
    }

    if (foundOpen3) {
      openThrees++;
      continue;
    }
    if (foundHalf3) {
      halfThrees++;
      continue;
    }

    // Check Open-2 / Half-2 by measuring span of non-blocked cells around center
    let leftSpan = 0;
    for (let i = 3; i >= 0 && AXIS_BUF[i] !== 2; i--) leftSpan++;
    let rightSpan = 0;
    for (let i = 5; i <= 8 && AXIS_BUF[i] !== 2; i++) rightSpan++;

    if (leftSpan + rightSpan + 1 >= 5) {
      let friendlyNear = 0;
      for (let i = Math.max(0, 4 - leftSpan); i <= Math.min(8, 4 + rightSpan); i++) {
        if (i !== 4 && AXIS_BUF[i] === 1 && Math.abs(i - 4) <= 2) {
          friendlyNear++;
        }
      }
      if (friendlyNear >= 1) {
        const leftOpen = leftSpan >= 2;
        const rightOpen = rightSpan >= 2;
        if (leftOpen && rightOpen) {
          openTwos++;
        } else {
          halfTwos++;
        }
      }
    }
  }

  let score = 0;
  if (fives > 0) {
    score = 1_000_000;
  } else if (openFours > 0) {
    score = 180_000 + halfFours * 10_000 + openThrees * 4_000;
  } else if (halfFours >= 2) {
    score = 165_000;
  } else if (halfFours >= 1 && openThrees >= 1) {
    score = 148_000;
  } else if (openThrees >= 2) {
    score = 68_000;
  } else {
    score += halfFours * 14_500;
    score += openThrees * 11_500;
    score += halfThrees >= 2 ? 3_400 : halfThrees * 1_250;
    score += openTwos >= 2 ? 2_200 : openTwos * 680;
    score += halfTwos * 135;
  }

  // Gentle central starlight gravity
  const centerBonus = Math.max(0, 14 - (Math.abs(row - 7) + Math.abs(col - 7))) * 7;
  score += centerBonus;

  return { score, fives, openFours, halfFours, openThrees, halfThrees, openTwos, halfTwos };
}

/**
 * Generates empty candidate intersections within Chebyshev distance `radius` of any stone.
 */
function getCandidateCells(board: Uint8Array, radius: 1 | 2): number[] {
  const marked = new Uint8Array(CELL_COUNT);
  const out: number[] = [];
  let hasAnyStone = false;

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[idx(r, c)] === 0) continue;
      hasAnyStone = true;
      const rMin = Math.max(0, r - radius);
      const rMax = Math.min(BOARD_SIZE - 1, r + radius);
      const cMin = Math.max(0, c - radius);
      const cMax = Math.min(BOARD_SIZE - 1, c + radius);
      for (let nr = rMin; nr <= rMax; nr++) {
        for (let nc = cMin; nc <= cMax; nc++) {
          const ci = idx(nr, nc);
          if (board[ci] === 0 && marked[ci] === 0) {
            marked[ci] = 1;
            out.push(ci);
          }
        }
      }
    }
  }

  if (!hasAnyStone) {
    return [idx(7, 7)];
  }
  return out;
}

interface ScoredCandidate {
  cell: number;
  row: number;
  col: number;
  attack: PointThreatProfile;
  defense: PointThreatProfile;
  priority: number;
}

function rankCandidates(
  board: Uint8Array,
  candidates: number[],
  me: ActiveStone,
  opp: ActiveStone,
  attackWeight = 1.08,
  defenseWeight = 1.0
): ScoredCandidate[] {
  const scored: ScoredCandidate[] = [];
  for (let i = 0; i < candidates.length; i++) {
    const cell = candidates[i];
    const row = (cell / BOARD_SIZE) | 0;
    const col = cell % BOARD_SIZE;
    const attack = evaluatePoint(board, row, col, me);
    const defense = evaluatePoint(board, row, col, opp);
    const priority = attack.score * attackWeight + defense.score * defenseWeight;
    scored.push({ cell, row, col, attack, defense, priority });
  }
  scored.sort((a, b) => b.priority - a.priority);
  return scored;
}

/**
 * Fast full-board line evaluator for Master 2-ply Minimax leaves (~0.04ms per call).
 * Scans all rows, columns, and >=5 diagonals for contiguous runs + open ends.
 */
function scoreLineForColor(line: Uint8Array, len: number, color: ActiveStone): number {
  let total = 0;
  let i = 0;
  while (i < len) {
    if (line[i] !== color) {
      i++;
      continue;
    }
    const start = i;
    while (i < len && line[i] === color) i++;
    const count = i - start;

    // Check immediate gaps of 1 empty cell followed by same color (jump patterns!)
    const leftOpen = start > 0 && line[start - 1] === 0;
    const rightOpen = i < len && line[i] === 0;

    // Check if there's enough total non-blocked room for 5
    let room = count;
    let l = start - 1;
    while (l >= 0 && (line[l] === 0 || line[l] === color)) {
      room++;
      l--;
    }
    let r = i;
    while (r < len && (line[r] === 0 || line[r] === color)) {
      room++;
      r++;
    }
    if (room < 5) continue;

    // Detect 1-gap continuation to the right (e.g., X X _ X or X _ X X)
    let jumpRight = 0;
    if (rightOpen && i + 1 < len && line[i + 1] === color) {
      let j = i + 1;
      while (j < len && line[j] === color) {
        jumpRight++;
        j++;
      }
      const afterJumpOpen = j < len && line[j] === 0;
      const combined = count + jumpRight;
      if (combined >= 4) {
        total += 16_000; // split-4 threat
      } else if (combined === 3 && leftOpen && afterJumpOpen) {
        total += 9_500; // jump open-3
      } else if (combined === 3 && (leftOpen || afterJumpOpen)) {
        total += 1_300;
      }
    }

    if (count >= 5) {
      total += 1_000_000;
    } else if (count === 4) {
      if (leftOpen && rightOpen) total += 150_000;
      else if (leftOpen || rightOpen) total += 15_500;
    } else if (count === 3) {
      if (leftOpen && rightOpen) total += 11_000;
      else if (leftOpen || rightOpen) total += 1_350;
    } else if (count === 2) {
      if (leftOpen && rightOpen) total += 650;
      else if (leftOpen || rightOpen) total += 110;
    } else if (count === 1 && leftOpen && rightOpen) {
      total += 18;
    }
  }
  return total;
}

const LINE_SCRATCH = new Uint8Array(BOARD_SIZE);

function evaluateWholeBoard(board: Uint8Array, aiStone: ActiveStone, playerStone: ActiveStone): number {
  let aiScore = 0;
  let playerScore = 0;

  // 15 Rows
  for (let r = 0; r < BOARD_SIZE; r++) {
    const base = r * BOARD_SIZE;
    for (let c = 0; c < BOARD_SIZE; c++) LINE_SCRATCH[c] = board[base + c];
    aiScore += scoreLineForColor(LINE_SCRATCH, BOARD_SIZE, aiStone);
    playerScore += scoreLineForColor(LINE_SCRATCH, BOARD_SIZE, playerStone);
  }

  // 15 Columns
  for (let c = 0; c < BOARD_SIZE; c++) {
    for (let r = 0; r < BOARD_SIZE; r++) LINE_SCRATCH[r] = board[r * BOARD_SIZE + c];
    aiScore += scoreLineForColor(LINE_SCRATCH, BOARD_SIZE, aiStone);
    playerScore += scoreLineForColor(LINE_SCRATCH, BOARD_SIZE, playerStone);
  }

  // Main diagonals (\) with length >= 5
  for (let startCol = 0; startCol <= BOARD_SIZE - 5; startCol++) {
    let len = 0;
    for (let r = 0, c = startCol; r < BOARD_SIZE && c < BOARD_SIZE; r++, c++) {
      LINE_SCRATCH[len++] = board[r * BOARD_SIZE + c];
    }
    aiScore += scoreLineForColor(LINE_SCRATCH, len, aiStone);
    playerScore += scoreLineForColor(LINE_SCRATCH, len, playerStone);
  }
  for (let startRow = 1; startRow <= BOARD_SIZE - 5; startRow++) {
    let len = 0;
    for (let r = startRow, c = 0; r < BOARD_SIZE && c < BOARD_SIZE; r++, c++) {
      LINE_SCRATCH[len++] = board[r * BOARD_SIZE + c];
    }
    aiScore += scoreLineForColor(LINE_SCRATCH, len, aiStone);
    playerScore += scoreLineForColor(LINE_SCRATCH, len, playerStone);
  }

  // Anti-diagonals (/) with length >= 5
  for (let startCol = 4; startCol < BOARD_SIZE; startCol++) {
    let len = 0;
    for (let r = 0, c = startCol; r < BOARD_SIZE && c >= 0; r++, c--) {
      LINE_SCRATCH[len++] = board[r * BOARD_SIZE + c];
    }
    aiScore += scoreLineForColor(LINE_SCRATCH, len, aiStone);
    playerScore += scoreLineForColor(LINE_SCRATCH, len, playerStone);
  }
  for (let startRow = 1; startRow <= BOARD_SIZE - 5; startRow++) {
    let len = 0;
    for (let r = startRow, c = BOARD_SIZE - 1; r < BOARD_SIZE && c >= 0; r++, c--) {
      LINE_SCRATCH[len++] = board[r * BOARD_SIZE + c];
    }
    aiScore += scoreLineForColor(LINE_SCRATCH, len, aiStone);
    playerScore += scoreLineForColor(LINE_SCRATCH, len, playerStone);
  }

  // Weight defense slightly higher at master level so AI stays rock-solid against counter-forks
  return aiScore * 1.06 - playerScore * 1.18;
}

/**
 * Computes the AI move (or Hint move) according to the selected furry opponent tier.
 */
function computeBestMove(
  board: Uint8Array,
  myStone: ActiveStone,
  level: OpponentId
): { row: number; col: number; createdThreat: boolean } {
  const oppStone: ActiveStone = myStone === 1 ? 2 : 1;
  const profile = OPPONENT_MAP[level];

  // Count stones for crisp opening book
  let stoneCount = 0;
  for (let i = 0; i < CELL_COUNT; i++) {
    if (board[i] !== 0) stoneCount++;
  }

  if (stoneCount === 0) {
    if (level === 'puppy') {
      const openingPool: Coord[] = [
        { row: 7, col: 7 },
        { row: 7, col: 7 },
        { row: 6, col: 7 },
        { row: 7, col: 8 },
      ];
      const pick = pickRandom(openingPool);
      return { row: pick.row, col: pick.col, createdThreat: false };
    }
    return { row: 7, col: 7, createdThreat: false };
  }

  if (stoneCount === 1 && board[idx(7, 7)] !== 0) {
    const diagNeighbors: Coord[] = [
      { row: 6, col: 6 },
      { row: 6, col: 8 },
      { row: 8, col: 6 },
      { row: 8, col: 8 },
    ];
    const pick = pickRandom(diagNeighbors);
    return { row: pick.row, col: pick.col, createdThreat: false };
  }

  const radius: 1 | 2 = level === 'puppy' ? 1 : 2;
  const candidates = getCandidateCells(board, radius);
  const ranked = rankCandidates(
    board,
    candidates,
    myStone,
    oppStone,
    profile.attackWeight,
    profile.defenseWeight
  );

  if (ranked.length === 0) {
    return { row: 7, col: 7, createdThreat: false };
  }

  // 1. Immediate 5-in-a-row win (all tiers recognize winning on the spot!)
  const instantWin = ranked.find((m) => m.attack.fives > 0);
  if (instantWin) {
    return { row: instantWin.row, col: instantWin.col, createdThreat: true };
  }

  // 2. Immediate 4-in-a-row block (all tiers block obvious 4-in-a-row!)
  const mustBlockFive = ranked.find((m) => m.defense.fives > 0);
  if (mustBlockFive) {
    return {
      row: mustBlockFive.row,
      col: mustBlockFive.col,
      createdThreat: mustBlockFive.attack.openFours > 0 || mustBlockFive.attack.halfFours > 0,
    };
  }

  // --- Tier 1: Puppy (休闲 · 1层推演 / 轻防守) ---
  if (level === 'puppy') {
    // Take open-4 if available
    const puppyWinSetup = ranked.find((m) => m.attack.openFours > 0);
    if (puppyWinSetup) {
      return { row: puppyWinSetup.row, col: puppyWinSetup.col, createdThreat: true };
    }
    // Block opponent open-4/fork ~72% of the time so beginners feel a real match yet can outplay it
    const urgentDef = ranked.find((m) => m.defense.score >= 65_000);
    if (urgentDef && Math.random() < 0.72) {
      return { row: urgentDef.row, col: urgentDef.col, createdThreat: false };
    }
    // Occasionally make a playful top-6 move
    const poolSize = Math.min(ranked.length, Math.random() < 0.48 ? 2 : 6);
    const chosen = ranked[Math.floor(Math.random() * poolSize)];
    return {
      row: chosen.row,
      col: chosen.col,
      createdThreat: chosen.attack.halfFours > 0 || chosen.attack.openThrees > 0,
    };
  }

  // 3. Unstoppable attack (Open-4, Double-4, or 4-3 Fork) -> take immediately!
  const lethalAttack = ranked.find((m) => m.attack.score >= 145_000);
  if (lethalAttack) {
    return { row: lethalAttack.row, col: lethalAttack.col, createdThreat: true };
  }

  // --- Tier 2: Fox (进阶 · 战术攻防 / 严防活三与双三) ---
  if (level === 'fox') {
    // Must defend opponent's Open-4 / Double-4 / 4-3 / Double-3
    const urgentDef = ranked.find((m) => m.defense.score >= 145_000);
    if (urgentDef) {
      return {
        row: urgentDef.row,
        col: urgentDef.col,
        createdThreat: urgentDef.attack.openThrees > 0 || urgentDef.attack.halfFours > 0,
      };
    }
    const forkDef = ranked.find((m) => m.defense.openThrees >= 2);
    if (forkDef && ranked[0].attack.score < 68_000) {
      return {
        row: forkDef.row,
        col: forkDef.col,
        createdThreat: forkDef.attack.openThrees > 0 || forkDef.attack.halfFours > 0,
      };
    }
    // 1-ply blunder screen over top 5 tactical moves to avoid walking into an immediate lethal reply
    const topPool = ranked.slice(0, Math.min(5, ranked.length));
    let safePick = topPool[0];
    let bestSafeScore = -Infinity;
    for (let i = 0; i < topPool.length; i++) {
      const cand = topPool[i];
      board[cand.cell] = myStone;
      const replyCands = getCandidateCells(board, 2);
      const topReplies = rankCandidates(board, replyCands, oppStone, myStone, 1.12, 1.0);
      const oppBest = topReplies[0]?.attack.score ?? 0;
      board[cand.cell] = 0;
      const adjusted =
        cand.priority - (oppBest >= 1_000_000 ? 800_000 : oppBest >= 145_000 ? 120_000 : oppBest * 0.25);
      if (adjusted > bestSafeScore) {
        bestSafeScore = adjusted;
        safePick = cand;
      }
    }
    return {
      row: safePick.row,
      col: safePick.col,
      createdThreat:
        safePick.attack.openFours > 0 ||
        safePick.attack.halfFours > 0 ||
        safePick.attack.openThrees >= 1,
    };
  }

  // --- Tier 3: Cat (棋圣 · 2层 Alpha-Beta 深度博弈 < 38ms) ---
  const tStart = performance.now();
  const TIME_BUDGET_MS = 38;

  // Root branching: top 16 candidates by tactical priority (strong defense weighting included)
  const rootMoves = ranked.slice(0, 16);
  let bestMove = rootMoves[0];
  let bestVal = -Infinity;
  let alpha = -Infinity;
  const beta = Infinity;

  for (let i = 0; i < rootMoves.length; i++) {
    const move = rootMoves[i];
    board[move.cell] = myStone;

    // Generate player counter-responses around current stones
    const replyCands = getCandidateCells(board, 2);
    const rankedReplies = rankCandidates(board, replyCands, oppStone, myStone, 1.18, 1.0);

    let worstReplyVal = Infinity;

    // Instant check: if player has an immediate 5-in-a-row win after our move -> fatal!
    if (rankedReplies.some((r) => r.attack.fives > 0)) {
      worstReplyVal = -9_000_000;
    } else {
      // If AI's move created a 4-in-a-row threat, player is forced to block the winning cell(s)
      const forcedBlocks = rankedReplies.filter((r) => r.defense.fives > 0);
      const repliesToSearch = forcedBlocks.length > 0 ? forcedBlocks : rankedReplies.slice(0, 12);
      let localBeta = beta;
      for (let j = 0; j < repliesToSearch.length; j++) {
        const reply = repliesToSearch[j];
        board[reply.cell] = oppStone;

        let leafVal: number;
        if (reply.attack.fives > 0) {
          leafVal = -9_000_000;
        } else if (reply.attack.score >= 145_000 && forcedBlocks.length === 0) {
          // Player created an unstoppable Open-4 / 4-3
          leafVal = -2_400_000 + evaluateWholeBoard(board, myStone, oppStone) * 0.1;
        } else if (reply.attack.openThrees >= 2 && forcedBlocks.length === 0) {
          // Player created a Double-3 fork
          leafVal = -620_000 + evaluateWholeBoard(board, myStone, oppStone) * 0.25;
        } else {
          leafVal =
            evaluateWholeBoard(board, myStone, oppStone) +
            move.attack.score * 0.22 -
            reply.attack.score * 0.24;
        }

        board[reply.cell] = 0;

        if (leafVal < worstReplyVal) {
          worstReplyVal = leafVal;
        }
        if (worstReplyVal < localBeta) {
          localBeta = worstReplyVal;
        }
        if (localBeta <= alpha) {
          break; // Alpha-Beta cutoff!
        }
      }
    }

    board[move.cell] = 0;

    // Tiny tie-break preference for stronger tactical priority
    const finalVal = worstReplyVal + move.priority * 0.002;
    if (finalVal > bestVal) {
      bestVal = finalVal;
      bestMove = move;
    }
    if (bestVal > alpha) {
      alpha = bestVal;
    }

    if (performance.now() - tStart > TIME_BUDGET_MS) {
      break;
    }
  }

  return {
    row: bestMove.row,
    col: bestMove.col,
    createdThreat:
      bestMove.attack.openFours > 0 ||
      bestMove.attack.halfFours > 0 ||
      bestMove.attack.openThrees >= 1,
  };
}

// ============================================================================
// Component: FurryGomokuModal
// ============================================================================

export function FurryGomokuModal({ open, character, onClose }: FurryGomokuModalProps) {
  const [opponentId, setOpponentId] = useState<OpponentId>('puppy');
  const [playerSide, setPlayerSide] = useState<PlayerSide>('black');
  const [moves, setMoves] = useState<MoveRecord[]>([]);
  const [status, setStatus] = useState<GameStatus>('playing');
  const [winningLine, setWinningLine] = useState<Coord[] | null>(null);
  const [winAnimStart, setWinAnimStart] = useState<number>(0);
  const [aiThinking, setAiThinking] = useState<boolean>(false);
  const [hintCell, setHintCell] = useState<Coord | null>(null);
  const [speech, setSpeech] = useState<string>(() => pickRandom(OPPONENT_MAP.puppy.speech.opening));
  const [lastRewardEarned, setLastRewardEarned] = useState<number>(0);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [honeyCoins, setHoneyCoins] = useState<number>(() => getTownHoneyCoins());
  const [stats, setStats] = useState<GomokuStats>(() => loadGomokuStats());
  const [lastAiMs, setLastAiMs] = useState<number | null>(null);

  const modalRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const backdropDownRef = useRef<boolean>(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const turnTokenRef = useRef<number>(0);
  const turnLockRef = useRef<boolean>(false);
  const opponentIdRef = useRef<OpponentId>(opponentId);
  opponentIdRef.current = opponentId;
  const aiTimerRef = useRef<number | null>(null);
  const pendingAiMoveRef = useRef<{
    token: number;
    moves: MoveRecord[];
    oppId: OpponentId;
    aiStone: ActiveStone;
  } | null>(null);
  const rewardGrantedRef = useRef<boolean>(false);
  const hoverCellRef = useRef<Coord | null>(null);
  const hintCellRef = useRef<Coord | null>(null);
  hintCellRef.current = hintCell;

  const emitStoneBurst = useCallback(
    (
      row: number,
      col: number,
      color: string,
      opts: { count?: number; speed?: number; kind?: 'petal' | 'starGlint' | 'goldCoin'; withPaw?: boolean }
    ) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const size = rect.width;
        const pad = size * 0.068;
        const step = (size - pad * 2) / (BOARD_SIZE - 1);
        const cx = rect.left + pad + col * step;
        const cy = rect.top + pad + row * step;
        koiRef.current?.burstAtClientPoint(cx, cy, color, opts);
      } else {
        const nx = 0.08 + (col / (BOARD_SIZE - 1)) * 0.48;
        const ny = 0.16 + (row / (BOARD_SIZE - 1)) * 0.72;
        koiRef.current?.burst(nx, ny, color, opts);
      }
    },
    []
  );

  const opponent = OPPONENT_MAP[opponentId];
  const playerStone: ActiveStone = playerSide === 'black' ? 1 : 2;
  const aiStone: ActiveStone = playerSide === 'black' ? 2 : 1;

  // Build Uint8Array board from moves list
  const board = useMemo(() => {
    const arr = new Uint8Array(CELL_COUNT);
    for (let i = 0; i < moves.length; i++) {
      arr[idx(moves[i].row, moves[i].col)] = moves[i].stone;
    }
    return arr;
  }, [moves]);

  // Whose turn is it? Black (1) always plays on even move count (0, 2, 4...)
  const currentTurnStone: ActiveStone = moves.length % 2 === 0 ? 1 : 2;
  const isPlayerTurn = status === 'playing' && !aiThinking && currentTurnStone === playerStone;
  const lastMove = moves.length > 0 ? moves[moves.length - 1] : null;

  const clearAiTimer = useCallback(() => {
    if (aiTimerRef.current !== null) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    pendingAiMoveRef.current = null;
  }, []);

  const recordOutcome = useCallback(
    (outcome: 'player_won' | 'ai_won' | 'draw', oppId: OpponentId) => {
      if (rewardGrantedRef.current) return;
      rewardGrantedRef.current = true;

      const oppCfg = OPPONENT_MAP[oppId];
      const prevStats = loadGomokuStats();
      const nextStats: GomokuStats = {
        ...prevStats,
        winsByOpponent: { ...prevStats.winsByOpponent },
      };
      if (outcome === 'player_won') {
        nextStats.totalWins += 1;
        nextStats.currentStreak += 1;
        nextStats.bestStreak = Math.max(nextStats.bestStreak, nextStats.currentStreak);
        nextStats.winsByOpponent[oppId] = (nextStats.winsByOpponent[oppId] ?? 0) + 1;
      } else if (outcome === 'ai_won') {
        nextStats.totalLosses += 1;
        nextStats.currentStreak = 0;
      } else {
        nextStats.totalDraws += 1;
      }
      const statsSaved = saveGomokuStats(nextStats);
      if (!statsSaved) {
        rewardGrantedRef.current = false;
        setStats(prevStats);
        setLastRewardEarned(0);
        setStorageError(
          outcome === 'player_won'
            ? '本地存档写入失败，胜场与蜜罐币奖励未入账，请清理存储空间后重试。'
            : '本地存档写入失败，对局记录未能保存，请清理存储空间后重试。'
        );
        setSpeech('唔，本地存档写入失败了，这次对局未能存进账本里，请清理存储空间后再试！');
        soundEngine.playSleepChime();
        return;
      }
      setStats(nextStats);

      if (outcome === 'player_won') {
        const credit = tryAddTownHoneyCoins(oppCfg.reward);
        setHoneyCoins(credit.coins);
        if (!credit.ok) {
          rewardGrantedRef.current = false;
          saveGomokuStats(prevStats);
          setStats(prevStats);
          setLastRewardEarned(0);
          setStorageError('本地存档写入失败，胜场与蜜罐币奖励未入账，请清理存储空间后重试。');
          setSpeech('唔，本地存档写入失败了，这次奖励没能存进蜜罐里，请清理存储空间后再试！');
          soundEngine.playSleepChime();
          return;
        }
        setStorageError(null);
        setLastRewardEarned(credit.appliedDelta);
        setSpeech(pickRandom(oppCfg.speech.playerWon));
        soundEngine.playSecretUnlock();
      } else if (outcome === 'ai_won') {
        setStorageError(null);
        setLastRewardEarned(0);
        setSpeech(pickRandom(oppCfg.speech.aiWon));
        soundEngine.playSleepChime();
      } else {
        setStorageError(null);
        setLastRewardEarned(0);
        setSpeech(pickRandom(oppCfg.speech.draw));
        soundEngine.playHeal();
      }
      if (typeof window !== 'undefined') {
        try {
          window.dispatchEvent(new Event('dongdong:achievement-check'));
        } catch {}
      }
    },
    []
  );

  const executeAiMove = useCallback(
    (token: number, currentMoves: MoveRecord[], targetOppId: OpponentId, targetAiStone: ActiveStone) => {
      if (turnTokenRef.current !== token) return;
      if (document.hidden || isElementOccludedByBlockingDialog(modalRef.current)) {
        pendingAiMoveRef.current = {
          token,
          moves: currentMoves,
          oppId: targetOppId,
          aiStone: targetAiStone,
        };
        return;
      }

      const tempBoard = new Uint8Array(CELL_COUNT);
      for (let i = 0; i < currentMoves.length; i++) {
        tempBoard[idx(currentMoves[i].row, currentMoves[i].col)] = currentMoves[i].stone;
      }

      const t0 = performance.now();
      const decision = computeBestMove(tempBoard, targetAiStone, targetOppId);
      const elapsed = Math.max(1, Math.round(performance.now() - t0));
      setLastAiMs(elapsed);

      const nextMove: MoveRecord = {
        row: decision.row,
        col: decision.col,
        stone: targetAiStone,
        placedAt: performance.now(),
      };
      tempBoard[idx(decision.row, decision.col)] = targetAiStone;

      const updatedMoves = [...currentMoves, nextMove];
      setMoves(updatedMoves);
      setAiThinking(false);
      turnLockRef.current = false;
      setHintCell(null);
      soundEngine.playLampSwitch(false);
      emitStoneBurst(
        decision.row,
        decision.col,
        targetAiStone === 1 ? '#34d399' : '#f5d0fe',
        { kind: targetAiStone === 1 ? 'starGlint' : 'petal', count: 8, speed: 82 }
      );

      const winCoords = findWinningLine(tempBoard, decision.row, decision.col, targetAiStone);
      if (winCoords) {
        setWinningLine(winCoords);
        setWinAnimStart(performance.now());
        setStatus('ai_won');
        recordOutcome('ai_won', targetOppId);
        emitStoneBurst(decision.row, decision.col, '#c084fc', {
          kind: 'starGlint',
          count: 14,
          speed: 130,
        });
        return;
      }

      if (updatedMoves.length >= CELL_COUNT) {
        setStatus('draw');
        recordOutcome('draw', targetOppId);
        return;
      }

      if (decision.createdThreat && updatedMoves.length >= 6) {
        setSpeech(pickRandom(OPPONENT_MAP[targetOppId].speech.aiThreat));
      } else if (updatedMoves.length > 2 && updatedMoves.length % 6 === 0) {
        setSpeech(pickRandom(OPPONENT_MAP[targetOppId].speech.midgame));
      }
    },
    [emitStoneBurst, recordOutcome]
  );

  const scheduleAiMove = useCallback(
    (currentMoves: MoveRecord[], targetOppId: OpponentId, targetAiStone: ActiveStone) => {
      clearAiTimer();
      turnTokenRef.current += 1;
      const token = turnTokenRef.current;
      setAiThinking(true);

      if (document.hidden || isElementOccludedByBlockingDialog(modalRef.current)) {
        pendingAiMoveRef.current = {
          token,
          moves: currentMoves,
          oppId: targetOppId,
          aiStone: targetAiStone,
        };
        return;
      }

      aiTimerRef.current = window.setTimeout(() => {
        aiTimerRef.current = null;
        executeAiMove(token, currentMoves, targetOppId, targetAiStone);
      }, AI_THINK_DELAY_MS);
    },
    [clearAiTimer, executeAiMove]
  );

  // Resume deferred AI turn once tab becomes visible and no blocking dialog occludes this modal
  useEffect(() => {
    if (!open) return;
    const maybeResumeAi = () => {
      if (document.hidden || isElementOccludedByBlockingDialog(modalRef.current)) return;
      const pending = pendingAiMoveRef.current;
      if (!pending || aiTimerRef.current !== null) return;
      if (pending.token !== turnTokenRef.current) {
        pendingAiMoveRef.current = null;
        return;
      }
      pendingAiMoveRef.current = null;
      aiTimerRef.current = window.setTimeout(() => {
        aiTimerRef.current = null;
        executeAiMove(pending.token, pending.moves, pending.oppId, pending.aiStone);
      }, AI_THINK_DELAY_MS);
    };
    const unsubscribeDialogs = subscribeVisibleDialogs(maybeResumeAi);
    document.addEventListener('visibilitychange', maybeResumeAi);
    maybeResumeAi();
    return () => {
      unsubscribeDialogs();
      document.removeEventListener('visibilitychange', maybeResumeAi);
    };
  }, [executeAiMove, open]);

  const startNewGame = useCallback(
    (nextOppId: OpponentId, nextSide: PlayerSide, playSound = true) => {
      clearAiTimer();
      turnTokenRef.current += 1;
      turnLockRef.current = nextSide === 'white';
      rewardGrantedRef.current = false;

      setOpponentId(nextOppId);
      setPlayerSide(nextSide);
      setMoves([]);
      setStatus('playing');
      setWinningLine(null);
      setWinAnimStart(0);
      setHintCell(null);
      hoverCellRef.current = null;
      setLastRewardEarned(0);
      setStorageError(null);
      setLastAiMs(null);
      setAiThinking(false);
      setHoneyCoins(getTownHoneyCoins());
      setSpeech(pickRandom(OPPONENT_MAP[nextOppId].speech.opening));

      if (playSound) {
        soundEngine.playClick();
      }

      // If player chose White (second), AI plays Black immediately after smooth 240ms delay
      if (nextSide === 'white') {
        scheduleAiMove([], nextOppId, 1);
      }
    },
    [clearAiTimer, scheduleAiMove]
  );

  // Sync wallet & clean up timers when modal opens/closes
  useEffect(() => {
    if (open) {
      setHoneyCoins(getTownHoneyCoins());
      setStats(loadGomokuStats());
      if (status === 'playing' && currentTurnStone === aiStone && !aiThinking) {
        turnLockRef.current = true;
        scheduleAiMove(moves, opponentId, aiStone);
      }
      return () => {
        clearAiTimer();
      };
    } else {
      clearAiTimer();
      turnTokenRef.current += 1;
      turnLockRef.current = false;
      setAiThinking(false);
    }
    return () => {
      clearAiTimer();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Unconditionally reset board & reload stats/wallet on save-slot change (even when closed)
  useEffect(() => {
    const handleSaveSlotChanged = () => {
      clearAiTimer();
      turnTokenRef.current += 1;
      turnLockRef.current = false;
      rewardGrantedRef.current = false;
      setPlayerSide('black');
      setMoves([]);
      setStatus('playing');
      setWinningLine(null);
      setWinAnimStart(0);
      setHintCell(null);
      hoverCellRef.current = null;
      setLastRewardEarned(0);
      setStorageError(null);
      setLastAiMs(null);
      setAiThinking(false);
      setStats(loadGomokuStats());
      setHoneyCoins(getTownHoneyCoins());
      setSpeech(pickRandom(OPPONENT_MAP[opponentIdRef.current].speech.opening));
    };
    const handleStorage = (ev: StorageEvent) => {
      if (ev.storageArea !== window.localStorage) return;
      if (ev.key === null || ev.key === STATS_STORAGE_KEY) {
        setStats(loadGomokuStats());
      }
      if (ev.key === null || ev.key === 'dongdong_lying_flat_v1') {
        setHoneyCoins(getTownHoneyCoins());
      }
    };
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
      window.removeEventListener('storage', handleStorage);
    };
  }, [clearAiTimer]);

  useEffect(() => {
    backdropDownRef.current = false;
  }, [open]);

  // Fullscreen-first ESC: restore windowed mode before closing modal
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'Escape') {
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        const modalEl = modalRef.current;
        if (modalEl?.getAttribute('data-px-fullscreen') === 'true') {
          e.preventDefault();
          e.stopPropagation();
          modalEl.removeAttribute('data-px-fullscreen');
          const fsBtn = modalEl.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          fsBtn?.setAttribute('aria-pressed', 'false');
          soundEngine.playClick();
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        soundEngine.playClick();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const handlePlayerMove = useCallback(
    (row: number, col: number) => {
      if (turnLockRef.current || !isPlayerTurn) return;
      if (!inBounds(row, col) || board[idx(row, col)] !== 0) return;
      turnLockRef.current = true;

      // Evaluate player threat before placing so opponent reacts naturally!
      const threatProfile = evaluatePoint(board, row, col, playerStone);

      const tempBoard = new Uint8Array(board);
      tempBoard[idx(row, col)] = playerStone;

      const nextMove: MoveRecord = {
        row,
        col,
        stone: playerStone,
        placedAt: performance.now(),
      };
      const updatedMoves = [...moves, nextMove];
      setMoves(updatedMoves);
      setHintCell(null);
      soundEngine.playClick();
      emitStoneBurst(
        row,
        col,
        playerStone === 1 ? '#34d399' : '#fef08a',
        { kind: playerStone === 1 ? 'starGlint' : 'petal', count: 8, speed: 84 }
      );

      const winCoords = findWinningLine(tempBoard, row, col, playerStone);
      if (winCoords) {
        setWinningLine(winCoords);
        setWinAnimStart(performance.now());
        setStatus('player_won');
        recordOutcome('player_won', opponentId);
        const midCoord = winCoords[Math.floor(winCoords.length / 2)] ?? { row, col };
        emitStoneBurst(midCoord.row, midCoord.col, '#facc15', {
          kind: 'goldCoin',
          count: 18,
          speed: 155,
          withPaw: true,
        });
        koiRef.current?.victoryShower(0.32, 0.72, 26);
        koiRef.current?.victoryShower(0.62, 0.72, 26);
        return;
      }

      if (updatedMoves.length >= CELL_COUNT) {
        setStatus('draw');
        recordOutcome('draw', opponentId);
        return;
      }

      // Cute Chinese speech reaction to player's live-3 / 4-in-a-row threat!
      if (threatProfile.openFours > 0 || threatProfile.halfFours > 0) {
        setSpeech(pickRandom(opponent.speech.playerThreat4));
      } else if (threatProfile.openThrees > 0) {
        setSpeech(pickRandom(opponent.speech.playerThreat3));
      }

      scheduleAiMove(updatedMoves, opponentId, aiStone);
    },
    [aiStone, board, emitStoneBurst, isPlayerTurn, moves, opponent, opponentId, playerStone, recordOutcome, scheduleAiMove]
  );

  // Can undo only while match is active, not AI thinking, and player has at least 1 stone on board
  const canUndo = useMemo(() => {
    if (status !== 'playing' || aiThinking) return false;
    return moves.some((m) => m.stone === playerStone);
  }, [aiThinking, moves, playerStone, status]);

  const handleUndo = useCallback(() => {
    if (!canUndo) return;
    clearAiTimer();
    turnTokenRef.current += 1;
    turnLockRef.current = false;

    // Pop back until we remove the player's latest move (usually 2 moves: AI reply + player move)
    const nextMoves = [...moves];
    while (nextMoves.length > 0 && nextMoves[nextMoves.length - 1].stone !== playerStone) {
      nextMoves.pop();
    }
    if (nextMoves.length > 0) {
      nextMoves.pop();
    }

    setMoves(nextMoves);
    setHintCell(null);
    setSpeech(pickRandom(opponent.speech.undo));
    soundEngine.playJump();
  }, [canUndo, clearAiTimer, moves, opponent, playerStone]);

  const handleHint = useCallback(() => {
    if (!isPlayerTurn) return;
    const tempBoard = new Uint8Array(board);
    const suggestion = computeBestMove(tempBoard, playerStone, 'cat');
    setHintCell({ row: suggestion.row, col: suggestion.col });
    setSpeech(`${pickRandom(opponent.speech.hint)}（推荐落子：${formatCoord(suggestion.row, suggestion.col)}）`);
    soundEngine.playHeal();
  }, [board, isPlayerTurn, opponent, playerStone]);

  // ============================================================================
  // Cozy Wooden-Starlight Goban Canvas Renderer (Layered Gradients Only)
  // ============================================================================

  const getCellFromPointer = useCallback((clientX: number, clientY: number): Coord | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const size = rect.width;
    const pad = size * 0.068;
    const gridSpan = size - pad * 2;
    const step = gridSpan / (BOARD_SIZE - 1);

    const col = Math.round((x - pad) / step);
    const row = Math.round((y - pad) / step);
    if (!inBounds(row, col)) return null;

    // Check reasonable snap distance to intersection
    const ix = pad + col * step;
    const iy = pad + row * step;
    if (Math.hypot(x - ix, y - iy) > step * 0.48) return null;
    return { row, col };
  }, []);

  const renderStateRef = useRef({
    board,
    isPlayerTurn,
    lastMove,
    moves,
    playerStone,
    status,
    winAnimStart,
    winningLine,
  });
  renderStateRef.current = {
    board,
    isPlayerTurn,
    lastMove,
    moves,
    playerStone,
    status,
    winAnimStart,
    winningLine,
  };

  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    let disposed = false;
    let occluded = isElementOccludedByBlockingDialog(modalRef.current);
    let cssSize = 140;

    const measureCssSize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      cssSize = Math.max(140, Math.floor(rect.width));
    };
    measureCssSize();

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver((entries) => {
            const entry = entries[0];
            if (entry) {
              cssSize = Math.max(140, Math.floor(entry.contentRect.width));
            } else {
              measureCssSize();
            }
          })
        : null;
    if (resizeObserver && canvasRef.current) {
      resizeObserver.observe(canvasRef.current);
    }
    window.addEventListener('resize', measureCssSize);

    const render = (now: number) => {
      rafId = 0;
      if (disposed || document.hidden || occluded) return;
      const {
        board,
        isPlayerTurn,
        lastMove,
        moves,
        playerStone,
        status,
        winAnimStart,
        winningLine,
      } = renderStateRef.current;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetPx = Math.max(1, Math.round(cssSize * dpr));

      if (canvas.width !== targetPx || canvas.height !== targetPx) {
        canvas.width = targetPx;
        canvas.height = targetPx;
      }

      ctx.save();
      try {
      ctx.setTransform(targetPx / cssSize, 0, 0, targetPx / cssSize, 0, 0);

      const S = cssSize;
      const frame = Math.max(14, S * 0.032);
      const pad = S * 0.068;
      const gridSpan = S - pad * 2;
      const step = gridSpan / (BOARD_SIZE - 1);
      const stoneR = step * 0.435;

      // 1. Outer carved walnut hardwood frame
      const frameGrad = getCachedGomokuGrad(ctx, `frame:${Math.round(S)}`, () => {
        const g = ctx.createLinearGradient(0, 0, S, S);
        g.addColorStop(0, '#5a3217');
        g.addColorStop(0.5, '#3e200d');
        g.addColorStop(1, '#2b1407');
        return g;
      });
      ctx.fillStyle = frameGrad;
      ctx.fillRect(0, 0, S, S);

      // Subtle golden starlight bezel trim
      fillRectBorder(ctx, 2, 2, S - 4, S - 4, 2, 'rgba(245, 194, 107, 0.52)');

      // Corner brass starlight diamond inlays
      const inlayCorners = [
        [frame * 0.52, frame * 0.52],
        [S - frame * 0.52, frame * 0.52],
        [frame * 0.52, S - frame * 0.52],
        [S - frame * 0.52, S - frame * 0.52],
      ];
      ctx.fillStyle = '#f6c86e';
      for (const [cx, cy] of inlayCorners) {
        ctx.beginPath();
        ctx.moveTo(cx, cy - 3.2);
        ctx.lineTo(cx + 3.2, cy);
        ctx.lineTo(cx, cy + 3.2);
        ctx.lineTo(cx - 3.2, cy);
        ctx.closePath();
        ctx.fill();
      }

      // 2. Inner warm handcrafted Kaya wood surface
      const innerX = frame;
      const innerY = frame;
      const innerW = S - frame * 2;
      const woodGrad = getCachedGomokuGrad(
        ctx,
        `wood:${Math.round(innerX)}:${Math.round(innerW)}`,
        () => {
          const g = ctx.createLinearGradient(innerX, innerY, innerX + innerW, innerY + innerW);
          g.addColorStop(0, '#ecc581');
          g.addColorStop(0.45, '#e2b164');
          g.addColorStop(1, '#d39c4c');
          return g;
        }
      );
      ctx.fillStyle = woodGrad;
      ctx.fillRect(innerX, innerY, innerW, innerW);

      // Handcrafted deterministic wood-grain striations
      ctx.save();
      try {
        ctx.beginPath();
        ctx.rect(innerX, innerY, innerW, innerW);
        ctx.clip();
        for (let g = 0; g < 34; g++) {
          const gy = innerY + (g / 34) * innerW;
          ctx.beginPath();
          ctx.moveTo(innerX, gy);
          for (let gx = 0; gx <= innerW; gx += 28) {
            const wave = Math.sin(gx * 0.015 + g * 0.9) * 2.2 + Math.cos(gx * 0.008 - g * 0.4) * 1.4;
            ctx.lineTo(innerX + gx, gy + wave);
          }
          ctx.strokeStyle = g % 3 === 0 ? 'rgba(120, 68, 20, 0.09)' : 'rgba(255, 241, 204, 0.08)';
          ctx.lineWidth = g % 4 === 0 ? 1.4 : 0.8;
          ctx.stroke();
        }

        // Soft warm starlight vignette glow near center
        const centerGlow = getCachedGomokuGrad(
          ctx,
          `center:${Math.round(S)}:${Math.round(innerW)}`,
          () => {
            const g = ctx.createRadialGradient(
              S * 0.5,
              S * 0.48,
              step * 0.5,
              S * 0.5,
              S * 0.5,
              innerW * 0.62
            );
            g.addColorStop(0, 'rgba(255, 248, 220, 0.16)');
            g.addColorStop(1, 'rgba(92, 46, 12, 0.14)');
            return g;
          }
        );
        ctx.fillStyle = centerGlow;
        ctx.fillRect(innerX, innerY, innerW, innerW);
      } finally {
        ctx.restore();
      }

      // Inner wood groove border
      fillRectBorder(ctx, innerX, innerY, innerW, innerW, 2, 'rgba(66, 33, 8, 0.65)');

      // 3. Coordinate Labels on the hardwood frame
      ctx.fillStyle = 'rgba(253, 230, 178, 0.78)';
      ctx.font = `600 ${Math.max(10, Math.round(step * 0.3))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < BOARD_SIZE; i++) {
        const pos = pad + i * step;
        ctx.fillText(COL_LABELS[i], pos, S - frame * 0.48);
        ctx.fillText(String(BOARD_SIZE - i), frame * 0.5, pos);
      }

      // 4. 15x15 Grid Lines
      ctx.strokeStyle = 'rgba(72, 39, 14, 0.82)';
      for (let i = 0; i < BOARD_SIZE; i++) {
        const pos = Math.round(pad + i * step) + 0.5;
        ctx.lineWidth = i === 0 || i === BOARD_SIZE - 1 ? 1.6 : 1;
        // Horizontal
        ctx.beginPath();
        ctx.moveTo(pad, pos);
        ctx.lineTo(S - pad, pos);
        ctx.stroke();
        // Vertical
        ctx.beginPath();
        ctx.moveTo(pos, pad);
        ctx.lineTo(pos, S - pad);
        ctx.stroke();
      }

      // 5. Star Points (天元 & 四星)
      for (const [sr, sc] of STAR_POINTS) {
        const sx = pad + sc * step;
        const sy = pad + sr * step;
        const isTengen = sr === 7 && sc === 7;
        ctx.fillStyle = '#43220a';
        ctx.beginPath();
        ctx.arc(sx, sy, isTengen ? 4.2 : 3.3, 0, Math.PI * 2);
        ctx.fill();
        if (isTengen) {
          ctx.fillStyle = 'rgba(253, 224, 71, 0.75)';
          ctx.beginPath();
          ctx.arc(sx, sy, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Helper to render a crisp 3D-shaded stone using pure radial gradients
      const drawStone = (
        cx: number,
        cy: number,
        radius: number,
        stone: ActiveStone,
        alpha = 1
      ) => {
        ctx.save();
        try {
          ctx.globalAlpha = alpha;

          // Soft offset contact shadow via cached unit-radius radial gradient
          const shX = cx + radius * 0.14;
          const shY = cy + radius * 0.18;
          const shR = radius * 1.12;
          const shGrad = getCachedGomokuGrad(ctx, 'stone:shadow', () => {
            const g = ctx.createRadialGradient(0, 0, 0.2 / 1.12, 0, 0, 1);
            g.addColorStop(0, 'rgba(34, 16, 4, 0.42)');
            g.addColorStop(0.75, 'rgba(34, 16, 4, 0.22)');
            g.addColorStop(1, 'rgba(34, 16, 4, 0)');
            return g;
          });
          ctx.save();
          try {
            ctx.translate(shX, shY);
            ctx.scale(shR, shR);
            ctx.fillStyle = shGrad;
            ctx.beginPath();
            ctx.arc(0, 0, 1, 0, Math.PI * 2);
            ctx.fill();
          } finally {
            ctx.restore();
          }

          if (stone === 1) {
            // Starlight Obsidian Black Stone
            const grad = getCachedGomokuGrad(ctx, 'stone:black', () => {
              const g = ctx.createRadialGradient(-0.32, -0.32, 0.08, 0, 0, 1);
              g.addColorStop(0, '#64748b');
              g.addColorStop(0.28, '#263145');
              g.addColorStop(0.76, '#0d1320');
              g.addColorStop(1, '#1e1b4b');
              return g;
            });
            ctx.save();
            try {
              ctx.translate(cx, cy);
              ctx.scale(radius, radius);
              ctx.fillStyle = grad;
              ctx.beginPath();
              ctx.arc(0, 0, 1, 0, Math.PI * 2);
              ctx.fill();
            } finally {
              ctx.restore();
            }

            ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);
            ctx.stroke();

            // Crisp starlight specular glint
            ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
            ctx.beginPath();
            ctx.ellipse(
              cx - radius * 0.3,
              cy - radius * 0.32,
              radius * 0.22,
              radius * 0.13,
              -Math.PI / 4,
              0,
              Math.PI * 2
            );
            ctx.fill();
          } else {
            // Pearl Moonstone White Stone
            const grad = getCachedGomokuGrad(ctx, 'stone:white', () => {
              const g = ctx.createRadialGradient(-0.3, -0.32, 0.06, 0, 0, 1);
              g.addColorStop(0, '#ffffff');
              g.addColorStop(0.5, '#f8fafc');
              g.addColorStop(0.84, '#e2e8f0');
              g.addColorStop(1, '#cbd5e1');
              return g;
            });
            ctx.save();
            try {
              ctx.translate(cx, cy);
              ctx.scale(radius, radius);
              ctx.fillStyle = grad;
              ctx.beginPath();
              ctx.arc(0, 0, 1, 0, Math.PI * 2);
              ctx.fill();
            } finally {
              ctx.restore();
            }

            ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);
            ctx.stroke();

            // Warm pearl highlight
            ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
            ctx.beginPath();
            ctx.ellipse(
              cx - radius * 0.28,
              cy - radius * 0.3,
              radius * 0.24,
              radius * 0.14,
              -Math.PI / 4,
              0,
              Math.PI * 2
            );
            ctx.fill();
          }
        } finally {
          ctx.restore();
        }
      };

      // 6. AI Hint Reticle (if active)
      const activeHint = hintCellRef.current;
      if (activeHint && status === 'playing' && board[idx(activeHint.row, activeHint.col)] === 0) {
        const hx = pad + activeHint.col * step;
        const hy = pad + activeHint.row * step;
        const pulse = 0.5 + 0.5 * Math.sin(now * 0.0065);

        // Translucent golden-emerald aura circle (cached unit-radius gradient)
        const hR = stoneR * (1.2 + pulse * 0.25);
        const hGrad = getCachedGomokuGrad(ctx, 'hint:aura', () => {
          const g = ctx.createRadialGradient(0, 0, 0.08, 0, 0, 1);
          g.addColorStop(0, 'rgba(52, 211, 153, 0.55)');
          g.addColorStop(0.6, 'rgba(251, 191, 36, 0.35)');
          g.addColorStop(1, 'rgba(251, 191, 36, 0)');
          return g;
        });
        ctx.save();
        try {
          ctx.translate(hx, hy);
          ctx.scale(hR, hR);
          ctx.fillStyle = hGrad;
          ctx.beginPath();
          ctx.arc(0, 0, 1, 0, Math.PI * 2);
          ctx.fill();
        } finally {
          ctx.restore();
        }

        // Crisp pulsing ring
        ctx.strokeStyle = `rgba(16, 185, 129, ${0.72 + pulse * 0.28})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(hx, hy, stoneR * (0.72 + pulse * 0.14), 0, Math.PI * 2);
        ctx.stroke();

        // 4-point star center
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        const sr = 5.5 + pulse * 1.5;
        ctx.moveTo(hx, hy - sr);
        ctx.lineTo(hx + sr * 0.32, hy - sr * 0.32);
        ctx.lineTo(hx + sr, hy);
        ctx.lineTo(hx + sr * 0.32, hy + sr * 0.32);
        ctx.lineTo(hx, hy + sr);
        ctx.lineTo(hx - sr * 0.32, hy + sr * 0.32);
        ctx.lineTo(hx - sr, hy);
        ctx.lineTo(hx - sr * 0.32, hy - sr * 0.32);
        ctx.closePath();
        ctx.fill();
      }

      // 7. Hover Ghost Stone Preview
      const activeHover = hoverCellRef.current;
      if (activeHover && isPlayerTurn && board[idx(activeHover.row, activeHover.col)] === 0) {
        const gx = pad + activeHover.col * step;
        const gy = pad + activeHover.row * step;

        // Crisp aiming corner brackets
        const b = stoneR * 1.02;
        const bl = stoneR * 0.38;
        ctx.strokeStyle = playerStone === 1 ? 'rgba(15, 23, 42, 0.72)' : 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 1.6;
        const drawBracket = (sx: number, sy: number) => {
          ctx.beginPath();
          ctx.moveTo(gx + sx * b, gy + sy * (b - bl));
          ctx.lineTo(gx + sx * b, gy + sy * b);
          ctx.lineTo(gx + sx * (b - bl), gy + sy * b);
          ctx.stroke();
        };
        drawBracket(-1, -1);
        drawBracket(1, -1);
        drawBracket(-1, 1);
        drawBracket(1, 1);

        drawStone(gx, gy, stoneR * 0.96, playerStone, 0.46);
      }

      // 8. Placed Stones
      for (let i = 0; i < moves.length; i++) {
        const m = moves[i];
        const sx = pad + m.col * step;
        const sy = pad + m.row * step;
        const age = Math.max(0, now - m.placedAt);
        const popScale = age < 130 ? 0.8 + 0.2 * (1 - Math.pow(1 - age / 130, 3)) : 1;
        drawStone(sx, sy, stoneR * popScale, m.stone, 1);
      }

      // 9. Unmistakable Last-Move Highlight Ring (outer luminous perimeter + cardinal ticks + center bullseye)
      if (lastMove && !winningLine) {
        const lx = pad + lastMove.col * step;
        const ly = pad + lastMove.row * step;
        const pulse = 0.5 + 0.5 * Math.sin(now * 0.0075);
        const outerR = stoneR * (1.08 + pulse * 0.1);

        // Soft contrast back-ring so the highlight pops sharply on warm wood
        ctx.strokeStyle = 'rgba(20, 12, 6, 0.72)';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.arc(lx, ly, outerR, 0, Math.PI * 2);
        ctx.stroke();

        // Bright pulsing outer highlight ring around the newest stone
        ctx.strokeStyle =
          lastMove.stone === 1
            ? `rgba(56, 189, 248, ${0.84 + pulse * 0.16})`
            : `rgba(244, 63, 94, ${0.86 + pulse * 0.14})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(lx, ly, outerR, 0, Math.PI * 2);
        ctx.stroke();

        // 4 crisp cardinal reticle pips outside the stone
        const tickInner = outerR + 1.5;
        const tickOuter = outerR + Math.max(3.5, step * 0.14);
        ctx.strokeStyle = lastMove.stone === 1 ? '#fde047' : '#fb7185';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(lx, ly - tickInner);
        ctx.lineTo(lx, ly - tickOuter);
        ctx.moveTo(lx, ly + tickInner);
        ctx.lineTo(lx, ly + tickOuter);
        ctx.moveTo(lx - tickInner, ly);
        ctx.lineTo(lx - tickOuter, ly);
        ctx.moveTo(lx + tickInner, ly);
        ctx.lineTo(lx + tickOuter, ly);
        ctx.stroke();

        // Crisp inner ring & bullseye center dot on the stone face
        ctx.strokeStyle = lastMove.stone === 1 ? 'rgba(253, 224, 71, 0.85)' : 'rgba(225, 29, 72, 0.85)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(lx, ly, stoneR * 0.44, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = lastMove.stone === 1 ? '#fde047' : '#e11d48';
        ctx.beginPath();
        ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // 10. Animated Golden Victory Line & Starlight Halos on Winning 5+ Stones
      if (winningLine && winningLine.length >= 5) {
        const elapsed = Math.max(0, now - winAnimStart);
        const progress = Math.min(1, elapsed / 420);
        const eased = 1 - Math.pow(1 - progress, 3);
        const pulse = 0.5 + 0.5 * Math.sin(now * 0.008);

        const first = winningLine[0];
        const last = winningLine[winningLine.length - 1];
        const x1 = pad + first.col * step;
        const y1 = pad + first.row * step;
        const x2 = pad + last.col * step;
        const y2 = pad + last.row * step;
        const curX = x1 + (x2 - x1) * eased;
        const curY = y1 + (y2 - y1) * eased;

        // Luminous layered golden line
        ctx.lineCap = 'round';
        ctx.strokeStyle = `rgba(251, 191, 36, ${0.32 + pulse * 0.18})`;
        ctx.lineWidth = stoneR * 0.85;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(curX, curY);
        ctx.stroke();

        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(curX, curY);
        ctx.stroke();

        ctx.strokeStyle = '#fef9c3';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(curX, curY);
        ctx.stroke();

        // Highlight rings on each winning stone
        for (let i = 0; i < winningLine.length; i++) {
          const threshold = i / Math.max(1, winningLine.length - 1);
          if (eased + 0.08 < threshold) continue;
          const wx = pad + winningLine[i].col * step;
          const wy = pad + winningLine[i].row * step;

          ctx.strokeStyle = `rgba(253, 224, 71, ${0.75 + pulse * 0.25})`;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(wx, wy, stoneR * (1.06 + pulse * 0.08), 0, Math.PI * 2);
          ctx.stroke();

          // Tiny sparkling diamond crest
          const sparkY = wy - stoneR * 0.98 - pulse * 2;
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.moveTo(wx, sparkY - 4);
          ctx.lineTo(wx + 3, sparkY);
          ctx.lineTo(wx, sparkY + 4);
          ctx.lineTo(wx - 3, sparkY);
          ctx.closePath();
          ctx.fill();
        }
      }

      } finally {
        ctx.restore();
      }
      if (!disposed && !document.hidden && !occluded) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    const scheduleFrame = () => {
      if (disposed || document.hidden || occluded || rafId !== 0) return;
      rafId = window.requestAnimationFrame(render);
    };

    const handleVisibilityChange = () => {
      if (document.hidden || occluded) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        scheduleFrame();
      }
    };

    const unsubscribeDialogs = subscribeVisibleDialogs(() => {
      if (disposed) return;
      const nextOccluded = isElementOccludedByBlockingDialog(modalRef.current);
      if (nextOccluded === occluded) return;
      occluded = nextOccluded;
      if (occluded) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        scheduleFrame();
      }
    });

    document.addEventListener('visibilitychange', handleVisibilityChange);
    scheduleFrame();
    return () => {
      disposed = true;
      unsubscribeDialogs();
      window.removeEventListener('resize', measureCssSize);
      resizeObserver?.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
  }, [open]);

  if (!open) return null;

  const nextOpponentId: OpponentId | null =
    opponentId === 'puppy' ? 'fox' : opponentId === 'fox' ? 'cat' : null;

  return (
    <div
      data-px-theme="manor-purified"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#0b0a16]/88 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      role="dialog"
      aria-modal="true"
      aria-label="福瑞星辰五子棋"
      onMouseDown={(e) => {
        backdropDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const shouldClose =
          backdropDownRef.current &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
        backdropDownRef.current = false;
        if (shouldClose) {
          soundEngine.playClick();
          onClose();
        }
      }}
    >
      <div
        ref={modalRef}
        className="px-modal relative w-full max-w-[1060px] h-[min(96dvh,760px)] sm:h-[min(95dvh,720px)] max-h-[96dvh] text-amber-50 [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full"
      >
        <KoiParticleOverlay ref={koiRef} />
        {/* Strictly Single-Line Top Header */}
        <div className="px-modal-head flex-nowrap items-center justify-between gap-2 px-3 py-1.5 sm:px-4 [@media(max-height:480px)]:py-1 [[data-px-fullscreen=true]_&]:px-5 [[data-px-fullscreen=true]_&]:py-2">
          <div className="flex min-w-0 items-center gap-2">
            <PixelArcadeCartridgeIcon id="gomoku" size={24} className="!h-7 !w-7 shrink-0" />
            <h2 className="truncate whitespace-nowrap text-sm sm:text-base font-extrabold tracking-wide text-[var(--px-head-fg)]">
              福瑞星辰五子棋
            </h2>
            <span className="px-badge hidden md:inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px]">
              <Sparkles className="w-3 h-3 shrink-0" /> 15×15 · {opponent.tierLabel}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
            <div className="px-plate hidden shrink-0 items-center gap-1 text-xs text-sky-200 tabular-nums sm:inline-flex">
              <span>第 {moves.length} 手</span>
            </div>
            <div className="px-plate inline-flex shrink-0 items-center gap-1 text-xs sm:text-sm text-amber-200 tabular-nums">
              <PixelUiIcon name="honey" size={13} />
              <span>{honeyCoins}</span>
            </div>
            <div className="px-plate hidden lg:inline-flex shrink-0 items-center gap-1 text-xs text-violet-200 tabular-nums">
              <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>连胜 {stats.currentStreak}</span>
              <span className="text-violet-300/60">|</span>
              <span>最高 {stats.bestStreak}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="px-close"
              title="关闭 (ESC)"
              aria-label="关闭五子棋"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Content Grid */}
        <div className="flex-1 min-h-0 flex flex-col sm:flex-row items-stretch justify-start sm:justify-center gap-2 sm:gap-2.5 p-2 sm:p-2.5 overflow-y-auto sm:overflow-hidden [@media(max-height:480px)]:p-1 [@media(max-height:480px)]:gap-1 [@media(max-height:480px)_and_(min-width:640px)]:p-1.5 [@media(max-height:480px)_and_(min-width:640px)]:gap-2 [[data-px-fullscreen=true]_&]:gap-4 [[data-px-fullscreen=true]_&]:p-4">
          {/* Left: Dedicated Status Bar + Handcrafted 15x15 Wooden-Starlight Goban */}
          <div className="min-w-0 shrink-0 sm:flex-1 sm:min-h-0 sm:shrink flex flex-col gap-1.5 [@media(max-height:480px)]:gap-1">
            {/* Compact Status Bar Placed Strictly Outside Board Canvas (Never Occludes Rows 12-15) */}
            <div className="shrink-0 flex items-center justify-center">
              <div className="inline-flex items-center gap-1.5 border-2 border-amber-300/80 bg-[#1a1009]/95 px-3 py-0.5 text-[11px] font-bold text-amber-100 whitespace-nowrap shadow-[2px_2px_0_rgba(0,0,0,0.75)]">
                {status === 'playing' ? (
                  aiThinking ? (
                    <>
                      <span className="inline-block h-2 w-2 rounded-full px-keep-circle bg-violet-400 animate-pulse" />
                      <span>第 {moves.length + 1} 手 · {opponent.shortName}思考中…</span>
                    </>
                  ) : (
                    <>
                      <span
                        className={`inline-block h-2.5 w-2.5 rounded-full px-keep-circle border ${
                          playerStone === 1
                            ? 'bg-slate-900 border-sky-300'
                            : 'bg-white border-slate-400'
                        }`}
                      />
                      <span>第 {moves.length + 1} 手 · 轮到你落子</span>
                    </>
                  )
                ) : status === 'player_won' ? (
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <PixelUiIcon name="trophy" size={12} />
                    <span>第 {moves.length} 手五子连珠！+{lastRewardEarned}</span>
                    <PixelUiIcon name="honey" size={11} />
                  </span>
                ) : status === 'ai_won' ? (
                  <span className="text-rose-300">第 {moves.length} 手 · {opponent.shortName}胜出</span>
                ) : (
                  <span className="text-sky-200">第 {moves.length} 手 · 满盘和棋</span>
                )}
              </div>
            </div>

            <div className="px-arcade-stage max-sm:!flex-none max-sm:w-full max-sm:h-[clamp(188px,calc(100dvh-130px),336px)] sm:min-h-0">
              <div
                className="px-arcade-frame p-1.5 [@media(max-height:480px)]:p-1 [[data-px-fullscreen=true]_&]:p-2 bg-[#3d2514] border-2 border-[var(--px-ink)] shadow-[4px_4px_0_rgba(0,0,0,0.65)]"
                style={{ ['--px-aspect' as string]: '1' }}
              >
                <canvas
                  ref={canvasRef}
                  className={`w-full h-full block select-none touch-manipulation ${
                    isPlayerTurn ? 'cursor-pointer' : 'cursor-default'
                  }`}
                  onPointerMove={(e) => {
                    if (e.pointerType !== 'mouse') return;
                    if (!isPlayerTurn) {
                      hoverCellRef.current = null;
                      return;
                    }
                    hoverCellRef.current = getCellFromPointer(e.clientX, e.clientY);
                  }}
                  onPointerLeave={() => {
                    hoverCellRef.current = null;
                  }}
                  onClick={(e) => {
                    const cell = getCellFromPointer(e.clientX, e.clientY);
                    if (cell) handlePlayerMove(cell.row, cell.col);
                  }}
                />
              </div>
            </div>
          </div>

          {/* Right: AI Difficulty, Opponent Selection, Live Reaction, Match Controls & Stats */}
          <div className="w-full sm:w-[244px] md:w-[300px] lg:w-[360px] [[data-px-fullscreen=true]_&]:lg:w-[416px] shrink-0 flex flex-col justify-between gap-1.5 [[data-px-fullscreen=true]_&]:gap-2.5 min-h-0 sm:overflow-y-auto [@media(max-height:480px)_and_(min-width:640px)]:gap-1 [@media(max-height:480px)_and_(min-width:640px)]:justify-start [@media(max-height:480px)_and_(min-width:768px)]:w-[348px]">
            {/* 1. AI Difficulty Selector (休闲 / 进阶 / 棋圣) + 3 Progressive Opponents */}
            <div className="px-card p-2 [@media(max-height:480px)_and_(min-width:640px)]:p-1.5 [[data-px-fullscreen=true]_&]:p-2.5">
              <div className="flex items-center justify-between gap-1.5 mb-1.5 [@media(max-height:480px)_and_(min-width:640px)]:mb-1">
                <span className="text-[11px] font-bold tracking-wide text-amber-200/90 whitespace-nowrap">
                  AI 难度（{opponent.searchSpec}）
                </span>
                <span className="text-[11px] text-amber-300/75 whitespace-nowrap tabular-nums">
                  胜 {stats.totalWins} · 负 {stats.totalLosses}
                </span>
              </div>

              {/* Single Unified 3-Column AI Difficulty & Opponent Selector */}
              <div className="grid grid-cols-3 gap-1.5 [@media(max-height:480px)_and_(min-width:640px)]:gap-1" role="group" aria-label="AI 难度与对手选择">
                {OPPONENTS.map((opp) => {
                  const selected = opp.id === opponentId;
                  const wins = stats.winsByOpponent[opp.id] ?? 0;
                  return (
                    <button
                      key={opp.id}
                      type="button"
                      onClick={() => startNewGame(opp.id, playerSide)}
                      className={`relative flex flex-col items-center border-2 px-1.5 py-1.5 [@media(max-height:480px)_and_(min-width:640px)]:px-1 [@media(max-height:480px)_and_(min-width:640px)]:py-1 text-center transition-all cursor-pointer ${
                        selected
                          ? `bg-gradient-to-b ${opp.activeTabClass} shadow-[2px_2px_0_var(--px-ink)]`
                          : 'border-[var(--px-ink)] bg-[#22140c] text-amber-100/80 hover:border-amber-400/70 hover:bg-[#331e11]'
                      }`}
                    >
                      <span className="mb-1 [@media(max-height:480px)_and_(min-width:640px)]:mb-0.5 text-[10px] font-extrabold leading-none tracking-tight opacity-90">
                        {opp.tierLabel} {opp.stars}
                      </span>
                      <div className="[@media(max-height:480px)_and_(min-width:640px)]:hidden">
                        <StorySpeakerPortrait
                          speakerId={
                            opp.id === 'puppy'
                              ? 'wangcai'
                              : opp.id === 'fox'
                                ? 'adong'
                                : 'aju'
                          }
                          speakerName={opp.name}
                          size="xs"
                          tone="amber"
                        />
                      </div>
                      <span className="mt-1 [@media(max-height:480px)_and_(min-width:640px)]:mt-0.5 text-[11px] font-extrabold leading-tight truncate w-full">
                        {opp.shortName}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[10px] opacity-85 leading-tight mt-0.5">
                        <span>+{opp.reward}</span>
                        <PixelUiIcon name="honey" size={10} />
                        {wins > 0 && <span className="text-emerald-200 font-bold">· 胜{wins}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Active Opponent Profile & Chinese Speech Bubble */}
            <div className={`px-card border-2 ${opponent.accentRing} p-2 [@media(max-height:480px)_and_(min-width:640px)]:p-1.5 [[data-px-fullscreen=true]_&]:p-2.5`}>
              <div className="flex items-center gap-2">
                <StorySpeakerPortrait
                  speakerId={
                    opponent.id === 'puppy'
                      ? 'wangcai'
                      : opponent.id === 'fox'
                        ? 'adong'
                        : 'aju'
                  }
                  speakerName={opponent.name}
                  dialogueText={speech}
                  size="sm"
                  tone="amber"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs sm:text-sm font-extrabold text-amber-100 truncate">
                      {opponent.name}
                    </span>
                    <span className={`border px-1.5 py-px text-[10px] font-bold ${opponent.badgeClass}`}>
                      {opponent.stars} {opponent.tierLabel}
                    </span>
                  </div>
                  <p className="text-[11px] text-amber-100/75 mt-0.5 leading-snug line-clamp-2 [@media(max-height:480px)_and_(min-width:640px)]:hidden">
                    {opponent.titleDesc}
                  </p>
                </div>
              </div>

              {/* Speech Bubble */}
              <div className="relative mt-1.5 border-2 border-amber-400/45 bg-[#22140a] px-2.5 py-1.5 text-[11px] sm:text-xs leading-snug text-amber-100 [@media(max-height:480px)_and_(min-width:640px)]:mt-1 [@media(max-height:480px)_and_(min-width:640px)]:px-2 [@media(max-height:480px)_and_(min-width:640px)]:py-1">
                <div className="[@media(max-height:480px)_and_(min-width:640px)]:line-clamp-1">
                  <span className="font-bold text-amber-300 mr-1">「{opponent.shortName}」</span>
                  <span>{speech}</span>
                </div>
              </div>
            </div>

            {/* 3. Side Selector (执黑先手 / 执白后手) & Versus Strip */}
            <div className="px-card p-2 space-y-1.5 [@media(max-height:480px)_and_(min-width:640px)]:p-1.5 [@media(max-height:480px)_and_(min-width:640px)]:space-y-0">
              <div className="flex items-center justify-between gap-2 text-xs [@media(max-height:480px)_and_(min-width:640px)]:hidden">
                <div className="flex items-center gap-1.5 min-w-0">
                  <PixelUiIcon name="paw" size={14} />
                  <span className="font-bold text-amber-100 truncate max-w-[110px]">
                    {character.nickname}
                  </span>
                  <span className="px-badge inline-flex items-center gap-1 text-[10px] shrink-0">
                    <span
                      className={`inline-block h-2 w-2 border ${
                        playerStone === 1 ? 'border-amber-200 bg-zinc-950' : 'border-zinc-500 bg-white'
                      }`}
                    />
                    <span>{playerStone === 1 ? '执黑' : '执白'}</span>
                  </span>
                </div>
                <span className="text-[11px] font-mono text-amber-200/80 shrink-0 tabular-nums">
                  第 {moves.length} 手
                  {lastAiMs !== null ? ` · AI ${lastAiMs}ms` : ''}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (playerSide !== 'black') startNewGame(opponentId, 'black');
                  }}
                  className={`flex items-center justify-center gap-1.5 border-2 py-1 [@media(max-height:480px)_and_(min-width:640px)]:py-0.5 text-xs font-bold transition-colors cursor-pointer ${
                    playerSide === 'black'
                      ? 'border-amber-300 bg-amber-600/35 text-amber-100'
                      : 'border-[var(--px-ink)] bg-[#22140c] text-amber-100/75 hover:border-amber-400/60'
                  }`}
                >
                  <span className="inline-block h-2.5 w-2.5 border border-amber-200 bg-zinc-950" />
                  <span>执黑先手</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (playerSide !== 'white') startNewGame(opponentId, 'white');
                  }}
                  className={`flex items-center justify-center gap-1.5 border-2 py-1 [@media(max-height:480px)_and_(min-width:640px)]:py-0.5 text-xs font-bold transition-colors cursor-pointer ${
                    playerSide === 'white'
                      ? 'border-amber-300 bg-amber-600/35 text-amber-100'
                      : 'border-[var(--px-ink)] bg-[#22140c] text-amber-100/75 hover:border-amber-400/60'
                  }`}
                >
                  <span className="inline-block h-2.5 w-2.5 border border-zinc-500 bg-white" />
                  <span>执白后手</span>
                </button>
              </div>
            </div>

            {/* 4. Result Banner (only when game ended) OR Quick Tip Strip */}
            {status !== 'playing' ? (
              <div
                role={storageError ? 'alert' : 'status'}
                aria-live="polite"
                className={`border-2 p-2 [@media(max-height:480px)_and_(min-width:640px)]:p-1.5 flex items-center justify-between gap-2 ${
                  status === 'player_won'
                    ? 'border-amber-300 bg-[#3a250d]'
                    : status === 'ai_won'
                      ? 'border-rose-400/80 bg-[#3a1218]'
                      : 'border-sky-400/80 bg-[#10253a]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-extrabold text-amber-100">
                    {status === 'player_won' ? (
                      storageError ? (
                        <span className="inline-flex items-center gap-1 text-rose-200">
                          <PixelUiIcon name="trophy" size={14} />
                          <span>胜利（本地存储受限，奖励未入账）</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <PixelUiIcon name="trophy" size={14} />
                          <span>胜利！+{lastRewardEarned}</span>
                          <PixelUiIcon name="honey" size={12} />
                        </span>
                      )
                    ) : status === 'ai_won' ? (
                      <span className="inline-flex items-center gap-1">
                        <PixelUiIcon name="star" size={13} />
                        <span>惜败一局，再接再厉！</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <PixelUiIcon name="sparkle" size={13} />
                        <span>棋逢对手，和棋收官！</span>
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-amber-200/80 truncate">
                    {status === 'player_won'
                      ? `第 ${moves.length} 手获胜 · 连胜 ${stats.currentStreak} 局`
                      : `共行棋第 ${moves.length} 手 · 点击重开再战`}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {status === 'player_won' && nextOpponentId && (
                    <button
                      type="button"
                      onClick={() => startNewGame(nextOpponentId, playerSide)}
                      className="px-btn text-xs"
                    >
                      挑战下一位 →
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => startNewGame(opponentId, playerSide)}
                    className="px-btn px-btn-accent text-xs"
                  >
                    再来一局
                  </button>
                </div>
              </div>
            ) : (
              <div className="border-2 border-[var(--px-ink)] bg-[#20130a] px-2.5 py-1.5 [@media(max-height:480px)_and_(min-width:640px)]:px-2 [@media(max-height:480px)_and_(min-width:640px)]:py-1 text-[11px] text-amber-100/85 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 min-w-0 truncate">
                  {hintCell ? (
                    <>
                      <PixelUiIcon name="sparkle" size={12} />
                      <span className="truncate">
                        棋圣提示：建议落子 {formatCoord(hintCell.row, hintCell.col)}
                      </span>
                    </>
                  ) : lastMove ? (
                    `最近落子：第 ${moves.length} 手 ${lastMove.stone === 1 ? '黑棋' : '白棋'} ${formatCoord(lastMove.row, lastMove.col)}`
                  ) : (
                    '点击棋盘交叉点即可落子，天元为 H8'
                  )}
                </span>
                <span className="inline-flex items-center gap-0.5 text-amber-300 font-bold shrink-0">
                  <span>+{opponent.reward}</span>
                  <PixelUiIcon name="honey" size={11} />
                </span>
              </div>
            )}

            {/* 5. Action Buttons Bar (悔棋 / 棋圣提示 / 重开) */}
            <div className="order-first sm:order-none sticky bottom-0 z-10 bg-[var(--px-bg)] pt-0.5 sm:static sm:bg-transparent sm:pt-0 grid grid-cols-3 gap-2 [@media(max-height:480px)]:gap-1.5">
              <button
                type="button"
                disabled={!canUndo}
                onClick={handleUndo}
                className={`flex items-center justify-center gap-1.5 border-2 py-1.5 [@media(max-height:480px)]:py-1 text-xs font-extrabold transition-all ${
                  canUndo
                    ? 'border-sky-400/75 bg-[#112a40] text-sky-100 hover:brightness-115 cursor-pointer'
                    : 'border-[var(--px-ink)] bg-[#1f130b] text-amber-200/35 cursor-not-allowed'
                }`}
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>悔棋</span>
              </button>

              <button
                type="button"
                disabled={!isPlayerTurn}
                onClick={handleHint}
                className={`flex items-center justify-center gap-1.5 border-2 py-1.5 [@media(max-height:480px)]:py-1 text-xs font-extrabold transition-all ${
                  isPlayerTurn
                    ? 'border-emerald-400/75 bg-[#103025] text-emerald-100 hover:brightness-115 cursor-pointer'
                    : 'border-[var(--px-ink)] bg-[#1f130b] text-amber-200/35 cursor-not-allowed'
                }`}
              >
                <Lightbulb className="w-3.5 h-3.5" />
                <span>棋圣提示</span>
              </button>

              <button
                type="button"
                onClick={() => startNewGame(opponentId, playerSide)}
                className="px-btn px-btn-accent py-1.5 [@media(max-height:480px)]:py-1 text-xs"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>重开</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
