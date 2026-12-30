import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ImagePlus, Paperclip, Save } from 'lucide-react';
import { api, isAbortError } from '../lib/api';
import { useApp } from '../context/AppContext';
import type { Category } from '../types';
import { MarkdownRenderer } from '../components/MarkdownRenderer';

const DEFAULT_NOTE_CONTENT = '# 新笔记标题\n\n在这里用 Markdown 记录你的想法...';

interface EditorSnapshot {
  title: string;
  summary: string;
  categoryId: string;
  tagsText: string;
  isPublished: boolean;
  isPinned: boolean;
  content: string;
}

const EMPTY_NEW_SNAPSHOT: EditorSnapshot = {
  title: '',
  summary: '',
  categoryId: '',
  tagsText: '',
  isPublished: true,
  isPinned: false,
  content: DEFAULT_NOTE_CONTENT,
};

export function NoteEditorPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { auth, notify, refreshSettings, registerNavigationGuard } = useApp();

  const [categories, setCategories] = useState<Category[]>([]);
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState(DEFAULT_NOTE_CONTENT);
  const [categoryId, setCategoryId] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [isPublished, setIsPublished] = useState(true);
  const [isPinned, setIsPinned] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState<EditorSnapshot>(EMPTY_NEW_SNAPSHOT);
  const [saving, setSaving] = useState(false);
  const [uploadingInlineImage, setUploadingInlineImage] = useState(false);
  const [uploadingAttachments, setUploadingAttachments] = useState(false);
  const [loadingNote, setLoadingNote] = useState(isEdit);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadRetryTick, setLoadRetryTick] = useState(0);
  const savingRef = useRef(false);
  const mountedRef = useRef(true);
  const editorSessionRef = useRef(0);
  const uploadingInlineImageRef = useRef(false);
  const uploadingAttachmentsRef = useRef(false);
  const contentTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const contentRef = useRef(content);
  contentRef.current = content;
  const isDirtyRef = useRef(false);
  const dirtyGuardPushedRef = useRef(false);
  const allowPopstateRef = useRef(false);
  const pendingSentinelPopRef = useRef(false);
  const editSeqRef = useRef(0);
  const createdNoteIdRef = useRef<number | null>(null);
  const lastRouteKeyRef = useRef<string>(isEdit ? `edit:${id ?? ''}` : 'new');

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      editorSessionRef.current += 1;
    };
  }, []);

  useEffect(() => {
    savingRef.current = false;
    setSaving(false);
    uploadingInlineImageRef.current = false;
    setUploadingInlineImage(false);
    uploadingAttachmentsRef.current = false;
    setUploadingAttachments(false);
    allowPopstateRef.current = false;
    pendingSentinelPopRef.current = false;
    createdNoteIdRef.current = null;
    try {
      const st = window.history.state as Record<string, unknown> | null;
      dirtyGuardPushedRef.current = Boolean(st?.__noteEditorDirtyGuard);
    } catch {
      dirtyGuardPushedRef.current = false;
    }
    return () => {
      editorSessionRef.current += 1;
    };
  }, [id, isEdit]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    api
      .getCategories({ signal: controller.signal })
      .then((cats) => {
        if (!cancelled && !controller.signal.aborted) setCategories(cats);
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted || isAbortError(err)) return;
      });

    const routeKey = isEdit ? `edit:${id ?? ''}` : 'new';
    const isSameRoute = lastRouteKeyRef.current === routeKey;
    lastRouteKeyRef.current = routeKey;

    if (isSameRoute && isDirtyRef.current) {
      setLoadingNote(false);
      return () => {
        cancelled = true;
        controller.abort();
      };
    }

    if (!isEdit) {
      setTitle('');
      setSummary('');
      setContent(DEFAULT_NOTE_CONTENT);
      setCategoryId('');
      setTagsText('');
      setIsPublished(true);
      setIsPinned(false);
      setSavedSnapshot(EMPTY_NEW_SNAPSHOT);
      setLoadingNote(false);
      setLoadError(null);
      return () => {
        cancelled = true;
        controller.abort();
      };
    }

    setTitle('');
    setSummary('');
    setContent('');
    setCategoryId('');
    setTagsText('');
    setIsPublished(true);
    setIsPinned(false);
    setSavedSnapshot({
      title: '',
      summary: '',
      categoryId: '',
      tagsText: '',
      isPublished: true,
      isPinned: false,
      content: '',
    });
    setLoadError(null);

    if (id && auth.authenticated) {
      setLoadingNote(true);
      api
        .getNote(id, { noView: true, signal: controller.signal })
        .then((n) => {
          if (cancelled || controller.signal.aborted) return;
          const nextCategoryId = n.category_id ? String(n.category_id) : '';
          const nextTagsText = n.tags.join(', ');
          setTitle(n.title);
          setSummary(n.summary);
          setContent(n.content);
          setCategoryId(nextCategoryId);
          setTagsText(nextTagsText);
          setIsPublished(n.is_published);
          setIsPinned(n.is_pinned);
          setSavedSnapshot({
            title: n.title,
            summary: n.summary,
            categoryId: nextCategoryId,
            tagsText: nextTagsText,
            isPublished: n.is_published,
            isPinned: n.is_pinned,
            content: n.content,
          });
          setLoadError(null);
          setLoadingNote(false);
        })
        .catch((err: unknown) => {
          if (cancelled || controller.signal.aborted || isAbortError(err)) return;
          const message = err instanceof Error ? err.message : '加载笔记失败';
          setLoadError(message);
          setLoadingNote(false);
          notify('加载笔记失败', 'error');
        });
    } else {
      setLoadingNote(false);
    }

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [id, isEdit, auth.authenticated, notify, loadRetryTick]);

  const contentStats = useMemo(() => {
    const trimmed = content.trim();
    const charCount = content.replace(/\s+/g, '').length;
    const cjkCount = (content.match(/[\u4e00-\u9fff]/g) ?? []).length;
    const latinWords = content
      .replace(/[\u4e00-\u9fff]/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
    const wordCount = cjkCount + latinWords;
    const lineCount = trimmed ? content.split(/\r?\n/).length : 0;
    const readingMinutes = Math.max(1, Math.ceil(wordCount / 300));
    return {
      charCount,
      rawCharCount: content.length,
      wordCount,
      lineCount,
      readingMinutes,
    };
  }, [content]);

  const performSave = useCallback(async () => {
    if (savingRef.current || loadingNote || loadError) return;
    if (uploadingInlineImageRef.current) {
      notify('图片正在上传，请稍候再保存', 'info');
      return;
    }
    if (uploadingAttachmentsRef.current) {
      notify('附件正在上传，请稍候再保存', 'info');
      return;
    }
    if (!title.trim()) {
      notify('请输入笔记标题', 'error');
      return;
    }
    const session = editorSessionRef.current;
    const saveEditSeq = editSeqRef.current;
    savingRef.current = true;
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        summary: summary.trim(),
        content,
        category_id: categoryId ? Number(categoryId) : null,
        tags: tagsText
          .split(/[,，]/)
          .map((t) => t.trim())
          .filter(Boolean),
        is_published: isPublished,
        is_pinned: isPinned,
      };
      const targetId = isEdit && id ? id : createdNoteIdRef.current;
      const saved =
        targetId !== null ? await api.updateNote(targetId, payload) : await api.createNote(payload);
      if (!mountedRef.current || editorSessionRef.current !== session) return;
      if (!isEdit) {
        createdNoteIdRef.current = saved.id;
      }
      await refreshSettings();
      if (!mountedRef.current || editorSessionRef.current !== session) return;
      setSavedSnapshot({
        title,
        summary,
        categoryId,
        tagsText,
        isPublished,
        isPinned,
        content,
      });
      if (editSeqRef.current !== saveEditSeq) {
        notify('笔记已保存，但保存期间内容有新改动，请再次保存', 'info');
        return;
      }
      isDirtyRef.current = false;
      const shouldReplaceSentinel = dirtyGuardPushedRef.current;
      dirtyGuardPushedRef.current = false;
      notify(isEdit ? '笔记已保存更新' : '新笔记已发布！');
      navigate(`/notes/${saved.id}`, shouldReplaceSentinel ? { replace: true } : undefined);
    } catch (err: unknown) {
      if (mountedRef.current && editorSessionRef.current === session) {
        notify(err instanceof Error ? err.message : '保存失败', 'error');
      }
    } finally {
      if (editorSessionRef.current === session) {
        savingRef.current = false;
        if (mountedRef.current) {
          setSaving(false);
        }
      }
    }
  }, [
    loadingNote,
    loadError,
    title,
    summary,
    content,
    categoryId,
    tagsText,
    isPublished,
    isPinned,
    isEdit,
    id,
    refreshSettings,
    notify,
    navigate,
  ]);

  const isDirty = useMemo(() => {
    if (loadingNote || Boolean(loadError)) return false;
    return (
      title !== savedSnapshot.title ||
      summary !== savedSnapshot.summary ||
      categoryId !== savedSnapshot.categoryId ||
      tagsText !== savedSnapshot.tagsText ||
      isPublished !== savedSnapshot.isPublished ||
      isPinned !== savedSnapshot.isPinned ||
      content !== savedSnapshot.content
    );
  }, [
    loadingNote,
    loadError,
    title,
    summary,
    categoryId,
    tagsText,
    isPublished,
    isPinned,
    content,
    savedSnapshot,
  ]);

  isDirtyRef.current = isDirty;

  useEffect(() => {
    registerNavigationGuard(
      () => !isDirtyRef.current || window.confirm('当前笔记有未保存的修改，确定要离开吗？')
    );
    return () => {
      registerNavigationGuard(null);
    };
  }, [registerNavigationGuard]);

  const pushDirtySentinel = useCallback(() => {
    try {
      const curState =
        window.history.state && typeof window.history.state === 'object'
          ? (window.history.state as Record<string, unknown>)
          : {};
      if (curState.__noteEditorDirtyGuard) {
        dirtyGuardPushedRef.current = true;
        return;
      }
      window.history.pushState(
        { ...curState, __noteEditorDirtyGuard: true },
        '',
        window.location.href
      );
      dirtyGuardPushedRef.current = true;
    } catch {
      // Ignore history push failures in restricted environments
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      if (pendingSentinelPopRef.current) {
        pendingSentinelPopRef.current = false;
        allowPopstateRef.current = false;
        if (isDirtyRef.current) {
          pushDirtySentinel();
        }
        return;
      }
      if (allowPopstateRef.current) {
        allowPopstateRef.current = false;
        return;
      }
      if (!isDirtyRef.current) {
        dirtyGuardPushedRef.current = false;
        return;
      }
      if (window.confirm('当前笔记有未保存的修改，确定要离开吗？')) {
        isDirtyRef.current = false;
        dirtyGuardPushedRef.current = false;
        allowPopstateRef.current = true;
        window.history.back();
      } else {
        pushDirtySentinel();
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, [pushDirtySentinel]);

  useEffect(() => {
    if (!isDirty) {
      if (dirtyGuardPushedRef.current) {
        dirtyGuardPushedRef.current = false;
        try {
          const st = window.history.state as Record<string, unknown> | null;
          if (st?.__noteEditorDirtyGuard) {
            allowPopstateRef.current = true;
            pendingSentinelPopRef.current = true;
            window.history.back();
          }
        } catch {
          // Ignore history access failures
        }
      }
      return;
    }
    if (!dirtyGuardPushedRef.current && !pendingSentinelPopRef.current) {
      pushDirtySentinel();
    }
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [isDirty, pushDirtySentinel]);

  const saveRef = useRef(performSave);
  saveRef.current = performSave;

  useEffect(() => {
    if (!auth.authenticated) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        e.keyCode === 229 ||
        e.altKey ||
        e.shiftKey
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!e.repeat) {
          void saveRef.current();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [auth.authenticated]);

  if (auth.loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center text-sm text-zinc-500 dark:text-zinc-400">
        正在验证管理员权限...
      </div>
    );
  }

  if (!auth.authenticated) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">请先登录管理员后台再编辑笔记。</p>
        <Link
          to="/admin"
          onClick={(e) => {
            if (
              e.button === 0 &&
              !e.metaKey &&
              !e.ctrlKey &&
              !e.shiftKey &&
              !e.altKey &&
              isDirtyRef.current &&
              !window.confirm('当前笔记有未保存的修改，确定要离开吗？')
            ) {
              e.preventDefault();
            }
          }}
          className="pixel-btn mt-4 inline-block rounded-xl bg-amber-400 px-5 py-2 text-xs font-black text-amber-950"
        >
          去登录
        </Link>
      </div>
    );
  }

  const handleUploadInlineImage = async (file: File) => {
    if (savingRef.current || loadingNote || loadError || uploadingInlineImageRef.current) return;
    const session = editorSessionRef.current;
    uploadingInlineImageRef.current = true;
    setUploadingInlineImage(true);
    try {
      const parsedId = isEdit && id ? Number(id) : NaN;
      const targetNoteId =
        Number.isSafeInteger(parsedId) && parsedId > 0 ? parsedId : null;
      const [res] = await api.uploadResources([file], {
        note_id: targetNoteId,
        is_public: targetNoteId ? isPublished : false,
        is_inline_asset: true,
      });
      if (!mountedRef.current || editorSessionRef.current !== session) return;
      if (res?.view_url && res.view_url.trim()) {
        const safeAlt = (res.title || '图片').replace(/[\[\]]/g, '\\$&');
        const safeUrl = res.view_url
          .trim()
          .replace(/</g, '%3C')
          .replace(/>/g, '%3E')
          .replace(/\s/g, '%20');
        const markdownSnippet = `![${safeAlt}](<${safeUrl}>)`;
        const textarea = contentTextareaRef.current;
        if (textarea && typeof textarea.selectionStart === 'number') {
          const current = contentRef.current;
          const start = Math.max(0, Math.min(textarea.selectionStart, current.length));
          const end = Math.max(
            start,
            Math.min(
              typeof textarea.selectionEnd === 'number' ? textarea.selectionEnd : start,
              current.length
            )
          );
          const before = current.slice(0, start);
          const after = current.slice(end);
          const prefix = before.length > 0 && !before.endsWith('\n') ? '\n\n' : '';
          const suffix = after.length > 0 && !after.startsWith('\n') ? '\n\n' : '\n';
          const inserted = `${prefix}${markdownSnippet}${suffix}`;
          const nextContent = `${before}${inserted}${after}`;
          const nextCursor = start + inserted.length;
          editSeqRef.current += 1;
          contentRef.current = nextContent;
          setContent(nextContent);
          window.requestAnimationFrame(() => {
            const el = contentTextareaRef.current;
            if (el && mountedRef.current && editorSessionRef.current === session) {
              el.focus();
              el.setSelectionRange(nextCursor, nextCursor);
            }
          });
        } else {
          editSeqRef.current += 1;
          setContent((prev) => `${prev}\n\n${markdownSnippet}\n`);
        }
        notify('图片已上传并插入正文');
      } else {
        notify('图片上传失败：未返回有效图片地址', 'error');
      }
    } catch {
      if (!mountedRef.current || editorSessionRef.current !== session) return;
      notify('图片上传失败', 'error');
    } finally {
      if (editorSessionRef.current === session) {
        uploadingInlineImageRef.current = false;
        if (mountedRef.current) {
          setUploadingInlineImage(false);
        }
      }
    }
  };

  const formDisabled = saving || loadingNote || Boolean(loadError);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    void performSave();
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6 lg:py-5">
      <form onSubmit={handleSave} className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <Link
            to="/admin"
            onClick={(e) => {
              if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
                return;
              }
              if (isDirty) {
                if (!window.confirm('当前笔记有未保存的修改，确定要离开吗？')) {
                  e.preventDefault();
                  return;
                }
                isDirtyRef.current = false;
                dirtyGuardPushedRef.current = false;
              }
            }}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          >
            <ArrowLeft className="h-4 w-4" />
            返回后台
          </Link>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <label
              className={`inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 ${
                uploadingInlineImage || formDisabled
                  ? 'cursor-not-allowed opacity-60'
                  : 'cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800'
              }`}
            >
              <ImagePlus className="h-3.5 w-3.5" />
              {uploadingInlineImage ? '上传中...' : '插入图片'}
              <input
                type="file"
                accept="image/*"
                disabled={uploadingInlineImage || formDisabled}
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void handleUploadInlineImage(f);
                }}
              />
            </label>

            {isEdit && id && (
              <label
                className={`inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 ${
                  uploadingAttachments || formDisabled
                    ? 'cursor-not-allowed opacity-60'
                    : 'cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
              >
                <Paperclip className="h-3.5 w-3.5" />
                {uploadingAttachments ? '上传中...' : '挂接附件'}
                <input
                  type="file"
                  multiple
                  disabled={uploadingAttachments || formDisabled}
                  className="hidden"
                  onChange={async (e) => {
                    const files = Array.from(e.target.files || []);
                    e.target.value = '';
                    if (savingRef.current || loadingNote || loadError) return;
                    if (!files.length || uploadingAttachmentsRef.current) return;
                    const parsedNoteId = Number(id);
                    if (!Number.isSafeInteger(parsedNoteId) || parsedNoteId <= 0) {
                      notify('无效的笔记编号，无法挂接附件', 'error');
                      return;
                    }
                    const session = editorSessionRef.current;
                    uploadingAttachmentsRef.current = true;
                    setUploadingAttachments(true);
                    try {
                      await api.uploadResources(files, {
                        note_id: parsedNoteId,
                        category_id: categoryId ? Number(categoryId) : null,
                        is_public: isPublished,
                      });
                      if (!mountedRef.current || editorSessionRef.current !== session) return;
                      await refreshSettings();
                      if (!mountedRef.current || editorSessionRef.current !== session) return;
                      notify(`已挂载 ${files.length} 个附件到本篇笔记`);
                    } catch {
                      if (!mountedRef.current || editorSessionRef.current !== session) return;
                      notify('附件上传失败', 'error');
                    } finally {
                      if (editorSessionRef.current === session) {
                        uploadingAttachmentsRef.current = false;
                        if (mountedRef.current) {
                          setUploadingAttachments(false);
                        }
                      }
                    }
                  }}
                />
              </label>
            )}

            <button
              type="submit"
              disabled={saving || uploadingInlineImage || uploadingAttachments || loadingNote || Boolean(loadError)}
              title="保存笔记（快捷键 Ctrl+S / Cmd+S）"
              className="pixel-btn inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-amber-950 hover:bg-amber-300 disabled:opacity-60 sm:px-5"
            >
              <Save className="h-4 w-4" />
              <span>
                {loadingNote
                  ? '加载中...'
                  : saving
                  ? '保存中...'
                  : isEdit
                  ? '保存修改'
                  : '发布笔记'}
              </span>
              <kbd className="hidden rounded border border-amber-950/25 bg-amber-950/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-950/85 sm:inline-block">
                Ctrl+S
              </kbd>
            </button>
          </div>
        </div>

        {(loadingNote || loadError) && (
          <div
            role={loadError ? 'alert' : 'status'}
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold ${
              loadError
                ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300'
                : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200'
            }`}
          >
            <span>
              {loadError ? `加载笔记失败：${loadError}（已禁用保存以防止覆盖）` : '正在加载笔记内容...'}
            </span>
            {loadError && (
              <button
                type="button"
                onClick={() => setLoadRetryTick((t) => t + 1)}
                className="inline-flex shrink-0 items-center rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-700 dark:bg-rose-950 dark:text-rose-200 dark:hover:bg-rose-900"
              >
                重新加载
              </button>
            )}
          </div>
        )}

        <div className="pixel-panel grid grid-cols-1 gap-3 rounded-2xl bg-white p-3.5 sm:grid-cols-4 sm:p-4 dark:bg-zinc-900">
          <input
            type="text"
            aria-label="笔记标题"
            value={title}
            disabled={formDisabled}
            onChange={(e) => {
              editSeqRef.current += 1;
              setTitle(e.target.value);
            }}
            placeholder="输入笔记标题..."
            className="min-w-0 rounded-xl border border-zinc-200 px-3 py-2 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-60 sm:col-span-2 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
          <select
            aria-label="笔记分类"
            value={categoryId}
            disabled={formDisabled}
            onChange={(e) => {
              editSeqRef.current += 1;
              setCategoryId(e.target.value);
            }}
            className="min-w-0 rounded-xl border border-zinc-200 px-3 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:[color-scheme:dark]"
          >
            <option value="">选择分类</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            aria-label="笔记标签"
            value={tagsText}
            disabled={formDisabled}
            onChange={(e) => {
              editSeqRef.current += 1;
              setTagsText(e.target.value);
            }}
            placeholder="标签（逗号分隔）"
            className="min-w-0 rounded-xl border border-zinc-200 px-3 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
          <input
            type="text"
            aria-label="笔记摘要"
            value={summary}
            disabled={formDisabled}
            onChange={(e) => {
              editSeqRef.current += 1;
              setSummary(e.target.value);
            }}
            placeholder="一句话摘要（留空将自动从正文提取）"
            className="min-w-0 rounded-xl border border-zinc-200 px-3 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-60 sm:col-span-2 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs sm:col-span-2">
            <div className="flex items-center gap-4">
              <label
                className={`inline-flex items-center gap-1.5 font-semibold ${
                  formDisabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                }`}
              >
                <input
                  type="checkbox"
                  checked={isPublished}
                  disabled={formDisabled}
                  onChange={(e) => {
                    editSeqRef.current += 1;
                    setIsPublished(e.target.checked);
                  }}
                />
                公开发布
              </label>
              <label
                className={`inline-flex items-center gap-1.5 font-semibold ${
                  formDisabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                }`}
              >
                <input
                  type="checkbox"
                  checked={isPinned}
                  disabled={formDisabled}
                  onChange={(e) => {
                    editSeqRef.current += 1;
                    setIsPinned(e.target.checked);
                  }}
                />
                置顶展示
              </label>
            </div>
            <span className="hidden text-[11px] font-medium text-zinc-600 md:inline dark:text-zinc-400">
              快捷键 Ctrl+S 随时保存
            </span>
          </div>
        </div>

        {/* Split Editor & Preview */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="pixel-panel flex h-[440px] min-w-0 flex-col overflow-hidden rounded-2xl bg-white focus-within:ring-2 focus-within:ring-indigo-500 lg:h-[calc(100dvh-290px)] lg:min-h-[400px] lg:max-h-[680px] dark:bg-zinc-900">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-zinc-100 px-4 py-2 text-xs font-bold text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              <span>Markdown 编辑（支持直接粘贴截图）</span>
              <span
                className="inline-flex items-center rounded-full border border-amber-300/70 bg-amber-50 px-2.5 py-0.5 font-mono text-[11px] font-bold text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-200"
                title={`总字符 ${contentStats.rawCharCount} · 不含空白 ${contentStats.charCount} 字 · ${contentStats.wordCount} 词 · ${contentStats.lineCount} 行 · 约 ${contentStats.readingMinutes} 分钟阅读`}
              >
                {contentStats.charCount} 字 · {contentStats.wordCount} 词 · {contentStats.lineCount} 行
              </span>
            </div>
            <textarea
              ref={contentTextareaRef}
              aria-label="Markdown 笔记正文编辑区"
              value={content}
              disabled={formDisabled}
              onChange={(e) => {
                editSeqRef.current += 1;
                setContent(e.target.value);
              }}
              onPaste={(e) => {
                if (formDisabled) return;
                const img = Array.from(e.clipboardData.items).find((it) =>
                  it.type.startsWith('image/')
                );
                const file = img?.getAsFile();
                if (file) {
                  e.preventDefault();
                  void handleUploadInlineImage(file);
                }
              }}
              className="h-full min-h-0 w-full flex-1 resize-none overflow-y-auto bg-transparent p-4 font-mono text-sm leading-relaxed outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:text-zinc-100"
            />
          </div>

          <div className="pixel-panel flex h-[440px] min-w-0 flex-col overflow-hidden rounded-2xl bg-white lg:h-[calc(100dvh-290px)] lg:min-h-[400px] lg:max-h-[680px] dark:bg-zinc-900">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-zinc-100 px-4 py-2 text-xs font-bold text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              <span>实时预览</span>
              <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                约 {contentStats.readingMinutes} 分钟阅读
              </span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
              <MarkdownRenderer content={content} />
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
