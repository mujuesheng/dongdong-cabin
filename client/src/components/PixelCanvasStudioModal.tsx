import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Eraser,
  FlipHorizontal2,
  Frame,
  Grid3X3,
  PaintBucket,
  Palette,
  Pencil,
  Pipette,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  MURAL_CELL_COUNT,
  MURAL_PALETTE,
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
import { soundEngine } from '../lib/sound';
import { addTownHoneyCoins } from '../lib/townEconomy';

type CanvasTool = 'brush' | 'fill' | 'eraser' | 'eyedropper';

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

/** Crisp 32x32 pixel preview thumbnail for starter template buttons (zero shadowBlur). */
function TemplateThumb({ template }: { template: MuralTemplate }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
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
      className="h-9 w-9 shrink-0 rounded-md border border-[#b8864b] bg-[#fffaf0]"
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
  const [activeColor, setActiveColor] = useState<string>('#f97316');
  const [tool, setTool] = useState<CanvasTool>('brush');
  const [mirrorMode, setMirrorMode] = useState<boolean>(false);
  const [showGridLines, setShowGridLines] = useState<boolean>(true);
  const [undoStack, setUndoStack] = useState<string[][]>([]);
  const [hoverCell, setHoverCell] = useState<{ col: number; row: number } | null>(null);
  const [hasSavedOnWall, setHasSavedOnWall] = useState<boolean>(false);
  const [firstRewardClaimed, setFirstRewardClaimed] = useState<boolean>(false);
  const [statusToast, setStatusToast] = useState<{ text: string; tone: 'gold' | 'green' | 'info' } | null>(
    null
  );

  const editorCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Refs for smooth drag-painting without stale closures
  const gridRef = useRef<string[]>(grid);
  gridRef.current = grid;
  const isDrawingRef = useRef<boolean>(false);
  const dragModeRef = useRef<'paint' | 'erase'>('paint');
  const lastCellRef = useRef<{ col: number; row: number } | null>(null);
  const strokeSnapshotRef = useRef<string[] | null>(null);
  const strokeMutatedRef = useRef<boolean>(false);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, tone: 'gold' | 'green' | 'info' = 'info') => {
    setStatusToast({ text, tone });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setStatusToast(null);
      toastTimerRef.current = null;
    }, 3600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Load persisted mural & reward state whenever modal opens
  useEffect(() => {
    if (!open) return;
    const saved = loadCustomMural();
    setGrid(saved ?? createEmptyMuralGrid());
    setHasSavedOnWall(Boolean(saved));
    setUndoStack([]);
    setHoverCell(null);
    setStatusToast(null);
    try {
      setFirstRewardClaimed(Boolean(window.localStorage.getItem(MURAL_REWARD_STORAGE_KEY)));
    } catch {
      setFirstRewardClaimed(false);
    }
  }, [open]);

  const pushUndoSnapshot = useCallback((snapshot: string[]) => {
    setUndoStack((prev) => {
      const next = [...prev, snapshot];
      return next.length > MAX_UNDO_STEPS ? next.slice(next.length - MAX_UNDO_STEPS) : next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setGrid(last);
      soundEngine.playClick();
      return prev.slice(0, -1);
    });
  }, []);

  // ESC to close & Ctrl+Z / Cmd+Z to Undo
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, handleUndo]);

  // Render the main 16×16 interactive pixel editor canvas (zero shadowBlur!)
  useEffect(() => {
    if (!open) return;
    const canvas = editorCanvasRef.current;
    if (!canvas) return;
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

    // 3. Center vertical symmetry axis guide when Mirror Mode is ON
    if (mirrorMode) {
      const midX = (MURAL_SIZE / 2) * EDITOR_CELL_PX;
      for (let y = 2; y < EDITOR_CANVAS_PX; y += 10) {
        ctx.fillStyle = '#e11d48';
        ctx.fillRect(midX - 1, y, 2, 5);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(midX, y, 1, 5);
      }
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
        ctx.strokeStyle = primary ? '#3d2210' : '#e11d48';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, EDITOR_CELL_PX - 2, EDITOR_CELL_PX - 2);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 2.5, y + 2.5, EDITOR_CELL_PX - 5, EDITOR_CELL_PX - 5);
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

  // Render live miniature "🖼️ 客厅墙面挂画实时预览" (zero shadowBlur!)
  useEffect(() => {
    if (!open) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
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
      if (rect.width <= 0 || rect.height <= 0) return null;
      const col = Math.floor(((e.clientX - rect.left) / rect.width) * MURAL_SIZE);
      const row = Math.floor(((e.clientY - rect.top) / rect.height) * MURAL_SIZE);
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
      e.preventDefault();
      const cell = getCellFromPointer(e);
      if (!cell) return;

      setHoverCell(cell);

      // Right-click acts as instant eraser regardless of current tool
      if (e.button === 2) {
        e.currentTarget.setPointerCapture(e.pointerId);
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
          showToast(`💧 已吸取颜色 ${picked.toUpperCase()}，自动切换回画笔`, 'info');
        } else {
          showToast('💧 该格子为透明空白，请点击已涂色像素取色', 'info');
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
      e.currentTarget.setPointerCapture(e.pointerId);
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

  const finishStroke = useCallback(() => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastCellRef.current = null;
    if (strokeMutatedRef.current && strokeSnapshotRef.current) {
      pushUndoSnapshot(strokeSnapshotRef.current);
    }
    strokeSnapshotRef.current = null;
    strokeMutatedRef.current = false;
  }, [pushUndoSnapshot]);

  const handleApplyTemplate = (tpl: MuralTemplate) => {
    pushUndoSnapshot([...grid]);
    const next = [...tpl.grid];
    gridRef.current = next;
    setGrid(next);
    soundEngine.playClick();
    showToast(`✨ 已载入模板「${tpl.emoji} ${tpl.name}」，可自由二创修改！`, 'info');
  };

  const handleClearCanvas = () => {
    if (!hasAnyPixel(grid)) return;
    pushUndoSnapshot([...grid]);
    const empty = createEmptyMuralGrid();
    gridRef.current = empty;
    setGrid(empty);
    soundEngine.playClick();
    showToast('🧹 已清空画布（按 ↩️ 撤销 可恢复）', 'info');
  };

  const handleSaveToWall = () => {
    const painted = hasAnyPixel(grid);
    if (!painted) {
      clearCustomMural();
      setHasSavedOnWall(false);
      soundEngine.playClick();
      showToast('🖼️ 画布为空，已从客厅墙面取下自定义挂画', 'info');
      return;
    }

    saveCustomMural(grid);
    setHasSavedOnWall(true);
    soundEngine.playSecretUnlock();

    let rewardedNow = false;
    try {
      if (!window.localStorage.getItem(MURAL_REWARD_STORAGE_KEY)) {
        window.localStorage.setItem(MURAL_REWARD_STORAGE_KEY, '1');
        addTownHoneyCoins(15);
        setFirstRewardClaimed(true);
        rewardedNow = true;
      }
    } catch {
      // Ignore storage error gracefully
    }

    if (rewardedNow) {
      showToast('🎉 挂画已装裱上客厅墙！首次像素艺术家奖励 +15 🍯 蜜罐币！', 'gold');
    } else {
      showToast('🖼️ 挂画已挂上客厅墙面！回到一楼客厅即可实时欣赏~', 'green');
    }
  };

  const handleUnhangWall = () => {
    clearCustomMural();
    setHasSavedOnWall(false);
    soundEngine.playClick();
    showToast('🖼️ 已从客厅墙面取下挂画（当前画板内容保留）', 'info');
  };

  const handleExportPng = () => {
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = 256;
    exportCanvas.height = 256;
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) return;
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

    const dataUrl = exportCanvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = 'dongdong-pixel-mural-256x256.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    soundEngine.playClick();
    showToast('⬇️ 已导出高清无损 256×256 PNG 图片！', 'green');
  };

  const paintedPixelCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < grid.length; i++) {
      if (grid[i]) count++;
    }
    return count;
  }, [grid]);

  if (!open) return null;

  const activeColorName = MURAL_PALETTE_LABELS[activeColor.toLowerCase()] ?? activeColor.toUpperCase();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs sm:p-5"
      onClick={onClose}
    >
      <div
        className="stardew-wood flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Warm Artist-Easel Header */}
        <div className="flex items-center justify-between gap-3 border-b-2 border-[#c89454] bg-[#f7e1b5] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#593318] bg-[#fff5d6] text-xl">
              🎨
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-black text-[#3d2210] sm:text-lg">
                  东东小屋·像素画板与客厅挂画工坊
                </h2>
                {!firstRewardClaimed && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#c89454] bg-[#fde08d] px-2 py-0.5 text-[11px] font-black text-[#593318]">
                    <Sparkles className="h-3 w-3 text-amber-700" />
                    首画挂墙 +15 🍯
                  </span>
                )}
              </div>
              <p className="text-xs font-semibold text-[#754822]">
                手绘专属 16×16 像素艺术，装裱挂上一楼客厅墙面，或一键导出 256×256 高清 PNG！
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭像素画板"
            className="rounded-lg p-1.5 text-[#593318] hover:bg-[#593318]/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Status Toast Banner */}
        {statusToast && (
          <div
            className={`border-b-2 px-5 py-2 text-xs font-black ${
              statusToast.tone === 'gold'
                ? 'border-[#d97706] bg-[#fef08a] text-[#713f12]'
                : statusToast.tone === 'green'
                ? 'border-[#16a34a] bg-[#dcfce7] text-[#14532d]'
                : 'border-[#c89454] bg-[#fff5d6] text-[#593318]'
            }`}
          >
            {statusToast.text}
          </div>
        )}

        {/* Main Easel Studio Body */}
        <div className="flex-1 overflow-y-auto bg-[#fbf3df] p-4 text-[#3d2210] sm:p-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
            {/* LEFT COLUMN: Toolbar + Interactive 16×16 Canvas + Palette */}
            <div className="flex flex-col gap-3.5">
              {/* 5 Tools + Undo / Clear / Grid Toggle */}
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border-2 border-[#d4a66a] bg-[#fffaf0] p-2">
                <button
                  type="button"
                  onClick={() => {
                    setTool('brush');
                    soundEngine.playClick();
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg border-2 px-2.5 py-1.5 text-xs font-black transition-all ${
                    tool === 'brush'
                      ? 'border-[#593318] bg-[#fde08d] text-[#3d2210] shadow-[0_2px_0_0_#593318]'
                      : 'border-[#e5c799] bg-[#fff5e1] text-[#6b4226] hover:border-[#b8864b]'
                  }`}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>✏️ 画笔</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTool('fill');
                    soundEngine.playClick();
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg border-2 px-2.5 py-1.5 text-xs font-black transition-all ${
                    tool === 'fill'
                      ? 'border-[#593318] bg-[#fde08d] text-[#3d2210] shadow-[0_2px_0_0_#593318]'
                      : 'border-[#e5c799] bg-[#fff5e1] text-[#6b4226] hover:border-[#b8864b]'
                  }`}
                >
                  <PaintBucket className="h-3.5 w-3.5" />
                  <span>🪣 油漆桶填充</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTool('eraser');
                    soundEngine.playClick();
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg border-2 px-2.5 py-1.5 text-xs font-black transition-all ${
                    tool === 'eraser'
                      ? 'border-[#593318] bg-[#fde08d] text-[#3d2210] shadow-[0_2px_0_0_#593318]'
                      : 'border-[#e5c799] bg-[#fff5e1] text-[#6b4226] hover:border-[#b8864b]'
                  }`}
                >
                  <Eraser className="h-3.5 w-3.5" />
                  <span>🧽 橡皮擦</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTool('eyedropper');
                    soundEngine.playClick();
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg border-2 px-2.5 py-1.5 text-xs font-black transition-all ${
                    tool === 'eyedropper'
                      ? 'border-[#593318] bg-[#fde08d] text-[#3d2210] shadow-[0_2px_0_0_#593318]'
                      : 'border-[#e5c799] bg-[#fff5e1] text-[#6b4226] hover:border-[#b8864b]'
                  }`}
                >
                  <Pipette className="h-3.5 w-3.5" />
                  <span>💧 吸管取色</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMirrorMode((m) => !m);
                    soundEngine.playClick();
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg border-2 px-2.5 py-1.5 text-xs font-black transition-all ${
                    mirrorMode
                      ? 'border-[#9f1239] bg-[#fecdd3] text-[#881337] shadow-[0_2px_0_0_#9f1239]'
                      : 'border-[#e5c799] bg-[#fff5e1] text-[#6b4226] hover:border-[#b8864b]'
                  }`}
                >
                  <FlipHorizontal2 className="h-3.5 w-3.5" />
                  <span>🪞 左右镜像{mirrorMode ? '：开' : ''}</span>
                </button>

                <div className="ml-auto flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowGridLines((g) => !g);
                      soundEngine.playClick();
                    }}
                    title="显示/隐藏网格线"
                    className={`inline-flex items-center gap-1 rounded-lg border-2 px-2 py-1.5 text-xs font-bold transition-all ${
                      showGridLines
                        ? 'border-[#8b5a2b] bg-[#f7e1b5] text-[#593318]'
                        : 'border-[#e5c799] bg-[#fff5e1] text-[#8b5a2b]'
                    }`}
                  >
                    <Grid3X3 className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={undoStack.length === 0}
                    title="撤销上一步 (Ctrl+Z)"
                    className="inline-flex items-center gap-1 rounded-lg border-2 border-[#d4a66a] bg-[#fff5e1] px-2.5 py-1.5 text-xs font-black text-[#593318] transition-all hover:border-[#8b5a2b] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    <span>↩️ 撤销</span>
                    {undoStack.length > 0 && (
                      <span className="rounded bg-[#593318]/15 px-1 text-[10px]">
                        {undoStack.length}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleClearCanvas}
                    disabled={paintedPixelCount === 0}
                    className="inline-flex items-center gap-1 rounded-lg border-2 border-[#e5b3a3] bg-[#fff1ee] px-2.5 py-1.5 text-xs font-black text-[#991b1b] transition-all hover:border-[#dc2626] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <span>🧹 清空</span>
                  </button>
                </div>
              </div>

              {/* Wooden Easel Canvas Stage */}
              <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-[#b8864b] bg-[#eed7ad] p-3.5 sm:p-4">
                <div className="rounded-xl border-4 border-[#593318] bg-[#8b522c] p-1.5 shadow-[0_4px_0_0_#3d2210]">
                  <canvas
                    ref={editorCanvasRef}
                    width={EDITOR_CANVAS_PX}
                    height={EDITOR_CANVAS_PX}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={finishStroke}
                    onPointerCancel={finishStroke}
                    onPointerLeave={() => {
                      setHoverCell(null);
                    }}
                    onContextMenu={(e) => e.preventDefault()}
                    className="block h-[272px] w-[272px] cursor-crosshair touch-none select-none rounded-sm border-2 border-[#3d2210] bg-[#fffdf7] sm:h-[320px] sm:w-[320px]"
                    style={{ imageRendering: 'pixelated' }}
                  />
                </div>
                <div className="mt-2.5 flex w-full max-w-[336px] items-center justify-between text-[11px] font-bold text-[#6b4226]">
                  <span>
                    {hoverCell
                      ? `坐标 (${hoverCell.col + 1}, ${hoverCell.row + 1})`
                      : '左键按住拖拽绘制 · 右键快速擦除'}
                  </span>
                  <span>
                    已绘 {paintedPixelCount} / {MURAL_CELL_COUNT} 像素
                  </span>
                </div>
              </div>

              {/* 24-Color Stardew / Neon Palette */}
              <div className="rounded-xl border-2 border-[#d4a66a] bg-[#fffaf0] p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-black text-[#593318]">
                    <Palette className="h-3.5 w-3.5 text-amber-700" />
                    <span>24 色绒谷·霓虹调色盘</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#754822]">
                    <span
                      className="inline-block h-4 w-4 rounded border-2 border-[#593318]"
                      style={{ backgroundColor: activeColor }}
                    />
                    <span>{activeColorName}</span>
                    <span className="font-mono text-[10px] opacity-75">
                      {activeColor.toUpperCase()}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-12">
                  {MURAL_PALETTE.map((hex) => {
                    const selected = activeColor.toLowerCase() === hex.toLowerCase();
                    return (
                      <button
                        key={hex}
                        type="button"
                        title={`${MURAL_PALETTE_LABELS[hex] ?? hex} (${hex.toUpperCase()})`}
                        onClick={() => {
                          setActiveColor(hex);
                          if (tool === 'eraser' || tool === 'eyedropper') {
                            setTool('brush');
                          }
                          soundEngine.playClick();
                        }}
                        style={{ backgroundColor: hex }}
                        className={`h-7 w-full rounded-md border-2 transition-transform ${
                          selected
                            ? 'scale-110 border-[#3d2210] ring-2 ring-[#facc15] ring-offset-1'
                            : 'border-[#593318]/40 hover:scale-105 hover:border-[#3d2210]'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Live Living Room Wall Preview + 4 Starter Templates + Actions */}
            <div className="flex flex-col gap-3.5">
              {/* Live Miniature Living Room Wall Preview */}
              <div className="rounded-xl border-2 border-[#c89454] bg-[#fffaf0] p-3">
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-black text-[#593318]">
                    <Frame className="h-3.5 w-3.5 text-amber-700" />
                    <span>🖼️ 客厅墙面挂画实时预览</span>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                      hasSavedOnWall
                        ? 'bg-[#dcfce7] text-[#166534]'
                        : 'bg-[#fef3c7] text-[#92400e]'
                    }`}
                  >
                    {hasSavedOnWall ? '已挂墙展示' : '待挂墙'}
                  </span>
                </div>
                <div className="overflow-hidden rounded-lg border-2 border-[#593318] bg-[#f3dfc0]">
                  <canvas
                    ref={previewCanvasRef}
                    width={224}
                    height={148}
                    className="block h-auto w-full"
                    style={{ imageRendering: 'pixelated' }}
                  />
                </div>
                <p className="mt-2 text-[11px] font-semibold text-[#754822]">
                  保存后将自动装裱在金边橡木画框中，挂在一楼客厅大床上方墙面！
                </p>
              </div>

              {/* 4 Built-in Starter Templates */}
              <div className="rounded-xl border-2 border-[#d4a66a] bg-[#fffaf0] p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-black text-[#593318]">
                    🌟 4 款可爱像素入门模板
                  </span>
                  <span className="text-[10px] font-bold text-[#8b5a2b]">点击一键载入</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {MURAL_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleApplyTemplate(tpl)}
                      className="flex items-center gap-2 rounded-lg border-2 border-[#e2be8a] bg-[#fff5e1] p-2 text-left transition-all hover:border-[#8b5a2b] hover:bg-[#fde8bc]"
                    >
                      <TemplateThumb template={tpl} />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-black text-[#3d2210]">
                          {tpl.emoji} {tpl.name}
                        </div>
                        <div className="text-[10px] font-semibold text-[#8b5a2b]">16×16 像素</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Primary Action Buttons */}
              <div className="mt-auto flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handleSaveToWall}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#451a03] bg-[#f59e0b] px-4 py-2.5 text-sm font-black text-[#fffbeb] shadow-[0_3px_0_0_#78350f] transition-all hover:bg-[#d97706] active:translate-y-0.5 active:shadow-none"
                >
                  <span>🖼️ 挂到客厅墙上 (保存)</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportPng}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#593318] bg-[#fff5d6] px-4 py-2 text-xs font-black text-[#3d2210] shadow-[0_2px_0_0_#593318] transition-all hover:bg-[#fde08d] active:translate-y-0.5 active:shadow-none"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>⬇️ 导出高清 256×256 PNG</span>
                </button>

                {hasSavedOnWall && (
                  <button
                    type="button"
                    onClick={handleUnhangWall}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#d4a66a] bg-transparent px-3 py-1.5 text-[11px] font-bold text-[#8b5a2b] hover:bg-[#593318]/10 hover:text-[#593318]"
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
