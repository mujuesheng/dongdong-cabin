import { useEffect, useState } from 'react';
import { Keyboard, Mouse, RotateCcw, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import {
  DEFAULT_KEYBINDS,
  DUNGEON_ACTIONS,
  PRESET_RIGHT_CLICK_DASH,
  cloneKeybinds,
  formatInputCode,
  normalizeKeyboardEvent,
  normalizeMouseButton,
  rebindAction,
  type DungeonActionId,
  type KeybindMap,
} from '../lib/keybinds';
import { soundEngine } from '../lib/sound';

interface KeybindSettingsModalProps {
  keybinds: KeybindMap;
  onChange: (next: KeybindMap) => void;
  onOpenTouchLayout?: () => void;
  onClose: () => void;
}

export function KeybindSettingsModal({
  keybinds,
  onChange,
  onOpenTouchLayout,
  onClose,
}: KeybindSettingsModalProps) {
  const [listening, setListening] = useState<{
    actionId: DungeonActionId;
    slotIndex: 0 | 1;
  } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!listening) {
      const handleEscClose = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
        }
      };
      window.addEventListener('keydown', handleEscClose);
      return () => window.removeEventListener('keydown', handleEscClose);
    }

    let armed = false;
    const armTimer = window.setTimeout(() => {
      armed = true;
    }, 30);

    const applyBind = (code: string) => {
      const { next, conflictLabel } = rebindAction(
        keybinds,
        listening.actionId,
        listening.slotIndex,
        code
      );
      const targetMeta = DUNGEON_ACTIONS.find((a) => a.id === listening.actionId);
      onChange(next);
      setListening(null);
      soundEngine.playClick();
      if (conflictLabel) {
        setNotice(
          `已将「${targetMeta?.label}」设为 ${formatInputCode(code)}，并自动解除了与「${conflictLabel}」的键位冲突`
        );
      } else {
        setNotice(`已将「${targetMeta?.label}」设为 ${formatInputCode(code)}`);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setListening(null);
        setNotice('已取消本次按键绑定');
        return;
      }
      if (['1', '2', '3', '4', '5', '6'].includes(e.key)) {
        setNotice('数字键 1-6 固定用于切换武器栏，请选择其他键盘按键或鼠标按键');
        return;
      }
      const code = normalizeKeyboardEvent(e);
      if (code) applyBind(code);
    };

    const onMouseDown = (e: MouseEvent) => {
      if (!armed) return;
      e.preventDefault();
      e.stopPropagation();
      const code = normalizeMouseButton(e.button);
      if (code) applyBind(code);
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('mousedown', onMouseDown, true);
    window.addEventListener('contextmenu', onContextMenu, true);

    return () => {
      window.clearTimeout(armTimer);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('mousedown', onMouseDown, true);
      window.removeEventListener('contextmenu', onContextMenu, true);
    };
  }, [listening, keybinds, onChange, onClose]);

  const handleClearSlot = (actionId: DungeonActionId, slotIndex: 0 | 1) => {
    const slots = keybinds[actionId];
    // Prevent clearing the only remaining binding on an action
    const otherSlot = slots[slotIndex === 0 ? 1 : 0];
    if (!otherSlot) {
      setNotice('每个动作至少需要保留 1 个按键，可直接点击按钮重新绑定');
      return;
    }
    const { next } = rebindAction(keybinds, actionId, slotIndex, null);
    onChange(next);
    soundEngine.playClick();
    setNotice('已清除该备用键位');
  };

  const applyPreset = (preset: KeybindMap, message: string) => {
    setListening(null);
    onChange(cloneKeybinds(preset));
    soundEngine.playClick();
    setNotice(message);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border-2 border-slate-500/80 bg-slate-950/95 text-slate-100 shadow-[0_0_40px_rgba(56,189,248,0.22)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-400/50 bg-sky-500/15 text-sky-300">
              <Keyboard className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-black tracking-wide text-white">
                自定义地牢键位设置
              </h2>
              <p className="text-[11px] text-slate-400">
                支持绑定任意键盘按键以及鼠标左/中/右键与侧键（更改实时自动保存）
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            className="rounded-lg border border-slate-700 bg-slate-800/80 p-1.5 text-slate-300 transition hover:border-slate-500 hover:text-white"
            aria-label="关闭键位设置"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Presets & Live Listening Banner */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/50 px-5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                applyPreset(
                  PRESET_RIGHT_CLICK_DASH,
                  '已切换「鼠标右键冲刺」推荐方案（灵魂冲击波已设为 Q / U）'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/60 bg-sky-500/15 px-3 py-1.5 text-xs font-black text-sky-200 transition hover:bg-sky-500/25"
            >
              <Mouse className="h-3.5 w-3.5" />
              一键：鼠标右键冲刺
            </button>
            <button
              type="button"
              onClick={() => applyPreset(DEFAULT_KEYBINDS, '已恢复默认地牢键位配置')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-bold text-slate-300 transition hover:border-slate-500 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              恢复默认
            </button>
            {onOpenTouchLayout && (
              <button
                type="button"
                onClick={onOpenTouchLayout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/70 bg-cyan-500/18 px-3 py-1.5 text-xs font-black text-cyan-100 transition hover:bg-cyan-500/30"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-300" />
                自定义摇杆与触控按键
              </button>
            )}
          </div>
          <span className="text-[11px] text-slate-400">
            武器切换：<b className="text-slate-200">1-6</b> 或 <b className="text-slate-200">鼠标滚轮</b>
          </span>
        </div>

        {/* Listening Prompt or Status Notice */}
        {listening ? (
          <div className="flex items-center justify-center gap-2 border-b border-sky-500/40 bg-sky-500/20 px-5 py-2.5 text-xs font-black text-sky-100">
            <Sparkles className="h-4 w-4 animate-pulse text-sky-300" />
            <span>
              正在为「
              {DUNGEON_ACTIONS.find((a) => a.id === listening.actionId)?.label}
              」录制按键 — 请直接按下键盘任意键或点击鼠标左/右/中/侧键（按 Esc 取消）
            </span>
          </div>
        ) : notice ? (
          <div className="border-b border-emerald-500/30 bg-emerald-500/10 px-5 py-2 text-xs font-bold text-emerald-200">
            ✓ {notice}
          </div>
        ) : null}

        {/* Keybind Rows */}
        <div className="flex-1 overflow-y-auto px-5 py-3">
          <div className="mb-2 grid grid-cols-[1fr_126px_126px] items-center gap-2 px-2 text-[11px] font-bold text-slate-400">
            <span>动作说明</span>
            <span className="text-center">主键位</span>
            <span className="text-center">备用键位</span>
          </div>

          <div className="flex flex-col gap-1.5">
            {DUNGEON_ACTIONS.map((action) => {
              const slots = keybinds[action.id];
              return (
                <div
                  key={action.id}
                  className="grid grid-cols-[1fr_126px_126px] items-center gap-2 rounded-xl border border-slate-800/90 bg-slate-900/70 px-3 py-2 transition hover:border-slate-700"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-black text-slate-100">
                      <span>{action.emoji}</span>
                      <span>{action.label}</span>
                    </div>
                    <div className="truncate text-[10px] text-slate-400">{action.desc}</div>
                  </div>

                  {([0, 1] as const).map((slotIndex) => {
                    const code = slots[slotIndex];
                    const isListeningThis =
                      listening?.actionId === action.id && listening?.slotIndex === slotIndex;
                    const isMouseCode = code?.startsWith('mouse');

                    return (
                      <div key={slotIndex} className="relative flex items-center">
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setListening({ actionId: action.id, slotIndex });
                          }}
                          className={`w-full rounded-lg border px-2.5 py-1.5 font-mono text-xs font-black transition ${
                            isListeningThis
                              ? 'animate-pulse border-sky-300 bg-sky-500/30 text-white shadow-[0_0_12px_rgba(56,189,248,0.6)]'
                              : code
                              ? isMouseCode
                                ? 'border-fuchsia-400/50 bg-fuchsia-950/50 text-fuchsia-100 hover:border-fuchsia-300'
                                : 'border-slate-600 bg-slate-800 text-slate-100 hover:border-sky-400'
                              : 'border-dashed border-slate-700 bg-slate-900/50 text-slate-500 hover:border-slate-500 hover:text-slate-300'
                          }`}
                        >
                          {isListeningThis ? '按下任意键...' : formatInputCode(code)}
                        </button>
                        {code && slots[slotIndex === 0 ? 1 : 0] && !isListeningThis && (
                          <button
                            type="button"
                            title="清除此键位"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleClearSlot(action.id, slotIndex);
                            }}
                            className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full border border-slate-600 bg-slate-900 text-[10px] text-slate-400 hover:border-rose-400 hover:text-rose-300"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-900/80 px-5 py-3">
          <span className="text-[11px] text-slate-400">
            提示：打开设置时地牢已自动暂停，关闭后立即生效
          </span>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            className="rounded-xl border-2 border-sky-400 bg-sky-500/20 px-4 py-1.5 text-xs font-black text-sky-100 transition hover:bg-sky-500/35"
          >
            完成并返回战斗
          </button>
        </div>
      </div>
    </div>
  );
}
