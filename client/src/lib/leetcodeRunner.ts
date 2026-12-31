/**
 * Sandboxed Browser Online Judge (Blob Web Worker) & AI/Local Code Reviewer
 * for 《力扣热题 100 · 在线刷题与自动判题工坊》.
 *
 * - Runs user JavaScript strictly inside an isolated Blob Web Worker with a hard 2000 ms timeout.
 * - Zero backend dependencies: works 100% cleanly on both local Express and pure-static GitHub Pages.
 * - Optional AI code review reads shared `dongdong_demidovich_ai_cfg_v1` localStorage config,
 *   with an instant local complexity/style heuristic reviewer when offline or unconfigured.
 */

import type { LeetCodeProblem } from './leetcodeHot100Bank';
import { validateAiBaseUrl } from './demidovichGrader';

export type CodeLanguage = 'js' | 'cpp' | 'py';
export type JudgeStatus = 'AC' | 'WA' | 'TLE' | 'RE';

export interface JudgeCaseResult {
  index: number;
  passed: boolean;
  input: string;
  expected: string;
  actual: string;
  stdout?: string;
  error?: string;
}

export interface JudgeResult {
  status: JudgeStatus;
  passedCount: number;
  totalCount: number;
  runtimeMs: number;
  cases: JudgeCaseResult[];
}

export interface AiCodeReviewResult {
  mode: 'ai' | 'local';
  score: number;
  summary: string;
  complexity: string;
  strengths: string[];
  suggestions: string[];
  note?: string;
}

const WORKER_TIMEOUT_MS = 2000;
const SHARED_AI_CONFIG_KEY = 'dongdong_demidovich_ai_cfg_v1';

interface SharedAiConfig {
  mode?: 'local' | 'ai';
  provider?: 'deepseek' | 'openai' | 'gemini' | 'custom';
  apiKey?: string;
  baseUrl?: string;
  model?: string;
}

/**
 * Generates the self-contained Web Worker source code for judging a LeetCode problem.
 * Exported so automated Node self-tests can exercise the exact same judge harness.
 */
export function buildLeetCodeWorkerSource(): string {
  return `
'use strict';

const _call = Function.prototype.call;
const _bind = Function.prototype.bind;
const _uncurry = (fn) => _bind.call(_call, fn);
const _postMessage =
  typeof self !== 'undefined' && typeof self.postMessage === 'function'
    ? _bind.call(self.postMessage, self)
    : null;
const _ObjectIs = Object.is;
const _ArrayIsArray = Array.isArray;
const _ObjectKeys = Object.keys;
const _hasOwn = _uncurry(Object.prototype.hasOwnProperty);
const _ObjToString = _uncurry(Object.prototype.toString);
const _JSONStringify = JSON.stringify;
const _JSONParse = JSON.parse;
const _ArraySlice = _uncurry(Array.prototype.slice);
const _ArraySort = _uncurry(Array.prototype.sort);
const _ArrayMap = _uncurry(Array.prototype.map);
const _ArrayJoin = _uncurry(Array.prototype.join);
const _ArrayIndexOf = _uncurry(Array.prototype.indexOf);
const _ArrayPush = _uncurry(Array.prototype.push);
const _ArrayPop = _uncurry(Array.prototype.pop);
const _ArrayShift = _uncurry(Array.prototype.shift);
const _NumberIsNaN = Number.isNaN;
const _NumberIsFinite = Number.isFinite;
const _MathAbs = Math.abs;
const _MathMax = Math.max;
const _MathRound = Math.round;
const _String = String;
const _StringIncludes = _uncurry(String.prototype.includes);
const _TypeError = TypeError;
const _Set = Set;
const _SetAdd = _uncurry(Set.prototype.add);
const _SetHas = _uncurry(Set.prototype.has);
const _SetDelete = _uncurry(Set.prototype.delete);
const _SetForEach = _uncurry(Set.prototype.forEach);
const _SetSizeGet = Object.getOwnPropertyDescriptor(Set.prototype, 'size')?.get;
const _Map = Map;
const _MapSet = _uncurry(Map.prototype.set);
const _MapHas = _uncurry(Map.prototype.has);
const _MapGet = _uncurry(Map.prototype.get);
const _MapForEach = _uncurry(Map.prototype.forEach);
const _MapSizeGet = Object.getOwnPropertyDescriptor(Map.prototype, 'size')?.get;
const _DateGetTime = _uncurry(Date.prototype.getTime);
const _RegExpSourceGet = Object.getOwnPropertyDescriptor(RegExp.prototype, 'source')?.get;
const _RegExpFlagsGet = Object.getOwnPropertyDescriptor(RegExp.prototype, 'flags')?.get;
const _FuncApply = _uncurry(Function.prototype.apply);
const _FuncCall = _uncurry(Function.prototype.call);
const _ReflectConstruct = Reflect.construct;
const _DateNow = Date.now;
const _perfNow =
  typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? _bind.call(performance.now, performance)
    : () => _DateNow();

if (typeof self !== 'undefined') {
  const _blockedGlobals = [
    'fetch',
    'XMLHttpRequest',
    'WebSocket',
    'EventSource',
    'importScripts',
    'indexedDB',
    'caches',
    'BroadcastChannel',
    'postMessage',
    'close',
    'navigator',
    'Worker',
    'SharedWorker',
    'WebTransport',
    'FileReaderSync',
  ];
  const _blockOnTarget = (target) => {
    for (let i = 0; i < _blockedGlobals.length; i++) {
      const _name = _blockedGlobals[i];
      try {
        Object.defineProperty(target, _name, {
          value: undefined,
          writable: false,
          configurable: false,
        });
      } catch {
        // Ignore non-configurable host properties
      }
    }
  };
  _blockOnTarget(self);
  let _proto = Object.getPrototypeOf(self);
  while (_proto && _proto !== Object.prototype) {
    _blockOnTarget(_proto);
    _proto = Object.getPrototypeOf(_proto);
  }
}

class ListNode {
  constructor(val = 0, next = null) {
    this.val = val;
    this.next = next;
  }
}

class TreeNode {
  constructor(val = 0, left = null, right = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}

class _Node {
  constructor(val = 0, next = null, random = null) {
    this.val = val;
    this.next = next;
    this.random = random;
  }
}
const Node = _Node;

function _buildList(arr) {
  if (!_ArrayIsArray(arr) || arr.length === 0) return null;
  const dummy = new ListNode(0);
  let cur = dummy;
  for (let i = 0; i < arr.length; i++) {
    cur.next = new ListNode(arr[i]);
    cur = cur.next;
  }
  return dummy.next;
}

function _listToArray(head, limit = 10000) {
  if (head === null) return { ok: true, value: [] };
  if (typeof head !== 'object' || _ArrayIsArray(head)) {
    return {
      ok: false,
      value: undefined,
      display: head === undefined ? 'undefined' : '非链表节点(' + safeStringify(head) + ')',
    };
  }
  const out = [];
  let cur = head;
  let steps = 0;
  while (cur !== null && cur !== undefined) {
    if (typeof cur !== 'object' || _ArrayIsArray(cur)) {
      return {
        ok: false,
        value: undefined,
        display: '链表中包含非节点元素(' + safeStringify(cur) + ')',
      };
    }
    if (++steps > limit) {
      throw new Error('链表疑似存在环或长度超过 ' + limit);
    }
    _ArrayPush(out, cur.val);
    cur = cur.next;
  }
  return { ok: true, value: out };
}

function _buildTree(arr) {
  if (!_ArrayIsArray(arr) || arr.length === 0 || arr[0] === null || arr[0] === undefined) return null;
  const root = new TreeNode(arr[0]);
  const q = [root];
  let idx = 1;
  while (q.length && idx < arr.length) {
    const node = _ArrayShift(q);
    if (idx < arr.length) {
      const lv = arr[idx++];
      if (lv !== null && lv !== undefined) {
        node.left = new TreeNode(lv);
        _ArrayPush(q, node.left);
      }
    }
    if (idx < arr.length) {
      const rv = arr[idx++];
      if (rv !== null && rv !== undefined) {
        node.right = new TreeNode(rv);
        _ArrayPush(q, node.right);
      }
    }
  }
  return root;
}

function _treeToArray(root, limit = 10000) {
  if (root === null) return { ok: true, value: [] };
  if (typeof root !== 'object' || _ArrayIsArray(root)) {
    return {
      ok: false,
      value: undefined,
      display: root === undefined ? 'undefined' : '非二叉树节点(' + safeStringify(root) + ')',
    };
  }
  const res = [];
  const q = [root];
  let count = 0;
  while (q.length) {
    const node = _ArrayShift(q);
    if (node !== null && node !== undefined) {
      if (typeof node !== 'object' || _ArrayIsArray(node)) {
        return {
          ok: false,
          value: undefined,
          display: '二叉树中包含非节点元素(' + safeStringify(node) + ')',
        };
      }
      if (++count > limit) throw new Error('树节点数超出限制或存在环');
      _ArrayPush(res, node.val);
      _ArrayPush(q, node.left === undefined ? null : node.left);
      _ArrayPush(q, node.right === undefined ? null : node.right);
    } else {
      _ArrayPush(res, null);
    }
  }
  while (res.length > 0 && res[res.length - 1] === null) _ArrayPop(res);
  return { ok: true, value: res };
}

function deepClone(v) {
  return _JSONParse(_JSONStringify(v));
}

function safeStringify(v) {
  if (v === undefined) return 'undefined';
  if (typeof v === 'bigint') return _String(v) + 'n';
  if (typeof v === 'number' && !_NumberIsFinite(v)) return _String(v);
  try {
    const res = _JSONStringify(v, (_key, val) => {
      if (typeof val === 'bigint') return _String(val) + 'n';
      if (typeof val === 'number' && !_NumberIsFinite(val)) return _String(val);
      return val;
    });
    return res === undefined ? _String(v) : res;
  } catch (err) {
    const msg = err && typeof err.message === 'string' ? err.message : '';
    if (
      err &&
      (err instanceof _TypeError || err.name === 'TypeError') &&
      (_StringIncludes(msg, 'circular') ||
        _StringIncludes(msg, 'Circular') ||
        _StringIncludes(msg, 'cyclic') ||
        _StringIncludes(msg, 'Cyclic'))
    ) {
      return '[Circular]';
    }
    try {
      return _String(v);
    } catch {
      return '[Unserializable]';
    }
  }
}

function deepEqual(a, b, tol = 0, depth = 0) {
  if (depth > 64) return false;
  if (_ObjectIs(a, b)) return true;
  if (typeof a === 'number' && typeof b === 'number') {
    if (_NumberIsNaN(a) && _NumberIsNaN(b)) return true;
    if (a === 0 && b === 0) return true;
    return tol > 0 ? _MathAbs(a - b) <= tol : a === b;
  }
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    return false;
  }
  if (_ArrayIsArray(a) !== _ArrayIsArray(b)) return false;
  if (_ArrayIsArray(a)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (_hasOwn(a, i) !== _hasOwn(b, i)) return false;
      if (!deepEqual(a[i], b[i], tol, depth + 1)) return false;
    }
    return true;
  }
  const tryBrand = (fn, v) => {
    try {
      fn(v);
      return true;
    } catch {
      return false;
    }
  };
  const tagA = _ObjToString(a);
  const tagB = _ObjToString(b);
  if (tagA !== tagB) return false;
  if (tagA === '[object Date]') {
    const isDateA = tryBrand(_DateGetTime, a);
    const isDateB = tryBrand(_DateGetTime, b);
    if (isDateA !== isDateB) return false;
    if (isDateA) {
      return _ObjectIs(_DateGetTime(a), _DateGetTime(b));
    }
  }
  if (tagA === '[object RegExp]') {
    const isReA = _RegExpSourceGet ? tryBrand((x) => _FuncCall(_RegExpSourceGet, x), a) : false;
    const isReB = _RegExpSourceGet ? tryBrand((x) => _FuncCall(_RegExpSourceGet, x), b) : false;
    if (isReA !== isReB) return false;
    if (isReA) {
      const srcA = _FuncCall(_RegExpSourceGet, a);
      const srcB = _FuncCall(_RegExpSourceGet, b);
      const flgA = _RegExpFlagsGet ? _FuncCall(_RegExpFlagsGet, a) : a.flags;
      const flgB = _RegExpFlagsGet ? _FuncCall(_RegExpFlagsGet, b) : b.flags;
      return srcA === srcB && flgA === flgB;
    }
  }
  if (tagA === '[object Set]') {
    const isSetA = _SetSizeGet ? tryBrand((x) => _FuncCall(_SetSizeGet, x), a) : false;
    const isSetB = _SetSizeGet ? tryBrand((x) => _FuncCall(_SetSizeGet, x), b) : false;
    if (isSetA !== isSetB) return false;
    if (isSetA) {
      const sizeA = _FuncCall(_SetSizeGet, a);
      const sizeB = _FuncCall(_SetSizeGet, b);
      if (sizeA !== sizeB) return false;
      const unmatchedA = [];
      let mismatch = false;
      _SetForEach(a, (va) => {
        if (mismatch) return;
        if (tol === 0 && (va === null || typeof va !== 'object')) {
          if (!_SetHas(b, va)) mismatch = true;
        } else {
          _ArrayPush(unmatchedA, va);
        }
      });
      if (mismatch) return false;
      if (unmatchedA.length === 0) return true;
      const poolB = [];
      _SetForEach(b, (vb) => {
        if (tol > 0 || (vb !== null && typeof vb === 'object')) {
          _ArrayPush(poolB, vb);
        }
      });
      if (unmatchedA.length !== poolB.length) return false;
      const used = [];
      for (let i = 0; i < unmatchedA.length; i++) {
        let found = false;
        for (let j = 0; j < poolB.length; j++) {
          if (!used[j] && deepEqual(unmatchedA[i], poolB[j], tol, depth + 1)) {
            used[j] = true;
            found = true;
            break;
          }
        }
        if (!found) return false;
      }
      return true;
    }
  }
  if (tagA === '[object Map]') {
    const isMapA = _MapSizeGet ? tryBrand((x) => _FuncCall(_MapSizeGet, x), a) : false;
    const isMapB = _MapSizeGet ? tryBrand((x) => _FuncCall(_MapSizeGet, x), b) : false;
    if (isMapA !== isMapB) return false;
    if (isMapA) {
      const sizeA = _FuncCall(_MapSizeGet, a);
      const sizeB = _FuncCall(_MapSizeGet, b);
      if (sizeA !== sizeB) return false;
      const unmatchedA = [];
      let mismatch = false;
      _MapForEach(a, (va, ka) => {
        if (mismatch) return;
        if (tol === 0 && (ka === null || typeof ka !== 'object')) {
          if (!_MapHas(b, ka) || !deepEqual(va, _MapGet(b, ka), tol, depth + 1)) {
            mismatch = true;
          }
        } else {
          _ArrayPush(unmatchedA, [ka, va]);
        }
      });
      if (mismatch) return false;
      if (unmatchedA.length === 0) return true;
      const poolB = [];
      _MapForEach(b, (vb, kb) => {
        if (tol > 0 || (kb !== null && typeof kb === 'object')) {
          _ArrayPush(poolB, [kb, vb]);
        }
      });
      if (unmatchedA.length !== poolB.length) return false;
      const used = [];
      for (let i = 0; i < unmatchedA.length; i++) {
        let found = false;
        for (let j = 0; j < poolB.length; j++) {
          if (
            !used[j] &&
            deepEqual(unmatchedA[i][0], poolB[j][0], tol, depth + 1) &&
            deepEqual(unmatchedA[i][1], poolB[j][1], tol, depth + 1)
          ) {
            used[j] = true;
            found = true;
            break;
          }
        }
        if (!found) return false;
      }
      return true;
    }
  }
  const ka = _ObjectKeys(a);
  const kb = _ObjectKeys(b);
  if (ka.length !== kb.length) return false;
  for (let i = 0; i < ka.length; i++) {
    const k = ka[i];
    if (!_hasOwn(b, k)) return false;
    if (!deepEqual(a[k], b[k], tol, depth + 1)) return false;
  }
  return true;
}

function canonicalSerialize(v, seen = new _Set(), depth = 0) {
  if (depth > 64) return '[MaxDepth]';
  if (v === null) return 'null';
  if (v === undefined) return 'undefined';
  const t = typeof v;
  if (t === 'boolean') return v ? 'true' : 'false';
  if (t === 'number') return _ObjectIs(v, -0) ? '0' : _String(v);
  if (t === 'bigint') return _String(v) + 'n';
  if (t === 'string') return _JSONStringify(v);
  if (t !== 'object') return _String(v);
  if (_SetHas(seen, v)) return '[Circular]';
  _SetAdd(seen, v);
  try {
    if (_ArrayIsArray(v)) {
      const parts = [];
      for (let i = 0; i < v.length; i++) {
        _ArrayPush(parts, _hasOwn(v, i) ? canonicalSerialize(v[i], seen, depth + 1) : '<empty>');
      }
      return '[' + _ArrayJoin(parts, ',') + ']';
    }
    const tag = _ObjToString(v);
    if (tag === '[object Date]') {
      try {
        const ms = _DateGetTime(v);
        return 'Date(' + (_NumberIsNaN(ms) ? 'NaN' : _String(ms)) + ')';
      } catch {
        // Proxy or spoofed Symbol.toStringTag — fall through to plain-object serialization
      }
    }
    if (tag === '[object RegExp]' && _RegExpSourceGet) {
      try {
        const src = _FuncCall(_RegExpSourceGet, v);
        const flg = _RegExpFlagsGet ? _FuncCall(_RegExpFlagsGet, v) : '';
        return 'RegExp(' + _JSONStringify(src) + ',' + _JSONStringify(flg) + ')';
      } catch {
        // Fall through
      }
    }
    if (tag === '[object Set]' && _SetSizeGet) {
      try {
        _FuncCall(_SetSizeGet, v);
        const items = [];
        _SetForEach(v, (item) => {
          _ArrayPush(items, canonicalSerialize(item, seen, depth + 1));
        });
        _ArraySort(items, (x, y) => (x < y ? -1 : x > y ? 1 : 0));
        return 'Set(' + _ArrayJoin(items, ',') + ')';
      } catch {
        // Fall through
      }
    }
    if (tag === '[object Map]' && _MapSizeGet) {
      try {
        _FuncCall(_MapSizeGet, v);
        const entries = [];
        _MapForEach(v, (val, key) => {
          _ArrayPush(
            entries,
            canonicalSerialize(key, seen, depth + 1) + '=>' + canonicalSerialize(val, seen, depth + 1)
          );
        });
        _ArraySort(entries, (x, y) => (x < y ? -1 : x > y ? 1 : 0));
        return 'Map(' + _ArrayJoin(entries, ',') + ')';
      } catch {
        // Fall through
      }
    }
    const keys = _ArraySort(_ObjectKeys(v), (x, y) => (x < y ? -1 : x > y ? 1 : 0));
    const parts = [];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      _ArrayPush(parts, _JSONStringify(k) + ':' + canonicalSerialize(v[k], seen, depth + 1));
    }
    return (tag === '[object Object]' ? '' : tag) + '{' + _ArrayJoin(parts, ',') + '}';
  } finally {
    _SetDelete(seen, v);
  }
}

function canonicalSort1D(arr) {
  if (!_ArrayIsArray(arr)) return arr;
  const keyed = [];
  for (let i = 0; i < arr.length; i++) {
    _ArrayPush(keyed, { item: arr[i], key: canonicalSerialize(arr[i]) });
  }
  _ArraySort(keyed, (x, y) => (x.key < y.key ? -1 : x.key > y.key ? 1 : 0));
  const out = [];
  for (let i = 0; i < keyed.length; i++) {
    _ArrayPush(out, keyed[i].item);
  }
  return out;
}

function canonicalSort2D(arr, sortInner) {
  if (!_ArrayIsArray(arr)) return arr;
  const mapped = [];
  for (let i = 0; i < arr.length; i++) {
    const row = arr[i];
    _ArrayPush(mapped, sortInner && _ArrayIsArray(row) ? canonicalSort1D(row) : row);
  }
  return canonicalSort1D(mapped);
}

function isPalindromeStr(s) {
  let l = 0, r = s.length - 1;
  while (l < r) {
    if (s[l++] !== s[r--]) return false;
  }
  return true;
}

function verifyBalancedBST(root, expectedNums) {
  const inorder = [];
  const visited = new _Set();
  let nodeCount = 0;
  let balanced = true;
  let validBst = true;
  const dfs = (node, lo, hi) => {
    if (!node) return 0;
    if (_SetHas(visited, node) || ++nodeCount > 10000) {
      throw new Error('二叉树节点数超出限制或存在环');
    }
    _SetAdd(visited, node);
    if (node.val <= lo || node.val >= hi) validBst = false;
    const lh = dfs(node.left, lo, node.val);
    _ArrayPush(inorder, node.val);
    const rh = dfs(node.right, node.val, hi);
    if (_MathAbs(lh - rh) > 1) balanced = false;
    return 1 + _MathMax(lh, rh);
  };
  dfs(root, -Infinity, Infinity);
  const sameOrder = deepEqual(inorder, expectedNums, 0);
  return { ok: validBst && balanced && sameOrder, validBst, balanced, inorder };
}

function runJudgePayload(payload) {
  const { code, funcName, judgeKind, judgeMeta = {}, testCases } = payload;
  if (!_ArrayIsArray(testCases) || testCases.length === 0) {
    return {
      status: 'RE',
      passedCount: 0,
      totalCount: 0,
      runtimeMs: 1,
      cases: [
        {
          index: 0,
          passed: false,
          input: '测试用例检查',
          expected: '至少包含 1 组测试用例',
          actual: '',
          error: '题目缺少有效测试用例，无法判定通过。',
        },
      ],
    };
  }
  const tStart = _perfNow();
  const cases = [];

  const logsRef = { list: [] };
  const activeConsole = {
    log: (...a) => { if (logsRef.list.length < 40) _ArrayPush(logsRef.list, _ArrayJoin(_ArrayMap(a, safeStringify), ' ')); },
    warn: (...a) => { if (logsRef.list.length < 40) _ArrayPush(logsRef.list, _ArrayJoin(_ArrayMap(a, safeStringify), ' ')); },
    info: (...a) => { if (logsRef.list.length < 40) _ArrayPush(logsRef.list, _ArrayJoin(_ArrayMap(a, safeStringify), ' ')); },
    error: (...a) => { if (logsRef.list.length < 40) _ArrayPush(logsRef.list, _ArrayJoin(_ArrayMap(a, safeStringify), ' ')); },
  };

  let userTarget;
  try {
    if (typeof funcName !== 'string' || !/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(funcName)) {
      throw new Error('无效的函数或类名称 "' + _String(funcName) + '"。');
    }
    const _unsetSentinel = {};
    const factory = new Function(
      'ListNode',
      'TreeNode',
      '_Node',
      'Node',
      'console',
      '_unsetSentinel',
      '"use strict";\\nreturn (function () {\\nconst ' +
        funcName +
        ' = _unsetSentinel;\\nreturn (function () {\\n' +
        code +
        '\\n;return (typeof ' +
        funcName +
        ' !== "undefined" ? ' +
        funcName +
        ' : void 0);\\n})();\\n})();'
    );
    userTarget = factory(ListNode, TreeNode, _Node, Node, activeConsole, _unsetSentinel);
    if (userTarget === _unsetSentinel || typeof userTarget !== 'function') {
      throw new Error('未找到函数或类 "' + funcName + '"，请保留默认签名。');
    }
  } catch (err) {
    return {
      status: 'RE',
      passedCount: 0,
      totalCount: testCases.length,
      runtimeMs: _MathMax(1, _MathRound(_perfNow() - tStart)),
      cases: [
        {
          index: 0,
          passed: false,
          input: '编译/加载阶段',
          expected: '无语法错误并导出 ' + funcName,
          actual: '',
          stdout: logsRef.list.length ? _ArrayJoin(logsRef.list, '\\n') : undefined,
          error: err && err.message ? err.message : _String(err),
        },
      ],
    };
  }

  let passedCount = 0;
  let hasRuntimeError = false;
  const tol = typeof judgeMeta.floatTolerance === 'number' ? judgeMeta.floatTolerance : 0;

  for (let idx = 0; idx < testCases.length; idx++) {
    const tc = testCases[idx];
    if (idx > 0) logsRef.list = [];
    if (!tc || typeof tc !== 'object' || !_ArrayIsArray(tc.args)) {
      hasRuntimeError = true;
      _ArrayPush(cases, {
        index: idx,
        passed: false,
        input: '无效测试用例',
        expected: '',
        actual: '',
        error: '测试用例格式无效（缺少 args 数组）',
      });
      continue;
    }
    const inputDisplay = tc.displayInput || _ArrayJoin(_ArrayMap(tc.args, safeStringify), ', ');
    const expectedDisplay = safeStringify(tc.expected);

    try {
      const args = deepClone(tc.args);
      let actual;
      let passed = false;
      let actualDisplay = '';

      if (judgeKind === 'standard') {
        actual = _FuncApply(userTarget, undefined, args);
        passed = deepEqual(actual, tc.expected, tol);
        actualDisplay = safeStringify(actual);
      } else if (judgeKind === 'unordered-array') {
        actual = _FuncApply(userTarget, undefined, args);
        passed = _ArrayIsArray(actual) && deepEqual(canonicalSort1D(actual), canonicalSort1D(tc.expected), tol);
        actualDisplay = safeStringify(actual);
      } else if (judgeKind === 'unordered-2d') {
        actual = _FuncApply(userTarget, undefined, args);
        const sortInner = Boolean(judgeMeta.sortInner);
        passed =
          _ArrayIsArray(actual) &&
          deepEqual(canonicalSort2D(actual, sortInner), canonicalSort2D(tc.expected, sortInner), tol);
        actualDisplay = safeStringify(actual);
      } else if (judgeKind === 'in-place-first-arg') {
        _FuncApply(userTarget, undefined, args);
        actual = args[0];
        passed = deepEqual(actual, tc.expected, tol);
        actualDisplay = safeStringify(actual);
      } else if (judgeKind === 'linked-list') {
        const listIndices = judgeMeta.listArgIndices || [0];
        for (let k = 0; k < listIndices.length; k++) {
          const li = listIndices[k];
          args[li] = _buildList(args[li]);
        }
        const ret = _FuncApply(userTarget, undefined, args);
        if (judgeMeta.returnsList) {
          const conv = _listToArray(ret);
          if (conv.ok) {
            actual = conv.value;
            passed = deepEqual(actual, tc.expected, tol);
            actualDisplay = safeStringify(actual);
          } else {
            actual = undefined;
            passed = false;
            actualDisplay = conv.display;
          }
        } else {
          actual = ret;
          passed = deepEqual(actual, tc.expected, tol);
          actualDisplay = safeStringify(actual);
        }
      } else if (judgeKind === 'linked-list-cycle') {
        const vals = args[0];
        const pos = args[1];
        const nodes = _ArrayMap(vals, (v) => new ListNode(v));
        for (let i = 0; i < nodes.length - 1; i++) nodes[i].next = nodes[i + 1];
        if (pos >= 0 && pos < nodes.length && nodes.length > 0) {
          nodes[nodes.length - 1].next = nodes[pos];
        }
        const head = nodes.length ? nodes[0] : null;
        const ret = userTarget(head);
        if (typeof tc.expected === 'boolean') {
          actual = ret;
          passed = actual === tc.expected;
          actualDisplay = safeStringify(actual);
        } else {
          if (ret === null) {
            actual = -1;
            actualDisplay = 'null (pos=-1)';
            passed = actual === tc.expected;
          } else if (ret === undefined) {
            actual = undefined;
            actualDisplay = 'undefined';
            passed = false;
          } else {
            const foundIdx = _ArrayIndexOf(nodes, ret);
            actual = foundIdx;
            actualDisplay = foundIdx >= 0 ? '节点索引 ' + foundIdx + ' (val=' + ret.val + ')' : '非原链表节点引用';
            passed = foundIdx >= 0 && actual === tc.expected;
          }
        }
      } else if (judgeKind === 'binary-tree') {
        const treeIndices = judgeMeta.treeArgIndices || [];
        for (let k = 0; k < treeIndices.length; k++) {
          const ti = treeIndices[k];
          args[ti] = _buildTree(args[ti]);
        }
        const ret = _FuncApply(userTarget, undefined, args);
        if (judgeMeta.returnsTree) {
          const conv = _treeToArray(ret);
          if (conv.ok) {
            actual = conv.value;
            passed = deepEqual(actual, tc.expected, tol);
            actualDisplay = safeStringify(actual);
          } else {
            actual = undefined;
            passed = false;
            actualDisplay = conv.display;
          }
        } else {
          actual = ret;
          passed = deepEqual(actual, tc.expected, tol);
          actualDisplay = safeStringify(actual);
        }
      } else if (judgeKind === 'class-ops') {
        const spec = args[0];
        const ops = spec.ops;
        const vals = spec.vals;
        const inst = _ReflectConstruct(userTarget, vals[0]);
        const out = [null];
        for (let k = 1; k < ops.length; k++) {
          const method = ops[k];
          if (typeof inst[method] !== 'function') {
            throw new Error('实例缺少方法 ' + method);
          }
          const r = _FuncApply(inst[method], inst, vals[k]);
          _ArrayPush(out, r === undefined ? null : r);
        }
        actual = out;
        passed = deepEqual(actual, tc.expected, tol);
        actualDisplay = safeStringify(actual);
      } else if (judgeKind === 'any-valid-substr') {
        const s = args[0];
        actual = userTarget(s);
        passed =
          typeof actual === 'string' &&
          actual.length === tc.expected.length &&
          _StringIncludes(s, actual) &&
          isPalindromeStr(actual);
        actualDisplay = safeStringify(actual);
      } else if (judgeKind === 'custom') {
        const mode = judgeMeta.customMode;
        if (mode === 'intersection-list') {
          const [arrA, arrB, skipA, skipB, intersectVal] = args;
          const headA = _buildList(_ArraySlice(arrA, 0, skipA));
          const headB = _buildList(_ArraySlice(arrB, 0, skipB));
          const shared = intersectVal !== 0 ? _buildList(_ArraySlice(arrA, skipA)) : null;
          let finalA = headA;
          if (finalA) {
            let p = finalA;
            while (p.next) p = p.next;
            p.next = shared;
          } else {
            finalA = shared;
          }
          let finalB = headB;
          if (finalB) {
            let p = finalB;
            while (p.next) p = p.next;
            p.next = shared;
          } else {
            finalB = shared;
          }
          const ret = userTarget(finalA, finalB);
          if (tc.expected === null) {
            passed = ret === null;
            actualDisplay =
              ret === null
                ? 'null'
                : ret === undefined
                  ? 'undefined'
                  : typeof ret === 'object' && !_ArrayIsArray(ret)
                    ? '节点(' + ret.val + ')'
                    : safeStringify(ret);
          } else {
            passed = ret === shared && ret !== null && ret.val === tc.expected;
            actualDisplay =
              ret === undefined
                ? 'undefined'
                : ret === null
                  ? 'null'
                  : typeof ret === 'object' && !_ArrayIsArray(ret)
                    ? (ret === shared ? _String(ret.val) : '非共享引用节点(' + ret.val + ')')
                    : safeStringify(ret);
          }
        } else if (mode === 'copy-random-list') {
          const pairs = args[0];
          const origNodes = _ArrayMap(pairs, (p) => new _Node(p[0], null, null));
          const origSet = new _Set();
          for (let i = 0; i < origNodes.length; i++) {
            _SetAdd(origSet, origNodes[i]);
            origNodes[i].next = i + 1 < origNodes.length ? origNodes[i + 1] : null;
            const rIdx = pairs[i][1];
            origNodes[i].random = rIdx !== null && rIdx !== undefined ? origNodes[rIdx] : null;
          }
          const ret = userTarget(origNodes.length ? origNodes[0] : null);
          if (ret !== null && (typeof ret !== 'object' || _ArrayIsArray(ret))) {
            passed = false;
            actualDisplay = ret === undefined ? 'undefined' : '非链表节点(' + safeStringify(ret) + ')';
          } else {
            const copied = [];
            const copyIndex = new _Map();
            let cur = ret;
            let deepCopyOk = true;
            let validNodes = true;
            while (cur !== null && cur !== undefined) {
              if (typeof cur !== 'object' || _ArrayIsArray(cur)) {
                validNodes = false;
                break;
              }
              if (copied.length > 2000 || _MapHas(copyIndex, cur)) throw new Error('复制链表疑似存在环');
              if (_SetHas(origSet, cur)) deepCopyOk = false;
              _MapSet(copyIndex, cur, copied.length);
              _ArrayPush(copied, cur);
              cur = cur.next;
            }
            if (!validNodes) {
              passed = false;
              actualDisplay = '复制链表中包含非节点元素(' + safeStringify(cur) + ')';
            } else {
              const serialized = _ArrayMap(copied, (n) => [
                n.val,
                n.random ? (_MapHas(copyIndex, n.random) ? _MapGet(copyIndex, n.random) : -999) : null,
              ]);
              passed = deepCopyOk && deepEqual(serialized, tc.expected, 0);
              actualDisplay = deepCopyOk ? safeStringify(serialized) : '浅拷贝错误(复用了原链表节点)';
            }
          }
        } else if (mode === 'merge-k-lists') {
          const heads = _ArrayMap(args[0], (a) => _buildList(a));
          const ret = userTarget(heads);
          const conv = _listToArray(ret);
          if (conv.ok) {
            actual = conv.value;
            passed = deepEqual(actual, tc.expected, 0);
            actualDisplay = safeStringify(actual);
          } else {
            actual = undefined;
            passed = false;
            actualDisplay = conv.display;
          }
        } else if (mode === 'sorted-array-to-bst') {
          const nums = args[0];
          const ret = userTarget(nums);
          const conv = _treeToArray(ret);
          if (!conv.ok) {
            passed = false;
            actualDisplay = conv.display;
          } else {
            const check = verifyBalancedBST(ret, nums);
            passed = check.ok;
            actualDisplay =
              '层序=' +
              safeStringify(conv.value) +
              ' (BST:' +
              check.validBst +
              ', 平衡:' +
              check.balanced +
              ')';
          }
        } else if (mode === 'flatten-tree') {
          const root = _buildTree(args[0]);
          userTarget(root);
          let hasLeft = false;
          let steps = 0;
          for (let cur = root; cur; cur = cur.right) {
            if (++steps > 10000) throw new Error('展开后的链表疑似存在环');
            if (cur.left !== null) {
              hasLeft = true;
              break;
            }
          }
          const conv = _treeToArray(root);
          actual = conv.ok ? conv.value : undefined;
          passed = conv.ok && !hasLeft && deepEqual(actual, tc.expected, 0);
          actualDisplay = !conv.ok
            ? conv.display
            : hasLeft
              ? '存在非空 left 指针: ' + safeStringify(actual)
              : safeStringify(actual);
        } else if (mode === 'lca-tree') {
          const [treeArr, pVal, qVal] = args;
          const root = _buildTree(treeArr);
          let pNode = null;
          let qNode = null;
          const nodeSet = new _Set();
          const find = (u) => {
            if (!u) return;
            _SetAdd(nodeSet, u);
            if (u.val === pVal) pNode = u;
            if (u.val === qVal) qNode = u;
            find(u.left);
            find(u.right);
          };
          find(root);
          const ret = userTarget(root, pNode, qNode);
          passed = Boolean(ret && _SetHas(nodeSet, ret) && ret.val === tc.expected);
          actualDisplay = ret ? _String(ret.val) : 'null';
        } else {
          throw new Error('未知自定义判题模式: ' + mode);
        }
      }

      if (passed) passedCount++;
      _ArrayPush(cases, {
        index: idx,
        passed,
        input: inputDisplay,
        expected: expectedDisplay,
        actual: actualDisplay,
        stdout: logsRef.list.length ? _ArrayJoin(logsRef.list, '\\n') : undefined,
      });
    } catch (err) {
      hasRuntimeError = true;
      _ArrayPush(cases, {
        index: idx,
        passed: false,
        input: inputDisplay,
        expected: expectedDisplay,
        actual: '',
        stdout: logsRef.list.length ? _ArrayJoin(logsRef.list, '\\n') : undefined,
        error: err && err.message ? err.message : _String(err),
      });
    }
  }

  const runtimeMs = _MathMax(1, _MathRound(_perfNow() - tStart));
  const status = hasRuntimeError ? 'RE' : passedCount === testCases.length ? 'AC' : 'WA';
  return {
    status,
    passedCount,
    totalCount: testCases.length,
    runtimeMs,
    cases,
  };
}

if (typeof self !== 'undefined' && typeof self.onmessage !== 'undefined') {
  self.onmessage = function (ev) {
    const token = ev && ev.data ? ev.data.token : undefined;
    try {
      const result = runJudgePayload(ev.data);
      result.token = token;
      if (_postMessage) _postMessage(result);
    } catch (err) {
      if (_postMessage) {
        _postMessage({
          token,
          status: 'RE',
          passedCount: 0,
          totalCount: (ev && ev.data && ev.data.testCases && ev.data.testCases.length) || 0,
          runtimeMs: 1,
          cases: [
            {
              index: 0,
              passed: false,
              input: '判题引擎异常',
              expected: '',
              actual: '',
              error: err && err.message ? err.message : _String(err),
            },
          ],
        });
      }
    }
  };
}
`;
}

function createAbortError(): Error {
  const err = new Error('Operation aborted');
  err.name = 'AbortError';
  return err;
}

/**
 * Runs user JavaScript code inside an isolated Blob Web Worker with a hard 2000ms timeout.
 */
export function runLeetCodeJS(
  problem: LeetCodeProblem,
  userCode: string,
  signal?: AbortSignal,
): Promise<JudgeResult> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError());
      return;
    }

    if (!problem.testCases || problem.testCases.length === 0) {
      resolve({
        status: 'RE',
        passedCount: 0,
        totalCount: 0,
        runtimeMs: 0,
        cases: [
          {
            index: 0,
            passed: false,
            input: '测试用例检查',
            expected: '至少包含 1 组测试用例',
            actual: '',
            error: '题目缺少有效测试用例，无法判定通过。',
          },
        ],
      });
      return;
    }

    if (typeof Worker === 'undefined' || typeof Blob === 'undefined') {
      resolve({
        status: 'RE',
        passedCount: 0,
        totalCount: problem.testCases.length,
        runtimeMs: 0,
        cases: [
          {
            index: 0,
            passed: false,
            input: '环境检查',
            expected: '支持 Web Worker 的浏览器环境',
            actual: '',
            error: '当前运行环境不支持 Web Worker 沙箱判题。',
          },
        ],
      });
      return;
    }

    const blob = new Blob([buildLeetCodeWorkerSource()], { type: 'application/javascript' });
    const workerUrl = URL.createObjectURL(blob);
    let worker: Worker;
    try {
      worker = new Worker(workerUrl);
    } catch (err) {
      URL.revokeObjectURL(workerUrl);
      resolve({
        status: 'RE',
        passedCount: 0,
        totalCount: problem.testCases.length,
        runtimeMs: 0,
        cases: [
          {
            index: 0,
            passed: false,
            input: '沙箱初始化',
            expected: '成功创建 Web Worker 沙箱',
            actual: '',
            error: err instanceof Error ? err.message : '无法创建 Web Worker 沙箱。',
          },
        ],
      });
      return;
    }

    let settled = false;
    const onAbort = () => {
      if (settled) return;
      settled = true;
      globalThis.clearTimeout(timer);
      cleanup();
      reject(createAbortError());
    };
    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort);
      try {
        worker.terminate();
      } catch {
        // Ignore termination error
      }
      URL.revokeObjectURL(workerUrl);
    };

    const timer = globalThis.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        status: 'TLE',
        passedCount: 0,
        totalCount: problem.testCases.length,
        runtimeMs: WORKER_TIMEOUT_MS,
        cases: [
          {
            index: 0,
            passed: false,
            input: '全局超时保护',
            expected: `<= ${WORKER_TIMEOUT_MS} ms`,
            actual: `> ${WORKER_TIMEOUT_MS} ms`,
            error: `Time Limit Exceeded：代码执行超过 ${WORKER_TIMEOUT_MS}ms（请检查是否存在死循环或复杂度过高），沙箱已安全终止。`,
          },
        ],
      });
    }, WORKER_TIMEOUT_MS);

    if (signal) {
      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    const runToken =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;

    worker.onmessage = (ev: MessageEvent<JudgeResult & { token?: string }>) => {
      if (settled) return;
      const data = ev.data;
      if (!data || data.token !== runToken) {
        settled = true;
        globalThis.clearTimeout(timer);
        cleanup();
        resolve({
          status: 'RE',
          passedCount: 0,
          totalCount: problem.testCases.length,
          runtimeMs: 1,
          cases: [
            {
              index: 0,
              passed: false,
              input: '沙箱完整性校验',
              expected: '有效的判题结果令牌',
              actual: '',
              error: '检测到异常的沙箱消息令牌，已拒绝本次判题结果。',
            },
          ],
        });
        return;
      }
      settled = true;
      globalThis.clearTimeout(timer);
      cleanup();
      const validCases = Array.isArray(data.cases) ? data.cases : [];
      const verifiedPassedCount = validCases.filter((c) => Boolean(c && c.passed === true)).length;
      const canAcceptAC =
        problem.testCases.length > 0 &&
        data.status === 'AC' &&
        data.totalCount === problem.testCases.length &&
        validCases.length === problem.testCases.length &&
        verifiedPassedCount === problem.testCases.length;
      if (data.status === 'AC' && !canAcceptAC) {
        resolve({
          status: 'RE',
          passedCount: Math.min(verifiedPassedCount, problem.testCases.length),
          totalCount: problem.testCases.length,
          runtimeMs: typeof data.runtimeMs === 'number' ? data.runtimeMs : 1,
          cases: validCases.length
            ? validCases
            : [
                {
                  index: 0,
                  passed: false,
                  input: '沙箱完整性校验',
                  expected: `完整执行 ${problem.testCases.length} 组用例`,
                  actual: '',
                  error: '判题结果与测试用例总数不一致，已拒绝 AC。',
                },
              ],
        });
        return;
      }
      const { token: _discardedToken, ...cleanResult } = data;
      resolve(cleanResult);
    };

    worker.onmessageerror = () => {
      if (settled) return;
      settled = true;
      globalThis.clearTimeout(timer);
      cleanup();
      resolve({
        status: 'RE',
        passedCount: 0,
        totalCount: problem.testCases.length,
        runtimeMs: 1,
        cases: [
          {
            index: 0,
            passed: false,
            input: '沙箱消息反序列化',
            expected: '可序列化的判题结果',
            actual: '',
            error: '判题结果无法从 Web Worker 沙箱反序列化。',
          },
        ],
      });
    };

    worker.onerror = (ev: ErrorEvent) => {
      if (settled) return;
      settled = true;
      globalThis.clearTimeout(timer);
      cleanup();
      resolve({
        status: 'RE',
        passedCount: 0,
        totalCount: problem.testCases.length,
        runtimeMs: 1,
        cases: [
          {
            index: 0,
            passed: false,
            input: 'Worker 运行时错误',
            expected: '正常执行',
            actual: '',
            error: ev.message || '代码执行时发生未捕获异常。',
          },
        ],
      });
    };

    try {
      worker.postMessage({
        token: runToken,
        code: userCode,
        funcName: problem.funcName,
        judgeKind: problem.judgeKind,
        judgeMeta: problem.judgeMeta ?? {},
        testCases: problem.testCases,
      });
    } catch (err) {
      if (settled) return;
      settled = true;
      globalThis.clearTimeout(timer);
      cleanup();
      resolve({
        status: 'RE',
        passedCount: 0,
        totalCount: problem.testCases.length,
        runtimeMs: 0,
        cases: [
          {
            index: 0,
            passed: false,
            input: '沙箱通信阶段',
            expected: '正常向 Worker 投递判题任务',
            actual: '',
            error: err instanceof Error ? err.message : '向 Web Worker 投递任务失败。',
          },
        ],
      });
    }
  });
}

function loadSharedAiConfig(): SharedAiConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SHARED_AI_CONFIG_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const obj = parsed as Record<string, unknown>;
    const mode =
      typeof obj.mode === 'string' && (obj.mode === 'local' || obj.mode === 'ai')
        ? obj.mode
        : undefined;
    const provider =
      typeof obj.provider === 'string' &&
      (obj.provider === 'deepseek' ||
        obj.provider === 'openai' ||
        obj.provider === 'gemini' ||
        obj.provider === 'custom')
        ? obj.provider
        : undefined;
    const apiKey = typeof obj.apiKey === 'string' ? obj.apiKey : undefined;
    const baseUrl = typeof obj.baseUrl === 'string' ? obj.baseUrl : undefined;
    const model = typeof obj.model === 'string' ? obj.model : undefined;
    return { mode, provider, apiKey, baseUrl, model };
  } catch {
    return null;
  }
}

export function hasConfiguredAiKey(): boolean {
  const cfg = loadSharedAiConfig();
  return Boolean(
    cfg &&
      cfg.mode === 'ai' &&
      typeof cfg.apiKey === 'string' &&
      cfg.apiKey.trim().length > 6,
  );
}

/**
 * Instant offline heuristic code review for JS, C++, and Python.
 */
function buildLocalHeuristicReview(
  problem: LeetCodeProblem,
  language: CodeLanguage,
  code: string,
  lastJudge: JudgeResult | null,
): AiCodeReviewResult {
  const trimmed = code.trim();
  const starter = problem.starterCode[language].trim();
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0 && !l.trim().startsWith('//') && !l.trim().startsWith('#'));

  if (!trimmed || trimmed === starter || lines.length <= 2) {
    return {
      mode: 'local',
      score: 15,
      summary: '当前代码仍接近初始模板，尚未写出核心算法实现。',
      complexity: `目标参考复杂度：${problem.solution.complexity}`,
      strengths: ['已保留标准函数/类签名，结构清晰'],
      suggestions: [
        `先阅读核心提示：${problem.hint}`,
        language === 'js'
          ? '补全逻辑后按 Ctrl+Enter 运行沙箱判题，或点击「填入参考题解」对比学习。'
          : '补全核心算法后可再次点击 AI 代码点评，或切换至「三语言官方题解」核对实现细节。',
      ],
      note: '本地启发式快评（在《吉米多维奇》中配置大模型 API Key 后将自动启用深度 AI 点评）',
    };
  }

  const strengths: string[] = [];
  const suggestions: string[] = [];
  let score = 74;

  const hasHash = /(new Map|new Set|unordered_map|unordered_set|defaultdict|Counter|\bdict\b|\bset\()/.test(trimmed);
  const hasSort = /(\.sort\(|std::sort|sort\(|sorted\()/.test(trimmed);
  const hasBinarySearch = /(>> 1|\/\/ 2|lower_bound|upper_bound|bisect)/.test(trimmed);
  const hasStackQueue = /(stack<|queue<|deque|\.pop\(|\.shift\(|heapq|priority_queue)/.test(trimmed);
  const hasDp = /(\bdp\b|memo|cache)/.test(trimmed);
  const escapedFuncName = problem.funcName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hasRecursion = new RegExp(`\\b(dfs|bfs|backtrack|solve|${escapedFuncName})\\s*\\(`).test(trimmed);
  const loopCount = (trimmed.match(/\b(for|while)\b/g) || []).length;

  if (hasHash) strengths.push('善用哈希表/集合优化查找，有助于降低重复查询开销');
  if (hasBinarySearch) strengths.push('使用了二分收缩思路，能将搜索维度压至对数级');
  if (hasStackQueue) strengths.push('使用了栈/队列/堆等经典数据结构管理候选状态');
  if (hasDp) strengths.push('采用了动态规划/状态数组记录子问题最优解');
  if (hasRecursion) strengths.push('使用了清晰的递归/搜索函数分解问题结构');
  if (strengths.length === 0) {
    strengths.push(`代码共 ${lines.length} 行有效语句，整体结构紧凑可读`);
  }

  // Cross-check with JS judge result if available
  if (language === 'js' && lastJudge) {
    if (lastJudge.status === 'AC') {
      score = 92;
      strengths.unshift(`已通过全部 ${lastJudge.totalCount}/${lastJudge.totalCount} 组自动化测试（耗时 ${lastJudge.runtimeMs}ms）`);
    } else if (lastJudge.status === 'TLE') {
      score = 52;
      suggestions.push('实测触发超时（TLE）：请排查死循环，或将嵌套循环降维至目标复杂度。');
    } else if (lastJudge.status === 'RE') {
      score = 48;
      suggestions.push('实测发生运行时错误（RE）：请重点检查空指针/数组越界（如 head === null 或空数组）。');
    } else {
      score = Math.max(55, Math.round(55 + (lastJudge.passedCount / Math.max(1, lastJudge.totalCount)) * 28));
      suggestions.push(
        `当前通过 ${lastJudge.passedCount}/${lastJudge.totalCount} 组用例，建议对照首个未通过用例的期望输出排查边界条件。`,
      );
    }
  } else {
    // Static hints for C++ / Python or unrun JS
    if (language === 'cpp' && !trimmed.includes('return') && !trimmed.includes('void')) {
      score -= 10;
      suggestions.push('未检测到明显的 return 语句，请确认非 void 函数在所有分支均有返回值。');
    }
    if (language === 'py' && /\bpass\b/.test(trimmed)) {
      score -= 12;
      suggestions.push('代码中仍包含占位语句 pass，请确认所有分支已实现完毕。');
    }
    if (loopCount >= 3 && !hasDp && !hasBinarySearch) {
      suggestions.push('检测到较多循环结构，可评估是否存在可合并的遍历或使用哈希/双指针降维。');
    }
    if (hasSort && problem.solution.complexity.includes('O(n)') && !problem.solution.complexity.includes('log')) {
      suggestions.push('本题存在线性时间 O(n) 的最优解法，可尝试摆脱排序以进一步提速。');
    }
  }

  // Edge case reminder
  if (!/(if\s*\(|==\s*0|===?\s*0|empty\(|not\s+|!\w+\.length|!root|!head)/.test(trimmed)) {
    suggestions.push('建议补充空输入、单元素或空指针等边界防御判断。');
  }

  if (suggestions.length === 0) {
    suggestions.push(`可对照官方参考思路（${problem.solution.complexity}）进一步审视空间常数与边界可读性。`);
  }

  let estimatedComplexity = `参考最优：${problem.solution.complexity}`;
  if (hasBinarySearch && loopCount <= 1) estimatedComplexity = `预估含对数二分阶段 · ${estimatedComplexity}`;
  else if (hasSort) estimatedComplexity = `预估含 O(n log n) 排序阶段 · ${estimatedComplexity}`;
  else if (loopCount >= 2 && !hasHash && !hasStackQueue) estimatedComplexity = `预估含多重循环（留意 O(n²) 风险） · ${estimatedComplexity}`;

  return {
    mode: 'local',
    score: Math.min(98, Math.max(30, score)),
    summary:
      score >= 90
        ? '代码逻辑扎实且已通过全部沙箱验证，达到了面试高质量标准！'
        : score >= 72
          ? '核心框架已具雏形，算法方向清晰，建议结合边界与复杂度提示进一步打磨。'
          : '代码已具备基础逻辑，但存在边界或性能隐患，建议先修复报错/用例偏差。',
    complexity: estimatedComplexity,
    strengths: strengths.slice(0, 3),
    suggestions: suggestions.slice(0, 3),
    note: '本地智能代码快评（若在《吉米多维奇》中配置了 DeepSeek/OpenAI/Gemini Key，将自动升级为大模型深度评审）',
  };
}

/**
 * Reviews user code (JS / C++ / Python) using the user's configured LLM API if available,
 * automatically falling back to instant local heuristic analysis.
 */
export async function reviewLeetCodeSolution(
  problem: LeetCodeProblem,
  language: CodeLanguage,
  code: string,
  lastJudge: JudgeResult | null,
  signal?: AbortSignal,
): Promise<AiCodeReviewResult> {
  if (signal?.aborted) {
    throw createAbortError();
  }

  const localFallback = () => buildLocalHeuristicReview(problem, language, code, lastJudge);
  const cfg = loadSharedAiConfig();
  const apiKey = typeof cfg?.apiKey === 'string' ? cfg.apiKey.trim() : '';

  if (cfg?.mode !== 'ai' || !apiKey) {
    return localFallback();
  }

  const langLabel = language === 'js' ? 'JavaScript' : language === 'cpp' ? 'C++' : 'Python';
  const judgeSummary =
    language === 'js' && lastJudge
      ? `浏览器沙箱实测结果：${lastJudge.status}（通过 ${lastJudge.passedCount}/${lastJudge.totalCount}，耗时 ${lastJudge.runtimeMs}ms）。`
      : '（未在浏览器沙箱运行，请直接静态审查正确性与边界条件）';

  const systemPrompt =
    '你是一位资深算法面试官与力扣导师。请用简洁中文评审用户的代码，严格只输出合法 JSON 对象（不要加 Markdown 代码块）：{"score":0-100整数,"summary":"一句总评","complexity":"时间与空间复杂度分析","strengths":["优点1","优点2"],"suggestions":["改进建议1","改进建议2"]}';
  const userPrompt = `题目：LC ${problem.id} ${problem.title} (${problem.enTitle})\n题意：${problem.statement}\n参考思路：${problem.solution.approach} (${problem.solution.complexity})\n语言：${langLabel}\n${judgeSummary}\n用户代码：\n${code}`;

  const provider = cfg?.provider || 'deepseek';
  const defaultBase =
    provider === 'gemini'
      ? 'https://generativelanguage.googleapis.com/v1beta'
      : provider === 'openai'
        ? 'https://api.openai.com/v1'
        : 'https://api.deepseek.com/v1';
  const base = validateAiBaseUrl(cfg?.baseUrl?.trim() || defaultBase);
  if (!base) {
    return {
      ...localFallback(),
      note: 'API Base URL 不合法或协议不安全，已自动降级为本地批改。',
    };
  }

  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  if (signal) {
    signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const timeoutId = globalThis.setTimeout(() => controller.abort(), 22000);

  try {
    let rawText = '';

    if (provider === 'gemini') {
      const model = cfg?.model?.trim() || 'gemini-2.0-flash';
      const resp = await fetch(`${base}/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
          generationConfig: { temperature: 0.2 },
        }),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      rawText = json.candidates?.[0]?.content?.parts?.[0]?.text || '';
    } else {
      const model = cfg?.model?.trim() || (provider === 'openai' ? 'gpt-4o-mini' : 'deepseek-chat');
      const resp = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          temperature: 0.2,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      rawText = json.choices?.[0]?.message?.content || '';
    }

    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
    const match = cleaned.match(/\{[\s\S]*\}/);
    const parsedRaw: unknown = JSON.parse(match ? match[0] : cleaned);
    if (!parsedRaw || typeof parsedRaw !== 'object' || Array.isArray(parsedRaw)) {
      return {
        ...localFallback(),
        note: '远程 AI 返回格式异常，已自动切换为本地智能快评',
      };
    }
    const parsed = parsedRaw as Partial<AiCodeReviewResult>;
    const hasValidScore = typeof parsed.score === 'number' && Number.isFinite(parsed.score);
    const summary = typeof parsed.summary === 'string' ? parsed.summary.trim() : '';
    const strengths = Array.isArray(parsed.strengths)
      ? parsed.strengths.map((s) => String(s).trim()).filter(Boolean).slice(0, 4)
      : [];
    const suggestions = Array.isArray(parsed.suggestions)
      ? parsed.suggestions.map((s) => String(s).trim()).filter(Boolean).slice(0, 4)
      : [];
    if (!hasValidScore && !summary && strengths.length === 0 && suggestions.length === 0) {
      return {
        ...localFallback(),
        note: '远程 AI 返回缺少有效评审字段，已自动切换为本地智能快评',
      };
    }
    const fallbackForEmpty =
      strengths.length === 0 || suggestions.length === 0 ? localFallback() : null;

    return {
      mode: 'ai',
      score: hasValidScore ? Math.max(0, Math.min(100, Math.round(parsed.score!))) : 80,
      summary: summary || 'AI 已完成代码评审。',
      complexity:
        typeof parsed.complexity === 'string' && parsed.complexity.trim()
          ? parsed.complexity.trim()
          : problem.solution.complexity,
      strengths: strengths.length > 0 ? strengths : (fallbackForEmpty?.strengths ?? []),
      suggestions: suggestions.length > 0 ? suggestions : (fallbackForEmpty?.suggestions ?? []),
      note: `由已配置的 ${provider.toUpperCase()} 大模型生成`,
    };
  } catch (err) {
    if (signal?.aborted) {
      throw createAbortError();
    }
    const fb = localFallback();
    const reason =
      err instanceof Error && err.name === 'AbortError'
        ? '请求超时'
        : err instanceof Error
          ? err.message
          : '网络受限';
    return {
      ...fb,
      note: `远程 AI 接口调用失败（${reason}），已自动切换为本地智能快评`,
    };
  } finally {
    globalThis.clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}
