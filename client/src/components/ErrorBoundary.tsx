import { Component, Fragment, type ErrorInfo, type ReactNode } from 'react';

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
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    error: null,
    retryCount: 0,
  };

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error(`[ErrorBoundary:${this.props.label || '页面模块'}]`, error, errorInfo);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: null });
    }
  }

  private handleRetry = () => {
    this.setState((prev) => ({
      hasError: false,
      error: null,
      retryCount: prev.retryCount + 1,
    }));
    this.props.onReset?.();
  };

  private handleReturnCabin = () => {
    this.setState({ hasError: false, error: null });
    if (this.props.onClose) {
      this.props.onClose();
      return;
    }
    if (this.props.onReset) {
      this.props.onReset();
      return;
    }
    if (typeof window !== 'undefined') {
      if (window.location.pathname !== '/') {
        window.location.assign('/');
      } else {
        window.location.reload();
      }
    }
  };

  render() {
    if (!this.state.hasError) {
      return <Fragment key={this.state.retryCount}>{this.props.children}</Fragment>;
    }

    const { label = '小屋场景', compact = false, overlay = false } = this.props;
    const rawMessage = this.state.error?.message?.trim() || '';
    const isChunkError =
      /loading chunk|failed to fetch dynamically imported module|importing a module script failed/i.test(
        rawMessage,
      );
    const isWebGLError = /webgl|three|context/i.test(rawMessage);

    const hintText = isChunkError
      ? '模块资源加载被临时打断，点一下重新尝试即可恢复。'
      : isWebGLError
        ? '3D 魔法渲染上下文刚刚打了个盹，重试或返回小屋即可恢复。'
        : '刚刚遇到了一点意外波动，别担心，你的小屋进度与存档完好无损。';

    const containerClass = overlay
      ? 'fixed inset-0 z-50 flex items-center justify-center bg-[#140c07]/80 p-4 backdrop-blur-xs'
      : compact
        ? 'mx-auto flex w-full max-w-md items-center justify-center p-3'
        : 'mx-auto flex h-full min-h-[55vh] w-full items-center justify-center p-4 sm:p-6';

    return (
      <div className={containerClass} role="alert" aria-live="polite">
        <div
          className={`stardew-wood relative w-full ${
            compact ? 'max-w-sm rounded-xl p-4' : 'max-w-md rounded-2xl p-6'
          } text-center`}
        >
          <div className="mb-3 flex flex-col items-center gap-2">
            <div className="stardew-tag inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold tracking-wide">
              <span>🔮</span>
              <span>{label}</span>
            </div>
            <h2
              className={`font-black tracking-tight text-[#3d2210] ${
                compact ? 'text-base' : 'text-xl'
              }`}
            >
              ✨ 魔法水晶波动了一下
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
              🔄 重新尝试
            </button>
            <button
              type="button"
              onClick={this.handleReturnCabin}
              className={`cursor-pointer rounded-xl border-2 border-[#593318] bg-[#fff5d6] font-extrabold text-[#3d2210] shadow-[0_3px_0_0_#593318] transition hover:bg-[#ffefc2] active:translate-y-0.5 active:shadow-[0_1px_0_0_#593318] ${
                compact ? 'px-3.5 py-1.5 text-xs' : 'px-4 py-2 text-sm'
              }`}
            >
              🏡 关闭/返回小屋
            </button>
          </div>
        </div>
      </div>
    );
  }
}
