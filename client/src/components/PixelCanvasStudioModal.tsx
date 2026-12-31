import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Eraser,
  FlipHorizontal2,
  Grid3X3,
  PaintBucket,
  Palette,
  Pencil,
  Pipette,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  MURAL_CELL_COUNT,
  MURAL_PALETTE_LABELS,
  MURAL_REWARD_STORAGE_KEY,
  MURAL_SIZE,
  MURAL_TEMPLATES,
  clearCustomMural,
  createEmptyMuralGrid,
  loadCustomMural,
  saveCustomMural,
  type MuralTemplate,
} from '../lib/pixelMural';
import { EDITION } from '../lib/editionConfig';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
import { soundEngine } from '../lib/sound';
import { tryAddTownHoneyCoins } from '../lib/townEconomy';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

type CanvasTool = 'brush' | 'fill' | 'eraser' | 'eyedropper';
type CuratedPaletteId = 'warm_cabin' | 'neon_arcade' | 'sakura_wa' | 'abyss_star';

interface CuratedPaletteDef {
  readonly id: CuratedPaletteId;
  readonly name: string;
  readonly icon: PixelUiIconName;
  readonly preview: readonly [string, string, string];
  readonly colors: readonly { readonly hex: string; readonly label: string }[];
}

const CURATED_PALETTES: readonly CuratedPaletteDef[] = [
  {
    id: 'warm_cabin',
    name: '暖木小屋',
    icon: 'decor',
    preview: ['#6b3d1e', '#f97316', '#facc15'],
    colors: [
      { hex: '#18181b', label: '墨炭黑' },
      { hex: '#3b1e0a', label: '深胡桃木' },
      { hex: '#6b3d1e', label: '暖橡木棕' },
      { hex: '#a96736', label: '焦糖木纹' },
      { hex: '#d99b52', label: '蜂蜜琥珀' },
      { hex: '#f5cd6e', label: '麦穗奶油金' },
      { hex: '#fef3c7', label: '暖羊皮纸' },
      { hex: '#ffffff', label: '纯雪白' },
      { hex: '#991b1b', label: '红酒浆果' },
      { hex: '#ef4444', label: '炉火绯红' },
      { hex: '#f97316', label: '小赤狐橘' },
      { hex: '#facc15', label: '蜜罐金黄' },
      { hex: '#f472b6', label: '颊红樱粉' },
      { hex: '#15803d', label: '松林深绿' },
      { hex: '#4ade80', label: '苔原嫩绿' },
      { hex: '#38bdf8', label: '窗外晴空' },
    ],
  },
  {
    id: 'neon_arcade',
    name: '霓虹街机',
    icon: 'arcade',
    preview: ['#1e113a', '#ff2a85', '#00f5ff'],
    colors: [
      { hex: '#090514', label: '暗夜街机黑' },
      { hex: '#1e113a', label: 'CRT深靛' },
      { hex: '#3b1d6e', label: '电子暗紫' },
      { hex: '#6d28d9', label: '脉冲霓紫' },
      { hex: '#a855f7', label: '荧光薰衣紫' },
      { hex: '#e879f9', label: '全息粉紫' },
      { hex: '#ff2a85', label: '霓虹桃红' },
      { hex: '#ff5e3a', label: '街机烈焰橘' },
      { hex: '#facc15', label: '投币金黄' },
      { hex: '#fef08a', label: '激光亮黄' },
      { hex: '#00f59b', label: '矩阵翠绿' },
      { hex: '#00f5ff', label: '赛博霓虹青' },
      { hex: '#38bdf8', label: '电流天蓝' },
      { hex: '#2563eb', label: '街机钴蓝' },
      { hex: '#94a3b8', label: '金属银灰' },
      { hex: '#ffffff', label: '高光纯白' },
    ],
  },
  {
    id: 'sakura_wa',
    name: '樱雪和风',
    icon: 'spring',
    preview: ['#dc2626', '#f472b6', '#fff1f5'],
    colors: [
      { hex: '#1c1418', label: '墨染砚黑' },
      { hex: '#4a2530', label: '枯枝梅棕' },
      { hex: '#881337', label: '绯樱暗红' },
      { hex: '#dc2626', label: '鸟居朱漆' },
      { hex: '#f43f5e', label: '椿花嫣红' },
      { hex: '#f472b6', label: '八重樱粉' },
      { hex: '#fbcfe8', label: '落瓣浅樱' },
      { hex: '#fff1f5', label: '初雪樱白' },
      { hex: '#ffffff', label: '富士雪白' },
      { hex: '#f59e0b', label: '绘马金箔' },
      { hex: '#fde68a', label: '和纸暖黄' },
      { hex: '#166534', label: '宇治深抹茶' },
      { hex: '#4d7c0f', label: '竹影青苔' },
      { hex: '#86efac', label: '团子嫩绿' },
      { hex: '#1e3a5f', label: '蓝染靛青' },
      { hex: '#7dd3fc', label: '晴雪冰蓝' },
    ],
  },
  {
    id: 'abyss_star',
    name: '深渊星穹',
    icon: 'star',
    preview: ['#13112b', '#7c3aed', '#fde047'],
    colors: [
      { hex: '#070612', label: '虚空墨黑' },
      { hex: '#13112b', label: '深渊玄靛' },
      { hex: '#231d4f', label: '星尘暗紫' },
      { hex: '#3730a3', label: '穹顶宝蓝' },
      { hex: '#4f46e5', label: '星轨靛紫' },
      { hex: '#7c3aed', label: '星穹紫罗兰' },
      { hex: '#c084fc', label: '星云幻紫' },
      { hex: '#f472b6', label: '彗尾玫光' },
      { hex: '#0f766e', label: '幽海深青' },
      { hex: '#14b8a6', label: '极光碧青' },
      { hex: '#38bdf8', label: '苍穹星蓝' },
      { hex: '#bae6fd', label: '冰星浅蓝' },
      { hex: '#f59e0b', label: '秘境古金' },
      { hex: '#fde047', label: '晨星辉金' },
      { hex: '#cbd5e1', label: '月华银灰' },
      { hex: '#f8fafc', label: '恒星纯白' },
    ],
  },
] as const;

const CURATED_COLOR_LABELS: Record<string, string> = {
  ...MURAL_PALETTE_LABELS,
  ...Object.fromEntries(
    CURATED_PALETTES.flatMap((p) => p.colors.map((c) => [c.hex.toLowerCase(), c.label]))
  ),
};

const MAX_UNDO_STEPS = 20;
const EDITOR_CELL_PX = 20;
const EDITOR_CANVAS_PX = MURAL_SIZE * EDITOR_CELL_PX; // 320x320

function hasAnyPixel(grid: readonly string[]): boolean {
  for (let i = 0; i < grid.length; i++) {
    if (grid[i]) return true;
  }
  return false;
}

function floodFillAt(
  grid: string[],
  startCol: number,
  startRow: number,
  fillColor: string
): boolean {
  if (
    startCol < 0 ||
    startCol >= MURAL_SIZE ||
    startRow < 0 ||
    startRow >= MURAL_SIZE
  ) {
    return false;
  }
  const startIdx = startRow * MURAL_SIZE + startCol;
  const targetColor = grid[startIdx];
  if (targetColor === fillColor) return false;

  const queue: number[] = [startIdx];
  const visited = new Uint8Array(MURAL_CELL_COUNT);
  visited[startIdx] = 1;
  let changed = false;

  while (queue.length > 0) {
    const idx = queue.pop()!;
    grid[idx] = fillColor;
    changed = true;

    const col = idx % MURAL_SIZE;
    const row = Math.floor(idx / MURAL_SIZE);

    if (col > 0) {
      const n = idx - 1;
      if (!visited[n] && grid[n] === targetColor) {
        visited[n] = 1;
        queue.push(n);
      }
    }
    if (col < MURAL_SIZE - 1) {
      const n = idx + 1;
      if (!visited[n] && grid[n] === targetColor) {
        visited[n] = 1;
        queue.push(n);
      }
    }
    if (row > 0) {
      const n = idx - MURAL_SIZE;
      if (!visited[n] && grid[n] === targetColor) {
        visited[n] = 1;
        queue.push(n);
      }
    }
    if (row < MURAL_SIZE - 1) {
      const n = idx + MURAL_SIZE;
      if (!visited[n] && grid[n] === targetColor) {
        visited[n] = 1;
        queue.push(n);
      }
    }
  }
  return changed;
}

function isMuralRewardClaimedInStorage(): boolean {
  const raw = window.localStorage.getItem(MURAL_REWARD_STORAGE_KEY);
  return raw === '1' || raw === 'true';
}

/** Crisp 32x32 pixel preview thumbnail for starter template buttons (zero shadowBlur). */
function TemplateThumb({ template }: { template: MuralTemplate }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || canvas.width <= 0 || canvas.height <= 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 32, 32);
    ctx.fillStyle = '#fffaf0';
    ctx.fillRect(0, 0, 32, 32);
    for (let i = 0; i < MURAL_CELL_COUNT; i++) {
      const col = template.grid[i];
      if (!col) continue;
      const x = (i % MURAL_SIZE) * 2;
      const y = Math.floor(i / MURAL_SIZE) * 2;
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 2, 2);
    }
  }, [template]);

  return (
    <canvas
      ref={ref}
      width={32}
      height={32}
      className="h-8 w-8 shrink-0 border-2 border-[var(--px-ink)] bg-[#fffaf0]"
      style={{ imageRendering: 'pixelated' }}
    />
  );
}

export function PixelCanvasStudioModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [grid, setGrid] = useState<string[]>(() => createEmptyMuralGrid());
  const [activePaletteId, setActivePaletteId] = useState<CuratedPaletteId>('warm_cabin');
  const [activeColor, setActiveColor] = useState<string>('#f97316');
  const [tool, setTool] = useState<CanvasTool>('brush');
  const [mirrorMode, setMirrorMode] = useState<boolean>(false);
  const [showGridLines, setShowGridLines] = useState<boolean>(true);
  const [undoStack, setUndoStack] = useState<string[][]>([]);
  const [hoverCell, setHoverCell] = useState<{ col: number; row: number } | null>(null);
  const [hasSavedOnWall, setHasSavedOnWall] = useState<boolean>(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [justAppliedToCabin, setJustAppliedToCabin] = useState<boolean>(false);
  const [firstRewardClaimed, setFirstRewardClaimed] = useState<boolean>(false);
  const [statusToast, setStatusToast] = useState<{
    text: string;
    tone: 'gold' | 'green' | 'info' | 'red';
    icon: PixelUiIconName;
  } | null>(null);

  const modalRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef<boolean>(false);
  const editorCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const saveToWallBtnRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Refs for smooth drag-painting without stale closures
  const gridRef = useRef<string[]>(grid);
  gridRef.current = grid;
  const undoStackRef = useRef<string[][]>(undoStack);
  undoStackRef.current = undoStack;
  const isDrawingRef = useRef<boolean>(false);
  const activePointerIdRef = useRef<number | null>(null);
  const dragModeRef = useRef<'paint' | 'erase'>('paint');
  const lastCellRef = useRef<{ col: number; row: number } | null>(null);
  const strokeSnapshotRef = useRef<string[] | null>(null);
  const strokeMutatedRef = useRef<boolean>(false);
  const toastTimerRef = useRef<number | null>(null);
  const applyConfirmTimerRef = useRef<number | null>(null);
  const modalBodyRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback(
    (
      text: string,
      tone: 'gold' | 'green' | 'info' | 'red' = 'info',
      icon: PixelUiIconName = 'sparkle'
    ) => {
      setStatusToast({ text, tone, icon });
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setStatusToast(null);
        toastTimerRef.current = null;
      }, 3600);
    },
    []
  );

  const clearTransientTimers = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    if (applyConfirmTimerRef.current !== null) {
      window.clearTimeout(applyConfirmTimerRef.current);
      applyConfirmTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearTransientTimers();
    };
  }, [clearTransientTimers]);

  const resetDragState = useCallback(() => {
    const pointerIdToRelease = activePointerIdRef.current;
    const canvas = editorCanvasRef.current;
    if (
      pointerIdToRelease !== null &&
      canvas &&
      typeof canvas.hasPointerCapture === 'function' &&
      canvas.hasPointerCapture(pointerIdToRelease)
    ) {
      try {
        canvas.releasePointerCapture(pointerIdToRelease);
      } catch {
        // Ignore synthetic or unsupported pointer release failures
      }
    }
    activePointerIdRef.current = null;
    isDrawingRef.current = false;
    lastCellRef.current = null;
    strokeSnapshotRef.current = null;
    strokeMutatedRef.current = false;
  }, []);

  const syncMuralFromStorage = useCallback(() => {
    resetDragState();
    backdropDownRef.current = false;
    clearTransientTimers();
    const saved = loadCustomMural();
    const initialGrid = saved ?? createEmptyMuralGrid();
    gridRef.current = initialGrid;
    setGrid(initialGrid);
    setHasSavedOnWall(Boolean(saved));
    setHasUnsavedChanges(false);
    setJustAppliedToCabin(false);
    undoStackRef.current = [];
    setUndoStack([]);
    setHoverCell(null);
    setStatusToast(null);
    try {
      setFirstRewardClaimed(isMuralRewardClaimedInStorage());
    } catch {
      setFirstRewardClaimed(false);
    }
  }, [resetDragState, clearTransientTimers]);

  // Load persisted mural & reward state whenever modal opens (and reset drag refs & timers on open/close)
  useEffect(() => {
    if (!open) {
      resetDragState();
      backdropDownRef.current = false;
      clearTransientTimers();
      setStatusToast(null);
      setJustAppliedToCabin(false);
      return;
    }
    syncMuralFromStorage();
  }, [open, resetDragState, clearTransientTimers, syncMuralFromStorage]);

  // Reload mural, reward flag, undo stack, and drag state on save-slot switches
  useEffect(() => {
    if (!open) return;
    const handleSaveSlotChanged = () => {
      syncMuralFromStorage();
    };
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    };
  }, [open, syncMuralFromStorage]);

  const pushUndoSnapshot = useCallback((snapshot: string[]) => {
    setHasUnsavedChanges(true);
    setJustAppliedToCabin(false);
    const next = [...undoStackRef.current, snapshot];
    const trimmed =
      next.length > MAX_UNDO_STEPS ? next.slice(next.length - MAX_UNDO_STEPS) : next;
    undoStackRef.current = trimmed;
    setUndoStack(trimmed);
  }, []);

  const handleUndo = useCallback(() => {
    if (isDrawingRef.current && strokeMutatedRef.current && strokeSnapshotRef.current) {
      const snapshot = strokeSnapshotRef.current;
      gridRef.current = snapshot;
      setGrid(snapshot);
      resetDragState();
      soundEngine.playClick();
      return;
    }
    resetDragState();
    const prev = undoStackRef.current;
    if (prev.length === 0) return;
    const last = prev[prev.length - 1];
    const next = prev.slice(0, -1);
    undoStackRef.current = next;
    setUndoStack(next);
    gridRef.current = last;
    setGrid(last);
    setHasUnsavedChanges(true);
    setJustAppliedToCabin(false);
    soundEngine.playClick();
  }, [resetDragState]);

  const toggleMirrorMode = useCallback(() => {
    setMirrorMode((prev) => {
      const next = !prev;
      showToast(
        next
          ? '镜像对称已开启 · 画笔与橡皮将沿中轴水平镜像'
          : '镜像对称已关闭',
        'info',
        'decor'
      );
      return next;
    });
    soundEngine.playClick();
  }, [showToast]);

  const handleUndoRef = useRef(handleUndo);
  handleUndoRef.current = handleUndo;
  const toggleMirrorModeRef = useRef(toggleMirrorMode);
  toggleMirrorModeRef.current = toggleMirrorMode;

  // Fullscreen-first ESC, Ctrl/Cmd+Z Undo & M hotkey for Horizontal Mirror Symmetry
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229 || e.defaultPrevented) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      if (e.key === 'Escape') {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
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
        return;
      }
      const target = e.target as HTMLElement | null;
      const isEditableTarget =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') {
        if (isEditableTarget) return;
        e.preventDefault();
        handleUndoRef.current();
        return;
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'm') {
        if (isEditableTarget) return;
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        e.preventDefault();
        toggleMirrorModeRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  // Render the main 16×16 interactive pixel editor canvas (zero shadowBlur!)
  useEffect(() => {
    if (!open) return;
    const canvas = editorCanvasRef.current;
    if (!canvas || canvas.width <= 0 || canvas.height <= 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, EDITOR_CANVAS_PX, EDITOR_CANVAS_PX);

    // 1. Warm parchment checkerboard backdrop + painted pixel blocks
    for (let row = 0; row < MURAL_SIZE; row++) {
      for (let col = 0; col < MURAL_SIZE; col++) {
        const x = col * EDITOR_CELL_PX;
        const y = row * EDITOR_CELL_PX;
        const cellColor = grid[row * MURAL_SIZE + col];
        if (cellColor) {
          ctx.fillStyle = cellColor;
          ctx.fillRect(x, y, EDITOR_CELL_PX, EDITOR_CELL_PX);
        } else {
          ctx.fillStyle = (row + col) % 2 === 0 ? '#fffdf7' : '#f3e5cc';
          ctx.fillRect(x, y, EDITOR_CELL_PX, EDITOR_CELL_PX);
        }
      }
    }

    // 2. Crisp 1px pixel grid lines
    if (showGridLines) {
      ctx.fillStyle = 'rgba(139, 90, 43, 0.22)';
      for (let i = 1; i < MURAL_SIZE; i++) {
        const pos = i * EDITOR_CELL_PX;
        ctx.fillRect(pos, 0, 1, EDITOR_CANVAS_PX);
        ctx.fillRect(0, pos, EDITOR_CANVAS_PX, 1);
      }
    }

    // 3. Crisp subtle vertical center symmetry guide line when Mirror Mode is ON
    if (mirrorMode) {
      const midX = (MURAL_SIZE / 2) * EDITOR_CELL_PX;
      // Subtle translucent center wash so the axis reads cleanly on both light & dark pixels
      ctx.fillStyle = 'rgba(225, 29, 72, 0.14)';
      ctx.fillRect(midX - 2, 0, 4, EDITOR_CANVAS_PX);
      for (let y = 3; y < EDITOR_CANVAS_PX - 2; y += 10) {
        ctx.fillStyle = '#e11d48';
        ctx.fillRect(midX - 1, y, 2, 5);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(midX, y, 1, 5);
      }
      // Crisp top & bottom center alignment ticks
      ctx.fillStyle = '#2a170b';
      ctx.fillRect(midX - 4, 0, 8, 3);
      ctx.fillRect(midX - 4, EDITOR_CANVAS_PX - 3, 8, 3);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(midX - 3, 0, 6, 2);
      ctx.fillRect(midX - 3, EDITOR_CANVAS_PX - 2, 6, 2);
    }

    // 4. Crisp hover cursor preview (and mirrored counterpart when symmetry is ON)
    if (hoverCell) {
      const drawCursor = (c: number, r: number, primary: boolean) => {
        const x = c * EDITOR_CELL_PX;
        const y = r * EDITOR_CELL_PX;
        if (tool === 'brush') {
          ctx.fillStyle = activeColor;
          ctx.globalAlpha = primary ? 0.45 : 0.3;
          ctx.fillRect(x + 2, y + 2, EDITOR_CELL_PX - 4, EDITOR_CELL_PX - 4);
          ctx.globalAlpha = 1;
        }
        ctx.fillStyle = primary ? '#3d2210' : '#e11d48';
        ctx.fillRect(x, y, EDITOR_CELL_PX, 2);
        ctx.fillRect(x, y + EDITOR_CELL_PX - 2, EDITOR_CELL_PX, 2);
        ctx.fillRect(x, y + 2, 2, EDITOR_CELL_PX - 4);
        ctx.fillRect(x + EDITOR_CELL_PX - 2, y + 2, 2, EDITOR_CELL_PX - 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x + 2, y + 2, EDITOR_CELL_PX - 4, 1);
        ctx.fillRect(x + 2, y + EDITOR_CELL_PX - 3, EDITOR_CELL_PX - 4, 1);
        ctx.fillRect(x + 2, y + 3, 1, EDITOR_CELL_PX - 6);
        ctx.fillRect(x + EDITOR_CELL_PX - 3, y + 3, 1, EDITOR_CELL_PX - 6);
      };
      drawCursor(hoverCell.col, hoverCell.row, true);
      if (mirrorMode && tool !== 'eyedropper') {
        const mirrorCol = MURAL_SIZE - 1 - hoverCell.col;
        if (mirrorCol !== hoverCell.col) {
          drawCursor(mirrorCol, hoverCell.row, false);
        }
      }
    }
  }, [open, grid, showGridLines, mirrorMode, hoverCell, tool, activeColor]);

  // Render live miniature "客厅墙面挂画实时预览" (zero shadowBlur!)
  useEffect(() => {
    if (!open) return;
    const canvas = previewCanvasRef.current;
    if (!canvas || canvas.width <= 0 || canvas.height <= 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width; // 224
    const H = canvas.height; // 148
    ctx.imageSmoothingEnabled = false;

    // Warm Stardew Living Room striped wallpaper
    ctx.fillStyle = '#f3dfc0';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ead0a8';
    for (let wx = 0; wx < W; wx += 16) {
      ctx.fillRect(wx, 14, 4, 100);
    }

    // Oak ceiling beam & timber brackets
    ctx.fillStyle = '#5c341d';
    ctx.fillRect(0, 0, W, 14);
    ctx.fillStyle = '#7c4a2a';
    ctx.fillRect(0, 2, W, 3);
    ctx.fillStyle = '#1c1008';
    ctx.fillRect(0, 14, W, 2);
    for (const bx of [26, 184]) {
      ctx.fillStyle = '#7c4a2a';
      ctx.fillRect(bx, 0, 12, 18);
      ctx.fillStyle = '#1c1008';
      ctx.fillRect(bx, 18, 12, 2);
    }

    // Lower wooden wainscoting trim
    ctx.fillStyle = '#5c341d';
    ctx.fillRect(0, 112, W, 3);
    ctx.fillStyle = '#b47b48';
    ctx.fillRect(0, 115, W, H - 115);
    for (let px = 4; px < W; px += 24) {
      ctx.fillStyle = '#be8552';
      ctx.fillRect(px, 120, 18, 22);
      ctx.fillStyle = '#8b5a2b';
      ctx.fillRect(px, 142, 18, 2);
    }

    // Warm floor lamp silhouette on left edge for authentic Living Room ambiance
    ctx.fillStyle = 'rgba(253, 224, 71, 0.16)';
    ctx.beginPath();
    ctx.moveTo(22, 82);
    ctx.lineTo(44, 82);
    ctx.lineTo(66, 148);
    ctx.lineTo(4, 148);
    ctx.fill();
    ctx.fillStyle = '#78350f';
    ctx.fillRect(30, 82, 5, 66);
    ctx.fillStyle = '#451a03';
    ctx.fillRect(17, 57, 32, 26);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(19, 59, 28, 22);
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(24, 64, 18, 12);

    // Subtle oak bed headboard peeking at bottom-right
    ctx.fillStyle = '#593318';
    ctx.fillRect(78, 128, 112, 20);
    ctx.fillStyle = '#8b5a2b';
    ctx.fillRect(84, 134, 100, 14);

    // Centered golden-wood picture frame hanging on the wall (48×48 inner art = 3× scale)
    const artSize = MURAL_SIZE * 3; // 48
    const framePad = 8;
    const frameW = artSize + framePad * 2; // 64
    const frameH = artSize + framePad * 2; // 64
    const fx = Math.round((W - frameW) / 2) + 14; // 94
    const fy = 34;

    // Wall brass nail & crisp diagonal hanging cord
    const nailX = fx + Math.floor(frameW / 2);
    const nailY = fy - 10;
    ctx.fillStyle = '#754822';
    for (let step = 0; step < 10; step++) {
      ctx.fillRect(nailX - step * 1.6, nailY + step, 1, 1);
      ctx.fillRect(nailX + step * 1.6, nailY + step, 1, 1);
    }
    ctx.fillStyle = '#451a03';
    ctx.fillRect(nailX - 2, nailY - 2, 5, 5);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(nailX - 1, nailY - 1, 3, 3);

    // Crisp offset wall shadow (no shadowBlur!)
    ctx.fillStyle = 'rgba(45, 24, 10, 0.28)';
    ctx.fillRect(fx + 3, fy + 3, frameW, frameH);

    // Outer dark walnut rim + carved oak bevel
    ctx.fillStyle = '#3b1e0a';
    ctx.fillRect(fx, fy, frameW, frameH);
    ctx.fillStyle = '#b47436';
    ctx.fillRect(fx + 2, fy + 2, frameW - 4, frameH - 4);
    ctx.fillStyle = '#d49a5a';
    ctx.fillRect(fx + 2, fy + 2, frameW - 4, 2);
    ctx.fillRect(fx + 2, fy + 2, 2, frameH - 4);
    ctx.fillStyle = '#7c4a21';
    ctx.fillRect(fx + 2, fy + frameH - 4, frameW - 4, 2);
    ctx.fillRect(fx + frameW - 4, fy + 2, 2, frameH - 4);

    // Inner gold inlay & mat border
    ctx.fillStyle = '#eab308';
    ctx.fillRect(fx + 5, fy + 5, frameW - 10, frameH - 10);
    ctx.fillStyle = '#713f12';
    ctx.fillRect(fx + 7, fy + 7, frameW - 14, frameH - 14);

    // Corner golden studs
    ctx.fillStyle = '#fde047';
    ctx.fillRect(fx + 3, fy + 3, 2, 2);
    ctx.fillRect(fx + frameW - 5, fy + 3, 2, 2);
    ctx.fillRect(fx + 3, fy + frameH - 5, 2, 2);
    ctx.fillRect(fx + frameW - 5, fy + frameH - 5, 2, 2);

    // Warm gallery linen backing
    const ax = fx + framePad;
    const ay = fy + framePad;
    ctx.fillStyle = '#fffaf0';
    ctx.fillRect(ax, ay, artSize, artSize);

    // Render live 16×16 pixel mural at crisp 3×3 per cell
    let painted = false;
    for (let i = 0; i < MURAL_CELL_COUNT; i++) {
      const col = grid[i];
      if (!col) continue;
      painted = true;
      const x = ax + (i % MURAL_SIZE) * 3;
      const y = ay + Math.floor(i / MURAL_SIZE) * 3;
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 3, 3);
    }

    if (!painted) {
      ctx.fillStyle = '#d4a66a';
      ctx.fillRect(ax + 12, ay + 22, 24, 2);
      ctx.fillRect(ax + 16, ay + 26, 16, 2);
    }

    // Tiny golden museum plaque under frame
    ctx.fillStyle = '#451a03';
    ctx.fillRect(fx + Math.floor(frameW / 2) - 10, fy + frameH + 3, 20, 5);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(fx + Math.floor(frameW / 2) - 9, fy + frameH + 4, 18, 3);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(fx + Math.floor(frameW / 2) - 6, fy + frameH + 5, 12, 1);
  }, [open, grid]);

  const getCellFromPointer = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>): { col: number; row: number } | null => {
      const canvas = editorCanvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const contentWidth = canvas.clientWidth;
      const contentHeight = canvas.clientHeight;
      if (contentWidth <= 0 || contentHeight <= 0) return null;
      const col = Math.floor(
        ((e.clientX - rect.left - canvas.clientLeft) / contentWidth) * MURAL_SIZE
      );
      const row = Math.floor(
        ((e.clientY - rect.top - canvas.clientTop) / contentHeight) * MURAL_SIZE
      );
      if (col < 0 || col >= MURAL_SIZE || row < 0 || row >= MURAL_SIZE) return null;
      return { col, row };
    },
    []
  );

  const applyBrushLine = useCallback(
    (from: { col: number; row: number }, to: { col: number; row: number }, mode: 'paint' | 'erase') => {
      const paintVal = mode === 'erase' ? '' : activeColor;
      const next = [...gridRef.current];
      let changed = false;

      const setPixel = (c: number, r: number) => {
        if (c < 0 || c >= MURAL_SIZE || r < 0 || r >= MURAL_SIZE) return;
        const idx = r * MURAL_SIZE + c;
        if (next[idx] !== paintVal) {
          next[idx] = paintVal;
          changed = true;
        }
        if (mirrorMode) {
          const mc = MURAL_SIZE - 1 - c;
          const midx = r * MURAL_SIZE + mc;
          if (next[midx] !== paintVal) {
            next[midx] = paintVal;
            changed = true;
          }
        }
      };

      // Bresenham line interpolation so rapid mouse strokes never skip pixels
      let x0 = from.col;
      let y0 = from.row;
      const x1 = to.col;
      const y1 = to.row;
      const dx = Math.abs(x1 - x0);
      const dy = Math.abs(y1 - y0);
      const sx = x0 < x1 ? 1 : -1;
      const sy = y0 < y1 ? 1 : -1;
      let err = dx - dy;

      while (true) {
        setPixel(x0, y0);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 > -dy) {
          err -= dy;
          x0 += sx;
        }
        if (e2 < dx) {
          err += dx;
          y0 += sy;
        }
      }

      if (changed) {
        strokeMutatedRef.current = true;
        gridRef.current = next;
        setGrid(next);
      }
    },
    [activeColor, mirrorMode]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (e.button !== 0 && e.button !== 2) return;
      if (isDrawingRef.current) return;
      e.preventDefault();
      const cell = getCellFromPointer(e);
      if (!cell) return;

      setHoverCell(cell);

      // Right-click acts as instant eraser regardless of current tool
      if (e.button === 2) {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore synthetic or unsupported pointer capture failures
        }
        activePointerIdRef.current = e.pointerId;
        isDrawingRef.current = true;
        dragModeRef.current = 'erase';
        strokeSnapshotRef.current = [...gridRef.current];
        strokeMutatedRef.current = false;
        lastCellRef.current = cell;
        applyBrushLine(cell, cell, 'erase');
        return;
      }

      if (tool === 'eyedropper') {
        const picked = gridRef.current[cell.row * MURAL_SIZE + cell.col];
        if (picked) {
          setActiveColor(picked);
          setTool('brush');
          soundEngine.playClick();
          showToast(`已吸取颜色 ${picked.toUpperCase()}，自动切换回画笔`, 'info', 'wand');
        } else {
          showToast('该格子为透明空白，请点击已涂色像素取色', 'info', 'wand');
        }
        return;
      }

      if (tool === 'fill') {
        const snapshot = [...gridRef.current];
        const next = [...snapshot];
        const changedPrimary = floodFillAt(next, cell.col, cell.row, activeColor);
        let changedMirror = false;
        if (mirrorMode) {
          const mirrorCol = MURAL_SIZE - 1 - cell.col;
          changedMirror = floodFillAt(next, mirrorCol, cell.row, activeColor);
        }
        if (changedPrimary || changedMirror) {
          pushUndoSnapshot(snapshot);
          gridRef.current = next;
          setGrid(next);
          soundEngine.playClick();
        }
        return;
      }

      // Brush or Eraser drag start
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic or unsupported pointer capture failures
      }
      activePointerIdRef.current = e.pointerId;
      isDrawingRef.current = true;
      const mode: 'paint' | 'erase' = tool === 'eraser' ? 'erase' : 'paint';
      dragModeRef.current = mode;
      strokeSnapshotRef.current = [...gridRef.current];
      strokeMutatedRef.current = false;
      lastCellRef.current = cell;
      applyBrushLine(cell, cell, mode);
    },
    [getCellFromPointer, tool, activeColor, mirrorMode, applyBrushLine, pushUndoSnapshot, showToast]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (isDrawingRef.current && activePointerIdRef.current !== e.pointerId) {
        return;
      }
      const cell = getCellFromPointer(e);
      setHoverCell(cell);
      if (!isDrawingRef.current || !cell) return;
      const prev = lastCellRef.current ?? cell;
      if (prev.col === cell.col && prev.row === cell.row) return;
      applyBrushLine(prev, cell, dragModeRef.current);
      lastCellRef.current = cell;
    },
    [getCellFromPointer, applyBrushLine]
  );

  const finishStroke = useCallback(
    (e?: React.PointerEvent<HTMLCanvasElement>) => {
      if (!isDrawingRef.current) return;
      if (e && activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) {
        return;
      }
      const pointerIdToRelease = activePointerIdRef.current;
      const targetCanvas = e?.currentTarget ?? editorCanvasRef.current;
      if (
        targetCanvas &&
        pointerIdToRelease !== null &&
        typeof targetCanvas.hasPointerCapture === 'function' &&
        targetCanvas.hasPointerCapture(pointerIdToRelease)
      ) {
        try {
          targetCanvas.releasePointerCapture(pointerIdToRelease);
        } catch {
          // Ignore synthetic or unsupported pointer release failures
        }
      }
      activePointerIdRef.current = null;
      isDrawingRef.current = false;
      lastCellRef.current = null;
      if (strokeMutatedRef.current && strokeSnapshotRef.current) {
        pushUndoSnapshot(strokeSnapshotRef.current);
      }
      strokeSnapshotRef.current = null;
      strokeMutatedRef.current = false;
    },
    [pushUndoSnapshot]
  );

  // Release active stroke cleanly if window blurs or pointer finishes outside canvas without capture
  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const onWindowBlur = () => {
      finishStroke();
    };
    const onWindowPointerEnd = (ev: PointerEvent) => {
      if (
        isDrawingRef.current &&
        (activePointerIdRef.current === null || ev.pointerId === activePointerIdRef.current)
      ) {
        finishStroke();
      }
    };
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('pointerup', onWindowPointerEnd);
    window.addEventListener('pointercancel', onWindowPointerEnd);
    return () => {
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('pointerup', onWindowPointerEnd);
      window.removeEventListener('pointercancel', onWindowPointerEnd);
    };
  }, [open, finishStroke]);

  const handleCanvasKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLCanvasElement>) => {
      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const moveCell = (dc: number, dr: number) => {
        e.preventDefault();
        e.stopPropagation();
        setHoverCell((prev) => {
          const cur = prev ?? { col: 0, row: 0 };
          return {
            col: Math.max(0, Math.min(MURAL_SIZE - 1, cur.col + dc)),
            row: Math.max(0, Math.min(MURAL_SIZE - 1, cur.row + dr)),
          };
        });
      };

      if (e.key === 'ArrowUp') {
        moveCell(0, -1);
        return;
      }
      if (e.key === 'ArrowDown') {
        moveCell(0, 1);
        return;
      }
      if (e.key === 'ArrowLeft') {
        moveCell(-1, 0);
        return;
      }
      if (e.key === 'ArrowRight') {
        moveCell(1, 0);
        return;
      }

      if (e.key === ' ' || e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        if (isDrawingRef.current) return;
        const cell = hoverCell ?? { col: 0, row: 0 };
        if (!hoverCell) setHoverCell(cell);

        if (tool === 'eyedropper') {
          const picked = gridRef.current[cell.row * MURAL_SIZE + cell.col];
          if (picked) {
            setActiveColor(picked);
            setTool('brush');
            soundEngine.playClick();
            showToast(`已吸取颜色 ${picked.toUpperCase()}，自动切换回画笔`, 'info', 'wand');
          } else {
            showToast('该格子为透明空白，请移动到已涂色像素取色', 'info', 'wand');
          }
          return;
        }

        if (tool === 'fill') {
          const snapshot = [...gridRef.current];
          const next = [...snapshot];
          const changedPrimary = floodFillAt(next, cell.col, cell.row, activeColor);
          let changedMirror = false;
          if (mirrorMode) {
            const mirrorCol = MURAL_SIZE - 1 - cell.col;
            changedMirror = floodFillAt(next, mirrorCol, cell.row, activeColor);
          }
          if (changedPrimary || changedMirror) {
            pushUndoSnapshot(snapshot);
            gridRef.current = next;
            setGrid(next);
            soundEngine.playClick();
          }
          return;
        }

        const snapshot = [...gridRef.current];
        strokeMutatedRef.current = false;
        applyBrushLine(cell, cell, tool === 'eraser' ? 'erase' : 'paint');
        if (strokeMutatedRef.current) {
          pushUndoSnapshot(snapshot);
          strokeMutatedRef.current = false;
          soundEngine.playClick();
        }
        const savedScrollTop = modalBodyRef.current?.scrollTop;
        if (savedScrollTop !== undefined) {
          window.requestAnimationFrame(() => {
            if (modalBodyRef.current && modalBodyRef.current.scrollTop !== savedScrollTop) {
              modalBodyRef.current.scrollTop = savedScrollTop;
            }
          });
        }
        return;
      }

      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        e.stopPropagation();
        if (isDrawingRef.current) return;
        const cell = hoverCell ?? { col: 0, row: 0 };
        if (!hoverCell) setHoverCell(cell);
        const snapshot = [...gridRef.current];
        strokeMutatedRef.current = false;
        applyBrushLine(cell, cell, 'erase');
        if (strokeMutatedRef.current) {
          pushUndoSnapshot(snapshot);
          strokeMutatedRef.current = false;
          soundEngine.playClick();
        }
      }
    },
    [hoverCell, tool, activeColor, mirrorMode, applyBrushLine, pushUndoSnapshot, showToast]
  );

  const handleApplyTemplate = (tpl: MuralTemplate) => {
    resetDragState();
    pushUndoSnapshot([...gridRef.current]);
    const next = [...tpl.grid];
    gridRef.current = next;
    setGrid(next);
    soundEngine.playClick();
    showToast(`已载入模板「${tpl.name}」，可自由二创修改！`, 'info', 'sparkle');
  };

  const handleClearCanvas = () => {
    resetDragState();
    if (!hasAnyPixel(gridRef.current)) return;
    pushUndoSnapshot([...gridRef.current]);
    const empty = createEmptyMuralGrid();
    gridRef.current = empty;
    setGrid(empty);
    soundEngine.playClick();
    showToast('已清空画布（按「撤销」可恢复）', 'info', 'trash');
  };

  const handleSaveToWall = () => {
    const painted = hasAnyPixel(grid);
    if (!painted) {
      clearCustomMural();
      setHasSavedOnWall(false);
      setHasUnsavedChanges(false);
      setJustAppliedToCabin(false);
      soundEngine.playClick();
      showToast('画布为空，已从客厅墙面取下自定义挂画', 'info', 'decor');
      return;
    }

    const saved = saveCustomMural(grid);
    if (!saved) {
      soundEngine.playClick();
      showToast(
        '保存失败：浏览器本地存储空间已满，未能同步到客厅墙面，请清理部分相册或备份后重试。',
        'red',
        'warning'
      );
      return;
    }
    setHasSavedOnWall(true);
    setHasUnsavedChanges(false);
    setJustAppliedToCabin(true);
    if (applyConfirmTimerRef.current !== null) {
      window.clearTimeout(applyConfirmTimerRef.current);
    }
    applyConfirmTimerRef.current = window.setTimeout(() => {
      setJustAppliedToCabin(false);
      applyConfirmTimerRef.current = null;
    }, 3400);
    soundEngine.playSecretUnlock();

    let alreadyClaimed = false;
    try {
      alreadyClaimed = isMuralRewardClaimedInStorage();
    } catch {
      alreadyClaimed = firstRewardClaimed;
    }

    let rewardedNow = false;
    let rewardCreditFailed = false;
    let appliedRewardCoins = 15;
    if (!alreadyClaimed) {
      try {
        window.localStorage.setItem(MURAL_REWARD_STORAGE_KEY, '1');
        const credit = tryAddTownHoneyCoins(15, { skipArcadeMultiplier: true });
        if (credit.ok) {
          setFirstRewardClaimed(true);
          rewardedNow = true;
          appliedRewardCoins = credit.appliedDelta;
        } else {
          rewardCreditFailed = true;
          try {
            window.localStorage.removeItem(MURAL_REWARD_STORAGE_KEY);
          } catch {
            // Ignore rollback storage failure
          }
        }
      } catch {
        rewardCreditFailed = true;
      }
    }

    if (rewardedNow) {
      showToast(
        `挂画已装裱上客厅墙！首次像素艺术家奖励 +${appliedRewardCoins} 蜜罐币！`,
        'gold',
        'honey'
      );
    } else if (rewardCreditFailed) {
      showToast(
        '挂画已同步挂上客厅墙面，但首次 +15 蜜罐币奖励写入钱包失败（存储空间可能已满），清理空间后重新保存即可补领！',
        'red',
        'warning'
      );
    } else {
      showToast('挂画已同步挂上客厅墙面！回到一楼客厅即可实时欣赏~', 'green', 'check');
    }
  };

  const handleUnhangWall = () => {
    clearCustomMural();
    setHasSavedOnWall(false);
    setJustAppliedToCabin(false);
    soundEngine.playClick();
    showToast('已从客厅墙面取下挂画（当前画板内容保留）', 'info', 'decor');
    window.requestAnimationFrame(() => {
      const modalEl = modalRef.current;
      const ownDialog = modalEl?.closest<HTMLElement>('[role="dialog"]') ?? modalEl;
      if (!ownDialog || !ownDialog.isConnected || !isElementTopmostDialog(ownDialog)) return;
      const active = document.activeElement;
      const dropped =
        !active ||
        active === document.body ||
        active === document.documentElement ||
        !active.isConnected ||
        (active instanceof HTMLButtonElement && active.disabled);
      if (!dropped) return;
      const target = saveToWallBtnRef.current ?? modalEl;
      if (target && target.isConnected) target.focus({ preventScroll: true });
    });
  };

  const handleExportPng = () => {
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = 256;
    exportCanvas.height = 256;
    let dataUrl = '';
    try {
      const ctx = exportCanvas.getContext('2d');
      if (!ctx) {
        showToast('导出 PNG 失败，请稍后重试', 'red', 'warning');
        return;
      }
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, 256, 256);

      const scale = 256 / MURAL_SIZE; // 16px per cell
      for (let i = 0; i < MURAL_CELL_COUNT; i++) {
        const col = grid[i];
        if (!col) continue;
        const x = (i % MURAL_SIZE) * scale;
        const y = Math.floor(i / MURAL_SIZE) * scale;
        ctx.fillStyle = col;
        ctx.fillRect(x, y, scale, scale);
      }

      dataUrl = exportCanvas.toDataURL('image/png');
      if (!dataUrl || !dataUrl.startsWith('data:image/png')) {
        showToast('导出 PNG 失败，请稍后重试', 'red', 'warning');
        return;
      }

      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = EDITION.isPureGame
        ? 'furry-town-pixel-mural-256x256.png'
        : 'dongdong-pixel-mural-256x256.png';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      soundEngine.playClick();
      showToast('已导出高清无损 256×256 PNG 图片！', 'green', 'save');
    } catch {
      showToast('导出 PNG 失败，请稍后重试', 'red', 'warning');
    } finally {
      exportCanvas.width = 0;
      exportCanvas.height = 0;
    }
  };

  const paintedPixelCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < grid.length; i++) {
      if (grid[i]) count++;
    }
    return count;
  }, [grid]);

  const activePalette = useMemo(
    () => CURATED_PALETTES.find((p) => p.id === activePaletteId) ?? CURATED_PALETTES[0],
    [activePaletteId]
  );

  const activePaletteIndex = useMemo(
    () => CURATED_PALETTES.findIndex((p) => p.id === activePalette.id) + 1,
    [activePalette.id]
  );

  const activeColorSlotIndex = useMemo(
    () =>
      activePalette.colors.findIndex(
        (c) => c.hex.toLowerCase() === activeColor.toLowerCase()
      ) + 1,
    [activePalette, activeColor]
  );

  if (!open) return null;

  const activeColorName =
    CURATED_COLOR_LABELS[activeColor.toLowerCase()] ?? activeColor.toUpperCase();

  return (
    <div
      data-px-theme="cabin"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 safe-modal-pad [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      role="dialog"
      aria-modal="true"
      aria-label={
        EDITION.isPureGame
          ? '福瑞小屋·像素画板与客厅挂画工坊'
          : '东东小屋·像素画板与客厅挂画工坊'
      }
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
        tabIndex={-1}
        className="px-modal h-[min(95dvh,760px)] max-h-[96dvh] w-full max-w-5xl outline-none [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full"
      >
        {/* Warm Artist-Easel Header (strictly single-line) */}
        <div className="px-modal-head shrink-0 flex-nowrap gap-1.5 px-2.5 py-1.5 sm:gap-2 sm:px-4 sm:py-2 [@media(max-height:480px)]:py-1">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <div className="hidden h-7 w-7 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[#fae094] shadow-[inset_0_2px_0_#fff7d6,inset_0_-2px_0_#b47822] sm:flex">
              <PixelUiIcon name="decor" size={16} />
            </div>
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
              <h2 className="truncate text-sm font-black text-[var(--px-head-fg)] sm:text-lg">
                像素画板工坊
              </h2>
              {!firstRewardClaimed && (
                <span className="px-badge shrink-0 !px-1.5 !text-[10px] sm:!text-[10.5px] tabular-nums">
                  <PixelUiIcon name="sparkle" size={12} />
                  <span>首画 +15</span>
                  <PixelUiIcon name="honey" size={12} />
                </span>
              )}
              {justAppliedToCabin && (
                <span className="px-plate hidden shrink-0 !border-[#14532d] !bg-[#dcfce7] !py-0.5 text-[10px] !text-[#14532d] sm:inline-flex">
                  <PixelUiIcon name="check" size={11} />
                  <span>已同步客厅墙面</span>
                </span>
              )}
              {mirrorMode && (
                <span className="px-plate hidden shrink-0 !border-[#881337] !bg-[#4c0519] !py-0.5 text-[10px] !text-[#fecdd3] sm:inline-flex">
                  <FlipHorizontal2 className="h-3 w-3" />
                  <span>镜像对称中</span>
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭像素画板"
            className="px-close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Status Toast Banner */}
        {statusToast && (
          <div
            role={statusToast.tone === 'red' ? 'alert' : 'status'}
            aria-live={statusToast.tone === 'red' ? 'assertive' : 'polite'}
            className={`flex shrink-0 items-center justify-between gap-2 border-b-2 border-[var(--px-ink)] px-4 py-1 text-xs font-black ${
              statusToast.tone === 'gold'
                ? 'bg-[#fef08a] text-[#451a03]'
                : statusToast.tone === 'green'
                ? 'bg-[#dcfce7] text-[#14532d]'
                : statusToast.tone === 'red'
                ? 'bg-[#fee2e2] text-[#7f1d1d]'
                : 'bg-[#fff5d6] text-[#3b210e]'
            }`}
          >
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <PixelUiIcon name={statusToast.icon} size={14} />
              <span className="truncate">{statusToast.text}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setStatusToast(null);
                window.requestAnimationFrame(() => {
                  const modalEl = modalRef.current;
                  const ownDialog = modalEl?.closest<HTMLElement>('[role="dialog"]') ?? modalEl;
                  if (!ownDialog || !ownDialog.isConnected || !isElementTopmostDialog(ownDialog)) {
                    return;
                  }
                  const active = document.activeElement;
                  const dropped =
                    !active ||
                    active === document.body ||
                    active === document.documentElement ||
                    !active.isConnected ||
                    (active instanceof HTMLButtonElement && active.disabled);
                  if (!dropped) return;
                  const target = editorCanvasRef.current ?? modalEl;
                  if (target && target.isConnected) target.focus({ preventScroll: true });
                });
              }}
              className="px-btn !min-h-0 !px-1 !py-0.5 shrink-0"
              aria-label="关闭提示"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}

        {/* Main Easel Studio Body */}
        <div
          ref={modalBodyRef}
          className="min-h-0 flex-1 overflow-y-auto bg-[#ebd1a1] p-2 text-[var(--px-fg)] [overflow-anchor:none] sm:p-2.5 lg:overflow-clip [@media(max-height:480px)_and_(min-width:640px)]:overflow-clip [@media(max-height:480px)_and_(min-width:640px)]:p-1.5 [@media(max-height:480px)_and_(max-width:639px)]:p-1.5 [[data-px-fullscreen=true]_&]:lg:p-4"
        >
          <div className="grid grid-cols-1 gap-2.5 lg:h-full lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_304px] lg:grid-rows-[minmax(0,1fr)] lg:items-stretch [@media(max-height:480px)_and_(min-width:640px)]:h-full [@media(max-height:480px)_and_(min-width:640px)]:min-h-0 [@media(max-height:480px)_and_(min-width:640px)]:grid-cols-[minmax(0,1fr)_272px] [@media(max-height:480px)_and_(min-width:640px)]:grid-rows-[minmax(0,1fr)] [@media(max-height:480px)_and_(min-width:640px)]:gap-2 [@media(max-height:480px)_and_(min-width:640px)]:items-stretch [[data-px-fullscreen=true]_&]:lg:gap-4 [[data-px-fullscreen=true]_&]:lg:grid-cols-[minmax(0,1fr)_356px]">
            {/* LEFT COLUMN: Toolbar + Interactive 16×16 Canvas + Curated Palettes */}
            <div className="flex min-h-0 flex-col gap-2 lg:h-full [@media(max-height:480px)_and_(min-width:640px)]:h-full [@media(max-height:480px)_and_(min-width:640px)]:gap-1 [@media(max-height:480px)_and_(max-width:639px)]:gap-1 [[data-px-fullscreen=true]_&]:lg:gap-3">
              {/* 5 Tools + Undo / Clear / Grid Toggle */}
              <div className="px-card flex shrink-0 flex-wrap items-center gap-1 p-1.5 [@media(max-height:480px)_and_(min-width:640px)]:flex-nowrap [@media(max-height:480px)_and_(min-width:640px)]:overflow-x-auto [@media(max-height:480px)_and_(min-width:640px)]:p-1 [@media(max-height:480px)_and_(max-width:639px)]:flex-nowrap [@media(max-height:480px)_and_(max-width:639px)]:overflow-x-auto [@media(max-height:480px)_and_(max-width:639px)]:p-1">
                <button
                  type="button"
                  onClick={() => {
                    setTool('brush');
                    soundEngine.playClick();
                  }}
                  aria-label="画笔工具"
                  aria-pressed={tool === 'brush'}
                  data-active={tool === 'brush' ? 'true' : undefined}
                  className={`px-btn shrink-0 whitespace-nowrap text-xs [@media(max-height:480px)_and_(min-width:640px)]:!min-h-[26px] [@media(max-height:480px)_and_(min-width:640px)]:!px-1.5 [@media(max-height:480px)_and_(min-width:640px)]:!py-0.5 [@media(max-height:480px)_and_(min-width:640px)]:!text-[11px] [@media(max-height:480px)_and_(max-width:639px)]:!min-h-[26px] [@media(max-height:480px)_and_(max-width:639px)]:!px-1.5 [@media(max-height:480px)_and_(max-width:639px)]:!py-0.5 [@media(max-height:480px)_and_(max-width:639px)]:!text-[11px] ${tool === 'brush' ? 'px-btn-accent' : ''}`}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>画笔</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTool('fill');
                    soundEngine.playClick();
                  }}
                  aria-label="填充工具"
                  aria-pressed={tool === 'fill'}
                  data-active={tool === 'fill' ? 'true' : undefined}
                  className={`px-btn shrink-0 whitespace-nowrap text-xs [@media(max-height:480px)_and_(min-width:640px)]:!min-h-[26px] [@media(max-height:480px)_and_(min-width:640px)]:!px-1.5 [@media(max-height:480px)_and_(min-width:640px)]:!py-0.5 [@media(max-height:480px)_and_(min-width:640px)]:!text-[11px] [@media(max-height:480px)_and_(max-width:639px)]:!min-h-[26px] [@media(max-height:480px)_and_(max-width:639px)]:!px-1.5 [@media(max-height:480px)_and_(max-width:639px)]:!py-0.5 [@media(max-height:480px)_and_(max-width:639px)]:!text-[11px] ${tool === 'fill' ? 'px-btn-accent' : ''}`}
                >
                  <PaintBucket className="h-3.5 w-3.5" />
                  <span>填充</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTool('eraser');
                    soundEngine.playClick();
                  }}
                  aria-label="橡皮工具"
                  aria-pressed={tool === 'eraser'}
                  data-active={tool === 'eraser' ? 'true' : undefined}
                  className={`px-btn shrink-0 whitespace-nowrap text-xs [@media(max-height:480px)_and_(min-width:640px)]:!min-h-[26px] [@media(max-height:480px)_and_(min-width:640px)]:!px-1.5 [@media(max-height:480px)_and_(min-width:640px)]:!py-0.5 [@media(max-height:480px)_and_(min-width:640px)]:!text-[11px] [@media(max-height:480px)_and_(max-width:639px)]:!min-h-[26px] [@media(max-height:480px)_and_(max-width:639px)]:!px-1.5 [@media(max-height:480px)_and_(max-width:639px)]:!py-0.5 [@media(max-height:480px)_and_(max-width:639px)]:!text-[11px] ${tool === 'eraser' ? 'px-btn-accent' : ''}`}
                >
                  <Eraser className="h-3.5 w-3.5" />
                  <span>橡皮</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTool('eyedropper');
                    soundEngine.playClick();
                  }}
                  aria-label="吸管工具"
                  aria-pressed={tool === 'eyedropper'}
                  data-active={tool === 'eyedropper' ? 'true' : undefined}
                  className={`px-btn shrink-0 whitespace-nowrap text-xs [@media(max-height:480px)_and_(min-width:640px)]:!min-h-[26px] [@media(max-height:480px)_and_(min-width:640px)]:!px-1.5 [@media(max-height:480px)_and_(min-width:640px)]:!py-0.5 [@media(max-height:480px)_and_(min-width:640px)]:!text-[11px] [@media(max-height:480px)_and_(max-width:639px)]:!min-h-[26px] [@media(max-height:480px)_and_(max-width:639px)]:!px-1.5 [@media(max-height:480px)_and_(max-width:639px)]:!py-0.5 [@media(max-height:480px)_and_(max-width:639px)]:!text-[11px] ${tool === 'eyedropper' ? 'px-btn-accent' : ''}`}
                >
                  <Pipette className="h-3.5 w-3.5" />
                  <span>吸管</span>
                </button>

                <button
                  type="button"
                  onClick={toggleMirrorMode}
                  aria-pressed={mirrorMode}
                  title="水平镜像对称绘制与擦除 (快捷键 M)"
                  data-active={mirrorMode ? 'true' : undefined}
                  className={`px-btn shrink-0 whitespace-nowrap text-xs [@media(max-height:480px)_and_(min-width:640px)]:!min-h-[26px] [@media(max-height:480px)_and_(min-width:640px)]:!px-1.5 [@media(max-height:480px)_and_(min-width:640px)]:!py-0.5 [@media(max-height:480px)_and_(min-width:640px)]:!text-[11px] [@media(max-height:480px)_and_(max-width:639px)]:!min-h-[26px] [@media(max-height:480px)_and_(max-width:639px)]:!px-1.5 [@media(max-height:480px)_and_(max-width:639px)]:!py-0.5 [@media(max-height:480px)_and_(max-width:639px)]:!text-[11px] ${
                    mirrorMode
                      ? '!border-[#881337] !bg-[#fecdd3] !bg-none !text-[#881337]'
                      : ''
                  }`}
                >
                  <FlipHorizontal2 className="h-3.5 w-3.5" />
                  <span>镜像对称</span>
                  <span
                    className={`hidden border px-1 text-[10px] leading-tight md:inline [@media(pointer:coarse)]:hidden [@media(max-height:480px)_and_(min-width:640px)]:!hidden ${
                      mirrorMode
                        ? 'border-[#881337] bg-[#881337] text-[#fff1f2]'
                        : 'border-[var(--px-ink)] bg-[#381e0c]/15 text-[var(--px-btn-fg)]'
                    }`}
                  >
                    M
                  </span>
                </button>

                <div className="ml-auto flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowGridLines((g) => !g);
                      soundEngine.playClick();
                    }}
                    title="显示/隐藏网格线"
                    aria-label="显示或隐藏像素网格线"
                    aria-pressed={showGridLines}
                    data-active={showGridLines ? 'true' : undefined}
                    className={`px-btn px-btn-icon shrink-0 [@media(max-height:480px)_and_(min-width:640px)]:!min-h-[26px] [@media(max-height:480px)_and_(min-width:640px)]:!min-w-[26px] [@media(max-height:480px)_and_(min-width:640px)]:!px-1.5 [@media(max-height:480px)_and_(min-width:640px)]:!py-0.5 [@media(max-height:480px)_and_(max-width:639px)]:!min-h-[26px] [@media(max-height:480px)_and_(max-width:639px)]:!min-w-[26px] [@media(max-height:480px)_and_(max-width:639px)]:!px-1.5 [@media(max-height:480px)_and_(max-width:639px)]:!py-0.5 ${showGridLines ? 'px-btn-accent' : ''}`}
                  >
                    <Grid3X3 className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={undoStack.length === 0}
                    title="撤销上一步 (Ctrl+Z)"
                    className="px-btn shrink-0 whitespace-nowrap text-xs disabled:cursor-not-allowed disabled:opacity-45 [@media(max-height:480px)_and_(min-width:640px)]:!min-h-[26px] [@media(max-height:480px)_and_(min-width:640px)]:!px-1.5 [@media(max-height:480px)_and_(min-width:640px)]:!py-0.5 [@media(max-height:480px)_and_(min-width:640px)]:!text-[11px] [@media(max-height:480px)_and_(max-width:639px)]:!min-h-[26px] [@media(max-height:480px)_and_(max-width:639px)]:!px-1.5 [@media(max-height:480px)_and_(max-width:639px)]:!py-0.5 [@media(max-height:480px)_and_(max-width:639px)]:!text-[11px]"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    <span>撤销</span>
                    {undoStack.length > 0 && (
                      <span className="border border-[var(--px-ink)] bg-[#381e0c]/15 px-1 text-[10px] tabular-nums">
                        {undoStack.length}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleClearCanvas}
                    disabled={paintedPixelCount === 0}
                    className="px-btn shrink-0 whitespace-nowrap text-xs !text-[#881337] disabled:cursor-not-allowed disabled:opacity-45 [@media(max-height:480px)_and_(min-width:640px)]:!min-h-[26px] [@media(max-height:480px)_and_(min-width:640px)]:!px-1.5 [@media(max-height:480px)_and_(min-width:640px)]:!py-0.5 [@media(max-height:480px)_and_(min-width:640px)]:!text-[11px] [@media(max-height:480px)_and_(max-width:639px)]:!min-h-[26px] [@media(max-height:480px)_and_(max-width:639px)]:!px-1.5 [@media(max-height:480px)_and_(max-width:639px)]:!py-0.5 [@media(max-height:480px)_and_(max-width:639px)]:!text-[11px]"
                  >
                    <PixelUiIcon name="trash" size={13} />
                    <span>清空</span>
                  </button>
                </div>
              </div>

              {/* Wooden Easel Canvas Stage */}
              <div className="px-card flex min-h-0 flex-1 flex-col items-center justify-center !bg-[#e6c996] p-2 sm:p-2.5 [@media(max-height:480px)_and_(min-width:640px)]:p-1 [@media(max-height:480px)_and_(max-width:639px)]:p-1 [[data-px-fullscreen=true]_&]:lg:p-3.5">
                <div
                  className="relative flex min-h-[240px] w-full flex-1 scroll-mt-2 items-center justify-center lg:min-h-0 [@media(max-height:480px)_and_(min-width:640px)]:min-h-0 [@media(max-height:480px)_and_(max-width:639px)]:min-h-[124px] [@media(max-height:480px)_and_(max-width:639px)]:h-[124px] [@media(max-height:480px)_and_(max-width:639px)]:flex-none"
                  style={{ containerType: 'size' }}
                >
                  <div
                    className="px-fs-expand aspect-square max-h-[336px] max-w-[336px] scroll-mt-2 border-4 border-[var(--px-ink)] bg-[#8b522c] p-1.5 shadow-[inset_0_2px_0_#c98a52,4px_4px_0_rgba(42,23,11,0.55)] [@media(max-height:480px)_and_(min-width:640px)]:border-2 [@media(max-height:480px)_and_(min-width:640px)]:p-1 [@media(max-height:480px)_and_(max-width:639px)]:border-2 [@media(max-height:480px)_and_(max-width:639px)]:p-1"
                    style={{
                      width: 'min(100cqw, 100cqh)',
                      height: 'min(100cqw, 100cqh)',
                    }}
                  >
                    <canvas
                      ref={editorCanvasRef}
                      data-webgl2-ignore="true"
                      width={EDITOR_CANVAS_PX}
                      height={EDITOR_CANVAS_PX}
                      tabIndex={0}
                      role="application"
                      aria-label="16×16 像素画布（方向键移动光标，Space/Enter 绘制，Backspace 擦除）"
                      onFocus={() => {
                        setHoverCell((prev) => prev ?? { col: 0, row: 0 });
                        if (typeof window !== 'undefined' && window.innerWidth >= 1024 && modalBodyRef.current) {
                          modalBodyRef.current.scrollTop = 0;
                        }
                      }}
                      onBlur={() => {
                        finishStroke();
                        setHoverCell(null);
                      }}
                      onKeyDown={handleCanvasKeyDown}
                      onKeyUp={(e) => {
                        if (
                          e.key === ' ' ||
                          e.code === 'Space' ||
                          e.key === 'ArrowUp' ||
                          e.key === 'ArrowDown' ||
                          e.key === 'ArrowLeft' ||
                          e.key === 'ArrowRight'
                        ) {
                          e.preventDefault();
                          e.stopPropagation();
                        }
                      }}
                      onPointerDown={handlePointerDown}
                      onPointerMove={handlePointerMove}
                      onPointerUp={finishStroke}
                      onPointerCancel={finishStroke}
                      onLostPointerCapture={finishStroke}
                      onPointerLeave={() => {
                        setHoverCell(null);
                      }}
                      onContextMenu={(e) => e.preventDefault()}
                      className="block h-full w-full cursor-crosshair touch-none select-none border-2 border-[#2a170b] bg-[#fffdf7] focus-visible:outline-2 focus-visible:outline-[#f59e0b]"
                      style={{ imageRendering: 'pixelated' }}
                    />
                  </div>
                </div>
                <div className="mt-1.5 flex w-full max-w-[460px] shrink-0 items-center justify-between gap-2 text-[11px] font-bold text-[#4a2612] [@media(max-height:480px)_and_(min-width:640px)]:mt-0.5 [@media(max-height:480px)_and_(min-width:640px)]:text-[10px] [@media(max-height:480px)_and_(max-width:639px)]:mt-0.5 [@media(max-height:480px)_and_(max-width:639px)]:text-[10px] [[data-px-fullscreen=true]_&]:max-w-full">
                  <span className="truncate tabular-nums">
                    {hoverCell ? (
                      `坐标 (${hoverCell.col + 1}, ${hoverCell.row + 1})${
                        mirrorMode && tool !== 'eyedropper'
                          ? ` · 镜像 (${MURAL_SIZE - hoverCell.col}, ${hoverCell.row + 1})`
                          : ''
                      }`
                    ) : (
                      <>
                        <span className="md:hidden [@media(pointer:coarse)]:inline">
                          点按拖拽绘制 · 点上方切换工具
                        </span>
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                          左键拖拽绘制 · 右键速擦 · 按 M 切换镜像对称
                        </span>
                      </>
                    )}
                  </span>
                  <span className="shrink-0 tabular-nums">
                    已绘 {paintedPixelCount} / {MURAL_CELL_COUNT}
                  </span>
                </div>
              </div>

              {/* 4 Curated Retro Pixel Palettes Quick-Switcher + 16-Color Swatch Strip */}
              <div className="px-card shrink-0 p-2 [@media(max-height:480px)_and_(min-width:640px)]:p-1 [@media(max-height:480px)_and_(max-width:639px)]:p-1 [[data-px-fullscreen=true]_&]:lg:p-2.5">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5 [@media(max-height:480px)_and_(min-width:640px)]:mb-1 [@media(max-height:480px)_and_(min-width:640px)]:flex-nowrap [@media(max-height:480px)_and_(min-width:640px)]:gap-1 [@media(max-height:480px)_and_(max-width:639px)]:mb-1 [@media(max-height:480px)_and_(max-width:639px)]:gap-1">
                  <div className="flex flex-wrap items-center gap-1 [@media(max-height:480px)_and_(min-width:640px)]:min-w-0 [@media(max-height:480px)_and_(min-width:640px)]:flex-nowrap [@media(max-height:480px)_and_(min-width:640px)]:overflow-x-auto [@media(max-height:480px)_and_(min-width:640px)]:no-scrollbar [@media(max-height:480px)_and_(max-width:639px)]:grid [@media(max-height:480px)_and_(max-width:639px)]:w-full [@media(max-height:480px)_and_(max-width:639px)]:grid-cols-4">
                    <span className="mr-0.5 inline-flex shrink-0 items-center gap-1 text-[11px] font-black text-[#3b210e] [@media(max-width:420px)]:hidden [@media(max-height:480px)_and_(max-width:639px)]:hidden">
                      <Palette className="h-3.5 w-3.5 text-amber-800" />
                    </span>
                    {CURATED_PALETTES.map((pal) => {
                      const isCurrent = pal.id === activePalette.id;
                      return (
                        <button
                          key={pal.id}
                          type="button"
                          data-active={isCurrent ? 'true' : undefined}
                          aria-pressed={isCurrent}
                          onClick={() => {
                            setActivePaletteId(pal.id);
                            soundEngine.playClick();
                          }}
                          className="px-tab shrink-0 whitespace-nowrap !px-2 !py-1 !text-[11px] [@media(max-height:480px)_and_(min-width:640px)]:!min-h-[22px] [@media(max-height:480px)_and_(min-width:640px)]:!px-1.5 [@media(max-height:480px)_and_(min-width:640px)]:!py-0.5 [@media(max-height:480px)_and_(min-width:640px)]:!text-[10px] [@media(max-height:480px)_and_(max-width:639px)]:min-w-0 [@media(max-height:480px)_and_(max-width:639px)]:justify-center [@media(max-height:480px)_and_(max-width:639px)]:!min-h-[22px] [@media(max-height:480px)_and_(max-width:639px)]:!px-1 [@media(max-height:480px)_and_(max-width:639px)]:!py-0.5 [@media(max-height:480px)_and_(max-width:639px)]:!text-[10px]"
                        >
                          <PixelUiIcon name={pal.icon} size={11} />
                          <span>{pal.name}</span>
                          <span className="hidden items-center gap-0.5 sm:inline-flex [@media(max-height:480px)_and_(min-width:640px)]:!hidden">
                            {pal.preview.map((hex, i) => (
                              <span
                                key={i}
                                className="inline-block h-2 w-2 border border-[#2a170b]"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 text-[11px] font-bold text-[#3b210e] [@media(max-height:480px)_and_(min-width:640px)]:gap-1 [@media(max-height:480px)_and_(min-width:640px)]:text-[10px] [@media(max-height:480px)_and_(max-width:639px)]:gap-1 [@media(max-height:480px)_and_(max-width:639px)]:text-[10px]">
                    <span className="hidden items-center gap-1 border border-[var(--px-ink)] bg-[#fae094] px-1.5 py-[1px] text-[10px] font-black tabular-nums text-[#381e0c] sm:inline-flex [@media(max-height:480px)_and_(min-width:640px)]:!hidden">
                      <span>色板 {activePaletteIndex}/{CURATED_PALETTES.length}</span>
                      <span>·</span>
                      <span>
                        {activeColorSlotIndex > 0
                          ? `#${String(activeColorSlotIndex).padStart(2, '0')}/${activePalette.colors.length}`
                          : `${activePalette.colors.length} 色`}
                      </span>
                    </span>
                    <span
                      className="inline-block h-4 w-4 shrink-0 border-2 border-[var(--px-ink)] [@media(max-height:480px)_and_(min-width:640px)]:h-3.5 [@media(max-height:480px)_and_(min-width:640px)]:w-3.5 [@media(max-height:480px)_and_(max-width:639px)]:h-3.5 [@media(max-height:480px)_and_(max-width:639px)]:w-3.5"
                      style={{ backgroundColor: activeColor }}
                    />
                    <span className="whitespace-nowrap">{activeColorName}</span>
                    <span className="font-mono text-[10px] tabular-nums opacity-80 [@media(max-height:480px)_and_(min-width:640px)]:hidden [@media(max-height:480px)_and_(max-width:639px)]:hidden">
                      {activeColor.toUpperCase()}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-8 gap-1 min-[480px]:grid-cols-[repeat(16,minmax(0,1fr))] [[data-px-fullscreen=true]_&]:lg:gap-1.5">
                  {activePalette.colors.map(({ hex, label }) => {
                    const selected = activeColor.toLowerCase() === hex.toLowerCase();
                    return (
                      <button
                        key={`${activePalette.id}-${hex}`}
                        type="button"
                        title={`${label} (${hex.toUpperCase()})`}
                        aria-label={`选择颜色 ${label} ${hex.toUpperCase()}`}
                        aria-pressed={selected}
                        onClick={() => {
                          setActiveColor(hex);
                          if (tool === 'eraser' || tool === 'eyedropper') {
                            setTool('brush');
                          }
                          soundEngine.playClick();
                        }}
                        style={{ backgroundColor: hex }}
                        className={`h-6 w-full cursor-pointer border-2 transition-transform sm:h-7 [@media(max-height:480px)_and_(min-width:640px)]:h-5 [@media(max-height:480px)_and_(max-width:639px)]:h-5 [[data-px-fullscreen=true]_&]:lg:h-8 ${
                          selected
                            ? 'z-10 scale-110 border-[var(--px-ink)] outline-2 outline-[#facc15]'
                            : 'border-[#593318]/55 hover:scale-105 hover:border-[var(--px-ink)]'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Live Living Room Wall Preview + 4 Starter Templates + Pinned Save Footer */}
            <div className="flex flex-col gap-1.5 lg:h-full lg:min-h-0 [@media(max-height:480px)_and_(min-width:640px)]:h-full [@media(max-height:480px)_and_(min-width:640px)]:min-h-0 [@media(max-height:480px)_and_(min-width:640px)]:gap-1 [[data-px-fullscreen=true]_&]:lg:gap-2.5">
              <div className="flex flex-col gap-1.5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-0.5 [@media(max-height:480px)_and_(min-width:640px)]:min-h-0 [@media(max-height:480px)_and_(min-width:640px)]:flex-1 [@media(max-height:480px)_and_(min-width:640px)]:overflow-y-auto [@media(max-height:480px)_and_(min-width:640px)]:pr-0.5 [@media(max-height:480px)_and_(min-width:640px)]:gap-1 [[data-px-fullscreen=true]_&]:lg:gap-2.5">
                {/* Live Miniature Living Room Wall Preview */}
                <div className="px-card shrink-0 p-1.5 [@media(max-height:480px)_and_(min-width:640px)]:p-1 [[data-px-fullscreen=true]_&]:lg:p-2.5">
                  <div className="mb-1 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-black text-[#3b210e]">
                      <PixelUiIcon name="decor" size={14} />
                      <span>客厅墙面挂画实时预览</span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 border-2 border-[var(--px-ink)] px-1.5 py-0.5 text-[10px] font-black ${
                        justAppliedToCabin
                          ? 'bg-[#1b7042] text-[#fffbeb]'
                          : hasSavedOnWall && !hasUnsavedChanges
                          ? 'bg-[#dcfce7] text-[#14532d]'
                          : hasSavedOnWall && hasUnsavedChanges
                          ? 'bg-[#fae094] text-[#381e0c]'
                          : 'bg-[#fef3c7] text-[#78350f]'
                      }`}
                    >
                      {justAppliedToCabin && <PixelUiIcon name="check" size={10} />}
                      <span>
                        {justAppliedToCabin
                          ? '刚刚已同步上墙'
                          : hasSavedOnWall && !hasUnsavedChanges
                          ? '已挂墙展示'
                          : hasSavedOnWall && hasUnsavedChanges
                          ? '待同步更新'
                          : '待挂墙'}
                      </span>
                    </span>
                  </div>
                  <div className="flex justify-center overflow-hidden border-2 border-[var(--px-ink)] bg-[#f3dfc0]">
                    <canvas
                      ref={previewCanvasRef}
                      width={224}
                      height={148}
                      className="block aspect-[224/148] h-[96px] w-auto max-w-full [@media(max-height:480px)_and_(min-width:640px)]:h-[78px] [[data-px-fullscreen=true]_&]:lg:h-[180px]"
                      style={{ imageRendering: 'pixelated' }}
                    />
                  </div>
                  <p className="mt-1 text-[10px] leading-tight font-semibold text-[#6b4222] [text-wrap:pretty] [@media(max-height:480px)_and_(min-width:640px)]:hidden">
                    保存后自动装裱进金边橡木画框，挂于一楼客厅床头墙面！
                  </p>
                </div>

                {/* 4 Built-in Starter Templates */}
                <div className="px-card shrink-0 p-1.5 [@media(max-height:480px)_and_(min-width:640px)]:p-1 [[data-px-fullscreen=true]_&]:lg:p-2.5">
                  <div className="mb-1 flex items-center justify-between [@media(max-height:480px)_and_(min-width:640px)]:mb-0.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-black text-[#3b210e] [@media(max-height:480px)_and_(min-width:640px)]:text-[11px]">
                      <PixelUiIcon name="sparkle" size={14} />
                      <span>4 款像素入门模板</span>
                    </span>
                    <span className="text-[10px] font-bold text-[#754a26]">点击载入</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 [@media(max-height:480px)_and_(min-width:640px)]:gap-1">
                    {MURAL_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleApplyTemplate(tpl)}
                        className="flex cursor-pointer items-center gap-1.5 border-2 border-[var(--px-ink)] bg-[#f6e6c4] p-1 text-left transition-all hover:bg-[#fae094] [@media(max-height:480px)_and_(min-width:640px)]:gap-1 [@media(max-height:480px)_and_(min-width:640px)]:p-0.5"
                      >
                        <TemplateThumb template={tpl} />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-black text-[#3b210e] [@media(max-height:480px)_and_(min-width:640px)]:text-[11px]">
                            {tpl.name}
                          </div>
                          <div className="text-[10px] font-semibold tabular-nums text-[#754a26] [@media(max-height:480px)_and_(min-width:640px)]:hidden">16×16 像素</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Compact Action Footer (in-flow on <lg, pinned via flex column on lg+) */}
              <div className="flex shrink-0 flex-col gap-1 border-t-2 border-[#b88246]/55 bg-[#ebd1a1] pt-1.5 [@media(max-height:480px)_and_(min-width:640px)]:grid [@media(max-height:480px)_and_(min-width:640px)]:grid-cols-2 [@media(max-height:480px)_and_(min-width:640px)]:gap-1 [@media(max-height:480px)_and_(min-width:640px)]:pt-1">
                <button
                  ref={saveToWallBtnRef}
                  type="button"
                  onClick={handleSaveToWall}
                  className={`px-btn w-full min-w-0 py-1.5 text-sm [@media(max-height:480px)_and_(min-width:640px)]:!min-h-[26px] [@media(max-height:480px)_and_(min-width:640px)]:!px-1.5 [@media(max-height:480px)_and_(min-width:640px)]:!py-0.5 [@media(max-height:480px)_and_(min-width:640px)]:!text-[10.5px] ${
                    justAppliedToCabin
                      ? '!bg-[#1b7042] !bg-none !text-[#fffbeb]'
                      : 'px-btn-accent'
                  }`}
                >
                  <PixelUiIcon name={justAppliedToCabin ? 'check' : 'save'} size={16} />
                  <span className="truncate">
                    {justAppliedToCabin
                      ? '已同步挂至客厅墙面！'
                      : hasSavedOnWall && hasUnsavedChanges
                      ? '同步更新客厅墙面挂画'
                      : '挂到客厅墙上 (保存)'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleExportPng}
                  className="px-btn w-full min-w-0 py-1 text-xs [@media(max-height:480px)_and_(min-width:640px)]:!min-h-[26px] [@media(max-height:480px)_and_(min-width:640px)]:!px-1.5 [@media(max-height:480px)_and_(min-width:640px)]:!py-0.5 [@media(max-height:480px)_and_(min-width:640px)]:!text-[10.5px]"
                >
                  <Download className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">导出高清 256×256 PNG</span>
                </button>

                {hasSavedOnWall && (
                  <button
                    type="button"
                    onClick={handleUnhangWall}
                    className="flex w-full cursor-pointer items-center justify-center gap-1.5 border-2 border-[#b88246] bg-[#f6e6c4] px-3 py-1 text-[11px] font-bold text-[#6b4222] hover:bg-[#ebd1a1] hover:text-[#3b210e] [@media(max-height:480px)_and_(min-width:640px)]:col-span-2 [@media(max-height:480px)_and_(min-width:640px)]:py-0.5 [@media(max-height:480px)_and_(min-width:640px)]:text-[10px]"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>暂时取下客厅墙面挂画</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
