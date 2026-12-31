import { Component, Fragment, createRef, type ErrorInfo, type ReactNode } from 'react';
import { IS_STATIC_MODE } from '../lib/api';
import { EDITION } from '../lib/editionConfig';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
import { resetFailedLazyComponents } from '../lib/lazyWithRetry';
import { exportCompactSyncCode } from '../lib/saveSyncCodec';
import {
  buildSaveBackupEnvelope,
  DEVICE_CALIBRATED_PREF_KEYS,
  isManagedSaveKey,
} from '../utils/saveIntegrity';

export interface ErrorBoundaryProps {
  children: ReactNode;
  label?: string;
  onReset?: () => void;
  onClose?: () => void;
  compact?: boolean;
  overlay?: boolean;
  resetKey?: string | number | boolean;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  retryCount: number;
  rescueBusy: boolean;
  rescueStatus: string | null;
}

function collectEmergencyBackupJson(): { jsonText: string; keyCount: number } {
  const data: Record<string, string> = {};
  if (typeof window !== 'undefined') {
    try {
      const storage = window.localStorage;
      if (storage) {
        for (let i = 0; i < storage.length; i += 1) {
          const key = storage.key(i);
          if (
            !key ||
            !isManagedSaveKey(key) ||
            key === 'dongdong_demidovich_ai_cfg_v1' ||
            DEVICE_CALIBRATED_PREF_KEYS.has(key) ||
            key.startsWith('furry_town_slot_')
          ) {
            continue;
          }
          const val = storage.getItem(key);
          if (val !== null) {
            data[key] = val;
          }
        }
      }
    } catch {
      // Ignore storage access errors
    }
  }
  return {
    jsonText: buildSaveBackupEnvelope(data),
    keyCount: Object.keys(data).length,
  };
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy copy
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function downloadEmergencyJsonFile(jsonText: string): boolean {
  try {
    const now = new Date();
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate(),
    ).padStart(2, '0')}`;
    const prefix = EDITION.isPureGame
      ? 'furry-town-emergency-save'
      : 'dongdong-cabin-emergency-save';
    const filename = `${prefix}-${stamp}.json`;
    const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    try {
      document.body.appendChild(anchor);
      anchor.click();
    } finally {
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    return true;
  } catch {
    return false;
  }
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    error: null,
    retryCount: 0,
    rescueBusy: false,
    rescueStatus: null,
  };

  private escapeListenerAttached = false;
  private mounted = false;
  private rescueGen = 0;
  private overlayRef = createRef<HTMLDivElement>();
  private hashResetCleanup: (() => void) | null = null;

  private clearPendingHashReset() {
    if (this.hashResetCleanup) {
      this.hashResetCleanup();
      this.hashResetCleanup = null;
    }
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidMount() {
    this.mounted = true;
    this.syncEscapeListener();
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error(`[ErrorBoundary:${this.props.label || '页面模块'}]`, error, errorInfo);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.rescueGen += 1;
      this.clearPendingHashReset();
      resetFailedLazyComponents();
      this.setState((prev) => ({
        hasError: false,
        error: null,
        retryCount: prev.retryCount + 1,
        rescueBusy: false,
        rescueStatus: null,
      }));
    }
    this.syncEscapeListener();
  }

  componentWillUnmount() {
    this.mounted = false;
    this.rescueGen += 1;
    this.clearPendingHashReset();
    if (typeof window !== 'undefined' && this.escapeListenerAttached) {
      window.removeEventListener('keydown', this.handleEscapeKeyDown);
      this.escapeListenerAttached = false;
    }
  }

  private handleEscapeKeyDown = (e: KeyboardEvent) => {
    if (typeof document !== 'undefined' && document.fullscreenElement) return;
    if (e.defaultPrevented || e.repeat || e.isComposing || e.keyCode === 229) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key !== 'Escape') return;
    if (!this.props.overlay || !this.state.hasError) return;
    const dismiss = this.props.onClose || this.props.onReset;
    if (!dismiss) return;
    if (!isElementTopmostDialog(this.overlayRef.current)) return;
    e.preventDefault();
    e.stopPropagation();
    this.rescueGen += 1;
    resetFailedLazyComponents();
    this.setState({ hasError: false, error: null, rescueBusy: false, rescueStatus: null });
    dismiss();
  };

  private syncEscapeListener() {
    if (typeof window === 'undefined') return;
    const shouldListen = Boolean(
      this.props.overlay && this.state.hasError && (this.props.onClose || this.props.onReset)
    );
    if (shouldListen && !this.escapeListenerAttached) {
      window.addEventListener('keydown', this.handleEscapeKeyDown);
      this.escapeListenerAttached = true;
    } else if (!shouldListen && this.escapeListenerAttached) {
      window.removeEventListener('keydown', this.handleEscapeKeyDown);
      this.escapeListenerAttached = false;
    }
  }

  private handleRetry = () => {
    this.rescueGen += 1;
    this.clearPendingHashReset();
    resetFailedLazyComponents();
    this.setState((prev) => ({
      hasError: false,
      error: null,
      retryCount: prev.retryCount + 1,
      rescueBusy: false,
      rescueStatus: null,
    }));
    this.props.onReset?.();
  };

  private handleReturnCabin = () => {
    this.rescueGen += 1;
    this.clearPendingHashReset();
    resetFailedLazyComponents();
    if (this.props.onClose) {
      this.setState({ hasError: false, error: null, rescueBusy: false, rescueStatus: null });
      this.props.onClose();
      return;
    }
    if (this.props.onReset) {
      this.setState({ hasError: false, error: null, rescueBusy: false, rescueStatus: null });
      this.props.onReset();
      return;
    }
    if (typeof window !== 'undefined') {
      const isHashRouted = IS_STATIC_MODE || window.location.hash.startsWith('#/');
      if (isHashRouted) {
        const currentHash = window.location.hash;
        const hashPathname = currentHash.replace(/^#/, '').split(/[?#]/, 1)[0];
        const alreadyAtHashRoot = hashPathname === '' || hashPathname === '/';
        if (!alreadyAtHashRoot) {
          window.location.hash = '#/';
          if (this.props.resetKey === undefined) {
            const resetAfterHash = () => {
              this.clearPendingHashReset();
              if (!this.mounted || this.props.resetKey !== undefined) return;
              this.setState({
                hasError: false,
                error: null,
                rescueBusy: false,
                rescueStatus: null,
              });
            };
            const onHashChange = () => resetAfterHash();
            const fallbackTimer = window.setTimeout(resetAfterHash, 0);
            this.hashResetCleanup = () => {
              window.removeEventListener('hashchange', onHashChange);
              window.clearTimeout(fallbackTimer);
            };
            window.addEventListener('hashchange', onHashChange, { once: true });
          }
        } else {
          if (currentHash !== '' && currentHash !== '#' && currentHash !== '#/') {
            window.location.hash = '#/';
          }
          window.location.reload();
        }
        return;
      }
      if (window.location.protocol === 'file:') {
        window.location.reload();
        return;
      }
      const rawBase =
        (typeof import.meta !== 'undefined' &&
          (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL) ||
        '/';
      const homeBase = rawBase === './' || rawBase === '.' ? '/' : rawBase;
      const normalizedHome = homeBase.endsWith('/') ? homeBase : `${homeBase}/`;
      const normalizedCurrent = window.location.pathname.endsWith('/')
        ? window.location.pathname
        : `${window.location.pathname}/`;
      if (normalizedCurrent !== normalizedHome) {
        window.location.assign(normalizedHome);
      } else {
        window.location.reload();
      }
    }
  };

  private handleExportEmergencySave = async () => {
    if (this.state.rescueBusy || !this.mounted) return;
    const gen = ++this.rescueGen;
    const isStale = () => !this.mounted || this.rescueGen !== gen;
    this.setState({ rescueBusy: true, rescueStatus: '正在打包应急存档码...' });
    try {
      const result = await exportCompactSyncCode();
      if (isStale()) return;
      const copied = await copyTextSafe(result.code);
      if (isStale()) return;
      if (copied) {
        this.setState({
          rescueBusy: false,
          rescueStatus: `已复制应急存档码（${result.keyCount} 项档案 · CRC32 ${result.checksum}）`,
        });
        return;
      }
      const { jsonText, keyCount } = collectEmergencyBackupJson();
      const downloaded = downloadEmergencyJsonFile(jsonText);
      if (isStale()) return;
      this.setState({
        rescueBusy: false,
        rescueStatus: downloaded
          ? `剪贴板受限，已自动下载应急存档 JSON 文件（${keyCount} 项档案）`
          : '剪贴板与文件下载均被拦截，请刷新后进入存档备份舱导出。',
      });
    } catch {
      if (isStale()) return;
      const { jsonText, keyCount } = collectEmergencyBackupJson();
      const downloaded = downloadEmergencyJsonFile(jsonText);
      if (isStale()) return;
      this.setState({
        rescueBusy: false,
        rescueStatus: downloaded
          ? `已切换下载应急存档 JSON 文件（${keyCount} 项档案）`
          : '应急导出失败，你的本地存档仍保存在本机存储中。',
      });
    }
  };

  render() {
    if (!this.state.hasError) {
      return <Fragment key={this.state.retryCount}>{this.props.children}</Fragment>;
    }

    const homeName = EDITION.isPureGame ? '小镇' : '小屋';
    const { label = `${homeName}场景`, compact = false, overlay = false } = this.props;
    const { rescueBusy, rescueStatus } = this.state;
    const errVal: unknown = this.state.error;
    const rawMessage =
      typeof errVal === 'string'
        ? errVal.trim()
        : errVal && typeof (errVal as { message?: unknown }).message === 'string'
          ? (errVal as { message: string }).message.trim()
          : '';
    const isChunkError =
      /loading chunk|failed to fetch dynamically imported module|importing a module script failed|lazy chunk load timed out/i.test(
        rawMessage,
      );
    const isWebGLError = /webgl|three|context/i.test(rawMessage);

    const hintText = isChunkError
      ? '模块资源加载被临时打断，点一下重新尝试即可恢复。'
      : isWebGLError
        ? `3D 魔法渲染上下文刚刚打了个盹，重试或返回${homeName}即可恢复。`
        : `刚刚遇到了一点意外波动，别担心，你的${homeName}进度与存档完好无损。`;

    const containerClass = overlay
      ? 'safe-modal-pad fixed inset-0 z-[95] flex items-center justify-center overflow-y-auto bg-[#140c07]/80 backdrop-blur-xs'
      : compact
        ? 'mx-auto flex w-full max-w-md items-center justify-center p-3'
        : 'mx-auto flex h-full min-h-[55vh] w-full items-center justify-center p-4 sm:p-6';

    return (
      <div
        ref={overlay ? this.overlayRef : undefined}
        data-px-theme="cabin"
        className={containerClass}
        role={overlay ? 'dialog' : 'alert'}
        aria-modal={overlay ? 'true' : undefined}
        aria-label={overlay ? `${label}异常提示` : undefined}
        aria-live={overlay ? undefined : 'polite'}
      >
        <div
          data-px-theme="cabin"
          role={overlay ? 'alert' : undefined}
          aria-live={overlay ? 'polite' : undefined}
          className={`stardew-wood relative my-auto max-h-full w-full overflow-y-auto ${
            compact ? 'max-w-sm rounded-xl p-4' : 'max-w-md rounded-2xl p-6'
          } text-center`}
        >
          <div className="mb-3 flex flex-col items-center gap-2">
            <div className="stardew-tag inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold tracking-wide">
              <span>{label}</span>
            </div>
            <h2
              className={`font-black tracking-tight text-[#3d2210] ${
                compact ? 'text-base' : 'text-xl'
              }`}
            >
              魔法水晶波动了一下
            </h2>
          </div>

          <p className={`leading-relaxed text-[#5c361a] ${compact ? 'text-xs' : 'text-sm'}`}>
            「<span className="font-bold text-[#3d2210]">{label}</span>」暂时没能顺利展开。
            {hintText}
          </p>

          {rawMessage && (
            <div className="mt-3 rounded-lg border-2 border-[#b98345]/70 bg-[#fff7e2]/90 px-3 py-2 text-left font-mono text-[11px] leading-snug text-[#6e4120] break-all">
              {rawMessage.length > 140 ? `${rawMessage.slice(0, 140)}…` : rawMessage}
            </div>
          )}

          {rescueStatus && (
            <div className="mt-3 rounded-lg border-2 border-[#593318] bg-[#fef3c7] px-3 py-1.5 text-xs font-bold text-[#3d2210]">
              {rescueStatus}
            </div>
          )}

          <div
            className={`mt-5 flex flex-wrap items-center justify-center ${
              compact ? 'gap-2' : 'gap-3'
            }`}
          >
            <button
              type="button"
              onClick={this.handleRetry}
              className={`stardew-btn cursor-pointer rounded-xl font-extrabold ${
                compact ? 'px-3.5 py-1.5 text-xs' : 'px-4 py-2 text-sm'
              }`}
            >
              重新尝试
            </button>
            <button
              type="button"
              onClick={this.handleReturnCabin}
              className={`cursor-pointer rounded-xl border-2 border-[#593318] bg-[#fff5d6] font-extrabold text-[#3d2210] shadow-[0_3px_0_0_#593318] transition hover:bg-[#ffefc2] active:translate-y-0.5 active:shadow-[0_1px_0_0_#593318] ${
                compact ? 'px-3.5 py-1.5 text-xs' : 'px-4 py-2 text-sm'
              }`}
            >
              关闭/返回{homeName}
            </button>
            <button
              type="button"
              disabled={rescueBusy}
              onClick={() => {
                void this.handleExportEmergencySave();
              }}
              className={`cursor-pointer rounded-xl border-2 border-[#593318] bg-[#fef3c7] font-extrabold text-[#3d2210] shadow-[0_3px_0_0_#593318] transition hover:bg-[#fde68a] active:translate-y-0.5 active:shadow-[0_1px_0_0_#593318] disabled:cursor-not-allowed disabled:opacity-60 ${
                compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-xs'
              }`}
            >
              {rescueBusy ? '正在导出...' : '导出应急存档码'}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
