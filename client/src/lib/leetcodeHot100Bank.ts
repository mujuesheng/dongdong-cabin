/**
 * 《力扣热题 100 · 在线刷题与自动判题工坊》完整题库
 * 收录全部 100 道经典 LeetCode Hot 100 算法题，覆盖 15 大核心专题，
 * 每题内置中英标题、清晰题意与约束、示例、三语言模板 (JS/C++/Python)、
 * 思路提示、复杂度分析、三语言官方参考题解与 3+ 组可运行自动化测试用例。
 */

export type LeetCodeCategoryId =
  | 'hash'
  | 'two-pointers'
  | 'sliding-window'
  | 'substring'
  | 'array'
  | 'matrix'
  | 'linked-list'
  | 'binary-tree'
  | 'graph'
  | 'backtracking'
  | 'binary-search'
  | 'stack'
  | 'heap'
  | 'greedy-dp'
  | 'multi-dp-trick';

export type LeetCodeDifficulty = 'easy' | 'medium' | 'hard';

export type LeetCodeJudgeKind =
  | 'standard'
  | 'unordered-array'
  | 'unordered-2d'
  | 'in-place-first-arg'
  | 'linked-list'
  | 'binary-tree'
  | 'class-ops'
  | 'any-valid-substr'
  | 'linked-list-cycle'
  | 'custom';

export interface LeetCodeJudgeMeta {
  sortInner?: boolean;
  listArgIndices?: number[];
  treeArgIndices?: number[];
  returnsList?: boolean;
  returnsTree?: boolean;
  customMode?:
    | 'intersection-list'
    | 'copy-random-list'
    | 'merge-k-lists'
    | 'sorted-array-to-bst'
    | 'flatten-tree'
    | 'lca-tree';
  floatTolerance?: number;
}

export interface LeetCodeCategoryMeta {
  readonly id: LeetCodeCategoryId;
  readonly name: string;
  readonly emoji: string;
  readonly desc: string;
}

export interface LeetCodeExample {
  readonly input: string;
  readonly output: string;
  readonly explanation?: string;
}

export interface LeetCodeTestCase {
  readonly args: unknown[];
  readonly expected: unknown;
  readonly displayInput?: string;
}

export interface LeetCodeProblem {
  readonly id: number;
  readonly slug: string;
  readonly title: string;
  readonly enTitle: string;
  readonly categoryId: LeetCodeCategoryId;
  readonly categoryName: string;
  readonly difficulty: LeetCodeDifficulty;
  readonly statement: string;
  readonly examples: readonly LeetCodeExample[];
  readonly funcName: string;
  readonly starterCode: {
    readonly js: string;
    readonly cpp: string;
    readonly py: string;
  };
  readonly hint: string;
  readonly solution: {
    readonly approach: string;
    readonly complexity: string;
    readonly js: string;
    readonly cpp: string;
    readonly py: string;
  };
  readonly judgeKind: LeetCodeJudgeKind;
  readonly judgeMeta?: LeetCodeJudgeMeta;
  readonly testCases: readonly LeetCodeTestCase[];
}

export const LEETCODE_CATEGORIES: readonly LeetCodeCategoryMeta[] = [
  { id: 'hash', name: '哈希', emoji: '#️⃣', desc: '哈希表查重与映射优化' },
  { id: 'two-pointers', name: '双指针', emoji: '👆', desc: '对撞指针与快慢指针' },
  { id: 'sliding-window', name: '滑动窗口', emoji: '🪟', desc: '动态窗口维护子串状态' },
  { id: 'substring', name: '子串', emoji: '✂️', desc: '前缀和、单调队列与覆盖窗口' },
  { id: 'array', name: '普通数组', emoji: '📊', desc: '区间合并、前后缀与原地哈希' },
  { id: 'matrix', name: '矩阵', emoji: '🧮', desc: '螺旋模拟、原地翻转与阶梯搜索' },
  { id: 'linked-list', name: '链表', emoji: '🔗', desc: '反转、环检测、归并与 LRU' },
  { id: 'binary-tree', name: '二叉树', emoji: '🌲', desc: 'DFS/BFS、BST 与树形 DP' },
  { id: 'graph', name: '图论', emoji: '🕸️', desc: '岛屿搜索、拓扑排序与字典树' },
  { id: 'backtracking', name: '回溯', emoji: '🧭', desc: '排列组合、子集与棋盘剪枝' },
  { id: 'binary-search', name: '二分查找', emoji: '🔍', desc: '边界二分、旋转数组与中位数' },
  { id: 'stack', name: '栈', emoji: '📚', desc: '括号匹配、辅助栈与单调栈' },
  { id: 'heap', name: '堆', emoji: '⛰️', desc: 'Top-K、快选与对顶堆' },
  { id: 'greedy-dp', name: '贪心与动态规划', emoji: '⚡', desc: '贪心区间与经典线性/背包 DP' },
  { id: 'multi-dp-trick', name: '多维 DP 与技巧', emoji: '🎯', desc: '二维 DP、位运算与原地技巧' },
] as const;

export const LEETCODE_HOT_100: readonly LeetCodeProblem[] = [
  // ======================== 1. 哈希 (3 题) ========================
  {
    id: 1,
    slug: 'two-sum',
    title: '两数之和',
    enTitle: 'Two Sum',
    categoryId: 'hash',
    categoryName: '哈希',
    difficulty: 'easy',
    statement:
      '给定一个整数数组 nums 和一个整数目标值 target，请你在该数组中找出和为目标值 target 的那两个整数，并返回它们的数组下标。你可以假设每种输入只会对应一个答案，且不能使用两次相同的元素。\n约束：2 <= nums.length <= 10^4，-10^9 <= nums[i], target <= 10^9。',
    examples: [
      { input: 'nums = [2,7,11,15], target = 9', output: '[0,1]', explanation: 'nums[0] + nums[1] == 9' },
      { input: 'nums = [3,2,4], target = 6', output: '[1,2]' },
    ],
    funcName: 'twoSum',
    starterCode: {
      js: `function twoSum(nums, target) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    vector<int> twoSum(vector<int>& nums, int target) {\n        \n    }\n};`,
      py: `class Solution:\n    def twoSum(self, nums: List[int], target: int) -> List[int]:\n        pass`,
    },
    hint: '哈希表记录「数值 → 下标」，边遍历边查询 target - nums[i]。时间 O(n)，空间 O(n)。',
    solution: {
      approach: '使用哈希表存储已遍历元素的值和索引。遍历到 x 时检查 target - x 是否已在表中，若存在则直接返回两者下标。',
      complexity: '时间 O(n) · 空间 O(n)',
      js: `function twoSum(nums, target) {\n  const map = new Map();\n  for (let i = 0; i < nums.length; i++) {\n    const need = target - nums[i];\n    if (map.has(need)) return [map.get(need), i];\n    map.set(nums[i], i);\n  }\n  return [];\n}`,
      cpp: `class Solution {\npublic:\n    vector<int> twoSum(vector<int>& nums, int target) {\n        unordered_map<int, int> mp;\n        for (int i = 0; i < (int)nums.size(); ++i) {\n            auto it = mp.find(target - nums[i]);\n            if (it != mp.end()) return {it->second, i};\n            mp[nums[i]] = i;\n        }\n        return {};\n    }\n};`,
      py: `class Solution:\n    def twoSum(self, nums: List[int], target: int) -> List[int]:\n        mp = {}\n        for i, x in enumerate(nums):\n            if target - x in mp:\n                return [mp[target - x], i]\n            mp[x] = i\n        return []`,
    },
    judgeKind: 'unordered-array',
    testCases: [
      { args: [[2, 7, 11, 15], 9], expected: [0, 1] },
      { args: [[3, 2, 4], 6], expected: [1, 2] },
      { args: [[3, 3], 6], expected: [0, 1] },
      { args: [[-1, -2, -3, -4, -5], -8], expected: [2, 4] },
    ],
  },
  {
    id: 49,
    slug: 'group-anagrams',
    title: '字母异位词分组',
    enTitle: 'Group Anagrams',
    categoryId: 'hash',
    categoryName: '哈希',
    difficulty: 'medium',
    statement:
      '给你一个字符串数组 strs，请你将字母异位词组合在一起。可以按任意顺序返回结果列表。字母异位词是由重新排列源单词的所有字母得到的一个新单词。\n约束：1 <= strs.length <= 10^4，0 <= strs[i].length <= 100，仅含小写英文字母。',
    examples: [
      { input: 'strs = ["eat","tea","tan","ate","nat","bat"]', output: '[["bat"],["nat","tan"],["ate","eat","tea"]]' },
      { input: 'strs = [""]', output: '[[""]]' },
    ],
    funcName: 'groupAnagrams',
    starterCode: {
      js: `function groupAnagrams(strs) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    vector<vector<string>> groupAnagrams(vector<string>& strs) {\n        \n    }\n};`,
      py: `class Solution:\n    def groupAnagrams(self, strs: List[str]) -> List[List[str]]:\n        pass`,
    },
    hint: '将每个字符串按字符排序后的结果作为哈希键进行分组。时间 O(nk log k)，空间 O(nk)。',
    solution: {
      approach: '互为字母异位词的字符串排序后完全相同。以排序后的字符串为 key，将原字符串收集进对应的哈希桶中。',
      complexity: '时间 O(nk log k) · 空间 O(nk)',
      js: `function groupAnagrams(strs) {\n  const map = new Map();\n  for (const s of strs) {\n    const key = s.split('').sort().join('');\n    if (!map.has(key)) map.set(key, []);\n    map.get(key).push(s);\n  }\n  return Array.from(map.values());\n}`,
      cpp: `class Solution {\npublic:\n    vector<vector<string>> groupAnagrams(vector<string>& strs) {\n        unordered_map<string, vector<string>> mp;\n        for (const auto& s : strs) {\n            string key = s;\n            sort(key.begin(), key.end());\n            mp[key].push_back(s);\n        }\n        vector<vector<string>> ans;\n        for (auto& [_, v] : mp) ans.push_back(std::move(v));\n        return ans;\n    }\n};`,
      py: `class Solution:\n    def groupAnagrams(self, strs: List[str]) -> List[List[str]]:\n        mp = defaultdict(list)\n        for s in strs:\n            mp[''.join(sorted(s))].append(s)\n        return list(mp.values())`,
    },
    judgeKind: 'unordered-2d',
    judgeMeta: { sortInner: true },
    testCases: [
      {
        args: [['eat', 'tea', 'tan', 'ate', 'nat', 'bat']],
        expected: [['bat'], ['nat', 'tan'], ['ate', 'eat', 'tea']],
      },
      { args: [['']], expected: [['']] },
      { args: [['a']], expected: [['a']] },
    ],
  },
  {
    id: 128,
    slug: 'longest-consecutive-sequence',
    title: '最长连续序列',
    enTitle: 'Longest Consecutive Sequence',
    categoryId: 'hash',
    categoryName: '哈希',
    difficulty: 'medium',
    statement:
      '给定一个未排序的整数数组 nums，找出数字连续的最长序列（不要求序列元素在原数组中连续）的长度。请你设计并实现时间复杂度为 O(n) 的算法解决此问题。\n约束：0 <= nums.length <= 10^5，-10^9 <= nums[i] <= 10^9。',
    examples: [
      { input: 'nums = [100,4,200,1,3,2]', output: '4', explanation: '最长数字连续序列是 [1, 2, 3, 4]，长度为 4。' },
      { input: 'nums = [0,3,7,2,5,8,4,6,0,1]', output: '9' },
    ],
    funcName: 'longestConsecutive',
    starterCode: {
      js: `function longestConsecutive(nums) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int longestConsecutive(vector<int>& nums) {\n        \n    }\n};`,
      py: `class Solution:\n    def longestConsecutive(self, nums: List[int]) -> int:\n        pass`,
    },
    hint: '放入哈希集合 Set；仅当 x - 1 不在集合中时，从 x 作为起点向后枚举 x+1, x+2...。时间 O(n)。',
    solution: {
      approach: '将所有元素去重存入 Set。遍历集合中每个数 x，只有当 x - 1 不存在时才说明 x 是某段连续序列的起点，随后不断递增统计长度。',
      complexity: '时间 O(n) · 空间 O(n)',
      js: `function longestConsecutive(nums) {\n  const set = new Set(nums);\n  let best = 0;\n  for (const x of set) {\n    if (!set.has(x - 1)) {\n      let cur = x;\n      while (set.has(cur + 1)) cur++;\n      best = Math.max(best, cur - x + 1);\n    }\n  }\n  return best;\n}`,
      cpp: `class Solution {\npublic:\n    int longestConsecutive(vector<int>& nums) {\n        unordered_set<int> st(nums.begin(), nums.end());\n        int best = 0;\n        for (int x : st) {\n            if (!st.count(x - 1)) {\n                int cur = x;\n                while (st.count(cur + 1)) ++cur;\n                best = max(best, cur - x + 1);\n            }\n        }\n        return best;\n    }\n};`,
      py: `class Solution:\n    def longestConsecutive(self, nums: List[int]) -> int:\n        st, best = set(nums), 0\n        for x in st:\n            if x - 1 not in st:\n                cur = x\n                while cur + 1 in st:\n                    cur += 1\n                best = max(best, cur - x + 1)\n        return best`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[100, 4, 200, 1, 3, 2]], expected: 4 },
      { args: [[0, 3, 7, 2, 5, 8, 4, 6, 0, 1]], expected: 9 },
      { args: [[]], expected: 0 },
      { args: [[1, 2, 0, 1]], expected: 3 },
    ],
  },

  // ======================== 2. 双指针 (4 题) ========================
  {
    id: 283,
    slug: 'move-zeroes',
    title: '移动零',
    enTitle: 'Move Zeroes',
    categoryId: 'two-pointers',
    categoryName: '双指针',
    difficulty: 'easy',
    statement:
      '给定一个数组 nums，编写一个函数将所有 0 移动到数组的末尾，同时保持非零元素的相对顺序。必须在不复制数组的情况下原地对数组进行操作。\n约束：1 <= nums.length <= 10^4。',
    examples: [
      { input: 'nums = [0,1,0,3,12]', output: '[1,3,12,0,0]' },
      { input: 'nums = [0]', output: '[0]' },
    ],
    funcName: 'moveZeroes',
    starterCode: {
      js: `function moveZeroes(nums) {\n  // 请原地修改 nums，无需返回值\n}`,
      cpp: `class Solution {\npublic:\n    void moveZeroes(vector<int>& nums) {\n        \n    }\n};`,
      py: `class Solution:\n    def moveZeroes(self, nums: List[int]) -> None:\n        pass`,
    },
    hint: '快慢双指针：慢指针 slow 指向下一个非零放置位置，快指针遍历遇非零即交换。时间 O(n)，空间 O(1)。',
    solution: {
      approach: '维护慢指针 slow 指向已处理好的非零区间末尾。快指针 fast 扫描数组，每遇到非零元素便与 nums[slow] 交换并推进 slow。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function moveZeroes(nums) {\n  let slow = 0;\n  for (let fast = 0; fast < nums.length; fast++) {\n    if (nums[fast] !== 0) {\n      [nums[slow], nums[fast]] = [nums[fast], nums[slow]];\n      slow++;\n    }\n  }\n}`,
      cpp: `class Solution {\npublic:\n    void moveZeroes(vector<int>& nums) {\n        int slow = 0;\n        for (int fast = 0; fast < (int)nums.size(); ++fast) {\n            if (nums[fast] != 0) swap(nums[slow++], nums[fast]);\n        }\n    }\n};`,
      py: `class Solution:\n    def moveZeroes(self, nums: List[int]) -> None:\n        slow = 0\n        for fast in range(len(nums)):\n            if nums[fast] != 0:\n                nums[slow], nums[fast] = nums[fast], nums[slow]\n                slow += 1`,
    },
    judgeKind: 'in-place-first-arg',
    testCases: [
      { args: [[0, 1, 0, 3, 12]], expected: [1, 3, 12, 0, 0] },
      { args: [[0]], expected: [0] },
      { args: [[4, 2, 4, 0, 0, 3, 0, 5, 1, 0]], expected: [4, 2, 4, 3, 5, 1, 0, 0, 0, 0] },
    ],
  },
  {
    id: 11,
    slug: 'container-with-most-water',
    title: '盛最多水的容器',
    enTitle: 'Container With Most Water',
    categoryId: 'two-pointers',
    categoryName: '双指针',
    difficulty: 'medium',
    statement:
      '给定一个长度为 n 的整数数组 height。有 n 条垂线，第 i 条线的两个端点是 (i, 0) 和 (i, height[i])。找出其中的两条线，使得它们与 x 轴共同构成的容器可以容纳最多的水，返回最大水量。\n约束：2 <= n <= 10^5，0 <= height[i] <= 10^4。',
    examples: [
      { input: 'height = [1,8,6,2,5,4,8,3,7]', output: '49', explanation: '选择索引 1 (高8) 与索引 8 (高7)，容积 7 * 7 = 49。' },
      { input: 'height = [1,1]', output: '1' },
    ],
    funcName: 'maxArea',
    starterCode: {
      js: `function maxArea(height) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int maxArea(vector<int>& height) {\n        \n    }\n};`,
      py: `class Solution:\n    def maxArea(self, height: List[int]) -> int:\n        pass`,
    },
    hint: '左右对撞指针，每次向内移动较短的一侧，因为移动较长侧不可能增大短板高度。时间 O(n)，空间 O(1)。',
    solution: {
      approach: '容量由底宽和较短板共同决定。初始化左右指针在两端，计算面积后总是向内移动高度较小的指针，从而不遗漏任何更优解。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function maxArea(height) {\n  let l = 0, r = height.length - 1, ans = 0;\n  while (l < r) {\n    const h = Math.min(height[l], height[r]);\n    ans = Math.max(ans, h * (r - l));\n    if (height[l] < height[r]) l++;\n    else r--;\n  }\n  return ans;\n}`,
      cpp: `class Solution {\npublic:\n    int maxArea(vector<int>& height) {\n        int l = 0, r = (int)height.size() - 1, ans = 0;\n        while (l < r) {\n            ans = max(ans, min(height[l], height[r]) * (r - l));\n            if (height[l] < height[r]) ++l; else --r;\n        }\n        return ans;\n    }\n};`,
      py: `class Solution:\n    def maxArea(self, height: List[int]) -> int:\n        l, r, ans = 0, len(height) - 1, 0\n        while l < r:\n            ans = max(ans, min(height[l], height[r]) * (r - l))\n            if height[l] < height[r]: l += 1\n            else: r -= 1\n        return ans`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[1, 8, 6, 2, 5, 4, 8, 3, 7]], expected: 49 },
      { args: [[1, 1]], expected: 1 },
      { args: [[4, 3, 2, 1, 4]], expected: 16 },
    ],
  },
  {
    id: 15,
    slug: '3sum',
    title: '三数之和',
    enTitle: '3Sum',
    categoryId: 'two-pointers',
    categoryName: '双指针',
    difficulty: 'medium',
    statement:
      '给你一个整数数组 nums，判断是否存在三元组 [nums[i], nums[j], nums[k]] 满足 i != j、i != k 且 j != k，同时满足 nums[i] + nums[j] + nums[k] == 0。请你返回所有和为 0 且不重复的三元组。\n约束：3 <= nums.length <= 3000，-10^5 <= nums[i] <= 10^5。',
    examples: [
      { input: 'nums = [-1,0,1,2,-1,-4]', output: '[[-1,-1,2],[-1,0,1]]' },
      { input: 'nums = [0,1,1]', output: '[]' },
    ],
    funcName: 'threeSum',
    starterCode: {
      js: `function threeSum(nums) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    vector<vector<int>> threeSum(vector<int>& nums) {\n        \n    }\n};`,
      py: `class Solution:\n    def threeSum(self, nums: List[int]) -> List[List[int]]:\n        pass`,
    },
    hint: '排序 + 固定首元素 + 双指针扫尾，并在三层指针处分别跳过重复值。时间 O(n^2)，空间 O(1)。',
    solution: {
      approach: '先将数组升序排序。枚举第一个数 nums[i]（跳过重复与 >0 的剪枝），对剩余区间用左右双指针寻找两数之和为 -nums[i]，命中后双向去重。',
      complexity: '时间 O(n^2) · 空间 O(log n)',
      js: `function threeSum(nums) {\n  nums.sort((a, b) => a - b);\n  const res = [];\n  for (let i = 0; i < nums.length - 2; i++) {\n    if (nums[i] > 0) break;\n    if (i > 0 && nums[i] === nums[i - 1]) continue;\n    let l = i + 1, r = nums.length - 1;\n    while (l < r) {\n      const sum = nums[i] + nums[l] + nums[r];\n      if (sum === 0) {\n        res.push([nums[i], nums[l], nums[r]]);\n        while (l < r && nums[l] === nums[l + 1]) l++;\n        while (l < r && nums[r] === nums[r - 1]) r--;\n        l++; r--;\n      } else if (sum < 0) l++;\n      else r--;\n    }\n  }\n  return res;\n}`,
      cpp: `class Solution {\npublic:\n    vector<vector<int>> threeSum(vector<int>& nums) {\n        sort(nums.begin(), nums.end());\n        vector<vector<int>> res;\n        int n = nums.size();\n        for (int i = 0; i < n - 2; ++i) {\n            if (nums[i] > 0) break;\n            if (i > 0 && nums[i] == nums[i - 1]) continue;\n            int l = i + 1, r = n - 1;\n            while (l < r) {\n                int s = nums[i] + nums[l] + nums[r];\n                if (s == 0) {\n                    res.push_back({nums[i], nums[l], nums[r]});\n                    while (l < r && nums[l] == nums[l + 1]) ++l;\n                    while (l < r && nums[r] == nums[r - 1]) --r;\n                    ++l; --r;\n                } else if (s < 0) ++l; else --r;\n            }\n        }\n        return res;\n    }\n};`,
      py: `class Solution:\n    def threeSum(self, nums: List[int]) -> List[List[int]]:\n        nums.sort()\n        res, n = [], len(nums)\n        for i in range(n - 2):\n            if nums[i] > 0: break\n            if i > 0 and nums[i] == nums[i - 1]: continue\n            l, r = i + 1, n - 1\n            while l < r:\n                s = nums[i] + nums[l] + nums[r]\n                if s == 0:\n                    res.append([nums[i], nums[l], nums[r]])\n                    while l < r and nums[l] == nums[l + 1]: l += 1\n                    while l < r and nums[r] == nums[r - 1]: r -= 1\n                    l += 1; r -= 1\n                elif s < 0: l += 1\n                else: r -= 1\n        return res`,
    },
    judgeKind: 'unordered-2d',
    judgeMeta: { sortInner: true },
    testCases: [
      { args: [[-1, 0, 1, 2, -1, -4]], expected: [[-1, -1, 2], [-1, 0, 1]] },
      { args: [[0, 1, 1]], expected: [] },
      { args: [[0, 0, 0]], expected: [[0, 0, 0]] },
    ],
  },
  {
    id: 42,
    slug: 'trapping-rain-water',
    title: '接雨水',
    enTitle: 'Trapping Rain Water',
    categoryId: 'two-pointers',
    categoryName: '双指针',
    difficulty: 'hard',
    statement:
      '给定 n 个非负整数表示每个宽度为 1 的柱子的高度图，计算按此排列的柱子，下雨之后能接多少雨水。\n约束：1 <= n <= 2 * 10^4，0 <= height[i] <= 10^5。',
    examples: [
      { input: 'height = [0,1,0,2,1,0,1,3,2,1,2,1]', output: '6' },
      { input: 'height = [4,2,0,3,2,5]', output: '9' },
    ],
    funcName: 'trap',
    starterCode: {
      js: `function trap(height) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int trap(vector<int>& height) {\n        \n    }\n};`,
      py: `class Solution:\n    def trap(self, height: List[int]) -> int:\n        pass`,
    },
    hint: '双指针同步维护前缀最大值 leftMax 和后缀最大值 rightMax，每次结算较低一侧。时间 O(n)，空间 O(1)。',
    solution: {
      approach: '每个位置接水量为 min(左最高, 右最高) - height[i]。双指针向中间收缩，当 leftMax < rightMax 时左侧瓶颈已确定，直接累加并右移左指针。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function trap(height) {\n  let l = 0, r = height.length - 1;\n  let leftMax = 0, rightMax = 0, ans = 0;\n  while (l < r) {\n    leftMax = Math.max(leftMax, height[l]);\n    rightMax = Math.max(rightMax, height[r]);\n    if (leftMax < rightMax) {\n      ans += leftMax - height[l++];\n    } else {\n      ans += rightMax - height[r--];\n    }\n  }\n  return ans;\n}`,
      cpp: `class Solution {\npublic:\n    int trap(vector<int>& height) {\n        int l = 0, r = (int)height.size() - 1, lm = 0, rm = 0, ans = 0;\n        while (l < r) {\n            lm = max(lm, height[l]);\n            rm = max(rm, height[r]);\n            if (lm < rm) ans += lm - height[l++];\n            else ans += rm - height[r--];\n        }\n        return ans;\n    }\n};`,
      py: `class Solution:\n    def trap(self, height: List[int]) -> int:\n        l, r, lm, rm, ans = 0, len(height) - 1, 0, 0, 0\n        while l < r:\n            lm = max(lm, height[l]); rm = max(rm, height[r])\n            if lm < rm:\n                ans += lm - height[l]; l += 1\n            else:\n                ans += rm - height[r]; r -= 1\n        return ans`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]], expected: 6 },
      { args: [[4, 2, 0, 3, 2, 5]], expected: 9 },
      { args: [[2, 0, 2]], expected: 2 },
    ],
  },

  // ======================== 3. 滑动窗口 (2 题) ========================
  {
    id: 3,
    slug: 'longest-substring-without-repeating-characters',
    title: '无重复字符的最长子串',
    enTitle: 'Longest Substring Without Repeating Characters',
    categoryId: 'sliding-window',
    categoryName: '滑动窗口',
    difficulty: 'medium',
    statement:
      '给定一个字符串 s，请你找出其中不含有重复字符的最长子串的长度。\n约束：0 <= s.length <= 5 * 10^4，s 由英文字母、数字、符号和空格组成。',
    examples: [
      { input: 's = "abcabcbb"', output: '3', explanation: '无重复字符的最长子串是 "abc"，长度为 3。' },
      { input: 's = "bbbbb"', output: '1' },
    ],
    funcName: 'lengthOfLongestSubstring',
    starterCode: {
      js: `function lengthOfLongestSubstring(s) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int lengthOfLongestSubstring(string s) {\n        \n    }\n};`,
      py: `class Solution:\n    def lengthOfLongestSubstring(self, s: str) -> int:\n        pass`,
    },
    hint: '滑动窗口 + 哈希表记录每个字符最后一次出现的下标，遇重复时左边界直接跳到 lastIdx + 1。时间 O(n)。',
    solution: {
      approach: '用 Map 记录字符最新位置。右指针 r 扩展窗口时，若 s[r] 已在窗口内出现过，则将左边界 l 推进到 max(l, map.get(s[r]) + 1)，实时更新最大长度。',
      complexity: '时间 O(n) · 空间 O(Σ)',
      js: `function lengthOfLongestSubstring(s) {\n  const last = new Map();\n  let l = 0, ans = 0;\n  for (let r = 0; r < s.length; r++) {\n    const ch = s[r];\n    if (last.has(ch) && last.get(ch) >= l) l = last.get(ch) + 1;\n    last.set(ch, r);\n    ans = Math.max(ans, r - l + 1);\n  }\n  return ans;\n}`,
      cpp: `class Solution {\npublic:\n    int lengthOfLongestSubstring(string s) {\n        vector<int> last(256, -1);\n        int l = 0, ans = 0;\n        for (int r = 0; r < (int)s.size(); ++r) {\n            unsigned char c = s[r];\n            if (last[c] >= l) l = last[c] + 1;\n            last[c] = r;\n            ans = max(ans, r - l + 1);\n        }\n        return ans;\n    }\n};`,
      py: `class Solution:\n    def lengthOfLongestSubstring(self, s: str) -> int:\n        last, l, ans = {}, 0, 0\n        for r, ch in enumerate(s):\n            if ch in last and last[ch] >= l:\n                l = last[ch] + 1\n            last[ch] = r\n            ans = max(ans, r - l + 1)\n        return ans`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: ['abcabcbb'], expected: 3 },
      { args: ['bbbbb'], expected: 1 },
      { args: ['pwwkew'], expected: 3 },
      { args: [''], expected: 0 },
    ],
  },
  {
    id: 438,
    slug: 'find-all-anagrams-in-a-string',
    title: '找到字符串中所有字母异位词',
    enTitle: 'Find All Anagrams in a String',
    categoryId: 'sliding-window',
    categoryName: '滑动窗口',
    difficulty: 'medium',
    statement:
      '给定两个字符串 s 和 p，找到 s 中所有 p 的异位词的子串，返回这些子串的起始索引。不考虑答案输出的顺序。\n约束：1 <= s.length, p.length <= 3 * 10^4，仅含小写英文字母。',
    examples: [
      { input: 's = "cbaebabacd", p = "abc"', output: '[0,6]' },
      { input: 's = "abab", p = "ab"', output: '[0,1,2]' },
    ],
    funcName: 'findAnagrams',
    starterCode: {
      js: `function findAnagrams(s, p) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    vector<int> findAnagrams(string s, string p) {\n        \n    }\n};`,
      py: `class Solution:\n    def findAnagrams(self, s: str, p: str) -> List[int]:\n        pass`,
    },
    hint: '定长滑动窗口（长度为 p.length）+ 长度 26 的字母频次差数组 diff。时间 O(n)，空间 O(1)。',
    solution: {
      approach: '维护长度为 p.length 的定长窗口，用 26 维数组记录窗口频次与目标频次之差，并用 diffCount 统计非零槽位数，diffCount 为 0 即命中异位词。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function findAnagrams(s, p) {\n  const n = s.length, m = p.length;\n  if (n < m) return [];\n  const cnt = new Array(26).fill(0);\n  for (let i = 0; i < m; i++) {\n    cnt[s.charCodeAt(i) - 97]++;\n    cnt[p.charCodeAt(i) - 97]--;\n  }\n  let diff = cnt.filter((x) => x !== 0).length;\n  const res = [];\n  if (diff === 0) res.push(0);\n  for (let i = m; i < n; i++) {\n    const inC = s.charCodeAt(i) - 97;\n    const outC = s.charCodeAt(i - m) - 97;\n    if (cnt[inC] === 0) diff++;\n    cnt[inC]++;\n    if (cnt[inC] === 0) diff--;\n    if (cnt[outC] === 0) diff++;\n    cnt[outC]--;\n    if (cnt[outC] === 0) diff--;\n    if (diff === 0) res.push(i - m + 1);\n  }\n  return res;\n}`,
      cpp: `class Solution {\npublic:\n    vector<int> findAnagrams(string s, string p) {\n        int n = s.size(), m = p.size();\n        if (n < m) return {};\n        array<int, 26> sc{}, pc{};\n        for (int i = 0; i < m; ++i) { ++sc[s[i]-'a']; ++pc[p[i]-'a']; }\n        vector<int> res;\n        if (sc == pc) res.push_back(0);\n        for (int i = m; i < n; ++i) {\n            ++sc[s[i]-'a']; --sc[s[i-m]-'a'];\n            if (sc == pc) res.push_back(i - m + 1);\n        }\n        return res;\n    }\n};`,
      py: `class Solution:\n    def findAnagrams(self, s: str, p: str) -> List[int]:\n        n, m = len(s), len(p)\n        if n < m: return []\n        sc, pc = [0] * 26, [0] * 26\n        for i in range(m):\n            sc[ord(s[i]) - 97] += 1\n            pc[ord(p[i]) - 97] += 1\n        res = [0] if sc == pc else []\n        for i in range(m, n):\n            sc[ord(s[i]) - 97] += 1\n            sc[ord(s[i - m]) - 97] -= 1\n            if sc == pc: res.append(i - m + 1)\n        return res`,
    },
    judgeKind: 'unordered-array',
    testCases: [
      { args: ['cbaebabacd', 'abc'], expected: [0, 6] },
      { args: ['abab', 'ab'], expected: [0, 1, 2] },
      { args: ['aa', 'bb'], expected: [] },
    ],
  },

  // ======================== 4. 子串 (3 题) ========================
  {
    id: 560,
    slug: 'subarray-sum-equals-k',
    title: '和为 K 的子数组',
    enTitle: 'Subarray Sum Equals K',
    categoryId: 'substring',
    categoryName: '子串',
    difficulty: 'medium',
    statement:
      '给你一个整数数组 nums 和一个整数 k，请你统计并返回该数组中和为 k 的连续子数组的个数。\n约束：1 <= nums.length <= 2 * 10^4，-1000 <= nums[i] <= 1000，-10^7 <= k <= 10^7。',
    examples: [
      { input: 'nums = [1,1,1], k = 2', output: '2' },
      { input: 'nums = [1,2,3], k = 3', output: '2' },
    ],
    funcName: 'subarraySum',
    starterCode: {
      js: `function subarraySum(nums, k) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int subarraySum(vector<int>& nums, int k) {\n        \n    }\n};`,
      py: `class Solution:\n    def subarraySum(self, nums: List[int], k: int) -> int:\n        pass`,
    },
    hint: '前缀和 + 哈希表统计 preSum - k 出现的次数（数组含负数，不能直接用滑动窗口）。时间 O(n)，空间 O(n)。',
    solution: {
      approach: '子数组 [j+1..i] 的和为 pre[i] - pre[j] == k，即 pre[j] == pre[i] - k。用哈希表记录各前缀和出现频次，初始放入 {0: 1}。',
      complexity: '时间 O(n) · 空间 O(n)',
      js: `function subarraySum(nums, k) {\n  const map = new Map([[0, 1]]);\n  let pre = 0, ans = 0;\n  for (const x of nums) {\n    pre += x;\n    ans += map.get(pre - k) || 0;\n    map.set(pre, (map.get(pre) || 0) + 1);\n  }\n  return ans;\n}`,
      cpp: `class Solution {\npublic:\n    int subarraySum(vector<int>& nums, int k) {\n        unordered_map<int, int> mp{{0, 1}};\n        int pre = 0, ans = 0;\n        for (int x : nums) {\n            pre += x;\n            if (mp.count(pre - k)) ans += mp[pre - k];\n            ++mp[pre];\n        }\n        return ans;\n    }\n};`,
      py: `class Solution:\n    def subarraySum(self, nums: List[int], k: int) -> int:\n        mp = defaultdict(int, {0: 1})\n        pre = ans = 0\n        for x in nums:\n            pre += x\n            ans += mp[pre - k]\n            mp[pre] += 1\n        return ans`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[1, 1, 1], 2], expected: 2 },
      { args: [[1, 2, 3], 3], expected: 2 },
      { args: [[1, -1, 0], 0], expected: 3 },
    ],
  },
  {
    id: 239,
    slug: 'sliding-window-maximum',
    title: '滑动窗口最大值',
    enTitle: 'Sliding Window Maximum',
    categoryId: 'substring',
    categoryName: '子串',
    difficulty: 'hard',
    statement:
      '给你一个整数数组 nums，有一个大小为 k 的滑动窗口从数组的最左侧移动到数组的最右侧。你只可以看到在滑动窗口内的 k 个数字。滑动窗口每次只向右移动一位，返回滑动窗口中的最大值列表。\n约束：1 <= nums.length <= 10^5，1 <= k <= nums.length。',
    examples: [
      { input: 'nums = [1,3,-1,-3,5,3,6,7], k = 3', output: '[3,3,5,5,6,7]' },
      { input: 'nums = [1], k = 1', output: '[1]' },
    ],
    funcName: 'maxSlidingWindow',
    starterCode: {
      js: `function maxSlidingWindow(nums, k) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    vector<int> maxSlidingWindow(vector<int>& nums, int k) {\n        \n    }\n};`,
      py: `class Solution:\n    def maxSlidingWindow(self, nums: List[int], k: int) -> List[int]:\n        pass`,
    },
    hint: '单调递减双端队列存下标：队尾弹出比当前小的元素，队头弹出越出窗口左边界的下标。时间 O(n)。',
    solution: {
      approach: '维护下标单调递减队列。新元素入队前弹出队尾所有 <= nums[i] 的索引；若队头索引 <= i - k 则出队；i >= k - 1 时队头即当前窗口最大值。',
      complexity: '时间 O(n) · 空间 O(k)',
      js: `function maxSlidingWindow(nums, k) {\n  const q = [];\n  let head = 0;\n  const res = [];\n  for (let i = 0; i < nums.length; i++) {\n    while (q.length > head && nums[q[q.length - 1]] <= nums[i]) q.pop();\n    q.push(i);\n    if (q[head] <= i - k) head++;\n    if (i >= k - 1) res.push(nums[q[head]]);\n  }\n  return res;\n}`,
      cpp: `class Solution {\npublic:\n    vector<int> maxSlidingWindow(vector<int>& nums, int k) {\n        deque<int> q;\n        vector<int> res;\n        for (int i = 0; i < (int)nums.size(); ++i) {\n            while (!q.empty() && nums[q.back()] <= nums[i]) q.pop_back();\n            q.push_back(i);\n            if (q.front() <= i - k) q.pop_front();\n            if (i >= k - 1) res.push_back(nums[q.front()]);\n        }\n        return res;\n    }\n};`,
      py: `class Solution:\n    def maxSlidingWindow(self, nums: List[int], k: int) -> List[int]:\n        q, res = deque(), []\n        for i, x in enumerate(nums):\n            while q and nums[q[-1]] <= x: q.pop()\n            q.append(i)\n            if q[0] <= i - k: q.popleft()\n            if i >= k - 1: res.append(nums[q[0]])\n        return res`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[1, 3, -1, -3, 5, 3, 6, 7], 3], expected: [3, 3, 5, 5, 6, 7] },
      { args: [[1], 1], expected: [1] },
      { args: [[9, 10, 9, -7, -4, -8, 2, -6], 5], expected: [10, 10, 9, 2] },
    ],
  },
  {
    id: 76,
    slug: 'minimum-window-substring',
    title: '最小覆盖子串',
    enTitle: 'Minimum Window Substring',
    categoryId: 'substring',
    categoryName: '子串',
    difficulty: 'hard',
    statement:
      '给你一个字符串 s、一个字符串 t。返回 s 中涵盖 t 所有字符（包含重复字符）的最小子串。如果 s 中不存在涵盖 t 所有字符的子串，则返回空字符串 ""。\n约束：1 <= s.length, t.length <= 10^5，由大小写英文字母组成。',
    examples: [
      { input: 's = "ADOBECODEBANC", t = "ABC"', output: '"BANC"' },
      { input: 's = "a", t = "aa"', output: '""' },
    ],
    funcName: 'minWindow',
    starterCode: {
      js: `function minWindow(s, t) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    string minWindow(string s, string t) {\n        \n    }\n};`,
      py: `class Solution:\n    def minWindow(self, s: str, t: str) -> str:\n        pass`,
    },
    hint: '不定长滑动窗口 + ASCII 频次计数：右扩至完全覆盖后不断左缩以求最短子串。时间 O(|s|+|t|)。',
    solution: {
      approach: '用 128 长度数组记录 t 中字符需求量，remain 记录未满足字符总数。右指针扩张抵消需求，remain == 0 时尝试收缩左指针更新最优区间。',
      complexity: '时间 O(|s|+|t|) · 空间 O(1)',
      js: `function minWindow(s, t) {\n  if (s.length < t.length) return '';\n  const need = new Int32Array(128);\n  for (let i = 0; i < t.length; i++) need[t.charCodeAt(i)]++;\n  let remain = t.length, l = 0, bestStart = 0, bestLen = Infinity;\n  for (let r = 0; r < s.length; r++) {\n    const c = s.charCodeAt(r);\n    if (need[c] > 0) remain--;\n    need[c]--;\n    while (remain === 0) {\n      if (r - l + 1 < bestLen) { bestLen = r - l + 1; bestStart = l; }\n      const lc = s.charCodeAt(l++);\n      need[lc]++;\n      if (need[lc] > 0) remain++;\n    }\n  }\n  return bestLen === Infinity ? '' : s.slice(bestStart, bestStart + bestLen);\n}`,
      cpp: `class Solution {\npublic:\n    string minWindow(string s, string t) {\n        int need[128]{};\n        for (char c : t) ++need[(unsigned char)c];\n        int rem = t.size(), l = 0, st = 0, len = INT_MAX;\n        for (int r = 0; r < (int)s.size(); ++r) {\n            if (need[(unsigned char)s[r]]-- > 0) --rem;\n            while (rem == 0) {\n                if (r - l + 1 < len) { len = r - l + 1; st = l; }\n                if (++need[(unsigned char)s[l++]] > 0) ++rem;\n            }\n        }\n        return len == INT_MAX ? "" : s.substr(st, len);\n    }\n};`,
      py: `class Solution:\n    def minWindow(self, s: str, t: str) -> str:\n        need = Counter(t)\n        rem, l, st, best = len(t), 0, 0, float('inf')\n        for r, ch in enumerate(s):\n            if need[ch] > 0: rem -= 1\n            need[ch] -= 1\n            while rem == 0:\n                if r - l + 1 < best:\n                    best, st = r - l + 1, l\n                need[s[l]] += 1\n                if need[s[l]] > 0: rem += 1\n                l += 1\n        return "" if best == float('inf') else s[st:st + best]`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: ['ADOBECODEBANC', 'ABC'], expected: 'BANC' },
      { args: ['a', 'a'], expected: 'a' },
      { args: ['a', 'aa'], expected: '' },
    ],
  },

  // ======================== 5. 普通数组 (5 题) ========================
  {
    id: 53,
    slug: 'maximum-subarray',
    title: '最大子数组和',
    enTitle: 'Maximum Subarray',
    categoryId: 'array',
    categoryName: '普通数组',
    difficulty: 'medium',
    statement:
      '给你一个整数数组 nums，请你找出一个具有最大和的连续子数组（子数组最少包含一个元素），返回其最大和。\n约束：1 <= nums.length <= 10^5，-10^4 <= nums[i] <= 10^4。',
    examples: [
      { input: 'nums = [-2,1,-3,4,-1,2,1,-5,4]', output: '6', explanation: '连续子数组 [4,-1,2,1] 的和最大，为 6。' },
      { input: 'nums = [1]', output: '1' },
    ],
    funcName: 'maxSubArray',
    starterCode: {
      js: `function maxSubArray(nums) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int maxSubArray(vector<int>& nums) {\n        \n    }\n};`,
      py: `class Solution:\n    def maxSubArray(self, nums: List[int]) -> int:\n        pass`,
    },
    hint: 'Kadane 动态规划：cur = max(nums[i], cur + nums[i])。时间 O(n)，空间 O(1)。',
    solution: {
      approach: '设 cur 表示以当前元素结尾的最大子数组和。若之前的累积和为负，直接以当前元素另起炉灶，否则接在后面，并维护全局最大值。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function maxSubArray(nums) {\n  let cur = nums[0], best = nums[0];\n  for (let i = 1; i < nums.length; i++) {\n    cur = Math.max(nums[i], cur + nums[i]);\n    best = Math.max(best, cur);\n  }\n  return best;\n}`,
      cpp: `class Solution {\npublic:\n    int maxSubArray(vector<int>& nums) {\n        int cur = nums[0], best = nums[0];\n        for (int i = 1; i < (int)nums.size(); ++i) {\n            cur = max(nums[i], cur + nums[i]);\n            best = max(best, cur);\n        }\n        return best;\n    }\n};`,
      py: `class Solution:\n    def maxSubArray(self, nums: List[int]) -> int:\n        cur = best = nums[0]\n        for x in nums[1:]:\n            cur = max(x, cur + x)\n            best = max(best, cur)\n        return best`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[-2, 1, -3, 4, -1, 2, 1, -5, 4]], expected: 6 },
      { args: [[1]], expected: 1 },
      { args: [[5, 4, -1, 7, 8]], expected: 23 },
      { args: [[-3, -2, -5]], expected: -2 },
    ],
  },
  {
    id: 56,
    slug: 'merge-intervals',
    title: '合并区间',
    enTitle: 'Merge Intervals',
    categoryId: 'array',
    categoryName: '普通数组',
    difficulty: 'medium',
    statement:
      '以数组 intervals 表示若干个区间的集合，其中单个区间为 intervals[i] = [start_i, end_i]。请你合并所有重叠的区间，并返回一个不重叠的区间数组，该数组需恰好覆盖输入中的所有区间。\n约束：1 <= intervals.length <= 10^4。',
    examples: [
      { input: 'intervals = [[1,3],[2,6],[8,10],[15,18]]', output: '[[1,6],[8,10],[15,18]]' },
      { input: 'intervals = [[1,4],[4,5]]', output: '[[1,5]]' },
    ],
    funcName: 'merge',
    starterCode: {
      js: `function merge(intervals) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    vector<vector<int>> merge(vector<vector<int>>& intervals) {\n        \n    }\n};`,
      py: `class Solution:\n    def merge(self, intervals: List[List[int]]) -> List[List[int]]:\n        pass`,
    },
    hint: '按左端点升序排序后线性扫描，若当前区间起点 <= 上一个结果区间终点则合并右端点。时间 O(n log n)。',
    solution: {
      approach: '先按区间左端点升序排列，然后逐一加入结果数组：如果与末尾区间重叠（cur[0] <= last[1]）就扩展右边界，否则新开一个区间。',
      complexity: '时间 O(n log n) · 空间 O(log n)',
      js: `function merge(intervals) {\n  intervals.sort((a, b) => a[0] - b[0]);\n  const res = [];\n  for (const [s, e] of intervals) {\n    if (!res.length || s > res[res.length - 1][1]) res.push([s, e]);\n    else res[res.length - 1][1] = Math.max(res[res.length - 1][1], e);\n  }\n  return res;\n}`,
      cpp: `class Solution {\npublic:\n    vector<vector<int>> merge(vector<vector<int>>& intervals) {\n        sort(intervals.begin(), intervals.end());\n        vector<vector<int>> res;\n        for (auto& iv : intervals) {\n            if (res.empty() || iv[0] > res.back()[1]) res.push_back(iv);\n            else res.back()[1] = max(res.back()[1], iv[1]);\n        }\n        return res;\n    }\n};`,
      py: `class Solution:\n    def merge(self, intervals: List[List[int]]) -> List[List[int]]:\n        intervals.sort()\n        res = []\n        for s, e in intervals:\n            if not res or s > res[-1][1]: res.append([s, e])\n            else: res[-1][1] = max(res[-1][1], e)\n        return res`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[[1, 3], [2, 6], [8, 10], [15, 18]]], expected: [[1, 6], [8, 10], [15, 18]] },
      { args: [[[1, 4], [4, 5]]], expected: [[1, 5]] },
      { args: [[[1, 4], [0, 4]]], expected: [[0, 4]] },
    ],
  },
  {
    id: 189,
    slug: 'rotate-array',
    title: '轮转数组',
    enTitle: 'Rotate Array',
    categoryId: 'array',
    categoryName: '普通数组',
    difficulty: 'medium',
    statement:
      '给定一个整数数组 nums，将数组中的元素向右轮转 k 个位置，其中 k 是非负数。请原地修改输入数组，空间复杂度 O(1)。\n约束：1 <= nums.length <= 10^5，0 <= k <= 10^5。',
    examples: [
      { input: 'nums = [1,2,3,4,5,6,7], k = 3', output: '[5,6,7,1,2,3,4]' },
      { input: 'nums = [-1,-100,3,99], k = 2', output: '[3,99,-1,-100]' },
    ],
    funcName: 'rotate',
    starterCode: {
      js: `function rotate(nums, k) {\n  // 请原地修改 nums\n}`,
      cpp: `class Solution {\npublic:\n    void rotate(vector<int>& nums, int k) {\n        \n    }\n};`,
      py: `class Solution:\n    def rotate(self, nums: List[int], k: int) -> None:\n        pass`,
    },
    hint: '三次原地翻转法：先整体翻转，再翻转前 k % n 个，最后翻转剩余部分。时间 O(n)，空间 O(1)。',
    solution: {
      approach: '令 k = k % n。将整个数组反转，再分别反转前 k 个元素与后 n - k 个元素即可原地完成向右轮转。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function rotate(nums, k) {\n  const n = nums.length;\n  k %= n;\n  const rev = (l, r) => {\n    while (l < r) {\n      [nums[l], nums[r]] = [nums[r], nums[l]];\n      l++; r--;\n    }\n  };\n  rev(0, n - 1);\n  rev(0, k - 1);\n  rev(k, n - 1);\n}`,
      cpp: `class Solution {\npublic:\n    void rotate(vector<int>& nums, int k) {\n        k %= nums.size();\n        reverse(nums.begin(), nums.end());\n        reverse(nums.begin(), nums.begin() + k);\n        reverse(nums.begin() + k, nums.end());\n    }\n};`,
      py: `class Solution:\n    def rotate(self, nums: List[int], k: int) -> None:\n        n = len(nums)\n        k %= n\n        nums.reverse()\n        nums[:k] = reversed(nums[:k])\n        nums[k:] = reversed(nums[k:])`,
    },
    judgeKind: 'in-place-first-arg',
    testCases: [
      { args: [[1, 2, 3, 4, 5, 6, 7], 3], expected: [5, 6, 7, 1, 2, 3, 4] },
      { args: [[-1, -100, 3, 99], 2], expected: [3, 99, -1, -100] },
      { args: [[1, 2], 5], expected: [2, 1] },
    ],
  },
  {
    id: 238,
    slug: 'product-of-array-except-self',
    title: '除了自身以外数组的乘积',
    enTitle: 'Product of Array Except Self',
    categoryId: 'array',
    categoryName: '普通数组',
    difficulty: 'medium',
    statement:
      '给你一个整数数组 nums，返回数组 answer，其中 answer[i] 等于 nums 中除了 nums[i] 之外其余各元素的乘积。请不要使用除法，且在 O(n) 时间复杂度内完成此题。\n约束：2 <= nums.length <= 10^5，-30 <= nums[i] <= 30。',
    examples: [
      { input: 'nums = [1,2,3,4]', output: '[24,12,8,6]' },
      { input: 'nums = [-1,1,0,-3,3]', output: '[0,0,9,0,0]' },
    ],
    funcName: 'productExceptSelf',
    starterCode: {
      js: `function productExceptSelf(nums) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    vector<int> productExceptSelf(vector<int>& nums) {\n        \n    }\n};`,
      py: `class Solution:\n    def productExceptSelf(self, nums: List[int]) -> List[int]:\n        pass`,
    },
    hint: '左右两次扫描：先用答案数组存左侧前缀积，再从右向左累乘后缀积。时间 O(n)，额外空间 O(1)。',
    solution: {
      approach: '第一遍从左到右令 ans[i] 等于 nums[0..i-1] 的乘积；第二遍维护右侧累积乘积 right，倒序乘到 ans[i] 上即可避开除法且处理 0。',
      complexity: '时间 O(n) · 额外空间 O(1)',
      js: `function productExceptSelf(nums) {\n  const n = nums.length;\n  const ans = new Array(n).fill(1);\n  for (let i = 1; i < n; i++) ans[i] = ans[i - 1] * nums[i - 1];\n  let right = 1;\n  for (let i = n - 1; i >= 0; i--) {\n    ans[i] *= right;\n    if (ans[i] === 0) ans[i] = 0;\n    right *= nums[i];\n  }\n  return ans;\n}`,
      cpp: `class Solution {\npublic:\n    vector<int> productExceptSelf(vector<int>& nums) {\n        int n = nums.size();\n        vector<int> ans(n, 1);\n        for (int i = 1; i < n; ++i) ans[i] = ans[i - 1] * nums[i - 1];\n        int right = 1;\n        for (int i = n - 1; i >= 0; --i) { ans[i] *= right; right *= nums[i]; }\n        return ans;\n    }\n};`,
      py: `class Solution:\n    def productExceptSelf(self, nums: List[int]) -> List[int]:\n        n = len(nums)\n        ans = [1] * n\n        for i in range(1, n): ans[i] = ans[i - 1] * nums[i - 1]\n        right = 1\n        for i in range(n - 1, -1, -1):\n            ans[i] *= right\n            right *= nums[i]\n        return ans`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[1, 2, 3, 4]], expected: [24, 12, 8, 6] },
      { args: [[-1, 1, 0, -3, 3]], expected: [0, 0, 9, 0, 0] },
      { args: [[2, 3]], expected: [3, 2] },
    ],
  },
  {
    id: 41,
    slug: 'first-missing-positive',
    title: '缺失的第一个正数',
    enTitle: 'First Missing Positive',
    categoryId: 'array',
    categoryName: '普通数组',
    difficulty: 'hard',
    statement:
      '给你一个未排序的整数数组 nums，请你找出其中没有出现的最小的正整数。请你实现时间复杂度为 O(n) 并且只使用常数级别额外空间的解决方案。\n约束：1 <= nums.length <= 10^5。',
    examples: [
      { input: 'nums = [1,2,0]', output: '3' },
      { input: 'nums = [3,4,-1,1]', output: '2' },
    ],
    funcName: 'firstMissingPositive',
    starterCode: {
      js: `function firstMissingPositive(nums) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int firstMissingPositive(vector<int>& nums) {\n        \n    }\n};`,
      py: `class Solution:\n    def firstMissingPositive(self, nums: List[int]) -> int:\n        pass`,
    },
    hint: '原地哈希置换：把值在 [1, n] 内的元素 x 放到索引 x - 1 处，再找第一个 nums[i] !== i + 1。时间 O(n)，空间 O(1)。',
    solution: {
      approach: '答案必定落在 [1, n + 1] 中。通过原地交换把每个合法正整数 v 归位到下标 v - 1；归位完成后第一个不满足 nums[i] === i + 1 的 i + 1 即为答案。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function firstMissingPositive(nums) {\n  const n = nums.length;\n  for (let i = 0; i < n; i++) {\n    while (nums[i] >= 1 && nums[i] <= n && nums[nums[i] - 1] !== nums[i]) {\n      const idx = nums[i] - 1;\n      [nums[i], nums[idx]] = [nums[idx], nums[i]];\n    }\n  }\n  for (let i = 0; i < n; i++) {\n    if (nums[i] !== i + 1) return i + 1;\n  }\n  return n + 1;\n}`,
      cpp: `class Solution {\npublic:\n    int firstMissingPositive(vector<int>& nums) {\n        int n = nums.size();\n        for (int i = 0; i < n; ++i) {\n            while (nums[i] >= 1 && nums[i] <= n && nums[nums[i] - 1] != nums[i])\n                swap(nums[i], nums[nums[i] - 1]);\n        }\n        for (int i = 0; i < n; ++i) if (nums[i] != i + 1) return i + 1;\n        return n + 1;\n    }\n};`,
      py: `class Solution:\n    def firstMissingPositive(self, nums: List[int]) -> int:\n        n = len(nums)\n        for i in range(n):\n            while 1 <= nums[i] <= n and nums[nums[i] - 1] != nums[i]:\n                j = nums[i] - 1\n                nums[i], nums[j] = nums[j], nums[i]\n        for i in range(n):\n            if nums[i] != i + 1: return i + 1\n        return n + 1`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[1, 2, 0]], expected: 3 },
      { args: [[3, 4, -1, 1]], expected: 2 },
      { args: [[7, 8, 9, 11, 12]], expected: 1 },
      { args: [[1, 2, 3]], expected: 4 },
    ],
  },

  // ======================== 6. 矩阵 (4 题) ========================
  {
    id: 73,
    slug: 'set-matrix-zeroes',
    title: '矩阵置零',
    enTitle: 'Set Matrix Zeroes',
    categoryId: 'matrix',
    categoryName: '矩阵',
    difficulty: 'medium',
    statement:
      '给定一个 m x n 的矩阵，如果一个元素为 0，则将其所在行和列的所有元素都设为 0。请使用原地算法。\n约束：1 <= m, n <= 200。',
    examples: [
      { input: 'matrix = [[1,1,1],[1,0,1],[1,1,1]]', output: '[[1,0,1],[0,0,0],[1,0,1]]' },
      { input: 'matrix = [[0,1,2,0],[3,4,5,2],[1,3,1,5]]', output: '[[0,0,0,0],[0,4,5,0],[0,3,1,0]]' },
    ],
    funcName: 'setZeroes',
    starterCode: {
      js: `function setZeroes(matrix) {\n  // 请原地修改 matrix\n}`,
      cpp: `class Solution {\npublic:\n    void setZeroes(vector<vector<int>>& matrix) {\n        \n    }\n};`,
      py: `class Solution:\n    def setZeroes(self, matrix: List[List[int]]) -> None:\n        pass`,
    },
    hint: '复用首行和首列作为标记数组，额外用两个布尔变量记录首行、首列原本是否含 0。时间 O(mn)，空间 O(1)。',
    solution: {
      approach: '先记录第 0 行和第 0 列是否原本含 0；再把其余格子的 0 映射到第 0 行和第 0 列；随后据标记清零内部元素，最后处理第 0 行和第 0 列。',
      complexity: '时间 O(mn) · 空间 O(1)',
      js: `function setZeroes(matrix) {\n  const m = matrix.length, n = matrix[0].length;\n  let row0 = false, col0 = false;\n  for (let j = 0; j < n; j++) if (matrix[0][j] === 0) row0 = true;\n  for (let i = 0; i < m; i++) if (matrix[i][0] === 0) col0 = true;\n  for (let i = 1; i < m; i++) {\n    for (let j = 1; j < n; j++) {\n      if (matrix[i][j] === 0) { matrix[i][0] = 0; matrix[0][j] = 0; }\n    }\n  }\n  for (let i = 1; i < m; i++) {\n    for (let j = 1; j < n; j++) {\n      if (matrix[i][0] === 0 || matrix[0][j] === 0) matrix[i][j] = 0;\n    }\n  }\n  if (row0) for (let j = 0; j < n; j++) matrix[0][j] = 0;\n  if (col0) for (let i = 0; i < m; i++) matrix[i][0] = 0;\n}`,
      cpp: `class Solution {\npublic:\n    void setZeroes(vector<vector<int>>& a) {\n        int m = a.size(), n = a[0].size();\n        bool r0 = false, c0 = false;\n        for (int j = 0; j < n; ++j) if (!a[0][j]) r0 = true;\n        for (int i = 0; i < m; ++i) if (!a[i][0]) c0 = true;\n        for (int i = 1; i < m; ++i)\n            for (int j = 1; j < n; ++j)\n                if (!a[i][j]) a[i][0] = a[0][j] = 0;\n        for (int i = 1; i < m; ++i)\n            for (int j = 1; j < n; ++j)\n                if (!a[i][0] || !a[0][j]) a[i][j] = 0;\n        if (r0) for (int j = 0; j < n; ++j) a[0][j] = 0;\n        if (c0) for (int i = 0; i < m; ++i) a[i][0] = 0;\n    }\n};`,
      py: `class Solution:\n    def setZeroes(self, matrix: List[List[int]]) -> None:\n        m, n = len(matrix), len(matrix[0])\n        r0 = any(matrix[0][j] == 0 for j in range(n))\n        c0 = any(matrix[i][0] == 0 for i in range(m))\n        for i in range(1, m):\n            for j in range(1, n):\n                if matrix[i][j] == 0:\n                    matrix[i][0] = matrix[0][j] = 0\n        for i in range(1, m):\n            for j in range(1, n):\n                if matrix[i][0] == 0 or matrix[0][j] == 0:\n                    matrix[i][j] = 0\n        if r0:\n            for j in range(n): matrix[0][j] = 0\n        if c0:\n            for i in range(m): matrix[i][0] = 0`,
    },
    judgeKind: 'in-place-first-arg',
    testCases: [
      { args: [[[1, 1, 1], [1, 0, 1], [1, 1, 1]]], expected: [[1, 0, 1], [0, 0, 0], [1, 0, 1]] },
      { args: [[[0, 1, 2, 0], [3, 4, 5, 2], [1, 3, 1, 5]]], expected: [[0, 0, 0, 0], [0, 4, 5, 0], [0, 3, 1, 0]] },
      { args: [[[1, 2], [3, 4]]], expected: [[1, 2], [3, 4]] },
    ],
  },
  {
    id: 54,
    slug: 'spiral-matrix',
    title: '螺旋矩阵',
    enTitle: 'Spiral Matrix',
    categoryId: 'matrix',
    categoryName: '矩阵',
    difficulty: 'medium',
    statement:
      '给你一个 m 行 n 列的矩阵 matrix，请按照顺时针螺旋顺序，返回矩阵中的所有元素。\n约束：1 <= m, n <= 10。',
    examples: [
      { input: 'matrix = [[1,2,3],[4,5,6],[7,8,9]]', output: '[1,2,3,6,9,8,7,4,5]' },
      { input: 'matrix = [[1,2,3,4],[5,6,7,8],[9,10,11,12]]', output: '[1,2,3,4,8,12,11,10,9,5,6,7]' },
    ],
    funcName: 'spiralOrder',
    starterCode: {
      js: `function spiralOrder(matrix) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    vector<int> spiralOrder(vector<vector<int>>& matrix) {\n        \n    }\n};`,
      py: `class Solution:\n    def spiralOrder(self, matrix: List[List[int]]) -> List[int]:\n        pass`,
    },
    hint: '维护 top/bottom/left/right 四个边界，按右→下→左→上逐层收缩遍历。时间 O(mn)，空间 O(1)。',
    solution: {
      approach: '设定上下左右四条边界，每走完一条边就将对应边界向内收缩一格，并在向左、向上走之前检查边界是否交错。',
      complexity: '时间 O(mn) · 额外空间 O(1)',
      js: `function spiralOrder(matrix) {\n  const res = [];\n  let top = 0, bottom = matrix.length - 1;\n  let left = 0, right = matrix[0].length - 1;\n  while (top <= bottom && left <= right) {\n    for (let j = left; j <= right; j++) res.push(matrix[top][j]);\n    top++;\n    for (let i = top; i <= bottom; i++) res.push(matrix[i][right]);\n    right--;\n    if (top <= bottom) {\n      for (let j = right; j >= left; j--) res.push(matrix[bottom][j]);\n      bottom--;\n    }\n    if (left <= right) {\n      for (let i = bottom; i >= top; i--) res.push(matrix[i][left]);\n      left++;\n    }\n  }\n  return res;\n}`,
      cpp: `class Solution {\npublic:\n    vector<int> spiralOrder(vector<vector<int>>& mat) {\n        vector<int> res;\n        int t = 0, b = mat.size() - 1, l = 0, r = mat[0].size() - 1;\n        while (t <= b && l <= r) {\n            for (int j = l; j <= r; ++j) res.push_back(mat[t][j]);\n            ++t;\n            for (int i = t; i <= b; ++i) res.push_back(mat[i][r]);\n            --r;\n            if (t <= b) { for (int j = r; j >= l; --j) res.push_back(mat[b][j]); --b; }\n            if (l <= r) { for (int i = b; i >= t; --i) res.push_back(mat[i][l]); ++l; }\n        }\n        return res;\n    }\n};`,
      py: `class Solution:\n    def spiralOrder(self, matrix: List[List[int]]) -> List[int]:\n        res = []\n        t, b, l, r = 0, len(matrix) - 1, 0, len(matrix[0]) - 1\n        while t <= b and l <= r:\n            res.extend(matrix[t][l:r + 1]); t += 1\n            res.extend(matrix[i][r] for i in range(t, b + 1)); r -= 1\n            if t <= b: res.extend(matrix[b][l:r + 1][::-1]); b -= 1\n            if l <= r: res.extend(matrix[i][l] for i in range(b, t - 1, -1)); l += 1\n        return res`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[[1, 2, 3], [4, 5, 6], [7, 8, 9]]], expected: [1, 2, 3, 6, 9, 8, 7, 4, 5] },
      { args: [[[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]]], expected: [1, 2, 3, 4, 8, 12, 11, 10, 9, 5, 6, 7] },
      { args: [[[7], [9], [6]]], expected: [7, 9, 6] },
    ],
  },
  {
    id: 48,
    slug: 'rotate-image',
    title: '旋转图像',
    enTitle: 'Rotate Image',
    categoryId: 'matrix',
    categoryName: '矩阵',
    difficulty: 'medium',
    statement:
      '给定一个 n × n 的二维矩阵 matrix 表示一个图像。请你将图像顺时针旋转 90 度。你必须在原地旋转图像，不能使用另一个矩阵。\n约束：1 <= n <= 20。',
    examples: [
      { input: 'matrix = [[1,2,3],[4,5,6],[7,8,9]]', output: '[[7,4,1],[8,5,2],[9,6,3]]' },
      { input: 'matrix = [[5,1,9,11],[2,4,8,10],[13,3,6,7],[15,14,12,16]]', output: '[[15,13,2,5],[14,3,4,1],[12,6,8,9],[16,7,10,11]]' },
    ],
    funcName: 'rotate',
    starterCode: {
      js: `function rotate(matrix) {\n  // 请原地旋转 matrix\n}`,
      cpp: `class Solution {\npublic:\n    void rotate(vector<vector<int>>& matrix) {\n        \n    }\n};`,
      py: `class Solution:\n    def rotate(self, matrix: List[List[int]]) -> None:\n        pass`,
    },
    hint: '先沿主对角线转置，再将每一行左右翻转，等价于顺时针旋转 90°。时间 O(n^2)，空间 O(1)。',
    solution: {
      approach: '顺时针 90 度满足 new[j][n-1-i] = old[i][j]，拆分为两步原地操作：先矩阵转置（i,j 换 j,i），再逐行逆序翻转。',
      complexity: '时间 O(n^2) · 空间 O(1)',
      js: `function rotate(matrix) {\n  const n = matrix.length;\n  for (let i = 0; i < n; i++) {\n    for (let j = i + 1; j < n; j++) {\n      [matrix[i][j], matrix[j][i]] = [matrix[j][i], matrix[i][j]];\n    }\n  }\n  for (let i = 0; i < n; i++) matrix[i].reverse();\n}`,
      cpp: `class Solution {\npublic:\n    void rotate(vector<vector<int>>& m) {\n        int n = m.size();\n        for (int i = 0; i < n; ++i)\n            for (int j = i + 1; j < n; ++j) swap(m[i][j], m[j][i]);\n        for (auto& row : m) reverse(row.begin(), row.end());\n    }\n};`,
      py: `class Solution:\n    def rotate(self, matrix: List[List[int]]) -> None:\n        n = len(matrix)\n        for i in range(n):\n            for j in range(i + 1, n):\n                matrix[i][j], matrix[j][i] = matrix[j][i], matrix[i][j]\n        for row in matrix: row.reverse()`,
    },
    judgeKind: 'in-place-first-arg',
    testCases: [
      { args: [[[1, 2, 3], [4, 5, 6], [7, 8, 9]]], expected: [[7, 4, 1], [8, 5, 2], [9, 6, 3]] },
      {
        args: [[[5, 1, 9, 11], [2, 4, 8, 10], [13, 3, 6, 7], [15, 14, 12, 16]]],
        expected: [[15, 13, 2, 5], [14, 3, 4, 1], [12, 6, 8, 9], [16, 7, 10, 11]],
      },
      { args: [[[1]]], expected: [[1]] },
    ],
  },
  {
    id: 240,
    slug: 'search-a-2d-matrix-ii',
    title: '搜索二维矩阵 II',
    enTitle: 'Search a 2D Matrix II',
    categoryId: 'matrix',
    categoryName: '矩阵',
    difficulty: 'medium',
    statement:
      '编写一个高效的算法来搜索 m x n 矩阵 matrix 中的一个目标值 target。该矩阵每行从左到右升序排列，每列从上到下升序排列。\n约束：1 <= m, n <= 300。',
    examples: [
      { input: 'matrix = [[1,4,7,11,15],[2,5,8,12,19],[3,6,9,16,22],[10,13,14,17,24],[18,21,23,26,30]], target = 5', output: 'true' },
      { input: 'target = 20', output: 'false' },
    ],
    funcName: 'searchMatrix',
    starterCode: {
      js: `function searchMatrix(matrix, target) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    bool searchMatrix(vector<vector<int>>& matrix, int target) {\n        \n    }\n};`,
      py: `class Solution:\n    def searchMatrix(self, matrix: List[List[int]], target: int) -> bool:\n        pass`,
    },
    hint: '从右上角出发作 Z 字形排除：当前值大于 target 左移一列，小于 target 下移一行。时间 O(m+n)。',
    solution: {
      approach: '右上角元素既是该行最大又是该列最小，像一棵二叉搜索树的根。每次比较都能排除整行或整列。',
      complexity: '时间 O(m + n) · 空间 O(1)',
      js: `function searchMatrix(matrix, target) {\n  let r = 0, c = matrix[0].length - 1;\n  while (r < matrix.length && c >= 0) {\n    if (matrix[r][c] === target) return true;\n    if (matrix[r][c] > target) c--;\n    else r++;\n  }\n  return false;\n}`,
      cpp: `class Solution {\npublic:\n    bool searchMatrix(vector<vector<int>>& mat, int target) {\n        int r = 0, c = (int)mat[0].size() - 1;\n        while (r < (int)mat.size() && c >= 0) {\n            if (mat[r][c] == target) return true;\n            if (mat[r][c] > target) --c; else ++r;\n        }\n        return false;\n    }\n};`,
      py: `class Solution:\n    def searchMatrix(self, matrix: List[List[int]], target: int) -> bool:\n        r, c = 0, len(matrix[0]) - 1\n        while r < len(matrix) and c >= 0:\n            if matrix[r][c] == target: return True\n            if matrix[r][c] > target: c -= 1\n            else: r += 1\n        return False`,
    },
    judgeKind: 'standard',
    testCases: [
      {
        args: [[[1, 4, 7, 11, 15], [2, 5, 8, 12, 19], [3, 6, 9, 16, 22], [10, 13, 14, 17, 24], [18, 21, 23, 26, 30]], 5],
        expected: true,
      },
      {
        args: [[[1, 4, 7, 11, 15], [2, 5, 8, 12, 19], [3, 6, 9, 16, 22], [10, 13, 14, 17, 24], [18, 21, 23, 26, 30]], 20],
        expected: false,
      },
      { args: [[[-5]], -5], expected: true },
    ],
  },

  // ======================== 7. 链表 (14 题) ========================
  {
    id: 160,
    slug: 'intersection-of-two-linked-lists',
    title: '相交链表',
    enTitle: 'Intersection of Two Linked Lists',
    categoryId: 'linked-list',
    categoryName: '链表',
    difficulty: 'easy',
    statement:
      '给你两个单链表的头节点 headA 和 headB，请你找出并返回两个单链表相交的起始节点。如果两个链表不存在相交节点，返回 null。评测程序保证整个链式结构中不存在环。\n约束：链表节点数 <= 3 * 10^4，要求时间 O(m+n)、空间 O(1)。',
    examples: [
      { input: 'listA = [4,1,8,4,5], listB = [5,6,1,8,4,5], 相交于 8', output: '8' },
      { input: 'listA = [2,6,4], listB = [1,5], 不相交', output: 'null' },
    ],
    funcName: 'getIntersectionNode',
    starterCode: {
      js: `// ListNode 已自动注入: { val, next }\nfunction getIntersectionNode(headA, headB) {\n  // 返回相交节点或 null\n}`,
      cpp: `class Solution {\npublic:\n    ListNode *getIntersectionNode(ListNode *headA, ListNode *headB) {\n        \n    }\n};`,
      py: `class Solution:\n    def getIntersectionNode(self, headA: ListNode, headB: ListNode) -> Optional[ListNode]:\n        pass`,
    },
    hint: '浪漫双指针：pA 走完 A 转走 B，pB 走完 B 转走 A，两者走过相同路程必在交点或 null 相遇。时间 O(m+n)，空间 O(1)。',
    solution: {
      approach: '令 pA = headA, pB = headB。每次同步后移一步，走到末尾就切换到另一条链表的头节点，两指针会在交点或同时为 null 时相等。',
      complexity: '时间 O(m + n) · 空间 O(1)',
      js: `function getIntersectionNode(headA, headB) {\n  let a = headA, b = headB;\n  while (a !== b) {\n    a = a ? a.next : headB;\n    b = b ? b.next : headA;\n  }\n  return a;\n}`,
      cpp: `class Solution {\npublic:\n    ListNode *getIntersectionNode(ListNode *headA, ListNode *headB) {\n        ListNode *a = headA, *b = headB;\n        while (a != b) { a = a ? a->next : headB; b = b ? b->next : headA; }\n        return a;\n    }\n};`,
      py: `class Solution:\n    def getIntersectionNode(self, headA: ListNode, headB: ListNode) -> Optional[ListNode]:\n        a, b = headA, headB\n        while a is not b:\n            a = a.next if a else headB\n            b = b.next if b else headA\n        return a`,
    },
    judgeKind: 'custom',
    judgeMeta: { customMode: 'intersection-list' },
    testCases: [
      {
        args: [[4, 1, 8, 4, 5], [5, 6, 1, 8, 4, 5], 2, 3, 8],
        expected: 8,
        displayInput: 'A=[4,1,8,4,5], B=[5,6,1,8,4,5], skipA=2, skipB=3',
      },
      {
        args: [[1, 9, 1, 2, 4], [3, 2, 4], 3, 1, 2],
        expected: 2,
        displayInput: 'A=[1,9,1,2,4], B=[3,2,4], skipA=3, skipB=1',
      },
      {
        args: [[2, 6, 4], [1, 5], 3, 2, 0],
        expected: null,
        displayInput: 'A=[2,6,4], B=[1,5], 不相交',
      },
    ],
  },
  {
    id: 206,
    slug: 'reverse-linked-list',
    title: '反转链表',
    enTitle: 'Reverse Linked List',
    categoryId: 'linked-list',
    categoryName: '链表',
    difficulty: 'easy',
    statement:
      '给你单链表的头节点 head，请你反转链表，并返回反转后的链表。\n约束：链表节点数 [0, 5000]。',
    examples: [
      { input: 'head = [1,2,3,4,5]', output: '[5,4,3,2,1]' },
      { input: 'head = [1,2]', output: '[2,1]' },
    ],
    funcName: 'reverseList',
    starterCode: {
      js: `// ListNode 已自动注入: { val, next }\nfunction reverseList(head) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    ListNode* reverseList(ListNode* head) {\n        \n    }\n};`,
      py: `class Solution:\n    def reverseList(self, head: Optional[ListNode]) -> Optional[ListNode]:\n        pass`,
    },
    hint: '三指针迭代：prev、cur、next 逐个翻转指针指向。时间 O(n)，空间 O(1)。',
    solution: {
      approach: '维护前驱节点 prev（初始 null）和当前节点 cur，暂存 cur.next 后将 cur.next 指向 prev，再同步推进 prev 和 cur。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function reverseList(head) {\n  let prev = null, cur = head;\n  while (cur) {\n    const next = cur.next;\n    cur.next = prev;\n    prev = cur;\n    cur = next;\n  }\n  return prev;\n}`,
      cpp: `class Solution {\npublic:\n    ListNode* reverseList(ListNode* head) {\n        ListNode *prev = nullptr, *cur = head;\n        while (cur) { ListNode* nxt = cur->next; cur->next = prev; prev = cur; cur = nxt; }\n        return prev;\n    }\n};`,
      py: `class Solution:\n    def reverseList(self, head: Optional[ListNode]) -> Optional[ListNode]:\n        prev, cur = None, head\n        while cur:\n            cur.next, prev, cur = prev, cur, cur.next\n        return prev`,
    },
    judgeKind: 'linked-list',
    judgeMeta: { listArgIndices: [0], returnsList: true },
    testCases: [
      { args: [[1, 2, 3, 4, 5]], expected: [5, 4, 3, 2, 1] },
      { args: [[1, 2]], expected: [2, 1] },
      { args: [[]], expected: [] },
    ],
  },
  {
    id: 234,
    slug: 'palindrome-linked-list',
    title: '回文链表',
    enTitle: 'Palindrome Linked List',
    categoryId: 'linked-list',
    categoryName: '链表',
    difficulty: 'easy',
    statement:
      '给你一个单链表的头节点 head，请你判断该链表是否为回文链表。如果是，返回 true；否则，返回 false。\n约束：链表节点数 [1, 10^5]，0 <= Node.val <= 9。',
    examples: [
      { input: 'head = [1,2,2,1]', output: 'true' },
      { input: 'head = [1,2]', output: 'false' },
    ],
    funcName: 'isPalindrome',
    starterCode: {
      js: `// ListNode 已自动注入: { val, next }\nfunction isPalindrome(head) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    bool isPalindrome(ListNode* head) {\n        \n    }\n};`,
      py: `class Solution:\n    def isPalindrome(self, head: Optional[ListNode]) -> bool:\n        pass`,
    },
    hint: '快慢指针找中点 + 原地反转后半段链表 + 双指针逐项比对。时间 O(n)，空间 O(1)。',
    solution: {
      approach: '先用快慢指针定位中点，再反转后半部分链表，随后从两头向中间比对节点值即可做到 O(1) 额外空间。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function isPalindrome(head) {\n  let slow = head, fast = head;\n  while (fast && fast.next) { slow = slow.next; fast = fast.next.next; }\n  let prev = null, cur = slow;\n  while (cur) { const nxt = cur.next; cur.next = prev; prev = cur; cur = nxt; }\n  let p1 = head, p2 = prev;\n  while (p2) {\n    if (p1.val !== p2.val) return false;\n    p1 = p1.next; p2 = p2.next;\n  }\n  return true;\n}`,
      cpp: `class Solution {\npublic:\n    bool isPalindrome(ListNode* head) {\n        ListNode *s = head, *f = head;\n        while (f && f->next) { s = s->next; f = f->next->next; }\n        ListNode *prev = nullptr;\n        while (s) { auto nxt = s->next; s->next = prev; prev = s; s = nxt; }\n        while (prev) { if (head->val != prev->val) return false; head = head->next; prev = prev->next; }\n        return true;\n    }\n};`,
      py: `class Solution:\n    def isPalindrome(self, head: Optional[ListNode]) -> bool:\n        s = f = head\n        while f and f.next: s, f = s.next, f.next.next\n        prev = None\n        while s: s.next, prev, s = prev, s, s.next\n        while prev:\n            if head.val != prev.val: return False\n            head, prev = head.next, prev.next\n        return True`,
    },
    judgeKind: 'linked-list',
    judgeMeta: { listArgIndices: [0], returnsList: false },
    testCases: [
      { args: [[1, 2, 2, 1]], expected: true },
      { args: [[1, 2]], expected: false },
      { args: [[1, 2, 3, 2, 1]], expected: true },
      { args: [[7]], expected: true },
    ],
  },
  {
    id: 141,
    slug: 'linked-list-cycle',
    title: '环形链表',
    enTitle: 'Linked List Cycle',
    categoryId: 'linked-list',
    categoryName: '链表',
    difficulty: 'easy',
    statement:
      '给你一个链表的头节点 head，判断链表中是否有环。如果链表中存在环，则返回 true；否则返回 false。\n约束：链表节点数 [0, 10^4]，尝试用 O(1) 内存解决。',
    examples: [
      { input: 'head = [3,2,0,-4], pos = 1', output: 'true' },
      { input: 'head = [1], pos = -1', output: 'false' },
    ],
    funcName: 'hasCycle',
    starterCode: {
      js: `// ListNode 已自动注入: { val, next }\nfunction hasCycle(head) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    bool hasCycle(ListNode *head) {\n        \n    }\n};`,
      py: `class Solution:\n    def hasCycle(self, head: Optional[ListNode]) -> bool:\n        pass`,
    },
    hint: 'Floyd 判圈（快慢指针）：慢指针每次走 1 步，快指针每次走 2 步，若有环必相遇。时间 O(n)，空间 O(1)。',
    solution: {
      approach: '使用快慢指针同起点出发，fast 每次前进两步，slow 每次前进一步。若 fast 遇到 null 则无环，若两指针重合则一定存在环。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function hasCycle(head) {\n  let slow = head, fast = head;\n  while (fast && fast.next) {\n    slow = slow.next;\n    fast = fast.next.next;\n    if (slow === fast) return true;\n  }\n  return false;\n}`,
      cpp: `class Solution {\npublic:\n    bool hasCycle(ListNode *head) {\n        ListNode *s = head, *f = head;\n        while (f && f->next) { s = s->next; f = f->next->next; if (s == f) return true; }\n        return false;\n    }\n};`,
      py: `class Solution:\n    def hasCycle(self, head: Optional[ListNode]) -> bool:\n        s = f = head\n        while f and f.next:\n            s, f = s.next, f.next.next\n            if s is f: return True\n        return False`,
    },
    judgeKind: 'linked-list-cycle',
    testCases: [
      { args: [[3, 2, 0, -4], 1], expected: true, displayInput: 'head=[3,2,0,-4], pos=1' },
      { args: [[1, 2], 0], expected: true, displayInput: 'head=[1,2], pos=0' },
      { args: [[1], -1], expected: false, displayInput: 'head=[1], pos=-1' },
      { args: [[], -1], expected: false, displayInput: 'head=[], pos=-1' },
    ],
  },
  {
    id: 142,
    slug: 'linked-list-cycle-ii',
    title: '环形链表 II',
    enTitle: 'Linked List Cycle II',
    categoryId: 'linked-list',
    categoryName: '链表',
    difficulty: 'medium',
    statement:
      '给定一个链表的头节点 head，返回链表开始入环的第一个节点。如果链表无环，则返回 null。不允许修改链表。\n约束：链表节点数 [0, 10^4]，要求 O(1) 额外空间。',
    examples: [
      { input: 'head = [3,2,0,-4], pos = 1', output: '索引 1 的节点 (val=2)' },
      { input: 'head = [1], pos = -1', output: 'null (-1)' },
    ],
    funcName: 'detectCycle',
    starterCode: {
      js: `// ListNode 已自动注入: { val, next }\nfunction detectCycle(head) {\n  // 返回入环第一个节点，无环返回 null\n}`,
      cpp: `class Solution {\npublic:\n    ListNode *detectCycle(ListNode *head) {\n        \n    }\n};`,
      py: `class Solution:\n    def detectCycle(self, head: Optional[ListNode]) -> Optional[ListNode]:\n        pass`,
    },
    hint: 'Floyd 快慢指针相遇后，令一指针回到 head 与慢指针同速前移，再次相遇处即环入口。时间 O(n)，空间 O(1)。',
    solution: {
      approach: '设头到入口距离 a、入口到相遇点 b、相遇点回入口 c，由 2(a+b)=a+b+k(b+c) 得 a=(k-1)(b+c)+c，故从头和相遇点同速出发必在入口相遇。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function detectCycle(head) {\n  let slow = head, fast = head;\n  while (fast && fast.next) {\n    slow = slow.next;\n    fast = fast.next.next;\n    if (slow === fast) {\n      let p = head;\n      while (p !== slow) { p = p.next; slow = slow.next; }\n      return p;\n    }\n  }\n  return null;\n}`,
      cpp: `class Solution {\npublic:\n    ListNode *detectCycle(ListNode *head) {\n        ListNode *s = head, *f = head;\n        while (f && f->next) {\n            s = s->next; f = f->next->next;\n            if (s == f) {\n                ListNode *p = head;\n                while (p != s) { p = p->next; s = s->next; }\n                return p;\n            }\n        }\n        return nullptr;\n    }\n};`,
      py: `class Solution:\n    def detectCycle(self, head: Optional[ListNode]) -> Optional[ListNode]:\n        s = f = head\n        while f and f.next:\n            s, f = s.next, f.next.next\n            if s is f:\n                p = head\n                while p is not s: p, s = p.next, s.next\n                return p\n        return None`,
    },
    judgeKind: 'linked-list-cycle',
    testCases: [
      { args: [[3, 2, 0, -4], 1], expected: 1, displayInput: 'head=[3,2,0,-4], pos=1' },
      { args: [[1, 2], 0], expected: 0, displayInput: 'head=[1,2], pos=0' },
      { args: [[1], -1], expected: -1, displayInput: 'head=[1], pos=-1' },
    ],
  },
  {
    id: 21,
    slug: 'merge-two-sorted-lists',
    title: '合并两个有序链表',
    enTitle: 'Merge Two Sorted Lists',
    categoryId: 'linked-list',
    categoryName: '链表',
    difficulty: 'easy',
    statement:
      '将两个升序链表合并为一个新的升序链表并返回。新链表是通过拼接给定的两个链表的所有节点组成的。\n约束：两个链表节点数均在 [0, 50] 范围内。',
    examples: [
      { input: 'list1 = [1,2,4], list2 = [1,3,4]', output: '[1,1,2,3,4,4]' },
      { input: 'list1 = [], list2 = [0]', output: '[0]' },
    ],
    funcName: 'mergeTwoLists',
    starterCode: {
      js: `// ListNode 已自动注入: { val, next }\nfunction mergeTwoLists(list1, list2) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    ListNode* mergeTwoLists(ListNode* list1, ListNode* list2) {\n        \n    }\n};`,
      py: `class Solution:\n    def mergeTwoLists(self, list1: Optional[ListNode], list2: Optional[ListNode]) -> Optional[ListNode]:\n        pass`,
    },
    hint: '哑节点 dummy + 双指针归并，每次挂上值较小的节点，最后接上剩余非空链表。时间 O(m+n)。',
    solution: {
      approach: '创建哨兵节点 dummy，循环比较 list1 与 list2 的头节点值，把较小者接到尾指针后并推进，最后把剩余链整体接上。',
      complexity: '时间 O(m + n) · 空间 O(1)',
      js: `function mergeTwoLists(list1, list2) {\n  const dummy = new ListNode(0);\n  let cur = dummy;\n  while (list1 && list2) {\n    if (list1.val <= list2.val) { cur.next = list1; list1 = list1.next; }\n    else { cur.next = list2; list2 = list2.next; }\n    cur = cur.next;\n  }\n  cur.next = list1 || list2;\n  return dummy.next;\n}`,
      cpp: `class Solution {\npublic:\n    ListNode* mergeTwoLists(ListNode* a, ListNode* b) {\n        ListNode dummy(0), *cur = &dummy;\n        while (a && b) {\n            if (a->val <= b->val) { cur->next = a; a = a->next; }\n            else { cur->next = b; b = b->next; }\n            cur = cur->next;\n        }\n        cur->next = a ? a : b;\n        return dummy.next;\n    }\n};`,
      py: `class Solution:\n    def mergeTwoLists(self, a: Optional[ListNode], b: Optional[ListNode]) -> Optional[ListNode]:\n        dummy = cur = ListNode()\n        while a and b:\n            if a.val <= b.val: cur.next, a = a, a.next\n            else: cur.next, b = b, b.next\n            cur = cur.next\n        cur.next = a or b\n        return dummy.next`,
    },
    judgeKind: 'linked-list',
    judgeMeta: { listArgIndices: [0, 1], returnsList: true },
    testCases: [
      { args: [[1, 2, 4], [1, 3, 4]], expected: [1, 1, 2, 3, 4, 4] },
      { args: [[], []], expected: [] },
      { args: [[], [0]], expected: [0] },
    ],
  },
  {
    id: 2,
    slug: 'add-two-numbers',
    title: '两数相加',
    enTitle: 'Add Two Numbers',
    categoryId: 'linked-list',
    categoryName: '链表',
    difficulty: 'medium',
    statement:
      '给你两个非空的链表，表示两个非负的整数。它们每位数字都是按照逆序方式存储的，每个节点只能存储一位数字。请你将两个数相加，并以相同形式返回一个表示和的链表。\n约束：链表节点数 [1, 100]。',
    examples: [
      { input: 'l1 = [2,4,3], l2 = [5,6,4]', output: '[7,0,8]', explanation: '342 + 465 = 807' },
      { input: 'l1 = [9,9,9,9,9,9,9], l2 = [9,9,9,9]', output: '[8,9,9,9,0,0,0,1]' },
    ],
    funcName: 'addTwoNumbers',
    starterCode: {
      js: `// ListNode 已自动注入: { val, next }\nfunction addTwoNumbers(l1, l2) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    ListNode* addTwoNumbers(ListNode* l1, ListNode* l2) {\n        \n    }\n};`,
      py: `class Solution:\n    def addTwoNumbers(self, l1: Optional[ListNode], l2: Optional[ListNode]) -> Optional[ListNode]:\n        pass`,
    },
    hint: '哑节点 + 模拟竖式加法，维护进位 carry，直至 l1、l2 均空且 carry === 0。时间 O(max(m,n))。',
    solution: {
      approach: '由于数字已按低位到高位逆序排列，直接同步遍历两链表并累加进位 carry，每步生成 sum % 10 节点并更新 carry = Math.floor(sum / 10)。',
      complexity: '时间 O(max(m, n)) · 空间 O(1)',
      js: `function addTwoNumbers(l1, l2) {\n  const dummy = new ListNode(0);\n  let cur = dummy, carry = 0;\n  while (l1 || l2 || carry) {\n    const sum = (l1 ? l1.val : 0) + (l2 ? l2.val : 0) + carry;\n    carry = Math.floor(sum / 10);\n    cur.next = new ListNode(sum % 10);\n    cur = cur.next;\n    if (l1) l1 = l1.next;\n    if (l2) l2 = l2.next;\n  }\n  return dummy.next;\n}`,
      cpp: `class Solution {\npublic:\n    ListNode* addTwoNumbers(ListNode* l1, ListNode* l2) {\n        ListNode dummy(0), *cur = &dummy;\n        int carry = 0;\n        while (l1 || l2 || carry) {\n            int s = carry + (l1 ? l1->val : 0) + (l2 ? l2->val : 0);\n            carry = s / 10;\n            cur = cur->next = new ListNode(s % 10);\n            if (l1) l1 = l1->next;\n            if (l2) l2 = l2->next;\n        }\n        return dummy.next;\n    }\n};`,
      py: `class Solution:\n    def addTwoNumbers(self, l1: Optional[ListNode], l2: Optional[ListNode]) -> Optional[ListNode]:\n        dummy = cur = ListNode()\n        carry = 0\n        while l1 or l2 or carry:\n            s = carry + (l1.val if l1 else 0) + (l2.val if l2 else 0)\n            carry, val = divmod(s, 10)\n            cur.next = ListNode(val); cur = cur.next\n            if l1: l1 = l1.next\n            if l2: l2 = l2.next\n        return dummy.next`,
    },
    judgeKind: 'linked-list',
    judgeMeta: { listArgIndices: [0, 1], returnsList: true },
    testCases: [
      { args: [[2, 4, 3], [5, 6, 4]], expected: [7, 0, 8] },
      { args: [[0], [0]], expected: [0] },
      { args: [[9, 9, 9, 9, 9, 9, 9], [9, 9, 9, 9]], expected: [8, 9, 9, 9, 0, 0, 0, 1] },
    ],
  },
  {
    id: 19,
    slug: 'remove-nth-node-from-end-of-list',
    title: '删除链表的倒数第 N 个结点',
    enTitle: 'Remove Nth Node From End of List',
    categoryId: 'linked-list',
    categoryName: '链表',
    difficulty: 'medium',
    statement:
      '给你一个链表，删除链表的倒数第 n 个结点，并且返回链表的头结点。尝试使用一趟扫描实现。\n约束：1 <= 链表长度 <= 30，1 <= n <= 链表长度。',
    examples: [
      { input: 'head = [1,2,3,4,5], n = 2', output: '[1,2,3,5]' },
      { input: 'head = [1], n = 1', output: '[]' },
    ],
    funcName: 'removeNthFromEnd',
    starterCode: {
      js: `// ListNode 已自动注入: { val, next }\nfunction removeNthFromEnd(head, n) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    ListNode* removeNthFromEnd(ListNode* head, int n) {\n        \n    }\n};`,
      py: `class Solution:\n    def removeNthFromEnd(self, head: Optional[ListNode], n: int) -> Optional[ListNode]:\n        pass`,
    },
    hint: '哑节点 + 快慢双指针：快指针先走 n 步，随后快慢同速前进，快到尾时慢恰好在待删节点前驱。时间 O(L)。',
    solution: {
      approach: '在头节点前加哑节点 dummy 统一处理删头节点的情况。让 fast 先走 n 步，之后 slow 和 fast 同步走到 fast.next 为空，删除 slow.next。',
      complexity: '时间 O(L) · 空间 O(1)',
      js: `function removeNthFromEnd(head, n) {\n  const dummy = new ListNode(0, head);\n  let fast = dummy, slow = dummy;\n  for (let i = 0; i < n; i++) fast = fast.next;\n  while (fast.next) { fast = fast.next; slow = slow.next; }\n  slow.next = slow.next.next;\n  return dummy.next;\n}`,
      cpp: `class Solution {\npublic:\n    ListNode* removeNthFromEnd(ListNode* head, int n) {\n        ListNode dummy(0, head), *f = &dummy, *s = &dummy;\n        while (n--) f = f->next;\n        while (f->next) { f = f->next; s = s->next; }\n        s->next = s->next->next;\n        return dummy.next;\n    }\n};`,
      py: `class Solution:\n    def removeNthFromEnd(self, head: Optional[ListNode], n: int) -> Optional[ListNode]:\n        dummy = ListNode(0, head)\n        f = s = dummy\n        for _ in range(n): f = f.next\n        while f.next: f, s = f.next, s.next\n        s.next = s.next.next\n        return dummy.next`,
    },
    judgeKind: 'linked-list',
    judgeMeta: { listArgIndices: [0], returnsList: true },
    testCases: [
      { args: [[1, 2, 3, 4, 5], 2], expected: [1, 2, 3, 5] },
      { args: [[1], 1], expected: [] },
      { args: [[1, 2], 1], expected: [1] },
    ],
  },
  {
    id: 24,
    slug: 'swap-nodes-in-pairs',
    title: '两两交换链表中的节点',
    enTitle: 'Swap Nodes in Pairs',
    categoryId: 'linked-list',
    categoryName: '链表',
    difficulty: 'medium',
    statement:
      '给你一个链表，两两交换其中相邻的节点，并返回交换后链表的头节点。你必须在不修改节点内部的值的情况下完成本题（即只能进行节点交换）。\n约束：链表节点数 [0, 100]。',
    examples: [
      { input: 'head = [1,2,3,4]', output: '[2,1,4,3]' },
      { input: 'head = [1]', output: '[1]' },
    ],
    funcName: 'swapPairs',
    starterCode: {
      js: `// ListNode 已自动注入: { val, next }\nfunction swapPairs(head) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    ListNode* swapPairs(ListNode* head) {\n        \n    }\n};`,
      py: `class Solution:\n    def swapPairs(self, head: Optional[ListNode]) -> Optional[ListNode]:\n        pass`,
    },
    hint: '哑节点迭代：每次抓住 cur 之后的两个节点 a、b，按 cur→b→a→b.next 重连，再令 cur = a。时间 O(n)。',
    solution: {
      approach: '使用哑节点 dummy 指向 head。每次检查 cur.next 与 cur.next.next 均非空时交换两者连接关系，然后 cur 前进两格。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function swapPairs(head) {\n  const dummy = new ListNode(0, head);\n  let cur = dummy;\n  while (cur.next && cur.next.next) {\n    const a = cur.next, b = a.next;\n    cur.next = b;\n    a.next = b.next;\n    b.next = a;\n    cur = a;\n  }\n  return dummy.next;\n}`,
      cpp: `class Solution {\npublic:\n    ListNode* swapPairs(ListNode* head) {\n        ListNode dummy(0, head), *cur = &dummy;\n        while (cur->next && cur->next->next) {\n            auto a = cur->next, b = a->next;\n            cur->next = b; a->next = b->next; b->next = a;\n            cur = a;\n        }\n        return dummy.next;\n    }\n};`,
      py: `class Solution:\n    def swapPairs(self, head: Optional[ListNode]) -> Optional[ListNode]:\n        dummy = cur = ListNode(0, head)\n        while cur.next and cur.next.next:\n            a, b = cur.next, cur.next.next\n            cur.next, a.next, b.next = b, b.next, a\n            cur = a\n        return dummy.next`,
    },
    judgeKind: 'linked-list',
    judgeMeta: { listArgIndices: [0], returnsList: true },
    testCases: [
      { args: [[1, 2, 3, 4]], expected: [2, 1, 4, 3] },
      { args: [[]], expected: [] },
      { args: [[1, 2, 3]], expected: [2, 1, 3] },
    ],
  },
  {
    id: 25,
    slug: 'reverse-nodes-in-k-group',
    title: 'K 个一组翻转链表',
    enTitle: 'Reverse Nodes in k-Group',
    categoryId: 'linked-list',
    categoryName: '链表',
    difficulty: 'hard',
    statement:
      '给你链表的头节点 head，每 k 个节点一组进行翻转，请你返回修改后的链表。如果节点总数不是 k 的整数倍，那么请将最后剩余的节点保持原有顺序。不能只修改节点的值。\n约束：1 <= k <= 链表长度 <= 5000。',
    examples: [
      { input: 'head = [1,2,3,4,5], k = 2', output: '[2,1,4,3,5]' },
      { input: 'head = [1,2,3,4,5], k = 3', output: '[3,2,1,4,5]' },
    ],
    funcName: 'reverseKGroup',
    starterCode: {
      js: `// ListNode 已自动注入: { val, next }\nfunction reverseKGroup(head, k) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    ListNode* reverseKGroup(ListNode* head, int k) {\n        \n    }\n};`,
      py: `class Solution:\n    def reverseKGroup(self, head: Optional[ListNode], k: int) -> Optional[ListNode]:\n        pass`,
    },
    hint: '哑节点分组探路：先向后走 k 步确认足够，再原地翻转该组并重接前后边界。时间 O(n)，空间 O(1)。',
    solution: {
      approach: '维护上一组尾部 groupPrev。每次从 groupPrev 向后探查 k 步找到 kth，不足 k 步直接结束；否则翻转 [groupStart..kth] 并重新拼接。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function reverseKGroup(head, k) {\n  const dummy = new ListNode(0, head);\n  let groupPrev = dummy;\n  while (true) {\n    let kth = groupPrev;\n    for (let i = 0; i < k && kth; i++) kth = kth.next;\n    if (!kth) break;\n    const groupNext = kth.next;\n    let prev = groupNext, cur = groupPrev.next;\n    while (cur !== groupNext) {\n      const nxt = cur.next;\n      cur.next = prev;\n      prev = cur;\n      cur = nxt;\n    }\n    const oldHead = groupPrev.next;\n    groupPrev.next = kth;\n    groupPrev = oldHead;\n  }\n  return dummy.next;\n}`,
      cpp: `class Solution {\npublic:\n    ListNode* reverseKGroup(ListNode* head, int k) {\n        ListNode dummy(0, head), *gp = &dummy;\n        while (true) {\n            ListNode* kth = gp;\n            for (int i = 0; i < k && kth; ++i) kth = kth->next;\n            if (!kth) break;\n            ListNode *gn = kth->next, *prev = gn, *cur = gp->next;\n            while (cur != gn) { auto nxt = cur->next; cur->next = prev; prev = cur; cur = nxt; }\n            auto oh = gp->next; gp->next = kth; gp = oh;\n        }\n        return dummy.next;\n    }\n};`,
      py: `class Solution:\n    def reverseKGroup(self, head: Optional[ListNode], k: int) -> Optional[ListNode]:\n        dummy = gp = ListNode(0, head)\n        while True:\n            kth = gp\n            for _ in range(k):\n                kth = kth.next\n                if not kth: return dummy.next\n            gn = kth.next\n            prev, cur = gn, gp.next\n            while cur is not gn:\n                cur.next, prev, cur = prev, cur, cur.next\n            oh = gp.next; gp.next = kth; gp = oh`,
    },
    judgeKind: 'linked-list',
    judgeMeta: { listArgIndices: [0], returnsList: true },
    testCases: [
      { args: [[1, 2, 3, 4, 5], 2], expected: [2, 1, 4, 3, 5] },
      { args: [[1, 2, 3, 4, 5], 3], expected: [3, 2, 1, 4, 5] },
      { args: [[1, 2, 3, 4], 4], expected: [4, 3, 2, 1] },
    ],
  },
  {
    id: 138,
    slug: 'copy-list-with-random-pointer',
    title: '随机链表的复制',
    enTitle: 'Copy List with Random Pointer',
    categoryId: 'linked-list',
    categoryName: '链表',
    difficulty: 'medium',
    statement:
      '给你一个长度为 n 的链表，每个节点包含一个额外增加的随机指针 random，该指针可以指向链表中的任何节点或空节点。构造这个链表的深拷贝并返回复制链表的头节点。\n约束：0 <= n <= 1000。',
    examples: [
      { input: 'head = [[7,null],[13,0],[11,4],[10,2],[1,0]]', output: '[[7,null],[13,0],[11,4],[10,2],[1,0]]' },
      { input: 'head = [[1,1],[2,1]]', output: '[[1,1],[2,1]]' },
    ],
    funcName: 'copyRandomList',
    starterCode: {
      js: `// _Node / Node 已自动注入: new Node(val, next, random)\nfunction copyRandomList(head) {\n  // 返回深拷贝的新链表头节点\n}`,
      cpp: `class Solution {\npublic:\n    Node* copyRandomList(Node* head) {\n        \n    }\n};`,
      py: `class Solution:\n    def copyRandomList(self, head: 'Optional[Node]') -> 'Optional[Node]':\n        pass`,
    },
    hint: '哈希表建立「旧节点 → 新节点」映射（或原地交错拷贝拆分），两次遍历分别创建节点与连接 next/random。时间 O(n)。',
    solution: {
      approach: '第一遍遍历用 Map 记录每个原节点对应的拷贝节点；第二遍依据映射表依次设置新节点的 next 与 random 指针。',
      complexity: '时间 O(n) · 空间 O(n)',
      js: `function copyRandomList(head) {\n  if (!head) return null;\n  const map = new Map();\n  for (let cur = head; cur; cur = cur.next) map.set(cur, new Node(cur.val, null, null));\n  for (let cur = head; cur; cur = cur.next) {\n    const cp = map.get(cur);\n    cp.next = cur.next ? map.get(cur.next) : null;\n    cp.random = cur.random ? map.get(cur.random) : null;\n  }\n  return map.get(head);\n}`,
      cpp: `class Solution {\npublic:\n    Node* copyRandomList(Node* head) {\n        if (!head) return nullptr;\n        unordered_map<Node*, Node*> mp;\n        for (auto p = head; p; p = p->next) mp[p] = new Node(p->val);\n        for (auto p = head; p; p = p->next) {\n            mp[p]->next = mp[p->next];\n            mp[p]->random = mp[p->random];\n        }\n        return mp[head];\n    }\n};`,
      py: `class Solution:\n    def copyRandomList(self, head: 'Optional[Node]') -> 'Optional[Node]':\n        if not head: return None\n        mp = {}\n        cur = head\n        while cur: mp[cur] = Node(cur.val); cur = cur.next\n        cur = head\n        while cur:\n            mp[cur].next = mp.get(cur.next)\n            mp[cur].random = mp.get(cur.random)\n            cur = cur.next\n        return mp[head]`,
    },
    judgeKind: 'custom',
    judgeMeta: { customMode: 'copy-random-list' },
    testCases: [
      {
        args: [[[7, null], [13, 0], [11, 4], [10, 2], [1, 0]]],
        expected: [[7, null], [13, 0], [11, 4], [10, 2], [1, 0]],
      },
      { args: [[[1, 1], [2, 1]]], expected: [[1, 1], [2, 1]] },
      { args: [[]], expected: [] },
    ],
  },
  {
    id: 148,
    slug: 'sort-list',
    title: '排序链表',
    enTitle: 'Sort List',
    categoryId: 'linked-list',
    categoryName: '链表',
    difficulty: 'medium',
    statement:
      '给你链表的头结点 head，请将其按升序排列并返回排序后的链表。进阶：在 O(n log n) 时间复杂度下完成。\n约束：链表节点数 [0, 5 * 10^4]。',
    examples: [
      { input: 'head = [4,2,1,3]', output: '[1,2,3,4]' },
      { input: 'head = [-1,5,3,4,0]', output: '[-1,0,3,4,5]' },
    ],
    funcName: 'sortList',
    starterCode: {
      js: `// ListNode 已自动注入: { val, next }\nfunction sortList(head) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    ListNode* sortList(ListNode* head) {\n        \n    }\n};`,
      py: `class Solution:\n    def sortList(self, head: Optional[ListNode]) -> Optional[ListNode]:\n        pass`,
    },
    hint: '链表归并排序：快慢指针断开中点，递归排序左右两半后再合并有序链表。时间 O(n log n)。',
    solution: {
      approach: '利用快慢指针（fast 从 head.next 起步）将链表一分为二并断开，分别递归排序后使用有序链表归并合成。',
      complexity: '时间 O(n log n) · 空间 O(log n)',
      js: `function sortList(head) {\n  if (!head || !head.next) return head;\n  let slow = head, fast = head.next;\n  while (fast && fast.next) { slow = slow.next; fast = fast.next.next; }\n  const mid = slow.next;\n  slow.next = null;\n  let l = sortList(head), r = sortList(mid);\n  const dummy = new ListNode(0);\n  let cur = dummy;\n  while (l && r) {\n    if (l.val <= r.val) { cur.next = l; l = l.next; }\n    else { cur.next = r; r = r.next; }\n    cur = cur.next;\n  }\n  cur.next = l || r;\n  return dummy.next;\n}`,
      cpp: `class Solution {\npublic:\n    ListNode* sortList(ListNode* head) {\n        if (!head || !head->next) return head;\n        ListNode *s = head, *f = head->next;\n        while (f && f->next) { s = s->next; f = f->next->next; }\n        ListNode* mid = s->next; s->next = nullptr;\n        auto l = sortList(head), r = sortList(mid);\n        ListNode dummy(0), *c = &dummy;\n        while (l && r) { if (l->val <= r->val) { c->next = l; l = l->next; } else { c->next = r; r = r->next; } c = c->next; }\n        c->next = l ? l : r;\n        return dummy.next;\n    }\n};`,
      py: `class Solution:\n    def sortList(self, head: Optional[ListNode]) -> Optional[ListNode]:\n        if not head or not head.next: return head\n        s, f = head, head.next\n        while f and f.next: s, f = s.next, f.next.next\n        mid, s.next = s.next, None\n        l, r = self.sortList(head), self.sortList(mid)\n        dummy = cur = ListNode()\n        while l and r:\n            if l.val <= r.val: cur.next, l = l, l.next\n            else: cur.next, r = r, r.next\n            cur = cur.next\n        cur.next = l or r\n        return dummy.next`,
    },
    judgeKind: 'linked-list',
    judgeMeta: { listArgIndices: [0], returnsList: true },
    testCases: [
      { args: [[4, 2, 1, 3]], expected: [1, 2, 3, 4] },
      { args: [[-1, 5, 3, 4, 0]], expected: [-1, 0, 3, 4, 5] },
      { args: [[]], expected: [] },
    ],
  },
  {
    id: 23,
    slug: 'merge-k-sorted-lists',
    title: '合并 K 个升序链表',
    enTitle: 'Merge k Sorted Lists',
    categoryId: 'linked-list',
    categoryName: '链表',
    difficulty: 'hard',
    statement:
      '给你一个链表数组，每个链表都已经按升序排列。请你将所有链表合并到一个升序链表中，返回合并后的链表。\n约束：k <= 10^4，总节点数 <= 10^4。',
    examples: [
      { input: 'lists = [[1,4,5],[1,3,4],[2,6]]', output: '[1,1,2,3,4,4,5,6]' },
      { input: 'lists = []', output: '[]' },
    ],
    funcName: 'mergeKLists',
    starterCode: {
      js: `// ListNode 已自动注入: { val, next }\nfunction mergeKLists(lists) {\n  // lists 为 ListNode|null 数组\n}`,
      cpp: `class Solution {\npublic:\n    ListNode* mergeKLists(vector<ListNode*>& lists) {\n        \n    }\n};`,
      py: `class Solution:\n    def mergeKLists(self, lists: List[Optional[ListNode]]) -> Optional[ListNode]:\n        pass`,
    },
    hint: '分治两两归并（或最小堆维护 K 个链表头节点）。时间 O(N log k)，空间 O(log k)。',
    solution: {
      approach: '采用分治策略，将链表数组对半拆分后递归合并左右两半，归并函数复用合并两个有序链表的逻辑。',
      complexity: '时间 O(N log k) · 空间 O(log k)',
      js: `function mergeKLists(lists) {\n  if (!lists.length) return null;\n  const merge2 = (a, b) => {\n    const dummy = new ListNode(0);\n    let c = dummy;\n    while (a && b) {\n      if (a.val <= b.val) { c.next = a; a = a.next; }\n      else { c.next = b; b = b.next; }\n      c = c.next;\n    }\n    c.next = a || b;\n    return dummy.next;\n  };\n  const solve = (l, r) => {\n    if (l === r) return lists[l];\n    const m = (l + r) >> 1;\n    return merge2(solve(l, m), solve(m + 1, r));\n  };\n  return solve(0, lists.length - 1);\n}`,
      cpp: `class Solution {\npublic:\n    ListNode* mergeKLists(vector<ListNode*>& lists) {\n        auto cmp = [](ListNode* a, ListNode* b) { return a->val > b->val; };\n        priority_queue<ListNode*, vector<ListNode*>, decltype(cmp)> pq(cmp);\n        for (auto p : lists) if (p) pq.push(p);\n        ListNode dummy(0), *cur = &dummy;\n        while (!pq.empty()) {\n            auto p = pq.top(); pq.pop();\n            cur = cur->next = p;\n            if (p->next) pq.push(p->next);\n        }\n        return dummy.next;\n    }\n};`,
      py: `class Solution:\n    def mergeKLists(self, lists: List[Optional[ListNode]]) -> Optional[ListNode]:\n        pq = [(node.val, i, node) for i, node in enumerate(lists) if node]\n        heapq.heapify(pq)\n        dummy = cur = ListNode()\n        while pq:\n            _, i, node = heapq.heappop(pq)\n            cur.next = node; cur = cur.next\n            if node.next: heapq.heappush(pq, (node.next.val, i, node.next))\n        return dummy.next`,
    },
    judgeKind: 'custom',
    judgeMeta: { customMode: 'merge-k-lists' },
    testCases: [
      { args: [[[1, 4, 5], [1, 3, 4], [2, 6]]], expected: [1, 1, 2, 3, 4, 4, 5, 6] },
      { args: [[]], expected: [] },
      { args: [[[], [1]]], expected: [1] },
    ],
  },
  {
    id: 146,
    slug: 'lru-cache',
    title: 'LRU 缓存',
    enTitle: 'LRU Cache',
    categoryId: 'linked-list',
    categoryName: '链表',
    difficulty: 'medium',
    statement:
      '请你设计并实现一个满足 LRU (最近最少使用) 缓存约束的数据结构 LRUCache：\n- LRUCache(capacity) 初始化正整数容量；\n- get(key) 若存在返回对应值，否则返回 -1；\n- put(key, value) 写入或更新键值，超容时逐出最久未使用键。要求 get 与 put 均为 O(1) 平均时间复杂度。',
    examples: [
      {
        input: '["LRUCache","put","put","get","put","get","put","get","get","get"], [[2],[1,1],[2,2],[1],[3,3],[2],[4,4],[1],[3],[4]]',
        output: '[null,null,null,1,null,-1,null,-1,3,4]',
      },
    ],
    funcName: 'LRUCache',
    starterCode: {
      js: `class LRUCache {\n  constructor(capacity) {\n    // 初始化容量\n  }\n  get(key) {\n    // 返回 value 或 -1\n  }\n  put(key, value) {\n    // 插入或更新\n  }\n}`,
      cpp: `class LRUCache {\npublic:\n    LRUCache(int capacity) {}\n    int get(int key) { return -1; }\n    void put(int key, int value) {}\n};`,
      py: `class LRUCache:\n    def __init__(self, capacity: int):\n        pass\n    def get(self, key: int) -> int:\n        pass\n    def put(self, key: int, value: int) -> None:\n        pass`,
    },
    hint: '哈希表 + 双向链表（JS 的 Map 内部已按插入顺序维护双向链表，删后重插即可 O(1) 移至最新）。时间 O(1)。',
    solution: {
      approach: '利用 JS Map 保持插入顺序的特性（等价于哈希表 + 双向链表）：get/put 时先 delete 再 set 使其成为最新，超容时删除 map.keys().next().value。',
      complexity: '时间 O(1) · 空间 O(capacity)',
      js: `class LRUCache {\n  constructor(capacity) {\n    this.cap = capacity;\n    this.map = new Map();\n  }\n  get(key) {\n    if (!this.map.has(key)) return -1;\n    const val = this.map.get(key);\n    this.map.delete(key);\n    this.map.set(key, val);\n    return val;\n  }\n  put(key, value) {\n    if (this.map.has(key)) this.map.delete(key);\n    this.map.set(key, value);\n    if (this.map.size > this.cap) {\n      this.map.delete(this.map.keys().next().value);\n    }\n  }\n}`,
      cpp: `class LRUCache {\n    int cap;\n    list<pair<int,int>> cache;\n    unordered_map<int, list<pair<int,int>>::iterator> mp;\npublic:\n    LRUCache(int capacity) : cap(capacity) {}\n    int get(int key) {\n        auto it = mp.find(key);\n        if (it == mp.end()) return -1;\n        cache.splice(cache.begin(), cache, it->second);\n        return it->second->second;\n    }\n    void put(int key, int value) {\n        if (mp.count(key)) {\n            mp[key]->second = value;\n            cache.splice(cache.begin(), cache, mp[key]);\n            return;\n        }\n        if ((int)cache.size() == cap) { mp.erase(cache.back().first); cache.pop_back(); }\n        cache.emplace_front(key, value);\n        mp[key] = cache.begin();\n    }\n};`,
      py: `class LRUCache:\n    def __init__(self, capacity: int):\n        self.cap = capacity\n        self.od = OrderedDict()\n    def get(self, key: int) -> int:\n        if key not in self.od: return -1\n        self.od.move_to_end(key)\n        return self.od[key]\n    def put(self, key: int, value: int) -> None:\n        if key in self.od: self.od.move_to_end(key)\n        self.od[key] = value\n        if len(self.od) > self.cap: self.od.popitem(last=False)`,
    },
    judgeKind: 'class-ops',
    testCases: [
      {
        args: [
          {
            ops: ['LRUCache', 'put', 'put', 'get', 'put', 'get', 'put', 'get', 'get', 'get'],
            vals: [[2], [1, 1], [2, 2], [1], [3, 3], [2], [4, 4], [1], [3], [4]],
          },
        ],
        expected: [null, null, null, 1, null, -1, null, -1, 3, 4],
      },
      {
        args: [
          {
            ops: ['LRUCache', 'put', 'get', 'put', 'get', 'get'],
            vals: [[1], [2, 1], [2], [3, 2], [2], [3]],
          },
        ],
        expected: [null, null, 1, null, -1, 2],
      },
      {
        args: [
          {
            ops: ['LRUCache', 'put', 'put', 'put', 'put', 'get', 'get'],
            vals: [[2], [2, 1], [1, 1], [2, 3], [4, 1], [1], [2]],
          },
        ],
        expected: [null, null, null, null, null, -1, 3],
      },
    ],
  },

  // ======================== 8. 二叉树 (15 题) ========================
  {
    id: 94,
    slug: 'binary-tree-inorder-traversal',
    title: '二叉树的中序遍历',
    enTitle: 'Binary Tree Inorder Traversal',
    categoryId: 'binary-tree',
    categoryName: '二叉树',
    difficulty: 'easy',
    statement:
      '给定一个二叉树的根节点 root，返回它的中序遍历结果（左 → 根 → 右）。\n约束：树中节点数在 [0, 100] 范围内。',
    examples: [
      { input: 'root = [1,null,2,3]', output: '[1,3,2]' },
      { input: 'root = []', output: '[]' },
    ],
    funcName: 'inorderTraversal',
    starterCode: {
      js: `// TreeNode 已自动注入: { val, left, right }\nfunction inorderTraversal(root) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    vector<int> inorderTraversal(TreeNode* root) {\n        \n    }\n};`,
      py: `class Solution:\n    def inorderTraversal(self, root: Optional[TreeNode]) -> List[int]:\n        pass`,
    },
    hint: '递归 DFS 或显式栈迭代：一路向左入栈，弹栈访问后再转向右子树。时间 O(n)，空间 O(n)。',
    solution: {
      approach: '使用显式栈模拟中序遍历：先沿着左链不断入栈，到达最左端后出栈记录节点值，再转向其右孩子重复。',
      complexity: '时间 O(n) · 空间 O(n)',
      js: `function inorderTraversal(root) {\n  const res = [], st = [];\n  let cur = root;\n  while (cur || st.length) {\n    while (cur) { st.push(cur); cur = cur.left; }\n    cur = st.pop();\n    res.push(cur.val);\n    cur = cur.right;\n  }\n  return res;\n}`,
      cpp: `class Solution {\npublic:\n    vector<int> inorderTraversal(TreeNode* root) {\n        vector<int> res; stack<TreeNode*> st;\n        while (root || !st.empty()) {\n            while (root) { st.push(root); root = root->left; }\n            root = st.top(); st.pop();\n            res.push_back(root->val);\n            root = root->right;\n        }\n        return res;\n    }\n};`,
      py: `class Solution:\n    def inorderTraversal(self, root: Optional[TreeNode]) -> List[int]:\n        res, st, cur = [], [], root\n        while cur or st:\n            while cur: st.append(cur); cur = cur.left\n            cur = st.pop(); res.append(cur.val); cur = cur.right\n        return res`,
    },
    judgeKind: 'binary-tree',
    judgeMeta: { treeArgIndices: [0], returnsTree: false },
    testCases: [
      { args: [[1, null, 2, 3]], expected: [1, 3, 2] },
      { args: [[]], expected: [] },
      { args: [[1, 2, 3, 4, 5]], expected: [4, 2, 5, 1, 3] },
    ],
  },
  {
    id: 104,
    slug: 'maximum-depth-of-binary-tree',
    title: '二叉树的最大深度',
    enTitle: 'Maximum Depth of Binary Tree',
    categoryId: 'binary-tree',
    categoryName: '二叉树',
    difficulty: 'easy',
    statement:
      '给定一个二叉树 root，返回其最大深度（从根节点到最远叶子节点的最长路径上的节点数）。\n约束：树中节点数在 [0, 10^4] 内。',
    examples: [
      { input: 'root = [3,9,20,null,null,15,7]', output: '3' },
      { input: 'root = [1,null,2]', output: '2' },
    ],
    funcName: 'maxDepth',
    starterCode: {
      js: `// TreeNode 已自动注入: { val, left, right }\nfunction maxDepth(root) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int maxDepth(TreeNode* root) {\n        \n    }\n};`,
      py: `class Solution:\n    def maxDepth(self, root: Optional[TreeNode]) -> int:\n        pass`,
    },
    hint: '递归分治：空树深度为 0，否则为 1 + max(maxDepth(left), maxDepth(right))。时间 O(n)。',
    solution: {
      approach: '二叉树的最大深度等于左右子树最大深度的较大值加 1，递归一行即可清晰表达。',
      complexity: '时间 O(n) · 空间 O(h)',
      js: `function maxDepth(root) {\n  if (!root) return 0;\n  return 1 + Math.max(maxDepth(root.left), maxDepth(root.right));\n}`,
      cpp: `class Solution {\npublic:\n    int maxDepth(TreeNode* root) {\n        return root ? 1 + max(maxDepth(root->left), maxDepth(root->right)) : 0;\n    }\n};`,
      py: `class Solution:\n    def maxDepth(self, root: Optional[TreeNode]) -> int:\n        return 0 if not root else 1 + max(self.maxDepth(root.left), self.maxDepth(root.right))`,
    },
    judgeKind: 'binary-tree',
    judgeMeta: { treeArgIndices: [0], returnsTree: false },
    testCases: [
      { args: [[3, 9, 20, null, null, 15, 7]], expected: 3 },
      { args: [[1, null, 2]], expected: 2 },
      { args: [[]], expected: 0 },
    ],
  },
  {
    id: 226,
    slug: 'invert-binary-tree',
    title: '翻转二叉树',
    enTitle: 'Invert Binary Tree',
    categoryId: 'binary-tree',
    categoryName: '二叉树',
    difficulty: 'easy',
    statement:
      '给你一棵二叉树的根节点 root，翻转这棵二叉树（左右镜像交换），并返回其根节点。\n约束：树中节点数在 [0, 100] 内。',
    examples: [
      { input: 'root = [4,2,7,1,3,6,9]', output: '[4,7,2,9,6,3,1]' },
      { input: 'root = [2,1,3]', output: '[2,3,1]' },
    ],
    funcName: 'invertTree',
    starterCode: {
      js: `// TreeNode 已自动注入: { val, left, right }\nfunction invertTree(root) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    TreeNode* invertTree(TreeNode* root) {\n        \n    }\n};`,
      py: `class Solution:\n    def invertTree(self, root: Optional[TreeNode]) -> Optional[TreeNode]:\n        pass`,
    },
    hint: '递归交换每个节点的左右子树指针。时间 O(n)，空间 O(h)。',
    solution: {
      approach: '若 root 为空返回 null；否则交换 root.left 与 root.right，并递归翻转左右子树。',
      complexity: '时间 O(n) · 空间 O(h)',
      js: `function invertTree(root) {\n  if (!root) return null;\n  const left = invertTree(root.left);\n  const right = invertTree(root.right);\n  root.left = right;\n  root.right = left;\n  return root;\n}`,
      cpp: `class Solution {\npublic:\n    TreeNode* invertTree(TreeNode* root) {\n        if (!root) return nullptr;\n        swap(root->left, root->right);\n        invertTree(root->left); invertTree(root->right);\n        return root;\n    }\n};`,
      py: `class Solution:\n    def invertTree(self, root: Optional[TreeNode]) -> Optional[TreeNode]:\n        if not root: return None\n        root.left, root.right = self.invertTree(root.right), self.invertTree(root.left)\n        return root`,
    },
    judgeKind: 'binary-tree',
    judgeMeta: { treeArgIndices: [0], returnsTree: true },
    testCases: [
      { args: [[4, 2, 7, 1, 3, 6, 9]], expected: [4, 7, 2, 9, 6, 3, 1] },
      { args: [[2, 1, 3]], expected: [2, 3, 1] },
      { args: [[]], expected: [] },
    ],
  },
  {
    id: 101,
    slug: 'symmetric-tree',
    title: '对称二叉树',
    enTitle: 'Symmetric Tree',
    categoryId: 'binary-tree',
    categoryName: '二叉树',
    difficulty: 'easy',
    statement:
      '给你一个二叉树的根节点 root，检查它是否轴对称。\n约束：树中节点数在 [1, 1000] 内。',
    examples: [
      { input: 'root = [1,2,2,3,4,4,3]', output: 'true' },
      { input: 'root = [1,2,2,null,3,null,3]', output: 'false' },
    ],
    funcName: 'isSymmetric',
    starterCode: {
      js: `// TreeNode 已自动注入: { val, left, right }\nfunction isSymmetric(root) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    bool isSymmetric(TreeNode* root) {\n        \n    }\n};`,
      py: `class Solution:\n    def isSymmetric(self, root: Optional[TreeNode]) -> bool:\n        pass`,
    },
    hint: '递归镜像比对两棵子树 (p, q)：值相等且 mirror(p.left, q.right) && mirror(p.right, q.left)。时间 O(n)。',
    solution: {
      approach: '定义辅助函数 check(a, b) 判断两棵子树是否互为镜像：全空为真，单空或值不等为假，否则交叉比对内外两对子树。',
      complexity: '时间 O(n) · 空间 O(h)',
      js: `function isSymmetric(root) {\n  const check = (a, b) => {\n    if (!a && !b) return true;\n    if (!a || !b || a.val !== b.val) return false;\n    return check(a.left, b.right) && check(a.right, b.left);\n  };\n  return !root || check(root.left, root.right);\n}`,
      cpp: `class Solution {\npublic:\n    bool check(TreeNode* a, TreeNode* b) {\n        if (!a && !b) return true;\n        if (!a || !b || a->val != b->val) return false;\n        return check(a->left, b->right) && check(a->right, b->left);\n    }\n    bool isSymmetric(TreeNode* root) { return !root || check(root->left, root->right); }\n};`,
      py: `class Solution:\n    def isSymmetric(self, root: Optional[TreeNode]) -> bool:\n        def check(a, b):\n            if not a and not b: return True\n            if not a or not b or a.val != b.val: return False\n            return check(a.left, b.right) and check(a.right, b.left)\n        return not root or check(root.left, root.right)`,
    },
    judgeKind: 'binary-tree',
    judgeMeta: { treeArgIndices: [0], returnsTree: false },
    testCases: [
      { args: [[1, 2, 2, 3, 4, 4, 3]], expected: true },
      { args: [[1, 2, 2, null, 3, null, 3]], expected: false },
      { args: [[1]], expected: true },
    ],
  },
  {
    id: 543,
    slug: 'diameter-of-binary-tree',
    title: '二叉树的直径',
    enTitle: 'Diameter of Binary Tree',
    categoryId: 'binary-tree',
    categoryName: '二叉树',
    difficulty: 'easy',
    statement:
      '给你一棵二叉树的根节点，返回该树的直径。二叉树的直径是指树中任意两个节点之间最长路径的长度（边数），这条路径可能经过也可能不经过根节点。\n约束：树中节点数在 [1, 10^4] 内。',
    examples: [
      { input: 'root = [1,2,3,4,5]', output: '3', explanation: '路径 [4,2,1,3] 或 [5,2,1,3] 长度为 3。' },
      { input: 'root = [1,2]', output: '1' },
    ],
    funcName: 'diameterOfBinaryTree',
    starterCode: {
      js: `// TreeNode 已自动注入: { val, left, right }\nfunction diameterOfBinaryTree(root) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int diameterOfBinaryTree(TreeNode* root) {\n        \n    }\n};`,
      py: `class Solution:\n    def diameterOfBinaryTree(self, root: Optional[TreeNode]) -> int:\n        pass`,
    },
    hint: '后序 DFS 求子树深度时，顺便用 leftDepth + rightDepth 更新全局最大直径。时间 O(n)。',
    solution: {
      approach: '经过节点 u 的最长路径边数等于左子树深度 + 右子树深度。在计算每个节点深度的递归中同步更新全局最大直径。',
      complexity: '时间 O(n) · 空间 O(h)',
      js: `function diameterOfBinaryTree(root) {\n  let ans = 0;\n  const depth = (node) => {\n    if (!node) return 0;\n    const l = depth(node.left), r = depth(node.right);\n    ans = Math.max(ans, l + r);\n    return 1 + Math.max(l, r);\n  };\n  depth(root);\n  return ans;\n}`,
      cpp: `class Solution {\n    int ans = 0;\n    int depth(TreeNode* u) {\n        if (!u) return 0;\n        int l = depth(u->left), r = depth(u->right);\n        ans = max(ans, l + r);\n        return 1 + max(l, r);\n    }\npublic:\n    int diameterOfBinaryTree(TreeNode* root) { depth(root); return ans; }\n};`,
      py: `class Solution:\n    def diameterOfBinaryTree(self, root: Optional[TreeNode]) -> int:\n        ans = 0\n        def depth(u):\n            nonlocal ans\n            if not u: return 0\n            l, r = depth(u.left), depth(u.right)\n            ans = max(ans, l + r)\n            return 1 + max(l, r)\n        depth(root)\n        return ans`,
    },
    judgeKind: 'binary-tree',
    judgeMeta: { treeArgIndices: [0], returnsTree: false },
    testCases: [
      { args: [[1, 2, 3, 4, 5]], expected: 3 },
      { args: [[1, 2]], expected: 1 },
      { args: [[1]], expected: 0 },
    ],
  },
  {
    id: 102,
    slug: 'binary-tree-level-order-traversal',
    title: '二叉树的层序遍历',
    enTitle: 'Binary Tree Level Order Traversal',
    categoryId: 'binary-tree',
    categoryName: '二叉树',
    difficulty: 'medium',
    statement:
      '给你二叉树的根节点 root，返回其节点值的层序遍历（即逐层地，从左到右访问所有节点）。\n约束：树中节点数在 [0, 2000] 内。',
    examples: [
      { input: 'root = [3,9,20,null,null,15,7]', output: '[[3],[9,20],[15,7]]' },
      { input: 'root = []', output: '[]' },
    ],
    funcName: 'levelOrder',
    starterCode: {
      js: `// TreeNode 已自动注入: { val, left, right }\nfunction levelOrder(root) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    vector<vector<int>> levelOrder(TreeNode* root) {\n        \n    }\n};`,
      py: `class Solution:\n    def levelOrder(self, root: Optional[TreeNode]) -> List[List[int]]:\n        pass`,
    },
    hint: 'BFS 队列按层遍历：每轮记录当前队列长度 size，恰好弹出本层全部节点并将下一层入队。时间 O(n)。',
    solution: {
      approach: '使用队列存储待访问节点。每轮循环开始前锁定本层节点数 size，依次收集其值并把左右孩子加入下一层。',
      complexity: '时间 O(n) · 空间 O(n)',
      js: `function levelOrder(root) {\n  if (!root) return [];\n  const res = [];\n  let q = [root];\n  while (q.length) {\n    const level = [], next = [];\n    for (const node of q) {\n      level.push(node.val);\n      if (node.left) next.push(node.left);\n      if (node.right) next.push(node.right);\n    }\n    res.push(level);\n    q = next;\n  }\n  return res;\n}`,
      cpp: `class Solution {\npublic:\n    vector<vector<int>> levelOrder(TreeNode* root) {\n        if (!root) return {};\n        vector<vector<int>> res;\n        queue<TreeNode*> q; q.push(root);\n        while (!q.empty()) {\n            int sz = q.size(); vector<int> lv;\n            while (sz--) {\n                auto u = q.front(); q.pop(); lv.push_back(u->val);\n                if (u->left) q.push(u->left);\n                if (u->right) q.push(u->right);\n            }\n            res.push_back(std::move(lv));\n        }\n        return res;\n    }\n};`,
      py: `class Solution:\n    def levelOrder(self, root: Optional[TreeNode]) -> List[List[int]]:\n        if not root: return []\n        res, q = [], [root]\n        while q:\n            res.append([u.val for u in q])\n            q = [c for u in q for c in (u.left, u.right) if c]\n        return res`,
    },
    judgeKind: 'binary-tree',
    judgeMeta: { treeArgIndices: [0], returnsTree: false },
    testCases: [
      { args: [[3, 9, 20, null, null, 15, 7]], expected: [[3], [9, 20], [15, 7]] },
      { args: [[1]], expected: [[1]] },
      { args: [[]], expected: [] },
    ],
  },
  {
    id: 108,
    slug: 'convert-sorted-array-to-binary-search-tree',
    title: '将有序数组转换为二叉搜索树',
    enTitle: 'Convert Sorted Array to Binary Search Tree',
    categoryId: 'binary-tree',
    categoryName: '二叉树',
    difficulty: 'easy',
    statement:
      '给你一个整数数组 nums，其中元素已经按升序排列，请你将其转换为一棵高度平衡的二叉搜索树（BST）。\n约束：1 <= nums.length <= 10^4。',
    examples: [
      { input: 'nums = [-10,-3,0,5,9]', output: '[0,-3,9,-10,null,5]' },
      { input: 'nums = [1,3]', output: '[3,1] 或 [1,null,3]' },
    ],
    funcName: 'sortedArrayToBST',
    starterCode: {
      js: `// TreeNode 已自动注入: new TreeNode(val, left, right)\nfunction sortedArrayToBST(nums) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    TreeNode* sortedArrayToBST(vector<int>& nums) {\n        \n    }\n};`,
      py: `class Solution:\n    def sortedArrayToBST(self, nums: List[int]) -> Optional[TreeNode]:\n        pass`,
    },
    hint: '分治取区间中点作为根节点，左右半区间分别递归构建左右子树即可保证高度平衡。时间 O(n)。',
    solution: {
      approach: '有序数组本身就是 BST 的中序遍历。每次取 [l, r] 中点 mid 作为根，递归构建 [l, mid-1] 与 [mid+1, r] 即可同时满足 BST 与高度平衡。',
      complexity: '时间 O(n) · 空间 O(log n)',
      js: `function sortedArrayToBST(nums) {\n  const build = (l, r) => {\n    if (l > r) return null;\n    const mid = (l + r) >> 1;\n    return new TreeNode(nums[mid], build(l, mid - 1), build(mid + 1, r));\n  };\n  return build(0, nums.length - 1);\n}`,
      cpp: `class Solution {\n    TreeNode* build(vector<int>& a, int l, int r) {\n        if (l > r) return nullptr;\n        int m = l + (r - l) / 2;\n        return new TreeNode(a[m], build(a, l, m - 1), build(a, m + 1, r));\n    }\npublic:\n    TreeNode* sortedArrayToBST(vector<int>& nums) { return build(nums, 0, (int)nums.size() - 1); }\n};`,
      py: `class Solution:\n    def sortedArrayToBST(self, nums: List[int]) -> Optional[TreeNode]:\n        def build(l, r):\n            if l > r: return None\n            m = (l + r) // 2\n            return TreeNode(nums[m], build(l, m - 1), build(m + 1, r))\n        return build(0, len(nums) - 1)`,
    },
    judgeKind: 'custom',
    judgeMeta: { customMode: 'sorted-array-to-bst' },
    testCases: [
      { args: [[-10, -3, 0, 5, 9]], expected: '高度平衡BST(中序=[-10,-3,0,5,9])' },
      { args: [[1, 3]], expected: '高度平衡BST(中序=[1,3])' },
      { args: [[1, 2, 3, 4, 5, 6, 7]], expected: '高度平衡BST(中序=[1,2,3,4,5,6,7])' },
    ],
  },
  {
    id: 98,
    slug: 'validate-binary-search-tree',
    title: '验证二叉搜索树',
    enTitle: 'Validate Binary Search Tree',
    categoryId: 'binary-tree',
    categoryName: '二叉树',
    difficulty: 'medium',
    statement:
      '给你一个二叉树的根节点 root，判断其是否是一个有效的二叉搜索树（左子树所有节点严格小于根，右子树所有节点严格大于根，且左右子树也均为 BST）。\n约束：节点数 [1, 10^4]，-2^31 <= Node.val <= 2^31 - 1。',
    examples: [
      { input: 'root = [2,1,3]', output: 'true' },
      { input: 'root = [5,1,4,null,null,3,6]', output: 'false' },
    ],
    funcName: 'isValidBST',
    starterCode: {
      js: `// TreeNode 已自动注入: { val, left, right }\nfunction isValidBST(root) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    bool isValidBST(TreeNode* root) {\n        \n    }\n};`,
      py: `class Solution:\n    def isValidBST(self, root: Optional[TreeNode]) -> bool:\n        pass`,
    },
    hint: '递归携带上下界 (lo, hi) 校验，或中序遍历判断是否严格递增。注意节点值可能达 ±2^31。时间 O(n)。',
    solution: {
      approach: '每个子树节点值必须严格落在 (lo, hi) 开区间内：向左递归收紧上界为 node.val，向右递归收紧下界为 node.val。',
      complexity: '时间 O(n) · 空间 O(h)',
      js: `function isValidBST(root) {\n  const dfs = (node, lo, hi) => {\n    if (!node) return true;\n    if (node.val <= lo || node.val >= hi) return false;\n    return dfs(node.left, lo, node.val) && dfs(node.right, node.val, hi);\n  };\n  return dfs(root, -Infinity, Infinity);\n}`,
      cpp: `class Solution {\n    bool dfs(TreeNode* u, long long lo, long long hi) {\n        if (!u) return true;\n        if (u->val <= lo || u->val >= hi) return false;\n        return dfs(u->left, lo, u->val) && dfs(u->right, u->val, hi);\n    }\npublic:\n    bool isValidBST(TreeNode* root) { return dfs(root, LLONG_MIN, LLONG_MAX); }\n};`,
      py: `class Solution:\n    def isValidBST(self, root: Optional[TreeNode]) -> bool:\n        def dfs(u, lo, hi):\n            if not u: return True\n            if not (lo < u.val < hi): return False\n            return dfs(u.left, lo, u.val) and dfs(u.right, u.val, hi)\n        return dfs(root, float('-inf'), float('inf'))`,
    },
    judgeKind: 'binary-tree',
    judgeMeta: { treeArgIndices: [0], returnsTree: false },
    testCases: [
      { args: [[2, 1, 3]], expected: true },
      { args: [[5, 1, 4, null, null, 3, 6]], expected: false },
      { args: [[5, 4, 6, null, null, 3, 7]], expected: false },
    ],
  },
  {
    id: 230,
    slug: 'kth-smallest-element-in-a-bst',
    title: '二叉搜索树中第 K 小的元素',
    enTitle: 'Kth Smallest Element in a BST',
    categoryId: 'binary-tree',
    categoryName: '二叉树',
    difficulty: 'medium',
    statement:
      '给定一个二叉搜索树的根节点 root 和一个整数 k，请你设计一个算法查找其中第 k 小的元素（从 1 开始计数）。\n约束：1 <= k <= n <= 10^4。',
    examples: [
      { input: 'root = [3,1,4,null,2], k = 1', output: '1' },
      { input: 'root = [5,3,6,2,4,null,null,1], k = 3', output: '3' },
    ],
    funcName: 'kthSmallest',
    starterCode: {
      js: `// TreeNode 已自动注入: { val, left, right }\nfunction kthSmallest(root, k) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int kthSmallest(TreeNode* root, int k) {\n        \n    }\n};`,
      py: `class Solution:\n    def kthSmallest(self, root: Optional[TreeNode], k: int) -> int:\n        pass`,
    },
    hint: 'BST 的中序遍历即升序序列，用栈迭代中序遍历并在弹出第 k 个节点时提前返回。时间 O(h + k)。',
    solution: {
      approach: '采用迭代中序遍历，每弹栈访问一个节点令 k 减 1，当 k === 0 时立即返回当前节点值。',
      complexity: '时间 O(h + k) · 空间 O(h)',
      js: `function kthSmallest(root, k) {\n  const st = [];\n  let cur = root;\n  while (cur || st.length) {\n    while (cur) { st.push(cur); cur = cur.left; }\n    cur = st.pop();\n    if (--k === 0) return cur.val;\n    cur = cur.right;\n  }\n  return -1;\n}`,
      cpp: `class Solution {\npublic:\n    int kthSmallest(TreeNode* root, int k) {\n        stack<TreeNode*> st;\n        while (root || !st.empty()) {\n            while (root) { st.push(root); root = root->left; }\n            root = st.top(); st.pop();\n            if (--k == 0) return root->val;\n            root = root->right;\n        }\n        return -1;\n    }\n};`,
      py: `class Solution:\n    def kthSmallest(self, root: Optional[TreeNode], k: int) -> int:\n        st, cur = [], root\n        while cur or st:\n            while cur: st.append(cur); cur = cur.left\n            cur = st.pop(); k -= 1\n            if k == 0: return cur.val\n            cur = cur.right\n        return -1`,
    },
    judgeKind: 'binary-tree',
    judgeMeta: { treeArgIndices: [0], returnsTree: false },
    testCases: [
      { args: [[3, 1, 4, null, 2], 1], expected: 1 },
      { args: [[5, 3, 6, 2, 4, null, null, 1], 3], expected: 3 },
      { args: [[2, 1, 3], 3], expected: 3 },
    ],
  },
  {
    id: 199,
    slug: 'binary-tree-right-side-view',
    title: '二叉树的右视图',
    enTitle: 'Binary Tree Right Side View',
    categoryId: 'binary-tree',
    categoryName: '二叉树',
    difficulty: 'medium',
    statement:
      '给定一个二叉树的根节点 root，想象自己站在它的右侧，按照从顶部到底部的顺序，返回从右侧所能看到的节点值。\n约束：节点数 [0, 100]。',
    examples: [
      { input: 'root = [1,2,3,null,5,null,4]', output: '[1,3,4]' },
      { input: 'root = [1,null,3]', output: '[1,3]' },
    ],
    funcName: 'rightSideView',
    starterCode: {
      js: `// TreeNode 已自动注入: { val, left, right }\nfunction rightSideView(root) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    vector<int> rightSideView(TreeNode* root) {\n        \n    }\n};`,
      py: `class Solution:\n    def rightSideView(self, root: Optional[TreeNode]) -> List[int]:\n        pass`,
    },
    hint: 'BFS 层序遍历取每层最后一个节点，或「根→右→左」DFS 首次到达某深度时记录。时间 O(n)。',
    solution: {
      approach: '优先访问右子树的前序 DFS（根→右→左）：每当 depth === res.length 说明是该层看到的第一个（最右侧）节点，将其加入答案。',
      complexity: '时间 O(n) · 空间 O(h)',
      js: `function rightSideView(root) {\n  const res = [];\n  const dfs = (node, depth) => {\n    if (!node) return;\n    if (depth === res.length) res.push(node.val);\n    dfs(node.right, depth + 1);\n    dfs(node.left, depth + 1);\n  };\n  dfs(root, 0);\n  return res;\n}`,
      cpp: `class Solution {\n    void dfs(TreeNode* u, int d, vector<int>& res) {\n        if (!u) return;\n        if (d == (int)res.size()) res.push_back(u->val);\n        dfs(u->right, d + 1, res); dfs(u->left, d + 1, res);\n    }\npublic:\n    vector<int> rightSideView(TreeNode* root) { vector<int> r; dfs(root, 0, r); return r; }\n};`,
      py: `class Solution:\n    def rightSideView(self, root: Optional[TreeNode]) -> List[int]:\n        res = []\n        def dfs(u, d):\n            if not u: return\n            if d == len(res): res.append(u.val)\n            dfs(u.right, d + 1); dfs(u.left, d + 1)\n        dfs(root, 0)\n        return res`,
    },
    judgeKind: 'binary-tree',
    judgeMeta: { treeArgIndices: [0], returnsTree: false },
    testCases: [
      { args: [[1, 2, 3, null, 5, null, 4]], expected: [1, 3, 4] },
      { args: [[1, null, 3]], expected: [1, 3] },
      { args: [[]], expected: [] },
      { args: [[1, 2, 3, 4]], expected: [1, 3, 4] },
    ],
  },
  {
    id: 114,
    slug: 'flatten-binary-tree-to-linked-list',
    title: '二叉树展开为链表',
    enTitle: 'Flatten Binary Tree to Linked List',
    categoryId: 'binary-tree',
    categoryName: '二叉树',
    difficulty: 'medium',
    statement:
      '给你二叉树的根结点 root，请你将它原地展开为一个单链表：展开后的单链表使用 TreeNode，其中 right 子指针指向链表中下一个结点，而 left 子指针始终为 null；节点顺序与前序遍历相同。\n约束：节点数 [0, 2000]。',
    examples: [
      { input: 'root = [1,2,5,3,4,null,6]', output: '[1,null,2,null,3,null,4,null,5,null,6]' },
      { input: 'root = []', output: '[]' },
    ],
    funcName: 'flatten',
    starterCode: {
      js: `// TreeNode 已自动注入: { val, left, right }\nfunction flatten(root) {\n  // 请原地修改 root\n}`,
      cpp: `class Solution {\npublic:\n    void flatten(TreeNode* root) {\n        \n    }\n};`,
      py: `class Solution:\n    def flatten(self, root: Optional[TreeNode]) -> None:\n        pass`,
    },
    hint: 'Morris 寻找前驱思想：若 cur 有左子树，找到左子树最右节点挂接 cur.right，再把左子树整体移到 cur.right。空间 O(1)。',
    solution: {
      approach: '对于每个含左子树的节点 cur，其右子树在前序遍历中紧跟在左子树最右下节点之后。将 cur.right 接到该最右下节点，再把 cur.left 挪到 cur.right 并置空 left。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function flatten(root) {\n  let cur = root;\n  while (cur) {\n    if (cur.left) {\n      let pred = cur.left;\n      while (pred.right) pred = pred.right;\n      pred.right = cur.right;\n      cur.right = cur.left;\n      cur.left = null;\n    }\n    cur = cur.right;\n  }\n}`,
      cpp: `class Solution {\npublic:\n    void flatten(TreeNode* root) {\n        for (auto cur = root; cur; cur = cur->right) {\n            if (cur->left) {\n                auto pre = cur->left;\n                while (pre->right) pre = pre->right;\n                pre->right = cur->right; cur->right = cur->left; cur->left = nullptr;\n            }\n        }\n    }\n};`,
      py: `class Solution:\n    def flatten(self, root: Optional[TreeNode]) -> None:\n        cur = root\n        while cur:\n            if cur.left:\n                pre = cur.left\n                while pre.right: pre = pre.right\n                pre.right, cur.right, cur.left = cur.right, cur.left, None\n            cur = cur.right`,
    },
    judgeKind: 'custom',
    judgeMeta: { customMode: 'flatten-tree' },
    testCases: [
      { args: [[1, 2, 5, 3, 4, null, 6]], expected: [1, null, 2, null, 3, null, 4, null, 5, null, 6] },
      { args: [[]], expected: [] },
      { args: [[0]], expected: [0] },
    ],
  },
  {
    id: 105,
    slug: 'construct-binary-tree-from-preorder-and-inorder-traversal',
    title: '从前序与中序遍历序列构造二叉树',
    enTitle: 'Construct Binary Tree from Preorder and Inorder Traversal',
    categoryId: 'binary-tree',
    categoryName: '二叉树',
    difficulty: 'medium',
    statement:
      '给定两个整数数组 preorder 和 inorder，其中 preorder 是二叉树的前序遍历，inorder 是同一棵树的中序遍历，请构造二叉树并返回其根节点（节点值互不相同）。\n约束：1 <= preorder.length <= 3000。',
    examples: [
      { input: 'preorder = [3,9,20,15,7], inorder = [9,3,15,20,7]', output: '[3,9,20,null,null,15,7]' },
      { input: 'preorder = [-1], inorder = [-1]', output: '[-1]' },
    ],
    funcName: 'buildTree',
    starterCode: {
      js: `// TreeNode 已自动注入: new TreeNode(val, left, right)\nfunction buildTree(preorder, inorder) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    TreeNode* buildTree(vector<int>& preorder, vector<int>& inorder) {\n        \n    }\n};`,
      py: `class Solution:\n    def buildTree(self, preorder: List[int], inorder: List[int]) -> Optional[TreeNode]:\n        pass`,
    },
    hint: '哈希表预存 inorder 值→下标；前序首元素即根，在中序中切分出左子树大小并递归构造。时间 O(n)。',
    solution: {
      approach: '用哈希表记录中序每个值的索引。递归维护前序区间 [pl, pr] 和中序区间 [il, ir]，由根节点在中序的位置确定左子树节点数，O(1) 切分递归。',
      complexity: '时间 O(n) · 空间 O(n)',
      js: `function buildTree(preorder, inorder) {\n  const idx = new Map();\n  inorder.forEach((v, i) => idx.set(v, i));\n  const build = (pl, pr, il, ir) => {\n    if (pl > pr) return null;\n    const rootVal = preorder[pl];\n    const mid = idx.get(rootVal);\n    const leftLen = mid - il;\n    return new TreeNode(\n      rootVal,\n      build(pl + 1, pl + leftLen, il, mid - 1),\n      build(pl + leftLen + 1, pr, mid + 1, ir)\n    );\n  };\n  return build(0, preorder.length - 1, 0, inorder.length - 1);\n}`,
      cpp: `class Solution {\n    unordered_map<int,int> pos;\n    TreeNode* dfs(vector<int>& pre, int pl, int pr, int il) {\n        if (pl > pr) return nullptr;\n        int rv = pre[pl], mid = pos[rv], ls = mid - il;\n        return new TreeNode(rv, dfs(pre, pl+1, pl+ls, il), dfs(pre, pl+ls+1, pr, mid+1));\n    }\npublic:\n    TreeNode* buildTree(vector<int>& pre, vector<int>& in) {\n        for (int i = 0; i < (int)in.size(); ++i) pos[in[i]] = i;\n        return dfs(pre, 0, (int)pre.size() - 1, 0);\n    }\n};`,
      py: `class Solution:\n    def buildTree(self, preorder: List[int], inorder: List[int]) -> Optional[TreeNode]:\n        pos = {v: i for i, v in enumerate(inorder)}\n        def dfs(pl, pr, il):\n            if pl > pr: return None\n            rv = preorder[pl]; mid = pos[rv]; ls = mid - il\n            return TreeNode(rv, dfs(pl + 1, pl + ls, il), dfs(pl + ls + 1, pr, mid + 1))\n        return dfs(0, len(preorder) - 1, 0)`,
    },
    judgeKind: 'binary-tree',
    judgeMeta: { treeArgIndices: [], returnsTree: true },
    testCases: [
      { args: [[3, 9, 20, 15, 7], [9, 3, 15, 20, 7]], expected: [3, 9, 20, null, null, 15, 7] },
      { args: [[-1], [-1]], expected: [-1] },
      { args: [[1, 2, 3], [2, 1, 3]], expected: [1, 2, 3] },
    ],
  },
  {
    id: 437,
    slug: 'path-sum-iii',
    title: '路径总和 III',
    enTitle: 'Path Sum III',
    categoryId: 'binary-tree',
    categoryName: '二叉树',
    difficulty: 'medium',
    statement:
      '给定一个二叉树的根节点 root 和一个整数 targetSum，求该二叉树里节点值之和等于 targetSum 的路径的数目。路径不需要从根节点开始，也不需要在叶子节点结束，但方向必须向下。\n约束：节点数 [0, 1000]。',
    examples: [
      { input: 'root = [10,5,-3,3,2,null,11,3,-2,null,1], targetSum = 8', output: '3' },
      { input: 'root = [5,4,8,11,null,13,4,7,2,null,null,5,1], targetSum = 22', output: '3' },
    ],
    funcName: 'pathSum',
    starterCode: {
      js: `// TreeNode 已自动注入: { val, left, right }\nfunction pathSum(root, targetSum) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int pathSum(TreeNode* root, int targetSum) {\n        \n    }\n};`,
      py: `class Solution:\n    def pathSum(self, root: Optional[TreeNode], targetSum: int) -> int:\n        pass`,
    },
    hint: '树上前缀和 + 回溯哈希表：DFS 过程中统计 preSum - targetSum 在当前根到节点路径上的出现次数，回溯时撤销计数。时间 O(n)。',
    solution: {
      approach: '类似「和为 K 的子数组」，在 DFS 沿着根向下走时维护前缀和频次表，累加 map.get(curSum - targetSum)，离开当前子树前将当前前缀和频次减 1 回溯。',
      complexity: '时间 O(n) · 空间 O(n)',
      js: `function pathSum(root, targetSum) {\n  const cnt = new Map([[0, 1]]);\n  const dfs = (node, pre) => {\n    if (!node) return 0;\n    const cur = pre + node.val;\n    let ans = cnt.get(cur - targetSum) || 0;\n    cnt.set(cur, (cnt.get(cur) || 0) + 1);\n    ans += dfs(node.left, cur) + dfs(node.right, cur);\n    cnt.set(cur, cnt.get(cur) - 1);\n    return ans;\n  };\n  return dfs(root, 0);\n}`,
      cpp: `class Solution {\n    unordered_map<long long, int> cnt{{0, 1}};\n    int dfs(TreeNode* u, long long pre, int target) {\n        if (!u) return 0;\n        long long cur = pre + u->val;\n        int ans = cnt.count(cur - target) ? cnt[cur - target] : 0;\n        ++cnt[cur];\n        ans += dfs(u->left, cur, target) + dfs(u->right, cur, target);\n        --cnt[cur];\n        return ans;\n    }\npublic:\n    int pathSum(TreeNode* root, int targetSum) { return dfs(root, 0, targetSum); }\n};`,
      py: `class Solution:\n    def pathSum(self, root: Optional[TreeNode], targetSum: int) -> int:\n        cnt = defaultdict(int, {0: 1})\n        def dfs(u, pre):\n            if not u: return 0\n            cur = pre + u.val\n            ans = cnt[cur - targetSum]\n            cnt[cur] += 1\n            ans += dfs(u.left, cur) + dfs(u.right, cur)\n            cnt[cur] -= 1\n            return ans\n        return dfs(root, 0)`,
    },
    judgeKind: 'binary-tree',
    judgeMeta: { treeArgIndices: [0], returnsTree: false },
    testCases: [
      { args: [[10, 5, -3, 3, 2, null, 11, 3, -2, null, 1], 8], expected: 3 },
      { args: [[5, 4, 8, 11, null, 13, 4, 7, 2, null, null, 5, 1], 22], expected: 3 },
      { args: [[], 0], expected: 0 },
    ],
  },
  {
    id: 236,
    slug: 'lowest-common-ancestor-of-a-binary-tree',
    title: '二叉树的最近公共祖先',
    enTitle: 'Lowest Common Ancestor of a Binary Tree',
    categoryId: 'binary-tree',
    categoryName: '二叉树',
    difficulty: 'medium',
    statement:
      '给定一个二叉树，找到该树中两个指定节点 p 和 q 的最近公共祖先（一个节点也可以是它自己的祖先）。树中所有节点值互不相同。\n约束：节点数 [2, 10^5]。',
    examples: [
      { input: 'root = [3,5,1,6,2,0,8,null,null,7,4], p = 5, q = 1', output: '3' },
      { input: 'root = [3,5,1,6,2,0,8,null,null,7,4], p = 5, q = 4', output: '5' },
    ],
    funcName: 'lowestCommonAncestor',
    starterCode: {
      js: `// TreeNode 已自动注入: { val, left, right }\nfunction lowestCommonAncestor(root, p, q) {\n  // 返回最近公共祖先节点\n}`,
      cpp: `class Solution {\npublic:\n    TreeNode* lowestCommonAncestor(TreeNode* root, TreeNode* p, TreeNode* q) {\n        \n    }\n};`,
      py: `class Solution:\n    def lowestCommonAncestor(self, root: 'TreeNode', p: 'TreeNode', q: 'TreeNode') -> 'TreeNode':\n        pass`,
    },
    hint: '后序递归：若当前节点为空或等于 p/q 则直接返回；若左右子树分别找到非空结果则当前节点即 LCA。时间 O(n)。',
    solution: {
      approach: '在左右子树分别查找 p 和 q。若左右均返回非空，说明 p、q 分布在当前节点两侧，当前节点即最近公共祖先；否则返回非空的那一侧。',
      complexity: '时间 O(n) · 空间 O(h)',
      js: `function lowestCommonAncestor(root, p, q) {\n  if (!root || root === p || root === q) return root;\n  const left = lowestCommonAncestor(root.left, p, q);\n  const right = lowestCommonAncestor(root.right, p, q);\n  if (left && right) return root;\n  return left || right;\n}`,
      cpp: `class Solution {\npublic:\n    TreeNode* lowestCommonAncestor(TreeNode* root, TreeNode* p, TreeNode* q) {\n        if (!root || root == p || root == q) return root;\n        auto l = lowestCommonAncestor(root->left, p, q);\n        auto r = lowestCommonAncestor(root->right, p, q);\n        return (l && r) ? root : (l ? l : r);\n    }\n};`,
      py: `class Solution:\n    def lowestCommonAncestor(self, root: 'TreeNode', p: 'TreeNode', q: 'TreeNode') -> 'TreeNode':\n        if not root or root is p or root is q: return root\n        l = self.lowestCommonAncestor(root.left, p, q)\n        r = self.lowestCommonAncestor(root.right, p, q)\n        return root if (l and r) else (l or r)`,
    },
    judgeKind: 'custom',
    judgeMeta: { customMode: 'lca-tree' },
    testCases: [
      { args: [[3, 5, 1, 6, 2, 0, 8, null, null, 7, 4], 5, 1], expected: 3 },
      { args: [[3, 5, 1, 6, 2, 0, 8, null, null, 7, 4], 5, 4], expected: 5 },
      { args: [[1, 2], 1, 2], expected: 1 },
    ],
  },
  {
    id: 124,
    slug: 'binary-tree-maximum-path-sum',
    title: '二叉树中的最大路径和',
    enTitle: 'Binary Tree Maximum Path Sum',
    categoryId: 'binary-tree',
    categoryName: '二叉树',
    difficulty: 'hard',
    statement:
      '二叉树中的路径被定义为一条节点序列，序列中每对相邻节点之间都存在一条边，同一个节点在一条路径序列中至多出现一次。路径至少包含一个节点，且不一定经过根节点。返回最大路径和。\n约束：节点数 [1, 3 * 10^4]，-1000 <= Node.val <= 1000。',
    examples: [
      { input: 'root = [1,2,3]', output: '6' },
      { input: 'root = [-10,9,20,null,null,15,7]', output: '42', explanation: '最优路径是 15 -> 20 -> 7，和为 42。' },
    ],
    funcName: 'maxPathSum',
    starterCode: {
      js: `// TreeNode 已自动注入: { val, left, right }\nfunction maxPathSum(root) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int maxPathSum(TreeNode* root) {\n        \n    }\n};`,
      py: `class Solution:\n    def maxPathSum(self, root: Optional[TreeNode]) -> int:\n        pass`,
    },
    hint: '树形 DP：每个节点向上贡献 max(0, max(l, r)) + val，同时用 l + r + val 尝试更新全局最大路径和。时间 O(n)。',
    solution: {
      approach: '后序遍历计算每个节点向下单链最大增益（负贡献截断为 0）。以当前节点作为路径最高点时的最大和为 val + leftGain + rightGain，用来更新全局答案。',
      complexity: '时间 O(n) · 空间 O(h)',
      js: `function maxPathSum(root) {\n  let ans = -Infinity;\n  const gain = (node) => {\n    if (!node) return 0;\n    const l = Math.max(0, gain(node.left));\n    const r = Math.max(0, gain(node.right));\n    ans = Math.max(ans, node.val + l + r);\n    return node.val + Math.max(l, r);\n  };\n  gain(root);\n  return ans;\n}`,
      cpp: `class Solution {\n    int ans = INT_MIN;\n    int gain(TreeNode* u) {\n        if (!u) return 0;\n        int l = max(0, gain(u->left)), r = max(0, gain(u->right));\n        ans = max(ans, u->val + l + r);\n        return u->val + max(l, r);\n    }\npublic:\n    int maxPathSum(TreeNode* root) { gain(root); return ans; }\n};`,
      py: `class Solution:\n    def maxPathSum(self, root: Optional[TreeNode]) -> int:\n        ans = float('-inf')\n        def gain(u):\n            nonlocal ans\n            if not u: return 0\n            l, r = max(0, gain(u.left)), max(0, gain(u.right))\n            ans = max(ans, u.val + l + r)\n            return u.val + max(l, r)\n        gain(root)\n        return ans`,
    },
    judgeKind: 'binary-tree',
    judgeMeta: { treeArgIndices: [0], returnsTree: false },
    testCases: [
      { args: [[1, 2, 3]], expected: 6 },
      { args: [[-10, 9, 20, null, null, 15, 7]], expected: 42 },
      { args: [[-3]], expected: -3 },
    ],
  },

  // ======================== 9. 图论 (4 题) ========================
  {
    id: 200,
    slug: 'number-of-islands',
    title: '岛屿数量',
    enTitle: 'Number of Islands',
    categoryId: 'graph',
    categoryName: '图论',
    difficulty: 'medium',
    statement:
      '给你一个由 \'1\'（陆地）和 \'0\'（水）组成的二维网格，请你计算网格中岛屿的数量。岛屿总是被水包围，并且每座岛屿只能由水平方向和/或竖直方向上相邻的陆地连接形成。\n约束：1 <= m, n <= 300。',
    examples: [
      { input: 'grid = [["1","1","1","1","0"],["1","1","0","1","0"],["1","1","0","0","0"],["0","0","0","0","0"]]', output: '1' },
      { input: 'grid = [["1","1","0","0","0"],["1","1","0","0","0"],["0","0","1","0","0"],["0","0","0","1","1"]]', output: '3' },
    ],
    funcName: 'numIslands',
    starterCode: {
      js: `function numIslands(grid) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int numIslands(vector<vector<char>>& grid) {\n        \n    }\n};`,
      py: `class Solution:\n    def numIslands(self, grid: List[List[str]]) -> int:\n        pass`,
    },
    hint: '遍历网格，每遇到 \'1\' 计数加 1，并用 DFS/BFS 将整块连通陆地淹没为 \'0\'。时间 O(mn)。',
    solution: {
      approach: '双重循环扫描网格，遇到未访问陆地 \'1\' 时将岛屿数加一，立即发起四方向 DFS 把该岛屿所有相连 \'1\' 标记为 \'0\'。',
      complexity: '时间 O(mn) · 空间 O(mn)',
      js: `function numIslands(grid) {\n  const m = grid.length, n = grid[0].length;\n  let ans = 0;\n  const dfs = (i, j) => {\n    if (i < 0 || i >= m || j < 0 || j >= n || grid[i][j] !== '1') return;\n    grid[i][j] = '0';\n    dfs(i + 1, j); dfs(i - 1, j); dfs(i, j + 1); dfs(i, j - 1);\n  };\n  for (let i = 0; i < m; i++) {\n    for (let j = 0; j < n; j++) {\n      if (grid[i][j] === '1') { ans++; dfs(i, j); }\n    }\n  }\n  return ans;\n}`,
      cpp: `class Solution {\n    void dfs(vector<vector<char>>& g, int i, int j) {\n        if (i < 0 || j < 0 || i >= (int)g.size() || j >= (int)g[0].size() || g[i][j] != '1') return;\n        g[i][j] = '0';\n        dfs(g, i+1, j); dfs(g, i-1, j); dfs(g, i, j+1); dfs(g, i, j-1);\n    }\npublic:\n    int numIslands(vector<vector<char>>& g) {\n        int ans = 0;\n        for (int i = 0; i < (int)g.size(); ++i)\n            for (int j = 0; j < (int)g[0].size(); ++j)\n                if (g[i][j] == '1') { ++ans; dfs(g, i, j); }\n        return ans;\n    }\n};`,
      py: `class Solution:\n    def numIslands(self, grid: List[List[str]]) -> int:\n        m, n, ans = len(grid), len(grid[0]), 0\n        def dfs(i, j):\n            if not (0 <= i < m and 0 <= j < n) or grid[i][j] != '1': return\n            grid[i][j] = '0'\n            for di, dj in ((1,0),(-1,0),(0,1),(0,-1)): dfs(i+di, j+dj)\n        for i in range(m):\n            for j in range(n):\n                if grid[i][j] == '1': ans += 1; dfs(i, j)\n        return ans`,
    },
    judgeKind: 'standard',
    testCases: [
      {
        args: [[['1', '1', '1', '1', '0'], ['1', '1', '0', '1', '0'], ['1', '1', '0', '0', '0'], ['0', '0', '0', '0', '0']]],
        expected: 1,
      },
      {
        args: [[['1', '1', '0', '0', '0'], ['1', '1', '0', '0', '0'], ['0', '0', '1', '0', '0'], ['0', '0', '0', '1', '1']]],
        expected: 3,
      },
      { args: [[['0', '0'], ['0', '0']]], expected: 0 },
    ],
  },
  {
    id: 994,
    slug: 'rotting-oranges',
    title: '腐烂的橘子',
    enTitle: 'Rotting Oranges',
    categoryId: 'graph',
    categoryName: '图论',
    difficulty: 'medium',
    statement:
      '在给定的 m x n 网格中，0 代表空单元格，1 代表新鲜橘子，2 代表腐烂的橘子。每分钟，腐烂的橘子周围 4 个方向上相邻的新鲜橘子都会腐烂。返回直到单元格中没有新鲜橘子为止所必须经过的最小分钟数；若不可能，返回 -1。\n约束：1 <= m, n <= 10。',
    examples: [
      { input: 'grid = [[2,1,1],[1,1,0],[0,1,1]]', output: '4' },
      { input: 'grid = [[2,1,1],[0,1,1],[1,0,1]]', output: '-1' },
    ],
    funcName: 'orangesRotting',
    starterCode: {
      js: `function orangesRotting(grid) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int orangesRotting(vector<vector<int>>& grid) {\n        \n    }\n};`,
      py: `class Solution:\n    def orangesRotting(self, grid: List[List[int]]) -> int:\n        pass`,
    },
    hint: '多源 BFS：把所有初始腐烂橘子同时入队，按层扩散并递减新鲜橘子数，最后检查剩余新鲜橘子是否为 0。时间 O(mn)。',
    solution: {
      approach: '统计新鲜橘子总数 fresh，并将全部值为 2 的坐标加入队列。每一轮 BFS 向四周扩散一分钟，直至队列为空或 fresh 归零。',
      complexity: '时间 O(mn) · 空间 O(mn)',
      js: `function orangesRotting(grid) {\n  const m = grid.length, n = grid[0].length;\n  let q = [], fresh = 0, mins = 0;\n  for (let i = 0; i < m; i++) {\n    for (let j = 0; j < n; j++) {\n      if (grid[i][j] === 2) q.push([i, j]);\n      else if (grid[i][j] === 1) fresh++;\n    }\n  }\n  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];\n  while (q.length && fresh > 0) {\n    const next = [];\n    for (const [r, c] of q) {\n      for (const [dr, dc] of dirs) {\n        const nr = r + dr, nc = c + dc;\n        if (nr >= 0 && nr < m && nc >= 0 && nc < n && grid[nr][nc] === 1) {\n          grid[nr][nc] = 2;\n          fresh--;\n          next.push([nr, nc]);\n        }\n      }\n    }\n    q = next;\n    mins++;\n  }\n  return fresh === 0 ? mins : -1;\n}`,
      cpp: `class Solution {\npublic:\n    int orangesRotting(vector<vector<int>>& g) {\n        int m = g.size(), n = g[0].size(), fresh = 0, mins = 0;\n        queue<pair<int,int>> q;\n        for (int i = 0; i < m; ++i) for (int j = 0; j < n; ++j) {\n            if (g[i][j] == 2) q.push({i, j});\n            else if (g[i][j] == 1) ++fresh;\n        }\n        int d[5] = {1, 0, -1, 0, 1};\n        while (!q.empty() && fresh > 0) {\n            int sz = q.size(); ++mins;\n            while (sz--) {\n                auto [r, c] = q.front(); q.pop();\n                for (int k = 0; k < 4; ++k) {\n                    int nr = r + d[k], nc = c + d[k+1];\n                    if (nr >= 0 && nr < m && nc >= 0 && nc < n && g[nr][nc] == 1) {\n                        g[nr][nc] = 2; --fresh; q.push({nr, nc});\n                    }\n                }\n            }\n        }\n        return fresh == 0 ? mins : -1;\n    }\n};`,
      py: `class Solution:\n    def orangesRotting(self, grid: List[List[int]]) -> int:\n        m, n = len(grid), len(grid[0])\n        q = [(i, j) for i in range(m) for j in range(n) if grid[i][j] == 2]\n        fresh = sum(cell == 1 for row in grid for cell in row)\n        mins = 0\n        while q and fresh:\n            nxt = []\n            for r, c in q:\n                for dr, dc in ((1,0),(-1,0),(0,1),(0,-1)):\n                    nr, nc = r + dr, c + dc\n                    if 0 <= nr < m and 0 <= nc < n and grid[nr][nc] == 1:\n                        grid[nr][nc] = 2; fresh -= 1; nxt.append((nr, nc))\n            q = nxt; mins += 1\n        return mins if fresh == 0 else -1`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[[2, 1, 1], [1, 1, 0], [0, 1, 1]]], expected: 4 },
      { args: [[[2, 1, 1], [0, 1, 1], [1, 0, 1]]], expected: -1 },
      { args: [[[0, 2]]], expected: 0 },
    ],
  },
  {
    id: 207,
    slug: 'course-schedule',
    title: '课程表',
    enTitle: 'Course Schedule',
    categoryId: 'graph',
    categoryName: '图论',
    difficulty: 'medium',
    statement:
      '你这个学期必须选修 numCourses 门课程，记为 0 到 numCourses - 1。先修课程数组 prerequisites 中 [ai, bi] 表示学习 ai 之前必须先学 bi。请你判断是否可能完成所有课程的学习。\n约束：1 <= numCourses <= 2000。',
    examples: [
      { input: 'numCourses = 2, prerequisites = [[1,0]]', output: 'true' },
      { input: 'numCourses = 2, prerequisites = [[1,0],[0,1]]', output: 'false' },
    ],
    funcName: 'canFinish',
    starterCode: {
      js: `function canFinish(numCourses, prerequisites) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    bool canFinish(int numCourses, vector<vector<int>>& prerequisites) {\n        \n    }\n};`,
      py: `class Solution:\n    def canFinish(self, numCourses: int, prerequisites: List[List[int]]) -> bool:\n        pass`,
    },
    hint: 'Kahn 拓扑排序（BFS）：建邻接表与入度数组，不断剥离入度为 0 的节点，最终修完数等于 numCourses 即无环。时间 O(V+E)。',
    solution: {
      approach: '将依赖关系建为有向边 b -> a 并统计每门课入度。入度为 0 的课程入队出队并减少后继课程入度，若出队总数等于 numCourses 说明有向图无环。',
      complexity: '时间 O(V + E) · 空间 O(V + E)',
      js: `function canFinish(numCourses, prerequisites) {\n  const adj = Array.from({ length: numCourses }, () => []);\n  const indeg = new Int32Array(numCourses);\n  for (const [a, b] of prerequisites) { adj[b].push(a); indeg[a]++; }\n  const q = [];\n  for (let i = 0; i < numCourses; i++) if (indeg[i] === 0) q.push(i);\n  let visited = 0, head = 0;\n  while (head < q.length) {\n    const u = q[head++];\n    visited++;\n    for (const v of adj[u]) {\n      if (--indeg[v] === 0) q.push(v);\n    }\n  }\n  return visited === numCourses;\n}`,
      cpp: `class Solution {\npublic:\n    bool canFinish(int n, vector<vector<int>>& pre) {\n        vector<vector<int>> adj(n); vector<int> ind(n, 0);\n        for (auto& e : pre) { adj[e[1]].push_back(e[0]); ++ind[e[0]]; }\n        queue<int> q;\n        for (int i = 0; i < n; ++i) if (!ind[i]) q.push(i);\n        int cnt = 0;\n        while (!q.empty()) {\n            int u = q.front(); q.pop(); ++cnt;\n            for (int v : adj[u]) if (--ind[v] == 0) q.push(v);\n        }\n        return cnt == n;\n    }\n};`,
      py: `class Solution:\n    def canFinish(self, numCourses: int, prerequisites: List[List[int]]) -> bool:\n        adj = [[] for _ in range(numCourses)]\n        ind = [0] * numCourses\n        for a, b in prerequisites: adj[b].append(a); ind[a] += 1\n        q = deque(i for i in range(numCourses) if ind[i] == 0)\n        cnt = 0\n        while q:\n            u = q.popleft(); cnt += 1\n            for v in adj[u]:\n                ind[v] -= 1\n                if ind[v] == 0: q.append(v)\n        return cnt == numCourses`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [2, [[1, 0]]], expected: true },
      { args: [2, [[1, 0], [0, 1]]], expected: false },
      { args: [4, [[1, 0], [2, 1], [3, 2]]], expected: true },
    ],
  },
  {
    id: 208,
    slug: 'implement-trie-prefix-tree',
    title: '实现 Trie (前缀树)',
    enTitle: 'Implement Trie (Prefix Tree)',
    categoryId: 'graph',
    categoryName: '图论',
    difficulty: 'medium',
    statement:
      '实现前缀树 Trie 类：\n- Trie() 初始化前缀树对象；\n- insert(word) 插入字符串；\n- search(word) 若完整字符串在树中返回 true，否则 false；\n- startsWith(prefix) 若存在以 prefix 为前缀的字符串返回 true，否则 false。',
    examples: [
      {
        input: '["Trie","insert","search","search","startsWith","insert","search"], [[],["apple"],["apple"],["app"],["app"],["app"],["app"]]',
        output: '[null,null,true,false,true,null,true]',
      },
    ],
    funcName: 'Trie',
    starterCode: {
      js: `class Trie {\n  constructor() {}\n  insert(word) {}\n  search(word) {}\n  startsWith(prefix) {}\n}`,
      cpp: `class Trie {\npublic:\n    Trie() {}\n    void insert(string word) {}\n    bool search(string word) { return false; }\n    bool startsWith(string prefix) { return false; }\n};`,
      py: `class Trie:\n    def __init__(self): pass\n    def insert(self, word: str) -> None: pass\n    def search(self, word: str) -> bool: pass\n    def startsWith(self, prefix: str) -> bool: pass`,
    },
    hint: '多叉字典树：每个节点维护子节点映射表与 isEnd 标记，插入与查询均为 O(|word|)。',
    solution: {
      approach: '根节点为嵌套对象，每个字符指向子对象，单词结尾标记 isEnd = true。封装私有方法 findNode(str) 复用 search 和 startsWith。',
      complexity: '单次操作 时间 O(|S|) · 空间 O(总字符数)',
      js: `class Trie {\n  constructor() {\n    this.root = {};\n  }\n  insert(word) {\n    let node = this.root;\n    for (const ch of word) {\n      if (!node[ch]) node[ch] = {};\n      node = node[ch];\n    }\n    node.isEnd = true;\n  }\n  _find(str) {\n    let node = this.root;\n    for (const ch of str) {\n      if (!node[ch]) return null;\n      node = node[ch];\n    }\n    return node;\n  }\n  search(word) {\n    const n = this._find(word);\n    return Boolean(n && n.isEnd);\n  }\n  startsWith(prefix) {\n    return Boolean(this._find(prefix));\n  }\n}`,
      cpp: `class Trie {\n    struct Node { Node* ch[26]{}; bool end = false; };\n    Node* root = new Node();\n    Node* find(const string& s) {\n        auto u = root;\n        for (char c : s) { if (!u->ch[c-'a']) return nullptr; u = u->ch[c-'a']; }\n        return u;\n    }\npublic:\n    void insert(string w) {\n        auto u = root;\n        for (char c : w) { if (!u->ch[c-'a']) u->ch[c-'a'] = new Node(); u = u->ch[c-'a']; }\n        u->end = true;\n    }\n    bool search(string w) { auto u = find(w); return u && u->end; }\n    bool startsWith(string p) { return find(p) != nullptr; }\n};`,
      py: `class Trie:\n    def __init__(self): self.root = {}\n    def insert(self, word: str) -> None:\n        u = self.root\n        for c in word: u = u.setdefault(c, {})\n        u['#'] = True\n    def search(self, word: str) -> bool:\n        u = self.root\n        for c in word:\n            if c not in u: return False\n            u = u[c]\n        return '#' in u\n    def startsWith(self, prefix: str) -> bool:\n        u = self.root\n        for c in prefix:\n            if c not in u: return False\n            u = u[c]\n        return True`,
    },
    judgeKind: 'class-ops',
    testCases: [
      {
        args: [
          {
            ops: ['Trie', 'insert', 'search', 'search', 'startsWith', 'insert', 'search'],
            vals: [[], ['apple'], ['apple'], ['app'], ['app'], ['app'], ['app']],
          },
        ],
        expected: [null, null, true, false, true, null, true],
      },
      {
        args: [
          {
            ops: ['Trie', 'startsWith', 'insert', 'search', 'startsWith'],
            vals: [[], ['a'], ['abc'], ['ab'], ['ab']],
          },
        ],
        expected: [null, false, null, false, true],
      },
      {
        args: [
          {
            ops: ['Trie', 'insert', 'insert', 'search', 'search', 'startsWith'],
            vals: [[], ['cat'], ['car'], ['car'], ['ca'], ['ca']],
          },
        ],
        expected: [null, null, null, true, false, true],
      },
    ],
  },

  // ======================== 10. 回溯 (8 题) ========================
  {
    id: 46,
    slug: 'permutations',
    title: '全排列',
    enTitle: 'Permutations',
    categoryId: 'backtracking',
    categoryName: '回溯',
    difficulty: 'medium',
    statement:
      '给定一个不含重复数字的数组 nums，返回其所有可能的全排列。你可以按任意顺序返回答案。\n约束：1 <= nums.length <= 6。',
    examples: [
      { input: 'nums = [1,2,3]', output: '[[1,2,3],[1,3,2],[2,1,3],[2,3,1],[3,1,2],[3,2,1]]' },
      { input: 'nums = [0,1]', output: '[[0,1],[1,0]]' },
    ],
    funcName: 'permute',
    starterCode: {
      js: `function permute(nums) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    vector<vector<int>> permute(vector<int>& nums) {\n        \n    }\n};`,
      py: `class Solution:\n    def permute(self, nums: List[int]) -> List[List[int]]:\n        pass`,
    },
    hint: '经典回溯：维护 used 数组与当前路径 path，深度达到 n 时收集拷贝。时间 O(n * n!)。',
    solution: {
      approach: '使用布尔数组 used 标记已选元素，每层尝试所有未选数字加入 path 后递归，返回后撤销选择。',
      complexity: '时间 O(n · n!) · 空间 O(n)',
      js: `function permute(nums) {\n  const res = [], path = [], used = new Array(nums.length).fill(false);\n  const dfs = () => {\n    if (path.length === nums.length) { res.push(path.slice()); return; }\n    for (let i = 0; i < nums.length; i++) {\n      if (used[i]) continue;\n      used[i] = true; path.push(nums[i]);\n      dfs();\n      path.pop(); used[i] = false;\n    }\n  };\n  dfs();\n  return res;\n}`,
      cpp: `class Solution {\npublic:\n    vector<vector<int>> permute(vector<int>& nums) {\n        vector<vector<int>> res; vector<int> path; vector<bool> used(nums.size());\n        function<void()> dfs = [&]() {\n            if (path.size() == nums.size()) { res.push_back(path); return; }\n            for (int i = 0; i < (int)nums.size(); ++i) if (!used[i]) {\n                used[i] = true; path.push_back(nums[i]); dfs(); path.pop_back(); used[i] = false;\n            }\n        };\n        dfs(); return res;\n    }\n};`,
      py: `class Solution:\n    def permute(self, nums: List[int]) -> List[List[int]]:\n        res, path, used = [], [], [False] * len(nums)\n        def dfs():\n            if len(path) == len(nums): res.append(path[:]); return\n            for i, x in enumerate(nums):\n                if not used[i]:\n                    used[i] = True; path.append(x); dfs(); path.pop(); used[i] = False\n        dfs(); return res`,
    },
    judgeKind: 'unordered-2d',
    judgeMeta: { sortInner: false },
    testCases: [
      { args: [[1, 2, 3]], expected: [[1, 2, 3], [1, 3, 2], [2, 1, 3], [2, 3, 1], [3, 1, 2], [3, 2, 1]] },
      { args: [[0, 1]], expected: [[0, 1], [1, 0]] },
      { args: [[1]], expected: [[1]] },
    ],
  },
  {
    id: 78,
    slug: 'subsets',
    title: '子集',
    enTitle: 'Subsets',
    categoryId: 'backtracking',
    categoryName: '回溯',
    difficulty: 'medium',
    statement:
      '给你一个整数数组 nums，数组中的元素互不相同。返回该数组所有可能的子集（幂集）。解集不能包含重复的子集。\n约束：1 <= nums.length <= 10。',
    examples: [
      { input: 'nums = [1,2,3]', output: '[[],[1],[2],[1,2],[3],[1,3],[2,3],[1,2,3]]' },
      { input: 'nums = [0]', output: '[[],[0]]' },
    ],
    funcName: 'subsets',
    starterCode: {
      js: `function subsets(nums) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    vector<vector<int>> subsets(vector<int>& nums) {\n        \n    }\n};`,
      py: `class Solution:\n    def subsets(self, nums: List[int]) -> List[List[int]]:\n        pass`,
    },
    hint: '回溯枚举起始下标 start，每个节点状态本身都是一个合法子集。时间 O(n · 2^n)。',
    solution: {
      approach: '进入递归函数时立即把当前 path 拷贝加入结果集，再从 start 向后枚举下一个可选元素并回溯。',
      complexity: '时间 O(n · 2^n) · 空间 O(n)',
      js: `function subsets(nums) {\n  const res = [], path = [];\n  const dfs = (start) => {\n    res.push(path.slice());\n    for (let i = start; i < nums.length; i++) {\n      path.push(nums[i]);\n      dfs(i + 1);\n      path.pop();\n    }\n  };\n  dfs(0);\n  return res;\n}`,
      cpp: `class Solution {\npublic:\n    vector<vector<int>> subsets(vector<int>& nums) {\n        vector<vector<int>> res; vector<int> path;\n        function<void(int)> dfs = [&](int st) {\n            res.push_back(path);\n            for (int i = st; i < (int)nums.size(); ++i) { path.push_back(nums[i]); dfs(i + 1); path.pop_back(); }\n        };\n        dfs(0); return res;\n    }\n};`,
      py: `class Solution:\n    def subsets(self, nums: List[int]) -> List[List[int]]:\n        res, path = [], []\n        def dfs(st):\n            res.append(path[:])\n            for i in range(st, len(nums)):\n                path.append(nums[i]); dfs(i + 1); path.pop()\n        dfs(0); return res`,
    },
    judgeKind: 'unordered-2d',
    judgeMeta: { sortInner: true },
    testCases: [
      { args: [[1, 2, 3]], expected: [[], [1], [2], [1, 2], [3], [1, 3], [2, 3], [1, 2, 3]] },
      { args: [[0]], expected: [[], [0]] },
      { args: [[1, 2]], expected: [[], [1], [2], [1, 2]] },
    ],
  },
  {
    id: 17,
    slug: 'letter-combinations-of-a-phone-number',
    title: '电话号码的字母组合',
    enTitle: 'Letter Combinations of a Phone Number',
    categoryId: 'backtracking',
    categoryName: '回溯',
    difficulty: 'medium',
    statement:
      '给定一个仅包含数字 2-9 的字符串 digits，返回所有它能表示的字母组合（九宫格按键映射）。答案可以按任意顺序返回。\n约束：0 <= digits.length <= 4。',
    examples: [
      { input: 'digits = "23"', output: '["ad","ae","af","bd","be","bf","cd","ce","cf"]' },
      { input: 'digits = ""', output: '[]' },
    ],
    funcName: 'letterCombinations',
    starterCode: {
      js: `function letterCombinations(digits) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    vector<string> letterCombinations(string digits) {\n        \n    }\n};`,
      py: `class Solution:\n    def letterCombinations(self, digits: str) -> List[str]:\n        pass`,
    },
    hint: '数字到字母表映射 + 回溯拼接：第 idx 层遍历 digits[idx] 对应的所有候选字母。时间 O(4^n · n)。',
    solution: {
      approach: '空串直接返回 []。预先建立 2~9 的字母映射表，按位递归枚举每个数字对应的字母并拼接结果。',
      complexity: '时间 O(4^n · n) · 空间 O(n)',
      js: `function letterCombinations(digits) {\n  if (!digits) return [];\n  const map = { '2': 'abc', '3': 'def', '4': 'ghi', '5': 'jkl', '6': 'mno', '7': 'pqrs', '8': 'tuv', '9': 'wxyz' };\n  const res = [];\n  const dfs = (idx, cur) => {\n    if (idx === digits.length) { res.push(cur); return; }\n    for (const ch of map[digits[idx]]) dfs(idx + 1, cur + ch);\n  };\n  dfs(0, '');\n  return res;\n}`,
      cpp: `class Solution {\npublic:\n    vector<string> letterCombinations(string digits) {\n        if (digits.empty()) return {};\n        const string mp[10] = {"","","abc","def","ghi","jkl","mno","pqrs","tuv","wxyz"};\n        vector<string> res; string cur;\n        function<void(int)> dfs = [&](int i) {\n            if (i == (int)digits.size()) { res.push_back(cur); return; }\n            for (char c : mp[digits[i]-'0']) { cur.push_back(c); dfs(i+1); cur.pop_back(); }\n        };\n        dfs(0); return res;\n    }\n};`,
      py: `class Solution:\n    def letterCombinations(self, digits: str) -> List[str]:\n        if not digits: return []\n        mp = {'2':'abc','3':'def','4':'ghi','5':'jkl','6':'mno','7':'pqrs','8':'tuv','9':'wxyz'}\n        res = []\n        def dfs(i, cur):\n            if i == len(digits): res.append(cur); return\n            for ch in mp[digits[i]]: dfs(i + 1, cur + ch)\n        dfs(0, ''); return res`,
    },
    judgeKind: 'unordered-array',
    testCases: [
      { args: ['23'], expected: ['ad', 'ae', 'af', 'bd', 'be', 'bf', 'cd', 'ce', 'cf'] },
      { args: [''], expected: [] },
      { args: ['2'], expected: ['a', 'b', 'c'] },
    ],
  },
  {
    id: 39,
    slug: 'combination-sum',
    title: '组合总和',
    enTitle: 'Combination Sum',
    categoryId: 'backtracking',
    categoryName: '回溯',
    difficulty: 'medium',
    statement:
      '给你一个无重复元素的整数数组 candidates 和一个目标整数 target，找出 candidates 中可以使数字和为目标数 target 的所有不同组合。candidates 中的同一个数字可以无限制重复被选取。\n约束：1 <= candidates.length <= 30，2 <= candidates[i] <= 40。',
    examples: [
      { input: 'candidates = [2,3,6,7], target = 7', output: '[[2,2,3],[7]]' },
      { input: 'candidates = [2,3,5], target = 8', output: '[[2,2,2,2],[2,3,3],[3,5]]' },
    ],
    funcName: 'combinationSum',
    starterCode: {
      js: `function combinationSum(candidates, target) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    vector<vector<int>> combinationSum(vector<int>& candidates, int target) {\n        \n    }\n};`,
      py: `class Solution:\n    def combinationSum(self, candidates: List[int], target: int) -> List[List[int]]:\n        pass`,
    },
    hint: '排序 + 剪枝回溯：因为可重复选取，下一层仍从 i 开始（而非 i+1）；当 candidates[i] > remain 时直接 break。',
    solution: {
      approach: '先升序排序便于可行性剪枝。每次从 start 开始枚举候选值，允许重复使用当前元素（递归传入 i），余数归零收集组合。',
      complexity: '时间 O(S)（S 为可行解总长度） · 空间 O(target)',
      js: `function combinationSum(candidates, target) {\n  candidates.sort((a, b) => a - b);\n  const res = [], path = [];\n  const dfs = (start, rem) => {\n    if (rem === 0) { res.push(path.slice()); return; }\n    for (let i = start; i < candidates.length; i++) {\n      if (candidates[i] > rem) break;\n      path.push(candidates[i]);\n      dfs(i, rem - candidates[i]);\n      path.pop();\n    }\n  };\n  dfs(0, target);\n  return res;\n}`,
      cpp: `class Solution {\npublic:\n    vector<vector<int>> combinationSum(vector<int>& c, int target) {\n        sort(c.begin(), c.end());\n        vector<vector<int>> res; vector<int> path;\n        function<void(int,int)> dfs = [&](int st, int rem) {\n            if (rem == 0) { res.push_back(path); return; }\n            for (int i = st; i < (int)c.size() && c[i] <= rem; ++i) {\n                path.push_back(c[i]); dfs(i, rem - c[i]); path.pop_back();\n            }\n        };\n        dfs(0, target); return res;\n    }\n};`,
      py: `class Solution:\n    def combinationSum(self, candidates: List[int], target: int) -> List[List[int]]:\n        candidates.sort()\n        res, path = [], []\n        def dfs(st, rem):\n            if rem == 0: res.append(path[:]); return\n            for i in range(st, len(candidates)):\n                if candidates[i] > rem: break\n                path.append(candidates[i]); dfs(i, rem - candidates[i]); path.pop()\n        dfs(0, target); return res`,
    },
    judgeKind: 'unordered-2d',
    judgeMeta: { sortInner: true },
    testCases: [
      { args: [[2, 3, 6, 7], 7], expected: [[2, 2, 3], [7]] },
      { args: [[2, 3, 5], 8], expected: [[2, 2, 2, 2], [2, 3, 3], [3, 5]] },
      { args: [[2], 1], expected: [] },
    ],
  },
  {
    id: 22,
    slug: 'generate-parentheses',
    title: '括号生成',
    enTitle: 'Generate Parentheses',
    categoryId: 'backtracking',
    categoryName: '回溯',
    difficulty: 'medium',
    statement:
      '数字 n 代表生成括号的对数，请你设计一个函数，用于能够生成所有可能的并且有效的括号组合。\n约束：1 <= n <= 8。',
    examples: [
      { input: 'n = 3', output: '["((()))","(()())","(())()","()(())","()()()"]' },
      { input: 'n = 1', output: '["()"]' },
    ],
    funcName: 'generateParenthesis',
    starterCode: {
      js: `function generateParenthesis(n) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    vector<string> generateParenthesis(int n) {\n        \n    }\n};`,
      py: `class Solution:\n    def generateParenthesis(self, n: int) -> List[str]:\n        pass`,
    },
    hint: '剪枝回溯：只要左括号数 < n 就能放 "("，只要右括号数 < 左括号数就能放 ")"。数量为第 n 个卡特兰数。',
    solution: {
      approach: '维护已放置的左括号数 open 和右括号数 close。open < n 时可追加左括号，close < open 时可追加右括号，长度达 2n 收集答案。',
      complexity: '时间 O(4^n / √n) · 空间 O(n)',
      js: `function generateParenthesis(n) {\n  const res = [];\n  const dfs = (cur, open, close) => {\n    if (cur.length === 2 * n) { res.push(cur); return; }\n    if (open < n) dfs(cur + '(', open + 1, close);\n    if (close < open) dfs(cur + ')', open, close + 1);\n  };\n  dfs('', 0, 0);\n  return res;\n}`,
      cpp: `class Solution {\npublic:\n    vector<string> generateParenthesis(int n) {\n        vector<string> res; string cur;\n        function<void(int,int)> dfs = [&](int l, int r) {\n            if ((int)cur.size() == 2 * n) { res.push_back(cur); return; }\n            if (l < n) { cur.push_back('('); dfs(l+1, r); cur.pop_back(); }\n            if (r < l) { cur.push_back(')'); dfs(l, r+1); cur.pop_back(); }\n        };\n        dfs(0, 0); return res;\n    }\n};`,
      py: `class Solution:\n    def generateParenthesis(self, n: int) -> List[str]:\n        res = []\n        def dfs(cur, l, r):\n            if len(cur) == 2 * n: res.append(cur); return\n            if l < n: dfs(cur + '(', l + 1, r)\n            if r < l: dfs(cur + ')', l, r + 1)\n        dfs('', 0, 0); return res`,
    },
    judgeKind: 'unordered-array',
    testCases: [
      { args: [3], expected: ['((()))', '(()())', '(())()', '()(())', '()()()'] },
      { args: [1], expected: ['()'] },
      { args: [2], expected: ['(())', '()()'] },
    ],
  },
  {
    id: 79,
    slug: 'word-search',
    title: '单词搜索',
    enTitle: 'Word Search',
    categoryId: 'backtracking',
    categoryName: '回溯',
    difficulty: 'medium',
    statement:
      '给定一个 m x n 二维字符网格 board 和一个字符串单词 word。如果 word 存在于网格中（通过水平或垂直相邻单元格组成，同一单元格不可重复使用），返回 true；否则返回 false。\n约束：1 <= m, n <= 6，1 <= word.length <= 15。',
    examples: [
      { input: 'board = [["A","B","C","E"],["S","F","C","S"],["A","D","E","E"]], word = "ABCCED"', output: 'true' },
      { input: 'word = "ABCB"', output: 'false' },
    ],
    funcName: 'exist',
    starterCode: {
      js: `function exist(board, word) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    bool exist(vector<vector<char>>& board, string word) {\n        \n    }\n};`,
      py: `class Solution:\n    def exist(self, board: List[List[str]], word: str) -> bool:\n        pass`,
    },
    hint: '网格 DFS 回溯：访问时临时改写 board[i][j] 为 "#" 防重复走，回溯时还原字符。时间 O(mn · 3^L)。',
    solution: {
      approach: '枚举每个起点发起 DFS，匹配当前字符后临时占位标记已访问，向四个方向继续搜索下一个字符，失败后恢复现场。',
      complexity: '时间 O(mn · 3^L) · 空间 O(L)',
      js: `function exist(board, word) {\n  const m = board.length, n = board[0].length;\n  const dfs = (i, j, k) => {\n    if (k === word.length) return true;\n    if (i < 0 || i >= m || j < 0 || j >= n || board[i][j] !== word[k]) return false;\n    const tmp = board[i][j];\n    board[i][j] = '#';\n    const ok = dfs(i + 1, j, k + 1) || dfs(i - 1, j, k + 1) || dfs(i, j + 1, k + 1) || dfs(i, j - 1, k + 1);\n    board[i][j] = tmp;\n    return ok;\n  };\n  for (let i = 0; i < m; i++) {\n    for (let j = 0; j < n; j++) if (dfs(i, j, 0)) return true;\n  }\n  return false;\n}`,
      cpp: `class Solution {\npublic:\n    bool exist(vector<vector<char>>& b, string w) {\n        int m = b.size(), n = b[0].size();\n        function<bool(int,int,int)> dfs = [&](int i, int j, int k) {\n            if (k == (int)w.size()) return true;\n            if (i < 0 || j < 0 || i >= m || j >= n || b[i][j] != w[k]) return false;\n            char t = b[i][j]; b[i][j] = '#';\n            bool ok = dfs(i+1,j,k+1)||dfs(i-1,j,k+1)||dfs(i,j+1,k+1)||dfs(i,j-1,k+1);\n            b[i][j] = t; return ok;\n        };\n        for (int i = 0; i < m; ++i) for (int j = 0; j < n; ++j) if (dfs(i,j,0)) return true;\n        return false;\n    }\n};`,
      py: `class Solution:\n    def exist(self, board: List[List[str]], word: str) -> bool:\n        m, n = len(board), len(board[0])\n        def dfs(i, j, k):\n            if k == len(word): return True\n            if not (0 <= i < m and 0 <= j < n) or board[i][j] != word[k]: return False\n            t = board[i][j]; board[i][j] = '#'\n            ok = any(dfs(i+di, j+dj, k+1) for di, dj in ((1,0),(-1,0),(0,1),(0,-1)))\n            board[i][j] = t; return ok\n        return any(dfs(i, j, 0) for i in range(m) for j in range(n))`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[['A', 'B', 'C', 'E'], ['S', 'F', 'C', 'S'], ['A', 'D', 'E', 'E']], 'ABCCED'], expected: true },
      { args: [[['A', 'B', 'C', 'E'], ['S', 'F', 'C', 'S'], ['A', 'D', 'E', 'E']], 'SEE'], expected: true },
      { args: [[['A', 'B', 'C', 'E'], ['S', 'F', 'C', 'S'], ['A', 'D', 'E', 'E']], 'ABCB'], expected: false },
    ],
  },
  {
    id: 131,
    slug: 'palindrome-partitioning',
    title: '分割回文串',
    enTitle: 'Palindrome Partitioning',
    categoryId: 'backtracking',
    categoryName: '回溯',
    difficulty: 'medium',
    statement:
      '给你一个字符串 s，请你将 s 分割成一些子串，使每个子串都是回文串。返回 s 所有可能的分割方案。\n约束：1 <= s.length <= 16，仅含小写英文字母。',
    examples: [
      { input: 's = "aab"', output: '[["a","a","b"],["aa","b"]]' },
      { input: 's = "a"', output: '[["a"]]' },
    ],
    funcName: 'partition',
    starterCode: {
      js: `function partition(s) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    vector<vector<string>> partition(string s) {\n        \n    }\n};`,
      py: `class Solution:\n    def partition(self, s: str) -> List[List[str]]:\n        pass`,
    },
    hint: 'DP 预处理区间回文表 isPal[i][j] + 回溯切割，每次枚举合法回文前缀 s[start..end]。时间 O(n · 2^n)。',
    solution: {
      approach: '先用 O(n^2) DP 预处理所有子串是否回文，随后回溯从 start 开始枚举每个回文终点 end，切下子串继续递归直至末尾。',
      complexity: '时间 O(n · 2^n) · 空间 O(n^2)',
      js: `function partition(s) {\n  const n = s.length;\n  const pal = Array.from({ length: n }, () => new Array(n).fill(false));\n  for (let i = n - 1; i >= 0; i--) {\n    for (let j = i; j < n; j++) {\n      pal[i][j] = s[i] === s[j] && (j - i <= 2 || pal[i + 1][j - 1]);\n    }\n  }\n  const res = [], path = [];\n  const dfs = (start) => {\n    if (start === n) { res.push(path.slice()); return; }\n    for (let end = start; end < n; end++) {\n      if (pal[start][end]) {\n        path.push(s.slice(start, end + 1));\n        dfs(end + 1);\n        path.pop();\n      }\n    }\n  };\n  dfs(0);\n  return res;\n}`,
      cpp: `class Solution {\npublic:\n    vector<vector<string>> partition(string s) {\n        int n = s.size();\n        vector<vector<bool>> pal(n, vector<bool>(n, false));\n        for (int i = n - 1; i >= 0; --i)\n            for (int j = i; j < n; ++j) pal[i][j] = s[i]==s[j] && (j-i<=2 || pal[i+1][j-1]);\n        vector<vector<string>> res; vector<string> path;\n        function<void(int)> dfs = [&](int st) {\n            if (st == n) { res.push_back(path); return; }\n            for (int e = st; e < n; ++e) if (pal[st][e]) {\n                path.push_back(s.substr(st, e - st + 1)); dfs(e + 1); path.pop_back();\n            }\n        };\n        dfs(0); return res;\n    }\n};`,
      py: `class Solution:\n    def partition(self, s: str) -> List[List[str]]:\n        res, path, n = [], [], len(s)\n        def dfs(st):\n            if st == n: res.append(path[:]); return\n            for e in range(st, n):\n                sub = s[st:e + 1]\n                if sub == sub[::-1]: path.append(sub); dfs(e + 1); path.pop()\n        dfs(0); return res`,
    },
    judgeKind: 'unordered-2d',
    judgeMeta: { sortInner: false },
    testCases: [
      { args: ['aab'], expected: [['a', 'a', 'b'], ['aa', 'b']] },
      { args: ['a'], expected: [['a']] },
      { args: ['efe'], expected: [['e', 'f', 'e'], ['efe']] },
    ],
  },
  {
    id: 51,
    slug: 'n-queens',
    title: 'N 皇后',
    enTitle: 'N-Queens',
    categoryId: 'backtracking',
    categoryName: '回溯',
    difficulty: 'hard',
    statement:
      '按照国际象棋的规则，皇后可以攻击与之处在同一行、同一列或同一斜线上的棋子。给你一个整数 n，返回所有不同的 n 皇后问题解决方案（每方案用含 \'Q\' 和 \'.\' 的字符串数组表示）。\n约束：1 <= n <= 9。',
    examples: [
      { input: 'n = 4', output: '[[".Q..","...Q","Q...","..Q."],["..Q.","Q...","...Q",".Q.."]]' },
      { input: 'n = 1', output: '[["Q"]]' },
    ],
    funcName: 'solveNQueens',
    starterCode: {
      js: `function solveNQueens(n) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    vector<vector<string>> solveNQueens(int n) {\n        \n    }\n};`,
      py: `class Solution:\n    def solveNQueens(self, n: int) -> List[List[str]]:\n        pass`,
    },
    hint: '按行回溯 + 三个集合（列 col、主对角线 r-c、副对角线 r+c）实现 O(1) 冲突判断。时间 O(n!)。',
    solution: {
      approach: '每行恰好放置一个皇后。使用三个布尔数组/集合记录已占用的列、主对角线 r-c+n、副对角线 r+c，逐行放置并回溯生成棋盘字符串。',
      complexity: '时间 O(n!) · 空间 O(n)',
      js: `function solveNQueens(n) {\n  const res = [], cols = new Set(), d1 = new Set(), d2 = new Set();\n  const pos = new Array(n).fill(-1);\n  const dfs = (r) => {\n    if (r === n) {\n      res.push(pos.map((c) => '.'.repeat(c) + 'Q' + '.'.repeat(n - c - 1)));\n      return;\n    }\n    for (let c = 0; c < n; c++) {\n      if (cols.has(c) || d1.has(r - c) || d2.has(r + c)) continue;\n      cols.add(c); d1.add(r - c); d2.add(r + c); pos[r] = c;\n      dfs(r + 1);\n      cols.delete(c); d1.delete(r - c); d2.delete(r + c);\n    }\n  };\n  dfs(0);\n  return res;\n}`,
      cpp: `class Solution {\npublic:\n    vector<vector<string>> solveNQueens(int n) {\n        vector<vector<string>> res;\n        vector<int> col(n), d1(2*n), d2(2*n), pos(n);\n        function<void(int)> dfs = [&](int r) {\n            if (r == n) {\n                vector<string> b(n, string(n, '.'));\n                for (int i = 0; i < n; ++i) b[i][pos[i]] = 'Q';\n                res.push_back(std::move(b)); return;\n            }\n            for (int c = 0; c < n; ++c) if (!col[c] && !d1[r-c+n] && !d2[r+c]) {\n                col[c]=d1[r-c+n]=d2[r+c]=1; pos[r]=c; dfs(r+1); col[c]=d1[r-c+n]=d2[r+c]=0;\n            }\n        };\n        dfs(0); return res;\n    }\n};`,
      py: `class Solution:\n    def solveNQueens(self, n: int) -> List[List[str]]:\n        res, cols, d1, d2, pos = [], set(), set(), set(), [-1] * n\n        def dfs(r):\n            if r == n:\n                res.append(['.' * c + 'Q' + '.' * (n - c - 1) for c in pos]); return\n            for c in range(n):\n                if c in cols or r - c in d1 or r + c in d2: continue\n                cols.add(c); d1.add(r - c); d2.add(r + c); pos[r] = c\n                dfs(r + 1)\n                cols.remove(c); d1.remove(r - c); d2.remove(r + c)\n        dfs(0); return res`,
    },
    judgeKind: 'unordered-2d',
    judgeMeta: { sortInner: false },
    testCases: [
      {
        args: [4],
        expected: [
          ['.Q..', '...Q', 'Q...', '..Q.'],
          ['..Q.', 'Q...', '...Q', '.Q..'],
        ],
      },
      { args: [1], expected: [['Q']] },
      { args: [2], expected: [] },
    ],
  },

  // ======================== 11. 二分查找 (6 题) ========================
  {
    id: 35,
    slug: 'search-insert-position',
    title: '搜索插入位置',
    enTitle: 'Search Insert Position',
    categoryId: 'binary-search',
    categoryName: '二分查找',
    difficulty: 'easy',
    statement:
      '给定一个排序数组和一个目标值，在数组中找到目标值并返回其索引。如果目标值不存在于数组中，返回它将会被按顺序插入的位置。请必须使用时间复杂度为 O(log n) 的算法。\n约束：1 <= nums.length <= 10^4，无重复元素。',
    examples: [
      { input: 'nums = [1,3,5,6], target = 5', output: '2' },
      { input: 'nums = [1,3,5,6], target = 2', output: '1' },
    ],
    funcName: 'searchInsert',
    starterCode: {
      js: `function searchInsert(nums, target) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int searchInsert(vector<int>& nums, int target) {\n        \n    }\n};`,
      py: `class Solution:\n    def searchInsert(self, nums: List[int], target: int) -> int:\n        pass`,
    },
    hint: '标准 lower_bound 二分查找第一个 >= target 的位置。时间 O(log n)，空间 O(1)。',
    solution: {
      approach: '在左闭右开区间 [0, n) 中二分搜索第一个大于等于 target 的下标：若 nums[mid] < target 则收缩左界 l = mid + 1，否则 r = mid。',
      complexity: '时间 O(log n) · 空间 O(1)',
      js: `function searchInsert(nums, target) {\n  let l = 0, r = nums.length;\n  while (l < r) {\n    const mid = (l + r) >> 1;\n    if (nums[mid] < target) l = mid + 1;\n    else r = mid;\n  }\n  return l;\n}`,
      cpp: `class Solution {\npublic:\n    int searchInsert(vector<int>& nums, int target) {\n        return lower_bound(nums.begin(), nums.end(), target) - nums.begin();\n    }\n};`,
      py: `class Solution:\n    def searchInsert(self, nums: List[int], target: int) -> int:\n        l, r = 0, len(nums)\n        while l < r:\n            m = (l + r) // 2\n            if nums[m] < target: l = m + 1\n            else: r = m\n        return l`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[1, 3, 5, 6], 5], expected: 2 },
      { args: [[1, 3, 5, 6], 2], expected: 1 },
      { args: [[1, 3, 5, 6], 7], expected: 4 },
      { args: [[1, 3, 5, 6], 0], expected: 0 },
    ],
  },
  {
    id: 74,
    slug: 'search-a-2d-matrix',
    title: '搜索二维矩阵',
    enTitle: 'Search a 2D Matrix',
    categoryId: 'binary-search',
    categoryName: '二分查找',
    difficulty: 'medium',
    statement:
      '给你一个满足下述两条属性的 m x n 整数矩阵：每行从左到右非严格递增；每行第一个整数大于前一行最后一个整数。给你一个整数 target，如果 target 在矩阵中返回 true，否则返回 false。\n约束：1 <= m, n <= 100。',
    examples: [
      { input: 'matrix = [[1,3,5,7],[10,11,16,20],[23,30,34,60]], target = 3', output: 'true' },
      { input: 'matrix = [[1,3,5,7],[10,11,16,20],[23,30,34,60]], target = 13', output: 'false' },
    ],
    funcName: 'searchMatrix',
    starterCode: {
      js: `function searchMatrix(matrix, target) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    bool searchMatrix(vector<vector<int>>& matrix, int target) {\n        \n    }\n};`,
      py: `class Solution:\n    def searchMatrix(self, matrix: List[List[int]], target: int) -> bool:\n        pass`,
    },
    hint: '将 m×n 矩阵按行展开视作长度 m*n 的升序一维数组，下标 mid 映射为 [Math.floor(mid/n)][mid%n] 一次二分。时间 O(log(mn))。',
    solution: {
      approach: '由于每行首元素大于上行尾元素，按行拼接即整体有序。直接在 [0, m*n - 1] 上二分，通过除法与取模映射回二维坐标。',
      complexity: '时间 O(log(mn)) · 空间 O(1)',
      js: `function searchMatrix(matrix, target) {\n  const m = matrix.length, n = matrix[0].length;\n  let l = 0, r = m * n - 1;\n  while (l <= r) {\n    const mid = (l + r) >> 1;\n    const val = matrix[Math.floor(mid / n)][mid % n];\n    if (val === target) return true;\n    if (val < target) l = mid + 1;\n    else r = mid - 1;\n  }\n  return false;\n}`,
      cpp: `class Solution {\npublic:\n    bool searchMatrix(vector<vector<int>>& a, int target) {\n        int m = a.size(), n = a[0].size(), l = 0, r = m * n - 1;\n        while (l <= r) {\n            int mid = l + (r - l) / 2, v = a[mid / n][mid % n];\n            if (v == target) return true;\n            if (v < target) l = mid + 1; else r = mid - 1;\n        }\n        return false;\n    }\n};`,
      py: `class Solution:\n    def searchMatrix(self, matrix: List[List[int]], target: int) -> bool:\n        m, n = len(matrix), len(matrix[0])\n        l, r = 0, m * n - 1\n        while l <= r:\n            mid = (l + r) // 2\n            v = matrix[mid // n][mid % n]\n            if v == target: return True\n            if v < target: l = mid + 1\n            else: r = mid - 1\n        return False`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]], 3], expected: true },
      { args: [[[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]], 13], expected: false },
      { args: [[[1]], 1], expected: true },
    ],
  },
  {
    id: 34,
    slug: 'find-first-and-last-position-of-element-in-sorted-array',
    title: '在排序数组中查找元素的第一个和最后一个位置',
    enTitle: 'Find First and Last Position of Element in Sorted Array',
    categoryId: 'binary-search',
    categoryName: '二分查找',
    difficulty: 'medium',
    statement:
      '给你一个按照非递减顺序排列的整数数组 nums 和一个目标值 target。请你找出给定目标值在数组中的开始位置和结束位置。如果数组中不存在目标值，返回 [-1, -1]。必须设计时间复杂度为 O(log n) 的算法。\n约束：0 <= nums.length <= 10^5。',
    examples: [
      { input: 'nums = [5,7,7,8,8,10], target = 8', output: '[3,4]' },
      { input: 'nums = [5,7,7,8,8,10], target = 6', output: '[-1,-1]' },
    ],
    funcName: 'searchRange',
    starterCode: {
      js: `function searchRange(nums, target) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    vector<int> searchRange(vector<int>& nums, int target) {\n        \n    }\n};`,
      py: `class Solution:\n    def searchRange(self, nums: List[int], target: int) -> List[int]:\n        pass`,
    },
    hint: '封装 lowerBound(t) 查找首个 >= t 的下标：左边界为 lowerBound(target)，右边界为 lowerBound(target + 1) - 1。时间 O(log n)。',
    solution: {
      approach: '利用两次 lowerBound 二分查找：首次查找 target 得到起始位置 left；若越界或值不等则不存在，否则结束位置为 lowerBound(target + 1) - 1。',
      complexity: '时间 O(log n) · 空间 O(1)',
      js: `function searchRange(nums, target) {\n  const lower = (t) => {\n    let l = 0, r = nums.length;\n    while (l < r) {\n      const m = (l + r) >> 1;\n      if (nums[m] < t) l = m + 1;\n      else r = m;\n    }\n    return l;\n  };\n  const left = lower(target);\n  if (left === nums.length || nums[left] !== target) return [-1, -1];\n  return [left, lower(target + 1) - 1];\n}`,
      cpp: `class Solution {\npublic:\n    vector<int> searchRange(vector<int>& nums, int target) {\n        int l = lower_bound(nums.begin(), nums.end(), target) - nums.begin();\n        if (l == (int)nums.size() || nums[l] != target) return {-1, -1};\n        int r = upper_bound(nums.begin(), nums.end(), target) - nums.begin() - 1;\n        return {l, r};\n    }\n};`,
      py: `from bisect import bisect_left, bisect_right\nclass Solution:\n    def searchRange(self, nums: List[int], target: int) -> List[int]:\n        l = bisect_left(nums, target)\n        if l == len(nums) or nums[l] != target: return [-1, -1]\n        return [l, bisect_right(nums, target) - 1]`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[5, 7, 7, 8, 8, 10], 8], expected: [3, 4] },
      { args: [[5, 7, 7, 8, 8, 10], 6], expected: [-1, -1] },
      { args: [[], 0], expected: [-1, -1] },
    ],
  },
  {
    id: 33,
    slug: 'search-in-rotated-sorted-array',
    title: '搜索旋转排序数组',
    enTitle: 'Search in Rotated Sorted Array',
    categoryId: 'binary-search',
    categoryName: '二分查找',
    difficulty: 'medium',
    statement:
      '整数数组 nums 按升序排列，数组中的值互不相同，并在预先未知的某个下标上进行了旋转（如 [0,1,2,4,5,6,7] 变为 [4,5,6,7,0,1,2]）。给你旋转后的数组 nums 和整数 target，若存在返回下标，否则返回 -1。要求 O(log n) 时间。\n约束：1 <= nums.length <= 5000。',
    examples: [
      { input: 'nums = [4,5,6,7,0,1,2], target = 0', output: '4' },
      { input: 'nums = [4,5,6,7,0,1,2], target = 3', output: '-1' },
    ],
    funcName: 'search',
    starterCode: {
      js: `function search(nums, target) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int search(vector<int>& nums, int target) {\n        \n    }\n};`,
      py: `class Solution:\n    def search(self, nums: List[int], target: int) -> int:\n        pass`,
    },
    hint: '每次二分后 [l..mid] 与 [mid..r] 必有一侧严格有序；判断 target 是否落在有序一侧内从而决定收缩方向。时间 O(log n)。',
    solution: {
      approach: '比较 nums[l] <= nums[mid] 确定哪半段单调递增，然后判断 target 是否处于该单调区间内即可每次淘汰一半搜索空间。',
      complexity: '时间 O(log n) · 空间 O(1)',
      js: `function search(nums, target) {\n  let l = 0, r = nums.length - 1;\n  while (l <= r) {\n    const m = (l + r) >> 1;\n    if (nums[m] === target) return m;\n    if (nums[l] <= nums[m]) {\n      if (nums[l] <= target && target < nums[m]) r = m - 1;\n      else l = m + 1;\n    } else {\n      if (nums[m] < target && target <= nums[r]) l = m + 1;\n      else r = m - 1;\n    }\n  }\n  return -1;\n}`,
      cpp: `class Solution {\npublic:\n    int search(vector<int>& a, int t) {\n        int l = 0, r = (int)a.size() - 1;\n        while (l <= r) {\n            int m = (l + r) >> 1;\n            if (a[m] == t) return m;\n            if (a[l] <= a[m]) { if (a[l] <= t && t < a[m]) r = m - 1; else l = m + 1; }\n            else { if (a[m] < t && t <= a[r]) l = m + 1; else r = m - 1; }\n        }\n        return -1;\n    }\n};`,
      py: `class Solution:\n    def search(self, nums: List[int], target: int) -> int:\n        l, r = 0, len(nums) - 1\n        while l <= r:\n            m = (l + r) // 2\n            if nums[m] == target: return m\n            if nums[l] <= nums[m]:\n                if nums[l] <= target < nums[m]: r = m - 1\n                else: l = m + 1\n            else:\n                if nums[m] < target <= nums[r]: l = m + 1\n                else: r = m - 1\n        return -1`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[4, 5, 6, 7, 0, 1, 2], 0], expected: 4 },
      { args: [[4, 5, 6, 7, 0, 1, 2], 3], expected: -1 },
      { args: [[1], 0], expected: -1 },
      { args: [[3, 1], 1], expected: 1 },
    ],
  },
  {
    id: 153,
    slug: 'find-minimum-in-rotated-sorted-array',
    title: '寻找旋转排序数组中的最小值',
    enTitle: 'Find Minimum in Rotated Sorted Array',
    categoryId: 'binary-search',
    categoryName: '二分查找',
    difficulty: 'medium',
    statement:
      '已知一个长度为 n 的数组，预先按照升序排列，经由 1 到 n 次旋转后，得到输入数组 nums（元素互不相同）。请你找出并返回数组中的最小元素，算法时间复杂度须为 O(log n)。\n约束：1 <= n <= 5000。',
    examples: [
      { input: 'nums = [3,4,5,1,2]', output: '1' },
      { input: 'nums = [4,5,6,7,0,1,2]', output: '0' },
    ],
    funcName: 'findMin',
    starterCode: {
      js: `function findMin(nums) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int findMin(vector<int>& nums) {\n        \n    }\n};`,
      py: `class Solution:\n    def findMin(self, nums: List[int]) -> int:\n        pass`,
    },
    hint: '将 nums[mid] 与右端点 nums[r] 比较：若 nums[mid] > nums[r] 则最小值必在右半侧 (mid+1..r)，否则在 (l..mid)。时间 O(log n)。',
    solution: {
      approach: '旋转数组的最小值是第二段递增区间的起点。不断拿 nums[mid] 与 nums[r] 比较收缩区间，最终 l === r 指向最小值。',
      complexity: '时间 O(log n) · 空间 O(1)',
      js: `function findMin(nums) {\n  let l = 0, r = nums.length - 1;\n  while (l < r) {\n    const m = (l + r) >> 1;\n    if (nums[m] > nums[r]) l = m + 1;\n    else r = m;\n  }\n  return nums[l];\n}`,
      cpp: `class Solution {\npublic:\n    int findMin(vector<int>& a) {\n        int l = 0, r = (int)a.size() - 1;\n        while (l < r) { int m = (l + r) >> 1; if (a[m] > a[r]) l = m + 1; else r = m; }\n        return a[l];\n    }\n};`,
      py: `class Solution:\n    def findMin(self, nums: List[int]) -> int:\n        l, r = 0, len(nums) - 1\n        while l < r:\n            m = (l + r) // 2\n            if nums[m] > nums[r]: l = m + 1\n            else: r = m\n        return nums[l]`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[3, 4, 5, 1, 2]], expected: 1 },
      { args: [[4, 5, 6, 7, 0, 1, 2]], expected: 0 },
      { args: [[11, 13, 15, 17]], expected: 11 },
    ],
  },
  {
    id: 4,
    slug: 'median-of-two-sorted-arrays',
    title: '寻找两个正序数组的中位数',
    enTitle: 'Median of Two Sorted Arrays',
    categoryId: 'binary-search',
    categoryName: '二分查找',
    difficulty: 'hard',
    statement:
      '给定两个大小分别为 m 和 n 的正序（从小到大）数组 nums1 和 nums2。请你找出并返回这两个正序数组的中位数。算法的时间复杂度应该为 O(log(m+n))。\n约束：0 <= m, n <= 1000，1 <= m + n <= 2000。',
    examples: [
      { input: 'nums1 = [1,3], nums2 = [2]', output: '2' },
      { input: 'nums1 = [1,2], nums2 = [3,4]', output: '2.5' },
    ],
    funcName: 'findMedianSortedArrays',
    starterCode: {
      js: `function findMedianSortedArrays(nums1, nums2) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    double findMedianSortedArrays(vector<int>& nums1, vector<int>& nums2) {\n        \n    }\n};`,
      py: `class Solution:\n    def findMedianSortedArrays(self, nums1: List[int], nums2: List[int]) -> float:\n        pass`,
    },
    hint: '在较短数组上二分切分点 i（j = half - i），使左侧最大值 <= 右侧最小值。时间 O(log min(m,n))。',
    solution: {
      approach: '保证 nums1 是较短数组，在其长度 [0, m] 上二分划分线 i，则 nums2 划分线 j = floor((m+n+1)/2) - i。当 maxLeft <= minRight 时直接算中位数。',
      complexity: '时间 O(log min(m, n)) · 空间 O(1)',
      js: `function findMedianSortedArrays(nums1, nums2) {\n  if (nums1.length > nums2.length) [nums1, nums2] = [nums2, nums1];\n  const m = nums1.length, n = nums2.length;\n  const half = (m + n + 1) >> 1;\n  let l = 0, r = m;\n  while (l <= r) {\n    const i = (l + r) >> 1;\n    const j = half - i;\n    const aL = i === 0 ? -Infinity : nums1[i - 1];\n    const aR = i === m ? Infinity : nums1[i];\n    const bL = j === 0 ? -Infinity : nums2[j - 1];\n    const bR = j === n ? Infinity : nums2[j];\n    if (aL <= bR && bL <= aR) {\n      if ((m + n) % 2 === 1) return Math.max(aL, bL);\n      return (Math.max(aL, bL) + Math.min(aR, bR)) / 2;\n    }\n    if (aL > bR) r = i - 1;\n    else l = i + 1;\n  }\n  return 0;\n}`,
      cpp: `class Solution {\npublic:\n    double findMedianSortedArrays(vector<int>& A, vector<int>& B) {\n        if (A.size() > B.size()) swap(A, B);\n        int m = A.size(), n = B.size(), half = (m + n + 1) / 2, l = 0, r = m;\n        while (l <= r) {\n            int i = (l + r) / 2, j = half - i;\n            int aL = i ? A[i-1] : INT_MIN, aR = i < m ? A[i] : INT_MAX;\n            int bL = j ? B[j-1] : INT_MIN, bR = j < n ? B[j] : INT_MAX;\n            if (aL <= bR && bL <= aR) return (m + n) % 2 ? max(aL, bL) : (max(aL, bL) + min(aR, bR)) / 2.0;\n            if (aL > bR) r = i - 1; else l = i + 1;\n        }\n        return 0.0;\n    }\n};`,
      py: `class Solution:\n    def findMedianSortedArrays(self, A: List[int], B: List[int]) -> float:\n        if len(A) > len(B): A, B = B, A\n        m, n, half = len(A), len(B), (len(A) + len(B) + 1) // 2\n        l, r = 0, m\n        while l <= r:\n            i = (l + r) // 2; j = half - i\n            aL = A[i-1] if i else float('-inf'); aR = A[i] if i < m else float('inf')\n            bL = B[j-1] if j else float('-inf'); bR = B[j] if j < n else float('inf')\n            if aL <= bR and bL <= aR:\n                return float(max(aL, bL)) if (m + n) % 2 else (max(aL, bL) + min(aR, bR)) / 2\n            if aL > bR: r = i - 1\n            else: l = i + 1`,
    },
    judgeKind: 'standard',
    judgeMeta: { floatTolerance: 1e-5 },
    testCases: [
      { args: [[1, 3], [2]], expected: 2 },
      { args: [[1, 2], [3, 4]], expected: 2.5 },
      { args: [[], [1]], expected: 1 },
      { args: [[0, 0], [0, 0]], expected: 0 },
    ],
  },

  // ======================== 12. 栈 (5 题) ========================
  {
    id: 20,
    slug: 'valid-parentheses',
    title: '有效的括号',
    enTitle: 'Valid Parentheses',
    categoryId: 'stack',
    categoryName: '栈',
    difficulty: 'easy',
    statement:
      '给定一个只包括 \'(\'、\')\'、\'{\'、\'}\'、\'[\'、\']\' 的字符串 s，判断字符串是否有效（左括号必须用相同类型的右括号以正确顺序闭合）。\n约束：1 <= s.length <= 10^4。',
    examples: [
      { input: 's = "()[]{}"', output: 'true' },
      { input: 's = "(]"', output: 'false' },
    ],
    funcName: 'isValid',
    starterCode: {
      js: `function isValid(s) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    bool isValid(string s) {\n        \n    }\n};`,
      py: `class Solution:\n    def isValid(self, s: str) -> bool:\n        pass`,
    },
    hint: '栈匹配：遇左括号将期望的右括号压栈，遇右括号检查栈顶是否一致。时间 O(n)，空间 O(n)。',
    solution: {
      approach: '遇到左括号时直接把对应的右括号入栈；遇到右括号时弹出栈顶比对，遍历结束且栈空即有效。',
      complexity: '时间 O(n) · 空间 O(n)',
      js: `function isValid(s) {\n  const st = [], pair = { '(': ')', '[': ']', '{': '}' };\n  for (const ch of s) {\n    if (pair[ch]) st.push(pair[ch]);\n    else if (st.pop() !== ch) return false;\n  }\n  return st.length === 0;\n}`,
      cpp: `class Solution {\npublic:\n    bool isValid(string s) {\n        stack<char> st;\n        for (char c : s) {\n            if (c == '(') st.push(')');\n            else if (c == '[') st.push(']');\n            else if (c == '{') st.push('}');\n            else if (st.empty() || st.top() != c) return false;\n            else st.pop();\n        }\n        return st.empty();\n    }\n};`,
      py: `class Solution:\n    def isValid(self, s: str) -> bool:\n        st, pair = [], {'(': ')', '[': ']', '{': '}'}\n        for c in s:\n            if c in pair: st.append(pair[c])\n            elif not st or st.pop() != c: return False\n        return not st`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: ['()[]{}'], expected: true },
      { args: ['(]'], expected: false },
      { args: ['({[]})'], expected: true },
      { args: ['('], expected: false },
    ],
  },
  {
    id: 155,
    slug: 'min-stack',
    title: '最小栈',
    enTitle: 'Min Stack',
    categoryId: 'stack',
    categoryName: '栈',
    difficulty: 'medium',
    statement:
      '设计一个支持 push、pop、top 操作，并能在常数时间 O(1) 内检索到最小元素的栈 MinStack（push(val)、pop()、top()、getMin()）。',
    examples: [
      {
        input: '["MinStack","push","push","push","getMin","pop","top","getMin"], [[],[-2],[0],[-3],[],[],[],[]]',
        output: '[null,null,null,null,-3,null,0,-2]',
      },
    ],
    funcName: 'MinStack',
    starterCode: {
      js: `class MinStack {\n  constructor() {}\n  push(val) {}\n  pop() {}\n  top() {}\n  getMin() {}\n}`,
      cpp: `class MinStack {\npublic:\n    MinStack() {}\n    void push(int val) {}\n    void pop() {}\n    int top() { return 0; }\n    int getMin() { return 0; }\n};`,
      py: `class MinStack:\n    def __init__(self): pass\n    def push(self, val: int) -> None: pass\n    def pop(self) -> None: pass\n    def top(self) -> int: pass\n    def getMin(self) -> int: pass`,
    },
    hint: '辅助最小栈（或单栈存 [val, curMin] 二元组）：每次入栈同步记录当前栈内最小值。全部操作 O(1)。',
    solution: {
      approach: '每个栈帧同时保存数值与截至当前的最小值 [val, curMin]，getMin 直接读取栈顶元素的第二项即可 O(1) 返回。',
      complexity: '全部操作 时间 O(1) · 空间 O(n)',
      js: `class MinStack {\n  constructor() {\n    this.st = [];\n  }\n  push(val) {\n    const m = this.st.length ? Math.min(val, this.st[this.st.length - 1][1]) : val;\n    this.st.push([val, m]);\n  }\n  pop() {\n    this.st.pop();\n  }\n  top() {\n    return this.st[this.st.length - 1][0];\n  }\n  getMin() {\n    return this.st[this.st.length - 1][1];\n  }\n}`,
      cpp: `class MinStack {\n    stack<pair<int,int>> st;\npublic:\n    void push(int v) { st.push({v, st.empty() ? v : min(v, st.top().second)}); }\n    void pop() { st.pop(); }\n    int top() { return st.top().first; }\n    int getMin() { return st.top().second; }\n};`,
      py: `class MinStack:\n    def __init__(self): self.st = []\n    def push(self, val: int) -> None:\n        m = min(val, self.st[-1][1]) if self.st else val\n        self.st.append((val, m))\n    def pop(self) -> None: self.st.pop()\n    def top(self) -> int: return self.st[-1][0]\n    def getMin(self) -> int: return self.st[-1][1]`,
    },
    judgeKind: 'class-ops',
    testCases: [
      {
        args: [
          {
            ops: ['MinStack', 'push', 'push', 'push', 'getMin', 'pop', 'top', 'getMin'],
            vals: [[], [-2], [0], [-3], [], [], [], []],
          },
        ],
        expected: [null, null, null, null, -3, null, 0, -2],
      },
      {
        args: [
          {
            ops: ['MinStack', 'push', 'push', 'getMin', 'pop', 'getMin'],
            vals: [[], [2], [1], [], [], []],
          },
        ],
        expected: [null, null, null, 1, null, 2],
      },
      {
        args: [
          {
            ops: ['MinStack', 'push', 'push', 'push', 'getMin', 'pop', 'getMin'],
            vals: [[], [0], [1], [0], [], [], []],
          },
        ],
        expected: [null, null, null, null, 0, null, 0],
      },
    ],
  },
  {
    id: 394,
    slug: 'decode-string',
    title: '字符串解码',
    enTitle: 'Decode String',
    categoryId: 'stack',
    categoryName: '栈',
    difficulty: 'medium',
    statement:
      '给定一个经过编码的字符串，返回它解码后的字符串。编码规则为 k[encoded_string]，表示其中方括号内部的 encoded_string 正好重复 k 次（支持多层嵌套）。\n约束：1 <= s.length <= 30。',
    examples: [
      { input: 's = "3[a]2[bc]"', output: '"aaabcbc"' },
      { input: 's = "3[a2[c]]"', output: '"accaccacc"' },
    ],
    funcName: 'decodeString',
    starterCode: {
      js: `function decodeString(s) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    string decodeString(string s) {\n        \n    }\n};`,
      py: `class Solution:\n    def decodeString(self, s: str) -> str:\n        pass`,
    },
    hint: '栈存外层上下文 [prevStr, repeatCount]：遇 "[" 压栈并重置，遇 "]" 弹栈拼接 prevStr + cur.repeat(k)。时间 O(输出长度)。',
    solution: {
      approach: '维护当前累积字符串 cur 与当前倍率 num。遇到 "[" 将 (cur, num) 入栈并清空；遇到 "]" 弹出外层状态并把 cur 重复对应次数接回外层。',
      complexity: '时间 O(|输出|) · 空间 O(|输出|)',
      js: `function decodeString(s) {\n  const st = [];\n  let cur = '', num = 0;\n  for (const ch of s) {\n    if (ch >= '0' && ch <= '9') {\n      num = num * 10 + Number(ch);\n    } else if (ch === '[') {\n      st.push([cur, num]);\n      cur = ''; num = 0;\n    } else if (ch === ']') {\n      const [prev, k] = st.pop();\n      cur = prev + cur.repeat(k);\n    } else {\n      cur += ch;\n    }\n  }\n  return cur;\n}`,
      cpp: `class Solution {\npublic:\n    string decodeString(string s) {\n        stack<pair<string,int>> st;\n        string cur; int num = 0;\n        for (char c : s) {\n            if (isdigit(c)) num = num * 10 + (c - '0');\n            else if (c == '[') { st.push({cur, num}); cur.clear(); num = 0; }\n            else if (c == ']') { auto [prev, k] = st.top(); st.pop(); string t; while (k--) t += cur; cur = prev + t; }\n            else cur.push_back(c);\n        }\n        return cur;\n    }\n};`,
      py: `class Solution:\n    def decodeString(self, s: str) -> str:\n        st, cur, num = [], '', 0\n        for c in s:\n            if c.isdigit(): num = num * 10 + int(c)\n            elif c == '[': st.append((cur, num)); cur, num = '', 0\n            elif c == ']': prev, k = st.pop(); cur = prev + cur * k\n            else: cur += c\n        return cur`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: ['3[a]2[bc]'], expected: 'aaabcbc' },
      { args: ['3[a2[c]]'], expected: 'accaccacc' },
      { args: ['2[abc]3[cd]ef'], expected: 'abcabccdcdcdef' },
    ],
  },
  {
    id: 739,
    slug: 'daily-temperatures',
    title: '每日温度',
    enTitle: 'Daily Temperatures',
    categoryId: 'stack',
    categoryName: '栈',
    difficulty: 'medium',
    statement:
      '给定一个整数数组 temperatures 表示每天的温度，返回一个数组 answer，其中 answer[i] 是指对于第 i 天，下一个更高温度出现在几天后。如果气温在这之后都不会升高，请在该位置用 0 来代替。\n约束：1 <= temperatures.length <= 10^5。',
    examples: [
      { input: 'temperatures = [73,74,75,71,69,72,76,73]', output: '[1,1,4,2,1,1,0,0]' },
      { input: 'temperatures = [30,40,50,60]', output: '[1,1,1,0]' },
    ],
    funcName: 'dailyTemperatures',
    starterCode: {
      js: `function dailyTemperatures(temperatures) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    vector<int> dailyTemperatures(vector<int>& temperatures) {\n        \n    }\n};`,
      py: `class Solution:\n    def dailyTemperatures(self, temperatures: List[int]) -> List[int]:\n        pass`,
    },
    hint: '单调递减栈存下标：当今天温度高于栈顶那天的温度时，弹出栈顶 idx 并填答案 ans[idx] = i - idx。时间 O(n)。',
    solution: {
      approach: '维护栈底到栈顶温度单调递减的下标栈。每遇到更高温度就循环弹栈结算等待天数，每下标最多入栈出栈各一次。',
      complexity: '时间 O(n) · 空间 O(n)',
      js: `function dailyTemperatures(temperatures) {\n  const n = temperatures.length;\n  const ans = new Array(n).fill(0), st = [];\n  for (let i = 0; i < n; i++) {\n    while (st.length && temperatures[i] > temperatures[st[st.length - 1]]) {\n      const idx = st.pop();\n      ans[idx] = i - idx;\n    }\n    st.push(i);\n  }\n  return ans;\n}`,
      cpp: `class Solution {\npublic:\n    vector<int> dailyTemperatures(vector<int>& t) {\n        int n = t.size(); vector<int> ans(n, 0); stack<int> st;\n        for (int i = 0; i < n; ++i) {\n            while (!st.empty() && t[i] > t[st.top()]) { int j = st.top(); st.pop(); ans[j] = i - j; }\n            st.push(i);\n        }\n        return ans;\n    }\n};`,
      py: `class Solution:\n    def dailyTemperatures(self, temperatures: List[int]) -> List[int]:\n        ans, st = [0] * len(temperatures), []\n        for i, x in enumerate(temperatures):\n            while st and x > temperatures[st[-1]]:\n                j = st.pop(); ans[j] = i - j\n            st.append(i)\n        return ans`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[73, 74, 75, 71, 69, 72, 76, 73]], expected: [1, 1, 4, 2, 1, 1, 0, 0] },
      { args: [[30, 40, 50, 60]], expected: [1, 1, 1, 0] },
      { args: [[30, 60, 90]], expected: [1, 1, 0] },
    ],
  },
  {
    id: 84,
    slug: 'largest-rectangle-in-histogram',
    title: '柱状图中最大的矩形',
    enTitle: 'Largest Rectangle in Histogram',
    categoryId: 'stack',
    categoryName: '栈',
    difficulty: 'hard',
    statement:
      '给定 n 个非负整数，用来表示柱状图中各个柱子的高度。每个柱子彼此相邻，且宽度为 1。求在该柱状图中，能够勾勒出来的矩形的最大面积。\n约束：1 <= heights.length <= 10^5。',
    examples: [
      { input: 'heights = [2,1,5,6,2,3]', output: '10', explanation: '高度为 5、6 的两根柱子构成 5 * 2 = 10。' },
      { input: 'heights = [2,4]', output: '4' },
    ],
    funcName: 'largestRectangleArea',
    starterCode: {
      js: `function largestRectangleArea(heights) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int largestRectangleArea(vector<int>& heights) {\n        \n    }\n};`,
      py: `class Solution:\n    def largestRectangleArea(self, heights: List[int]) -> int:\n        pass`,
    },
    hint: '单调递增栈 + 末尾追加 0 哨兵：弹出柱子 h 时，右边界为当前 i，左边界为新栈顶（栈空为 -1）。时间 O(n)。',
    solution: {
      approach: '维护高度单调递增下标栈。遍历至 n（末尾虚拟高度 0 强制清空栈）：遇更矮柱子时弹出栈顶作为矩形高，宽为 i - (新栈顶) - 1。',
      complexity: '时间 O(n) · 空间 O(n)',
      js: `function largestRectangleArea(heights) {\n  const st = [];\n  let ans = 0;\n  for (let i = 0; i <= heights.length; i++) {\n    const curH = i === heights.length ? 0 : heights[i];\n    while (st.length && heights[st[st.length - 1]] > curH) {\n      const h = heights[st.pop()];\n      const w = st.length ? i - st[st.length - 1] - 1 : i;\n      ans = Math.max(ans, h * w);\n    }\n    st.push(i);\n  }\n  return ans;\n}`,
      cpp: `class Solution {\npublic:\n    int largestRectangleArea(vector<int>& a) {\n        stack<int> st; int ans = 0, n = a.size();\n        for (int i = 0; i <= n; ++i) {\n            int ch = i == n ? 0 : a[i];\n            while (!st.empty() && a[st.top()] > ch) {\n                int h = a[st.top()]; st.pop();\n                int w = st.empty() ? i : i - st.top() - 1;\n                ans = max(ans, h * w);\n            }\n            st.push(i);\n        }\n        return ans;\n    }\n};`,
      py: `class Solution:\n    def largestRectangleArea(self, heights: List[int]) -> int:\n        st, ans = [], 0\n        for i, ch in enumerate(heights + [0]):\n            while st and heights[st[-1]] > ch:\n                h = heights[st.pop()]\n                w = i - st[-1] - 1 if st else i\n                ans = max(ans, h * w)\n            st.append(i)\n        return ans`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[2, 1, 5, 6, 2, 3]], expected: 10 },
      { args: [[2, 4]], expected: 4 },
      { args: [[2, 1, 2]], expected: 3 },
    ],
  },

  // ======================== 13. 堆 (3 题) ========================
  {
    id: 215,
    slug: 'kth-largest-element-in-an-array',
    title: '数组中的第K个最大元素',
    enTitle: 'Kth Largest Element in an Array',
    categoryId: 'heap',
    categoryName: '堆',
    difficulty: 'medium',
    statement:
      '给定整数数组 nums 和整数 k，请返回数组中第 k 个最大的元素（排序后的第 k 个最大元素，并非第 k 个不同元素）。设计并实现时间复杂度为 O(n) 的算法。\n约束：1 <= k <= nums.length <= 10^5。',
    examples: [
      { input: 'nums = [3,2,1,5,6,4], k = 2', output: '5' },
      { input: 'nums = [3,2,3,1,2,4,5,5,6], k = 4', output: '4' },
    ],
    funcName: 'findKthLargest',
    starterCode: {
      js: `function findKthLargest(nums, k) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int findKthLargest(vector<int>& nums, int k) {\n        \n    }\n};`,
      py: `class Solution:\n    def findKthLargest(self, nums: List[int], k: int) -> int:\n        pass`,
    },
    hint: '三路快选（Quickselect）防大量重复元素退化，或维护大小为 k 的最小堆。期望时间 O(n)。',
    solution: {
      approach: '采用三路划分快速选择：随机选枢轴将区间分为大于、等于、小于三段，直接根据 k 落入哪一段递归，即便全相同元素也是 O(n)。',
      complexity: '期望时间 O(n) · 空间 O(log n)',
      js: `function findKthLargest(nums, k) {\n  const quickSelect = (arr, targetK) => {\n    const pivot = arr[arr.length >> 1];\n    const big = [], eq = [], small = [];\n    for (const x of arr) {\n      if (x > pivot) big.push(x);\n      else if (x < pivot) small.push(x);\n      else eq.push(x);\n    }\n    if (targetK <= big.length) return quickSelect(big, targetK);\n    if (targetK <= big.length + eq.length) return pivot;\n    return quickSelect(small, targetK - big.length - eq.length);\n  };\n  return quickSelect(nums, k);\n}`,
      cpp: `class Solution {\npublic:\n    int findKthLargest(vector<int>& nums, int k) {\n        nth_element(nums.begin(), nums.begin() + k - 1, nums.end(), greater<int>());\n        return nums[k - 1];\n    }\n};`,
      py: `class Solution:\n    def findKthLargest(self, nums: List[int], k: int) -> int:\n        return heapq.nlargest(k, nums)[-1]`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[3, 2, 1, 5, 6, 4], 2], expected: 5 },
      { args: [[3, 2, 3, 1, 2, 4, 5, 5, 6], 4], expected: 4 },
      { args: [[1], 1], expected: 1 },
    ],
  },
  {
    id: 347,
    slug: 'top-k-frequent-elements',
    title: '前 K 个高频元素',
    enTitle: 'Top K Frequent Elements',
    categoryId: 'heap',
    categoryName: '堆',
    difficulty: 'medium',
    statement:
      '给你一个整数数组 nums 和一个整数 k，请你返回其中出现频率前 k 高的元素。你可以按任意顺序返回答案。进阶：时间复杂度优于 O(n log n)。\n约束：1 <= nums.length <= 10^5。',
    examples: [
      { input: 'nums = [1,1,1,2,2,3], k = 2', output: '[1,2]' },
      { input: 'nums = [1], k = 1', output: '[1]' },
    ],
    funcName: 'topKFrequent',
    starterCode: {
      js: `function topKFrequent(nums, k) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    vector<int> topKFrequent(vector<int>& nums, int k) {\n        \n    }\n};`,
      py: `class Solution:\n    def topKFrequent(self, nums: List[int], k: int) -> List[int]:\n        pass`,
    },
    hint: '哈希计数 + 桶排序（按频次建 0..n 桶，从高频向低频收集前 k 个），做到线性时间 O(n)。',
    solution: {
      approach: '先用 Map 统计各数字频次，再建立长度为 n + 1 的频次桶数组 buckets[freq].push(num)，从高到低依次取出前 k 个元素。',
      complexity: '时间 O(n) · 空间 O(n)',
      js: `function topKFrequent(nums, k) {\n  const freq = new Map();\n  for (const x of nums) freq.set(x, (freq.get(x) || 0) + 1);\n  const buckets = Array.from({ length: nums.length + 1 }, () => []);\n  for (const [num, c] of freq) buckets[c].push(num);\n  const res = [];\n  for (let c = buckets.length - 1; c >= 0 && res.length < k; c--) {\n    for (const num of buckets[c]) {\n      res.push(num);\n      if (res.length === k) break;\n    }\n  }\n  return res;\n}`,
      cpp: `class Solution {\npublic:\n    vector<int> topKFrequent(vector<int>& nums, int k) {\n        unordered_map<int,int> cnt; for (int x : nums) ++cnt[x];\n        vector<vector<int>> b(nums.size() + 1);\n        for (auto& [x, c] : cnt) b[c].push_back(x);\n        vector<int> res;\n        for (int c = nums.size(); c >= 0 && (int)res.size() < k; --c)\n            for (int x : b[c]) { res.push_back(x); if ((int)res.size() == k) break; }\n        return res;\n    }\n};`,
      py: `class Solution:\n    def topKFrequent(self, nums: List[int], k: int) -> List[int]:\n        return [x for x, _ in Counter(nums).most_common(k)]`,
    },
    judgeKind: 'unordered-array',
    testCases: [
      { args: [[1, 1, 1, 2, 2, 3], 2], expected: [1, 2] },
      { args: [[1], 1], expected: [1] },
      { args: [[4, 1, -1, 2, -1, 2, 3], 2], expected: [-1, 2] },
    ],
  },
  {
    id: 295,
    slug: 'find-median-from-data-stream',
    title: '数据流的中位数',
    enTitle: 'Find Median from Data Stream',
    categoryId: 'heap',
    categoryName: '堆',
    difficulty: 'hard',
    statement:
      '设计一个支持以下两种操作的数据结构 MedianFinder：\n- addNum(num) 从数据流中添加一个整数；\n- findMedian() 返回目前所有元素的中位数（偶数个时取中间两数平均值）。',
    examples: [
      {
        input: '["MedianFinder","addNum","addNum","findMedian","addNum","findMedian"], [[],[1],[2],[],[3],[]]',
        output: '[null,null,null,1.5,null,2]',
      },
    ],
    funcName: 'MedianFinder',
    starterCode: {
      js: `class MedianFinder {\n  constructor() {}\n  addNum(num) {}\n  findMedian() {}\n}`,
      cpp: `class MedianFinder {\npublic:\n    MedianFinder() {}\n    void addNum(int num) {}\n    double findMedian() { return 0; }\n};`,
      py: `class MedianFinder:\n    def __init__(self): pass\n    def addNum(self, num: int) -> None: pass\n    def findMedian(self) -> float: pass`,
    },
    hint: '对顶堆（大根堆存较小一半，小根堆存较大一半），保持两堆大小差 <= 1，插入 O(log n)，查中位数 O(1)。',
    solution: {
      approach: '维护左半最大堆 lo 与右半最小堆 hi，保证 lo.size === hi.size 或 lo.size === hi.size + 1。新数先入 lo 再把 lo 堆顶移入 hi，失衡时回移。',
      complexity: 'addNum O(log n) · findMedian O(1)',
      js: `class MedianFinder {\n  constructor() {\n    this.lo = []; // max-heap (store negated or custom cmp)\n    this.hi = []; // min-heap\n  }\n  _push(h, x, cmp) {\n    h.push(x);\n    let i = h.length - 1;\n    while (i > 0) {\n      const p = (i - 1) >> 1;\n      if (cmp(h[i], h[p])) { [h[i], h[p]] = [h[p], h[i]]; i = p; } else break;\n    }\n  }\n  _pop(h, cmp) {\n    const top = h[0], last = h.pop();\n    if (h.length) {\n      h[0] = last;\n      let i = 0;\n      while (true) {\n        let best = i, l = 2 * i + 1, r = 2 * i + 2;\n        if (l < h.length && cmp(h[l], h[best])) best = l;\n        if (r < h.length && cmp(h[r], h[best])) best = r;\n        if (best === i) break;\n        [h[i], h[best]] = [h[best], h[i]]; i = best;\n      }\n    }\n    return top;\n  }\n  addNum(num) {\n    const maxCmp = (a, b) => a > b, minCmp = (a, b) => a < b;\n    this._push(this.lo, num, maxCmp);\n    this._push(this.hi, this._pop(this.lo, maxCmp), minCmp);\n    if (this.hi.length > this.lo.length) {\n      this._push(this.lo, this._pop(this.hi, minCmp), maxCmp);\n    }\n  }\n  findMedian() {\n    return this.lo.length > this.hi.length ? this.lo[0] : (this.lo[0] + this.hi[0]) / 2;\n  }\n}`,
      cpp: `class MedianFinder {\n    priority_queue<int> lo;\n    priority_queue<int, vector<int>, greater<int>> hi;\npublic:\n    void addNum(int num) {\n        lo.push(num); hi.push(lo.top()); lo.pop();\n        if (hi.size() > lo.size()) { lo.push(hi.top()); hi.pop(); }\n    }\n    double findMedian() { return lo.size() > hi.size() ? lo.top() : (lo.top() + hi.top()) / 2.0; }\n};`,
      py: `class MedianFinder:\n    def __init__(self): self.lo, self.hi = [], []\n    def addNum(self, num: int) -> None:\n        heapq.heappush(self.lo, -num)\n        heapq.heappush(self.hi, -heapq.heappop(self.lo))\n        if len(self.hi) > len(self.lo): heapq.heappush(self.lo, -heapq.heappop(self.hi))\n    def findMedian(self) -> float:\n        return -self.lo[0] if len(self.lo) > len(self.hi) else (-self.lo[0] + self.hi[0]) / 2`,
    },
    judgeKind: 'class-ops',
    judgeMeta: { floatTolerance: 1e-5 },
    testCases: [
      {
        args: [
          {
            ops: ['MedianFinder', 'addNum', 'addNum', 'findMedian', 'addNum', 'findMedian'],
            vals: [[], [1], [2], [], [3], []],
          },
        ],
        expected: [null, null, null, 1.5, null, 2],
      },
      {
        args: [
          {
            ops: ['MedianFinder', 'addNum', 'findMedian', 'addNum', 'findMedian', 'addNum', 'findMedian'],
            vals: [[], [-1], [], [-2], [], [-3], []],
          },
        ],
        expected: [null, null, -1, null, -1.5, null, -2],
      },
      {
        args: [
          {
            ops: ['MedianFinder', 'addNum', 'addNum', 'addNum', 'addNum', 'findMedian'],
            vals: [[], [6], [10], [2], [6], []],
          },
        ],
        expected: [null, null, null, null, null, 6],
      },
    ],
  },

  // ======================== 14. 贪心与动态规划 (14 题) ========================
  {
    id: 121,
    slug: 'best-time-to-buy-and-sell-stock',
    title: '买卖股票的最佳时机',
    enTitle: 'Best Time to Buy and Sell Stock',
    categoryId: 'greedy-dp',
    categoryName: '贪心与动态规划',
    difficulty: 'easy',
    statement:
      '给定一个数组 prices，它的第 i 个元素 prices[i] 表示一支给定股票第 i 天的价格。你只能选择某一天买入这只股票，并选择在未来的某一个不同的日子卖出该股票。返回你可以从这笔交易中获取的最大利润，不能盈利则返回 0。\n约束：1 <= prices.length <= 10^5。',
    examples: [
      { input: 'prices = [7,1,5,3,6,4]', output: '5', explanation: '第 2 天价格 1 买入，第 5 天价格 6 卖出。' },
      { input: 'prices = [7,6,4,3,1]', output: '0' },
    ],
    funcName: 'maxProfit',
    starterCode: {
      js: `function maxProfit(prices) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int maxProfit(vector<int>& prices) {\n        \n    }\n};`,
      py: `class Solution:\n    def maxProfit(self, prices: List[int]) -> int:\n        pass`,
    },
    hint: '一次遍历维护历史最低买入价 minPrice，每天计算当日卖出利润 p - minPrice 更新最大值。时间 O(n)。',
    solution: {
      approach: '贪心记录迄今为止遇到的最低股价，在每一天尝试以历史最低价买入并在当天卖出，取最大差价即可。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function maxProfit(prices) {\n  let minP = Infinity, ans = 0;\n  for (const p of prices) {\n    if (p < minP) minP = p;\n    else if (p - minP > ans) ans = p - minP;\n  }\n  return ans;\n}`,
      cpp: `class Solution {\npublic:\n    int maxProfit(vector<int>& prices) {\n        int mn = INT_MAX, ans = 0;\n        for (int p : prices) { mn = min(mn, p); ans = max(ans, p - mn); }\n        return ans;\n    }\n};`,
      py: `class Solution:\n    def maxProfit(self, prices: List[int]) -> int:\n        mn, ans = float('inf'), 0\n        for p in prices: mn = min(mn, p); ans = max(ans, p - mn)\n        return ans`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[7, 1, 5, 3, 6, 4]], expected: 5 },
      { args: [[7, 6, 4, 3, 1]], expected: 0 },
      { args: [[2, 4, 1]], expected: 2 },
    ],
  },
  {
    id: 55,
    slug: 'jump-game',
    title: '跳跃游戏',
    enTitle: 'Jump Game',
    categoryId: 'greedy-dp',
    categoryName: '贪心与动态规划',
    difficulty: 'medium',
    statement:
      '给你一个非负整数数组 nums，你最初位于数组的第一个下标。数组中的每个元素代表你在该位置可以跳跃的最大长度。判断你是否能够到达最后一个下标，如果可以返回 true，否则返回 false。\n约束：1 <= nums.length <= 10^4。',
    examples: [
      { input: 'nums = [2,3,1,1,4]', output: 'true' },
      { input: 'nums = [3,2,1,0,4]', output: 'false' },
    ],
    funcName: 'canJump',
    starterCode: {
      js: `function canJump(nums) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    bool canJump(vector<int>& nums) {\n        \n    }\n};`,
      py: `class Solution:\n    def canJump(self, nums: List[int]) -> bool:\n        pass`,
    },
    hint: '贪心维护当前能到达的最远下标 maxReach：若遍历到 i > maxReach 则中断失败。时间 O(n)，空间 O(1)。',
    solution: {
      approach: '实时更新最远可达边界 far = max(far, i + nums[i])。只要当前位置 i 超过了 far 说明无法跨越空隙；若 far 覆盖末尾即成功。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function canJump(nums) {\n  let far = 0;\n  for (let i = 0; i < nums.length; i++) {\n    if (i > far) return false;\n    far = Math.max(far, i + nums[i]);\n  }\n  return true;\n}`,
      cpp: `class Solution {\npublic:\n    bool canJump(vector<int>& nums) {\n        int far = 0;\n        for (int i = 0; i < (int)nums.size(); ++i) { if (i > far) return false; far = max(far, i + nums[i]); }\n        return true;\n    }\n};`,
      py: `class Solution:\n    def canJump(self, nums: List[int]) -> bool:\n        far = 0\n        for i, x in enumerate(nums):\n            if i > far: return False\n            far = max(far, i + x)\n        return True`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[2, 3, 1, 1, 4]], expected: true },
      { args: [[3, 2, 1, 0, 4]], expected: false },
      { args: [[0]], expected: true },
    ],
  },
  {
    id: 45,
    slug: 'jump-game-ii',
    title: '跳跃游戏 II',
    enTitle: 'Jump Game II',
    categoryId: 'greedy-dp',
    categoryName: '贪心与动态规划',
    difficulty: 'medium',
    statement:
      '给定一个长度为 n 的 0 索引整数数组 nums，初始位置为 nums[0]，每个元素 nums[i] 表示从索引 i 向前跳转的最大长度。返回到达 nums[n - 1] 的最小跳跃次数（题目保证一定可以到达）。\n约束：1 <= nums.length <= 10^4。',
    examples: [
      { input: 'nums = [2,3,1,1,4]', output: '2' },
      { input: 'nums = [2,3,0,1,4]', output: '2' },
    ],
    funcName: 'jump',
    starterCode: {
      js: `function jump(nums) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int jump(vector<int>& nums) {\n        \n    }\n};`,
      py: `class Solution:\n    def jump(self, nums: List[int]) -> int:\n        pass`,
    },
    hint: '贪心分层边界：维护当前这一跳的右边界 curEnd 与下一跳最远可达 nextEnd，走到 curEnd 时步数加 1。时间 O(n)。',
    solution: {
      approach: '在 [0..n-2] 上遍历，不断更新下一跳可触及的最远距离 far。每当索引到达当前步边界 end 时必须再跳一步，令 steps++ 且 end = far。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function jump(nums) {\n  let steps = 0, end = 0, far = 0;\n  for (let i = 0; i < nums.length - 1; i++) {\n    far = Math.max(far, i + nums[i]);\n    if (i === end) { steps++; end = far; }\n  }\n  return steps;\n}`,
      cpp: `class Solution {\npublic:\n    int jump(vector<int>& nums) {\n        int steps = 0, end = 0, far = 0;\n        for (int i = 0; i < (int)nums.size() - 1; ++i) {\n            far = max(far, i + nums[i]);\n            if (i == end) { ++steps; end = far; }\n        }\n        return steps;\n    }\n};`,
      py: `class Solution:\n    def jump(self, nums: List[int]) -> int:\n        steps = end = far = 0\n        for i in range(len(nums) - 1):\n            far = max(far, i + nums[i])\n            if i == end: steps += 1; end = far\n        return steps`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[2, 3, 1, 1, 4]], expected: 2 },
      { args: [[2, 3, 0, 1, 4]], expected: 2 },
      { args: [[0]], expected: 0 },
    ],
  },
  {
    id: 763,
    slug: 'partition-labels',
    title: '划分字母区间',
    enTitle: 'Partition Labels',
    categoryId: 'greedy-dp',
    categoryName: '贪心与动态规划',
    difficulty: 'medium',
    statement:
      '给你一个字符串 s。我们要把这个字符串划分为尽可能多的片段，同一字母最多出现在一个片段中。返回一个表示每个字符串片段的长度的列表。\n约束：1 <= s.length <= 500，仅含小写英文字母。',
    examples: [
      { input: 's = "ababcbacadefegdehijhklij"', output: '[9,7,8]' },
      { input: 's = "eccbbbbdec"', output: '[10]' },
    ],
    funcName: 'partitionLabels',
    starterCode: {
      js: `function partitionLabels(s) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    vector<int> partitionLabels(string s) {\n        \n    }\n};`,
      py: `class Solution:\n    def partitionLabels(self, s: str) -> List[int]:\n        pass`,
    },
    hint: '先记录每个字母最后出现的下标 last[ch]，遍历维护当前片段最远右边界 end，当 i === end 时立刻切分。时间 O(n)。',
    solution: {
      approach: '第一遍记录各字符最后出现位置；第二遍扫描维护当前片段必须延伸到的最右下标 end = max(end, last[s[i]])，一旦 i === end 即可截断。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function partitionLabels(s) {\n  const last = new Int32Array(26);\n  for (let i = 0; i < s.length; i++) last[s.charCodeAt(i) - 97] = i;\n  const res = [];\n  let start = 0, end = 0;\n  for (let i = 0; i < s.length; i++) {\n    end = Math.max(end, last[s.charCodeAt(i) - 97]);\n    if (i === end) { res.push(end - start + 1); start = i + 1; }\n  }\n  return res;\n}`,
      cpp: `class Solution {\npublic:\n    vector<int> partitionLabels(string s) {\n        int last[26]{}; for (int i = 0; i < (int)s.size(); ++i) last[s[i]-'a'] = i;\n        vector<int> res; int st = 0, ed = 0;\n        for (int i = 0; i < (int)s.size(); ++i) {\n            ed = max(ed, last[s[i]-'a']);\n            if (i == ed) { res.push_back(ed - st + 1); st = i + 1; }\n        }\n        return res;\n    }\n};`,
      py: `class Solution:\n    def partitionLabels(self, s: str) -> List[int]:\n        last = {c: i for i, c in enumerate(s)}\n        res, st, ed = [], 0, 0\n        for i, c in enumerate(s):\n            ed = max(ed, last[c])\n            if i == ed: res.append(ed - st + 1); st = i + 1\n        return res`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: ['ababcbacadefegdehijhklij'], expected: [9, 7, 8] },
      { args: ['eccbbbbdec'], expected: [10] },
      { args: ['abc'], expected: [1, 1, 1] },
    ],
  },
  {
    id: 70,
    slug: 'climbing-stairs',
    title: '爬楼梯',
    enTitle: 'Climbing Stairs',
    categoryId: 'greedy-dp',
    categoryName: '贪心与动态规划',
    difficulty: 'easy',
    statement:
      '假设你正在爬楼梯。需要 n 阶你才能到达楼顶。每次你可以爬 1 或 2 个台阶。你有多少种不同的方法可以爬到楼顶呢？\n约束：1 <= n <= 45。',
    examples: [
      { input: 'n = 2', output: '2' },
      { input: 'n = 3', output: '3' },
    ],
    funcName: 'climbStairs',
    starterCode: {
      js: `function climbStairs(n) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int climbStairs(int n) {\n        \n    }\n};`,
      py: `class Solution:\n    def climbStairs(self, n: int) -> int:\n        pass`,
    },
    hint: '斐波那契滚动 DP：dp[i] = dp[i-1] + dp[i-2]，仅需两个变量滚动递推。时间 O(n)，空间 O(1)。',
    solution: {
      approach: '到达第 n 阶的方法数等于从第 n-1 阶跨 1 步与从第 n-2 阶跨 2 步的方法数之和，用滚动变量 a, b 迭代计算即可。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function climbStairs(n) {\n  let a = 1, b = 1;\n  for (let i = 2; i <= n; i++) [a, b] = [b, a + b];\n  return b;\n}`,
      cpp: `class Solution {\npublic:\n    int climbStairs(int n) {\n        int a = 1, b = 1;\n        for (int i = 2; i <= n; ++i) { int c = a + b; a = b; b = c; }\n        return b;\n    }\n};`,
      py: `class Solution:\n    def climbStairs(self, n: int) -> int:\n        a, b = 1, 1\n        for _ in range(2, n + 1): a, b = b, a + b\n        return b`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [2], expected: 2 },
      { args: [3], expected: 3 },
      { args: [5], expected: 8 },
      { args: [1], expected: 1 },
    ],
  },
  {
    id: 118,
    slug: 'pascals-triangle',
    title: '杨辉三角',
    enTitle: "Pascal's Triangle",
    categoryId: 'greedy-dp',
    categoryName: '贪心与动态规划',
    difficulty: 'easy',
    statement:
      '给定一个非负整数 numRows，生成「杨辉三角」的前 numRows 行。在杨辉三角中，每个数是它左上方和右上方的数的和。\n约束：1 <= numRows <= 30。',
    examples: [
      { input: 'numRows = 5', output: '[[1],[1,1],[1,2,1],[1,3,3,1],[1,4,6,4,1]]' },
      { input: 'numRows = 1', output: '[[1]]' },
    ],
    funcName: 'generate',
    starterCode: {
      js: `function generate(numRows) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    vector<vector<int>> generate(int numRows) {\n        \n    }\n};`,
      py: `class Solution:\n    def generate(self, numRows: int) -> List[List[int]]:\n        pass`,
    },
    hint: '逐行递推：每行首尾为 1，中间元素 row[j] = prev[j-1] + prev[j]。时间 O(numRows^2)。',
    solution: {
      approach: '第 i 行长度为 i + 1 且初始化为 1，对于 1 <= j < i 的位置由上一行相邻两项相加得到。',
      complexity: '时间 O(numRows^2) · 空间 O(1)（不计输出）',
      js: `function generate(numRows) {\n  const res = [];\n  for (let i = 0; i < numRows; i++) {\n    const row = new Array(i + 1).fill(1);\n    for (let j = 1; j < i; j++) row[j] = res[i - 1][j - 1] + res[i - 1][j];\n    res.push(row);\n  }\n  return res;\n}`,
      cpp: `class Solution {\npublic:\n    vector<vector<int>> generate(int numRows) {\n        vector<vector<int>> res(numRows);\n        for (int i = 0; i < numRows; ++i) {\n            res[i].assign(i + 1, 1);\n            for (int j = 1; j < i; ++j) res[i][j] = res[i-1][j-1] + res[i-1][j];\n        }\n        return res;\n    }\n};`,
      py: `class Solution:\n    def generate(self, numRows: int) -> List[List[int]]:\n        res = []\n        for i in range(numRows):\n            row = [1] * (i + 1)\n            for j in range(1, i): row[j] = res[i-1][j-1] + res[i-1][j]\n            res.append(row)\n        return res`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [5], expected: [[1], [1, 1], [1, 2, 1], [1, 3, 3, 1], [1, 4, 6, 4, 1]] },
      { args: [1], expected: [[1]] },
      { args: [3], expected: [[1], [1, 1], [1, 2, 1]] },
    ],
  },
  {
    id: 198,
    slug: 'house-robber',
    title: '打家劫舍',
    enTitle: 'House Robber',
    categoryId: 'greedy-dp',
    categoryName: '贪心与动态规划',
    difficulty: 'medium',
    statement:
      '你是一个专业的小偷，计划偷窃沿街的房屋。每间房内都藏有一定的现金，但相邻的房屋不能在同一晚上被偷窃。给定非负整数数组 nums 代表每个房屋存放的金额，计算一夜之内能够偷窃到的最高金额。\n约束：1 <= nums.length <= 100。',
    examples: [
      { input: 'nums = [1,2,3,1]', output: '4' },
      { input: 'nums = [2,7,9,3,1]', output: '12' },
    ],
    funcName: 'rob',
    starterCode: {
      js: `function rob(nums) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int rob(vector<int>& nums) {\n        \n    }\n};`,
      py: `class Solution:\n    def rob(self, nums: List[int]) -> int:\n        pass`,
    },
    hint: '线性 DP：dp[i] = max(dp[i-1], dp[i-2] + nums[i])，可用两变量滚动优化至 O(1) 空间。时间 O(n)。',
    solution: {
      approach: '设 prev2 与 prev1 分别表示前两间和前一间为止能偷到的最高金额，当前间可选择不偷 (prev1) 或偷 (prev2 + x)。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function rob(nums) {\n  let prev2 = 0, prev1 = 0;\n  for (const x of nums) {\n    const cur = Math.max(prev1, prev2 + x);\n    prev2 = prev1;\n    prev1 = cur;\n  }\n  return prev1;\n}`,
      cpp: `class Solution {\npublic:\n    int rob(vector<int>& nums) {\n        int p2 = 0, p1 = 0;\n        for (int x : nums) { int c = max(p1, p2 + x); p2 = p1; p1 = c; }\n        return p1;\n    }\n};`,
      py: `class Solution:\n    def rob(self, nums: List[int]) -> int:\n        p2 = p1 = 0\n        for x in nums: p2, p1 = p1, max(p1, p2 + x)\n        return p1`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[1, 2, 3, 1]], expected: 4 },
      { args: [[2, 7, 9, 3, 1]], expected: 12 },
      { args: [[2, 1, 1, 2]], expected: 4 },
    ],
  },
  {
    id: 279,
    slug: 'perfect-squares',
    title: '完全平方数',
    enTitle: 'Perfect Squares',
    categoryId: 'greedy-dp',
    categoryName: '贪心与动态规划',
    difficulty: 'medium',
    statement:
      '给你一个整数 n，返回和为 n 的完全平方数的最少数量（完全平方数如 1, 4, 9, 16, ...）。\n约束：1 <= n <= 10^4。',
    examples: [
      { input: 'n = 12', output: '3', explanation: '12 = 4 + 4 + 4' },
      { input: 'n = 13', output: '2', explanation: '13 = 4 + 9' },
    ],
    funcName: 'numSquares',
    starterCode: {
      js: `function numSquares(n) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int numSquares(int n) {\n        \n    }\n};`,
      py: `class Solution:\n    def numSquares(self, n: int) -> int:\n        pass`,
    },
    hint: '完全背包 DP：dp[i] = min(dp[i], dp[i - j*j] + 1) 对所有 j*j <= i。时间 O(n√n)。',
    solution: {
      approach: '把 1, 4, 9, ... 视为可无限选取的物品，求解凑出容量 n 的最少物品数：对每个 i 枚举 j*j <= i 更新 dp[i]。',
      complexity: '时间 O(n√n) · 空间 O(n)',
      js: `function numSquares(n) {\n  const dp = new Int32Array(n + 1).fill(1e9);\n  dp[0] = 0;\n  for (let i = 1; i <= n; i++) {\n    for (let j = 1; j * j <= i; j++) {\n      dp[i] = Math.min(dp[i], dp[i - j * j] + 1);\n    }\n  }\n  return dp[n];\n}`,
      cpp: `class Solution {\npublic:\n    int numSquares(int n) {\n        vector<int> dp(n + 1, 1e9); dp[0] = 0;\n        for (int i = 1; i <= n; ++i)\n            for (int j = 1; j * j <= i; ++j) dp[i] = min(dp[i], dp[i - j * j] + 1);\n        return dp[n];\n    }\n};`,
      py: `class Solution:\n    def numSquares(self, n: int) -> int:\n        dp = [0] + [10**9] * n\n        for i in range(1, n + 1):\n            j = 1\n            while j * j <= i:\n                dp[i] = min(dp[i], dp[i - j * j] + 1); j += 1\n        return dp[n]`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [12], expected: 3 },
      { args: [13], expected: 2 },
      { args: [1], expected: 1 },
      { args: [16], expected: 1 },
    ],
  },
  {
    id: 322,
    slug: 'coin-change',
    title: '零钱兑换',
    enTitle: 'Coin Change',
    categoryId: 'greedy-dp',
    categoryName: '贪心与动态规划',
    difficulty: 'medium',
    statement:
      '给你一个整数数组 coins 表示不同面额的硬币，以及一个整数 amount 表示总金额。计算并返回可以凑成总金额所需的最少的硬币个数（每种硬币数量无限）。如果无法凑出则返回 -1。\n约束：1 <= coins.length <= 12，0 <= amount <= 10^4。',
    examples: [
      { input: 'coins = [1,2,5], amount = 11', output: '3', explanation: '11 = 5 + 5 + 1' },
      { input: 'coins = [2], amount = 3', output: '-1' },
    ],
    funcName: 'coinChange',
    starterCode: {
      js: `function coinChange(coins, amount) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int coinChange(vector<int>& coins, int amount) {\n        \n    }\n};`,
      py: `class Solution:\n    def coinChange(self, coins: List[int], amount: int) -> int:\n        pass`,
    },
    hint: '完全背包最值 DP：dp[0] = 0，其余初始化为 amount + 1；对每枚硬币 c 正序更新 dp[i] = min(dp[i], dp[i - c] + 1)。',
    solution: {
      approach: '设 dp[a] 为凑出金额 a 的最少硬币数，初始化为不可达值 amount + 1。依次遍历硬币面额正序松弛 dp，最终若仍 > amount 则返回 -1。',
      complexity: '时间 O(amount · |coins|) · 空间 O(amount)',
      js: `function coinChange(coins, amount) {\n  const dp = new Int32Array(amount + 1).fill(amount + 1);\n  dp[0] = 0;\n  for (const c of coins) {\n    for (let i = c; i <= amount; i++) {\n      dp[i] = Math.min(dp[i], dp[i - c] + 1);\n    }\n  }\n  return dp[amount] > amount ? -1 : dp[amount];\n}`,
      cpp: `class Solution {\npublic:\n    int coinChange(vector<int>& coins, int amount) {\n        vector<int> dp(amount + 1, amount + 1); dp[0] = 0;\n        for (int c : coins) for (int i = c; i <= amount; ++i) dp[i] = min(dp[i], dp[i - c] + 1);\n        return dp[amount] > amount ? -1 : dp[amount];\n    }\n};`,
      py: `class Solution:\n    def coinChange(self, coins: List[int], amount: int) -> int:\n        dp = [0] + [amount + 1] * amount\n        for c in coins:\n            for i in range(c, amount + 1): dp[i] = min(dp[i], dp[i - c] + 1)\n        return -1 if dp[amount] > amount else dp[amount]`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[1, 2, 5], 11], expected: 3 },
      { args: [[2], 3], expected: -1 },
      { args: [[1], 0], expected: 0 },
    ],
  },
  {
    id: 139,
    slug: 'word-break',
    title: '单词拆分',
    enTitle: 'Word Break',
    categoryId: 'greedy-dp',
    categoryName: '贪心与动态规划',
    difficulty: 'medium',
    statement:
      '给你一个字符串 s 和一个字符串列表 wordDict 作为字典。如果可以利用字典中出现的一个或多个单词拼接出 s（字典中单词可重复使用）则返回 true，否则返回 false。\n约束：1 <= s.length <= 300，1 <= wordDict.length <= 1000。',
    examples: [
      { input: 's = "leetcode", wordDict = ["leet","code"]', output: 'true' },
      { input: 's = "catsandog", wordDict = ["cats","dog","sand","and","cat"]', output: 'false' },
    ],
    funcName: 'wordBreak',
    starterCode: {
      js: `function wordBreak(s, wordDict) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    bool wordBreak(string s, vector<string>& wordDict) {\n        \n    }\n};`,
      py: `class Solution:\n    def wordBreak(self, s: str, wordDict: List[str]) -> bool:\n        pass`,
    },
    hint: 'DP：dp[i] 表示前 i 个字符能否拆分，若存在 j < i 使 dp[j] 为真且 s[j..i) 在字典 Set 中，则 dp[i] = true。',
    solution: {
      approach: '将字典放入 Set 并记录最长单词长度 maxLen。递推 dp[0] = true，对每个终点 i 向前枚举长度 1..maxLen 的后缀是否在字典中。',
      complexity: '时间 O(n · maxLen) · 空间 O(n + |dict|)',
      js: `function wordBreak(s, wordDict) {\n  const set = new Set(wordDict);\n  const maxLen = wordDict.reduce((m, w) => Math.max(m, w.length), 0);\n  const dp = new Array(s.length + 1).fill(false);\n  dp[0] = true;\n  for (let i = 1; i <= s.length; i++) {\n    for (let j = Math.max(0, i - maxLen); j < i; j++) {\n      if (dp[j] && set.has(s.slice(j, i))) { dp[i] = true; break; }\n    }\n  }\n  return dp[s.length];\n}`,
      cpp: `class Solution {\npublic:\n    bool wordBreak(string s, vector<string>& dict) {\n        unordered_set<string> st(dict.begin(), dict.end());\n        int n = s.size(); vector<bool> dp(n + 1, false); dp[0] = true;\n        for (int i = 1; i <= n; ++i)\n            for (int j = 0; j < i; ++j)\n                if (dp[j] && st.count(s.substr(j, i - j))) { dp[i] = true; break; }\n        return dp[n];\n    }\n};`,
      py: `class Solution:\n    def wordBreak(self, s: str, wordDict: List[str]) -> bool:\n        st = set(wordDict); dp = [True] + [False] * len(s)\n        for i in range(1, len(s) + 1):\n            dp[i] = any(dp[j] and s[j:i] in st for j in range(i))\n        return dp[-1]`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: ['leetcode', ['leet', 'code']], expected: true },
      { args: ['applepenapple', ['apple', 'pen']], expected: true },
      { args: ['catsandog', ['cats', 'dog', 'sand', 'and', 'cat']], expected: false },
    ],
  },
  {
    id: 300,
    slug: 'longest-increasing-subsequence',
    title: '最长递增子序列',
    enTitle: 'Longest Increasing Subsequence',
    categoryId: 'greedy-dp',
    categoryName: '贪心与动态规划',
    difficulty: 'medium',
    statement:
      '给你一个整数数组 nums，找到其中最长严格递增子序列的长度。子序列不要求连续，但必须保持原有相对顺序。进阶：O(n log n) 时间复杂度。\n约束：1 <= nums.length <= 2500。',
    examples: [
      { input: 'nums = [10,9,2,5,3,7,101,18]', output: '4', explanation: '最长递增子序列是 [2,3,7,101]，长度为 4。' },
      { input: 'nums = [0,1,0,3,2,3]', output: '4' },
    ],
    funcName: 'lengthOfLIS',
    starterCode: {
      js: `function lengthOfLIS(nums) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int lengthOfLIS(vector<int>& nums) {\n        \n    }\n};`,
      py: `class Solution:\n    def lengthOfLIS(self, nums: List[int]) -> int:\n        pass`,
    },
    hint: '贪心 + 二分（耐心排序）：维护数组 tails[k] 表示长度为 k+1 的递增子序列的最小结尾值，对每个 x 二分替换首个 >= x 的位置。时间 O(n log n)。',
    solution: {
      approach: '维护严格递增的 tails 数组。遍历每个数 x，用二分查找找到 tails 中第一个 >= x 的下标并替换之（若都小于 x 则追加到末尾），最终 tails.length 即 LIS 长度。',
      complexity: '时间 O(n log n) · 空间 O(n)',
      js: `function lengthOfLIS(nums) {\n  const tails = [];\n  for (const x of nums) {\n    let l = 0, r = tails.length;\n    while (l < r) {\n      const m = (l + r) >> 1;\n      if (tails[m] < x) l = m + 1;\n      else r = m;\n    }\n    tails[l] = x;\n  }\n  return tails.length;\n}`,
      cpp: `class Solution {\npublic:\n    int lengthOfLIS(vector<int>& nums) {\n        vector<int> tails;\n        for (int x : nums) {\n            auto it = lower_bound(tails.begin(), tails.end(), x);\n            if (it == tails.end()) tails.push_back(x); else *it = x;\n        }\n        return tails.size();\n    }\n};`,
      py: `from bisect import bisect_left\nclass Solution:\n    def lengthOfLIS(self, nums: List[int]) -> int:\n        tails = []\n        for x in nums:\n            i = bisect_left(tails, x)\n            if i == len(tails): tails.append(x)\n            else: tails[i] = x\n        return len(tails)`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[10, 9, 2, 5, 3, 7, 101, 18]], expected: 4 },
      { args: [[0, 1, 0, 3, 2, 3]], expected: 4 },
      { args: [[7, 7, 7, 7, 7]], expected: 1 },
    ],
  },
  {
    id: 152,
    slug: 'maximum-product-subarray',
    title: '乘积最大子数组',
    enTitle: 'Maximum Product Subarray',
    categoryId: 'greedy-dp',
    categoryName: '贪心与动态规划',
    difficulty: 'medium',
    statement:
      '给你一个整数数组 nums，请你找出数组中乘积最大的非空连续子数组（该子数组中至少包含一个数字），并返回该子数组所对应的乘积。\n约束：1 <= nums.length <= 2 * 10^4，-10 <= nums[i] <= 10。',
    examples: [
      { input: 'nums = [2,3,-2,4]', output: '6', explanation: '子数组 [2,3] 有最大乘积 6。' },
      { input: 'nums = [-2,0,-1]', output: '0' },
    ],
    funcName: 'maxProduct',
    starterCode: {
      js: `function maxProduct(nums) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int maxProduct(vector<int>& nums) {\n        \n    }\n};`,
      py: `class Solution:\n    def maxProduct(self, nums: List[int]) -> int:\n        pass`,
    },
    hint: '由于负负得正，同时维护以当前位置结尾的最大乘积 curMax 和最小乘积 curMin。时间 O(n)，空间 O(1)。',
    solution: {
      approach: '当遇到负数时，原本最小（最负）的乘积乘上负数会变成最大乘积。因此同步维护 curMax 和 curMin，每步从 {x, curMax*x, curMin*x} 更新。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function maxProduct(nums) {\n  let curMax = nums[0], curMin = nums[0], ans = nums[0];\n  for (let i = 1; i < nums.length; i++) {\n    const x = nums[i];\n    const a = curMax * x, b = curMin * x;\n    curMax = Math.max(x, a, b);\n    curMin = Math.min(x, a, b);\n    ans = Math.max(ans, curMax);\n  }\n  return ans;\n}`,
      cpp: `class Solution {\npublic:\n    int maxProduct(vector<int>& nums) {\n        int mx = nums[0], mn = nums[0], ans = nums[0];\n        for (int i = 1; i < (int)nums.size(); ++i) {\n            int x = nums[i], a = mx * x, b = mn * x;\n            mx = max({x, a, b}); mn = min({x, a, b}); ans = max(ans, mx);\n        }\n        return ans;\n    }\n};`,
      py: `class Solution:\n    def maxProduct(self, nums: List[int]) -> int:\n        mx = mn = ans = nums[0]\n        for x in nums[1:]:\n            mx, mn = max(x, mx * x, mn * x), min(x, mx * x, mn * x)\n            ans = max(ans, mx)\n        return ans`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[2, 3, -2, 4]], expected: 6 },
      { args: [[-2, 0, -1]], expected: 0 },
      { args: [[-2, 3, -4]], expected: 24 },
    ],
  },
  {
    id: 416,
    slug: 'partition-equal-subset-sum',
    title: '分割等和子集',
    enTitle: 'Partition Equal Subset Sum',
    categoryId: 'greedy-dp',
    categoryName: '贪心与动态规划',
    difficulty: 'medium',
    statement:
      '给你一个只包含正整数的非空数组 nums。请你判断是否可以将这个数组分割成两个子集，使得两个子集的元素和相等。\n约束：1 <= nums.length <= 200，1 <= nums[i] <= 100。',
    examples: [
      { input: 'nums = [1,5,11,5]', output: 'true', explanation: '可分割成 [1,5,5] 和 [11]。' },
      { input: 'nums = [1,2,3,5]', output: 'false' },
    ],
    funcName: 'canPartition',
    starterCode: {
      js: `function canPartition(nums) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    bool canPartition(vector<int>& nums) {\n        \n    }\n};`,
      py: `class Solution:\n    def canPartition(self, nums: List[int]) -> bool:\n        pass`,
    },
    hint: '0-1 背包可行性 DP：总和为奇数直接 false，否则检查能否选出子集和等于 sum/2（内层倒序遍历防重复选用）。',
    solution: {
      approach: '若数组总和为奇数则不可能平分；令 target = sum / 2，用一维布尔数组 dp[j] 表示能否凑出和 j，对每个元素倒序更新 dp[j] ||= dp[j - x]。',
      complexity: '时间 O(n · target) · 空间 O(target)',
      js: `function canPartition(nums) {\n  const sum = nums.reduce((a, b) => a + b, 0);\n  if (sum % 2 !== 0) return false;\n  const target = sum >> 1;\n  const dp = new Uint8Array(target + 1);\n  dp[0] = 1;\n  for (const x of nums) {\n    for (let j = target; j >= x; j--) {\n      if (dp[j - x]) dp[j] = 1;\n    }\n    if (dp[target]) return true;\n  }\n  return Boolean(dp[target]);\n}`,
      cpp: `class Solution {\npublic:\n    bool canPartition(vector<int>& nums) {\n        int sum = accumulate(nums.begin(), nums.end(), 0);\n        if (sum & 1) return false;\n        int t = sum / 2; vector<char> dp(t + 1, 0); dp[0] = 1;\n        for (int x : nums) for (int j = t; j >= x; --j) dp[j] |= dp[j - x];\n        return dp[t];\n    }\n};`,
      py: `class Solution:\n    def canPartition(self, nums: List[int]) -> bool:\n        s = sum(nums)\n        if s % 2: return False\n        t = s // 2; dp = [True] + [False] * t\n        for x in nums:\n            for j in range(t, x - 1, -1): dp[j] = dp[j] or dp[j - x]\n        return dp[t]`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[1, 5, 11, 5]], expected: true },
      { args: [[1, 2, 3, 5]], expected: false },
      { args: [[2, 2, 1, 1]], expected: true },
    ],
  },
  {
    id: 32,
    slug: 'longest-valid-parentheses',
    title: '最长有效括号',
    enTitle: 'Longest Valid Parentheses',
    categoryId: 'greedy-dp',
    categoryName: '贪心与动态规划',
    difficulty: 'hard',
    statement:
      '给你一个只包含 \'(\' 和 \')\' 的字符串，找出最长有效（格式正确且连续）括号子串的长度。\n约束：0 <= s.length <= 3 * 10^4。',
    examples: [
      { input: 's = "(()"', output: '2' },
      { input: 's = ")()())"', output: '4' },
    ],
    funcName: 'longestValidParentheses',
    starterCode: {
      js: `function longestValidParentheses(s) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int longestValidParentheses(string s) {\n        \n    }\n};`,
      py: `class Solution:\n    def longestValidParentheses(self, s: str) -> int:\n        pass`,
    },
    hint: '哨兵下标栈（初始压入 -1 表示最后一个未匹配右括号位置），或一维 DP 分类讨论 "()" 与 "))"。时间 O(n)。',
    solution: {
      approach: '栈底始终保留最近一个未能匹配的右括号下标（初始 -1）。遇 "(" 压下标；遇 ")" 先弹栈，若栈空则压入当前 i 作为新哨兵，否则用 i - 栈顶更新最大长度。',
      complexity: '时间 O(n) · 空间 O(n)',
      js: `function longestValidParentheses(s) {\n  const st = [-1];\n  let ans = 0;\n  for (let i = 0; i < s.length; i++) {\n    if (s[i] === '(') st.push(i);\n    else {\n      st.pop();\n      if (!st.length) st.push(i);\n      else ans = Math.max(ans, i - st[st.length - 1]);\n    }\n  }\n  return ans;\n}`,
      cpp: `class Solution {\npublic:\n    int longestValidParentheses(string s) {\n        stack<int> st; st.push(-1); int ans = 0;\n        for (int i = 0; i < (int)s.size(); ++i) {\n            if (s[i] == '(') st.push(i);\n            else { st.pop(); if (st.empty()) st.push(i); else ans = max(ans, i - st.top()); }\n        }\n        return ans;\n    }\n};`,
      py: `class Solution:\n    def longestValidParentheses(self, s: str) -> int:\n        st, ans = [-1], 0\n        for i, c in enumerate(s):\n            if c == '(': st.append(i)\n            else:\n                st.pop()\n                if not st: st.append(i)\n                else: ans = max(ans, i - st[-1])\n        return ans`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: ['(()'], expected: 2 },
      { args: [')()())'], expected: 4 },
      { args: [''], expected: 0 },
      { args: ['()(())'], expected: 6 },
    ],
  },

  // ======================== 15. 多维 DP 与技巧 (10 题) ========================
  {
    id: 62,
    slug: 'unique-paths',
    title: '不同路径',
    enTitle: 'Unique Paths',
    categoryId: 'multi-dp-trick',
    categoryName: '多维 DP 与技巧',
    difficulty: 'medium',
    statement:
      '一个机器人位于一个 m x n 网格的左上角，每次只能向下或者向右移动一步。问总共有多少条不同的路径可以到达右下角？\n约束：1 <= m, n <= 100。',
    examples: [
      { input: 'm = 3, n = 7', output: '28' },
      { input: 'm = 3, n = 2', output: '3' },
    ],
    funcName: 'uniquePaths',
    starterCode: {
      js: `function uniquePaths(m, n) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int uniquePaths(int m, int n) {\n        \n    }\n};`,
      py: `class Solution:\n    def uniquePaths(self, m: int, n: int) -> int:\n        pass`,
    },
    hint: '网格 DP 滚动数组：dp[j] += dp[j - 1]（或直接计算组合数 C(m+n-2, m-1)）。时间 O(mn)，空间 O(n)。',
    solution: {
      approach: '每个格子只能从上方或左方到达，用长度为 n 的一维滚动数组初始化全 1，逐行累加 dp[j] += dp[j - 1]。',
      complexity: '时间 O(mn) · 空间 O(n)',
      js: `function uniquePaths(m, n) {\n  const dp = new Array(n).fill(1);\n  for (let i = 1; i < m; i++) {\n    for (let j = 1; j < n; j++) dp[j] += dp[j - 1];\n  }\n  return dp[n - 1];\n}`,
      cpp: `class Solution {\npublic:\n    int uniquePaths(int m, int n) {\n        vector<int> dp(n, 1);\n        for (int i = 1; i < m; ++i) for (int j = 1; j < n; ++j) dp[j] += dp[j - 1];\n        return dp[n - 1];\n    }\n};`,
      py: `class Solution:\n    def uniquePaths(self, m: int, n: int) -> int:\n        dp = [1] * n\n        for _ in range(1, m):\n            for j in range(1, n): dp[j] += dp[j - 1]\n        return dp[-1]`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [3, 7], expected: 28 },
      { args: [3, 2], expected: 3 },
      { args: [1, 1], expected: 1 },
    ],
  },
  {
    id: 64,
    slug: 'minimum-path-sum',
    title: '最小路径和',
    enTitle: 'Minimum Path Sum',
    categoryId: 'multi-dp-trick',
    categoryName: '多维 DP 与技巧',
    difficulty: 'medium',
    statement:
      '给定一个包含非负整数的 m x n 网格 grid，请找出一条从左上角到右下角的路径，使得路径上的数字总和为最小。每次只能向下或者向右移动一步。\n约束：1 <= m, n <= 200。',
    examples: [
      { input: 'grid = [[1,3,1],[1,5,1],[4,2,1]]', output: '7', explanation: '路径 1→3→1→1→1 的总和最小。' },
      { input: 'grid = [[1,2,3],[4,5,6]]', output: '12' },
    ],
    funcName: 'minPathSum',
    starterCode: {
      js: `function minPathSum(grid) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int minPathSum(vector<vector<int>>& grid) {\n        \n    }\n};`,
      py: `class Solution:\n    def minPathSum(self, grid: List[List[int]]) -> int:\n        pass`,
    },
    hint: '网格 DP 滚动数组：dp[j] = min(dp[j], dp[j - 1]) + grid[i][j]。时间 O(mn)，空间 O(n)。',
    solution: {
      approach: '使用长度为 n 的滚动数组：首行求前缀和；后续每行先更新第 0 列 dp[0] += grid[i][0]，其余列取左、上较小值加当前格权值。',
      complexity: '时间 O(mn) · 空间 O(n)',
      js: `function minPathSum(grid) {\n  const m = grid.length, n = grid[0].length;\n  const dp = new Array(n).fill(0);\n  dp[0] = grid[0][0];\n  for (let j = 1; j < n; j++) dp[j] = dp[j - 1] + grid[0][j];\n  for (let i = 1; i < m; i++) {\n    dp[0] += grid[i][0];\n    for (let j = 1; j < n; j++) dp[j] = Math.min(dp[j], dp[j - 1]) + grid[i][j];\n  }\n  return dp[n - 1];\n}`,
      cpp: `class Solution {\npublic:\n    int minPathSum(vector<vector<int>>& g) {\n        int m = g.size(), n = g[0].size(); vector<int> dp(n);\n        dp[0] = g[0][0]; for (int j = 1; j < n; ++j) dp[j] = dp[j-1] + g[0][j];\n        for (int i = 1; i < m; ++i) {\n            dp[0] += g[i][0];\n            for (int j = 1; j < n; ++j) dp[j] = min(dp[j], dp[j-1]) + g[i][j];\n        }\n        return dp[n - 1];\n    }\n};`,
      py: `class Solution:\n    def minPathSum(self, grid: List[List[int]]) -> int:\n        m, n = len(grid), len(grid[0])\n        dp = grid[0][:]\n        for j in range(1, n): dp[j] += dp[j - 1]\n        for i in range(1, m):\n            dp[0] += grid[i][0]\n            for j in range(1, n): dp[j] = min(dp[j], dp[j - 1]) + grid[i][j]\n        return dp[-1]`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[[1, 3, 1], [1, 5, 1], [4, 2, 1]]], expected: 7 },
      { args: [[[1, 2, 3], [4, 5, 6]]], expected: 12 },
      { args: [[[5]]], expected: 5 },
    ],
  },
  {
    id: 5,
    slug: 'longest-palindromic-substring',
    title: '最长回文子串',
    enTitle: 'Longest Palindromic Substring',
    categoryId: 'multi-dp-trick',
    categoryName: '多维 DP 与技巧',
    difficulty: 'medium',
    statement:
      '给你一个字符串 s，找到 s 中最长的回文子串（如有多个等长最优解，返回任意一个即可）。\n约束：1 <= s.length <= 1000。',
    examples: [
      { input: 's = "babad"', output: '"bab" (或 "aba")' },
      { input: 's = "cbbd"', output: '"bb"' },
    ],
    funcName: 'longestPalindrome',
    starterCode: {
      js: `function longestPalindrome(s) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    string longestPalindrome(string s) {\n        \n    }\n};`,
      py: `class Solution:\n    def longestPalindrome(self, s: str) -> str:\n        pass`,
    },
    hint: '中心扩展法：枚举每个单字符 (i,i) 和双字符 (i,i+1) 中心向两侧扩张，维护最长起点和长度。时间 O(n^2)，空间 O(1)。',
    solution: {
      approach: '每个回文串都有一个中心（奇数长为 1 个字符，偶数长为 2 个字符）。依次从所有 2n-1 个中心向左右扩展记录最长回文区间。',
      complexity: '时间 O(n^2) · 空间 O(1)',
      js: `function longestPalindrome(s) {\n  let start = 0, maxLen = 1;\n  const expand = (l, r) => {\n    while (l >= 0 && r < s.length && s[l] === s[r]) { l--; r++; }\n    const len = r - l - 1;\n    if (len > maxLen) { maxLen = len; start = l + 1; }\n  };\n  for (let i = 0; i < s.length; i++) {\n    expand(i, i);\n    expand(i, i + 1);\n  }\n  return s.slice(start, start + maxLen);\n}`,
      cpp: `class Solution {\npublic:\n    string longestPalindrome(string s) {\n        int st = 0, best = 1, n = s.size();\n        auto exp = [&](int l, int r) {\n            while (l >= 0 && r < n && s[l] == s[r]) { --l; ++r; }\n            if (r - l - 1 > best) { best = r - l - 1; st = l + 1; }\n        };\n        for (int i = 0; i < n; ++i) { exp(i, i); exp(i, i + 1); }\n        return s.substr(st, best);\n    }\n};`,
      py: `class Solution:\n    def longestPalindrome(self, s: str) -> str:\n        st, best, n = 0, 1, len(s)\n        def exp(l, r):\n            nonlocal st, best\n            while l >= 0 and r < n and s[l] == s[r]: l -= 1; r += 1\n            if r - l - 1 > best: best, st = r - l - 1, l + 1\n        for i in range(n): exp(i, i); exp(i, i + 1)\n        return s[st:st + best]`,
    },
    judgeKind: 'any-valid-substr',
    testCases: [
      { args: ['babad'], expected: 'bab' },
      { args: ['cbbd'], expected: 'bb' },
      { args: ['a'], expected: 'a' },
      { args: ['racecar'], expected: 'racecar' },
    ],
  },
  {
    id: 1143,
    slug: 'longest-common-subsequence',
    title: '最长公共子序列',
    enTitle: 'Longest Common Subsequence',
    categoryId: 'multi-dp-trick',
    categoryName: '多维 DP 与技巧',
    difficulty: 'medium',
    statement:
      '给定两个字符串 text1 和 text2，返回这两个字符串的最长公共子序列（LCS）的长度。如果不存在公共子序列，返回 0。\n约束：1 <= text1.length, text2.length <= 1000。',
    examples: [
      { input: 'text1 = "abcde", text2 = "ace"', output: '3', explanation: '最长公共子序列是 "ace"。' },
      { input: 'text1 = "abc", text2 = "def"', output: '0' },
    ],
    funcName: 'longestCommonSubsequence',
    starterCode: {
      js: `function longestCommonSubsequence(text1, text2) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int longestCommonSubsequence(string text1, string text2) {\n        \n    }\n};`,
      py: `class Solution:\n    def longestCommonSubsequence(self, text1: str, text2: str) -> int:\n        pass`,
    },
    hint: '经典二维 DP：若 text1[i-1] === text2[j-1] 则 dp[i][j] = dp[i-1][j-1] + 1，否则取 max(dp[i-1][j], dp[i][j-1])。',
    solution: {
      approach: '用滚动一维数组保存上一行 dp，配合变量 prevDiag 记录左上角 dp[i-1][j-1]，两层循环完成状态转移。',
      complexity: '时间 O(mn) · 空间 O(n)',
      js: `function longestCommonSubsequence(text1, text2) {\n  const m = text1.length, n = text2.length;\n  const dp = new Int32Array(n + 1);\n  for (let i = 1; i <= m; i++) {\n    let prevDiag = 0;\n    for (let j = 1; j <= n; j++) {\n      const tmp = dp[j];\n      if (text1[i - 1] === text2[j - 1]) dp[j] = prevDiag + 1;\n      else dp[j] = Math.max(dp[j], dp[j - 1]);\n      prevDiag = tmp;\n    }\n  }\n  return dp[n];\n}`,
      cpp: `class Solution {\npublic:\n    int longestCommonSubsequence(string a, string b) {\n        int m = a.size(), n = b.size(); vector<int> dp(n + 1, 0);\n        for (int i = 1; i <= m; ++i) {\n            int diag = 0;\n            for (int j = 1; j <= n; ++j) {\n                int t = dp[j];\n                dp[j] = a[i-1] == b[j-1] ? diag + 1 : max(dp[j], dp[j-1]);\n                diag = t;\n            }\n        }\n        return dp[n];\n    }\n};`,
      py: `class Solution:\n    def longestCommonSubsequence(self, a: str, b: str) -> int:\n        dp = [0] * (len(b) + 1)\n        for ca in a:\n            diag = 0\n            for j, cb in enumerate(b, 1):\n                t = dp[j]\n                dp[j] = diag + 1 if ca == cb else max(dp[j], dp[j - 1])\n                diag = t\n        return dp[-1]`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: ['abcde', 'ace'], expected: 3 },
      { args: ['abc', 'abc'], expected: 3 },
      { args: ['abc', 'def'], expected: 0 },
    ],
  },
  {
    id: 72,
    slug: 'edit-distance',
    title: '编辑距离',
    enTitle: 'Edit Distance',
    categoryId: 'multi-dp-trick',
    categoryName: '多维 DP 与技巧',
    difficulty: 'medium',
    statement:
      '给你两个单词 word1 和 word2，请返回将 word1 转换成 word2 所使用的最少操作数。你可以对一个单词进行插入、删除或替换一个字符的操作。\n约束：0 <= word1.length, word2.length <= 500。',
    examples: [
      { input: 'word1 = "horse", word2 = "ros"', output: '3' },
      { input: 'word1 = "intention", word2 = "execution"', output: '5' },
    ],
    funcName: 'minDistance',
    starterCode: {
      js: `function minDistance(word1, word2) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int minDistance(string word1, string word2) {\n        \n    }\n};`,
      py: `class Solution:\n    def minDistance(self, word1: str, word2: str) -> int:\n        pass`,
    },
    hint: '二维 DP：dp[i][j] 为前缀转化的最小步数；字符相同取 dp[i-1][j-1]，否则 1 + min(删/插/替)。时间 O(mn)。',
    solution: {
      approach: '初始化首行首列为前缀长度，若 word1[i-1] === word2[j-1] 无需操作继承左上角，否则从删除 dp[i-1][j]、插入 dp[i][j-1]、替换 dp[i-1][j-1] 中取最小加 1。',
      complexity: '时间 O(mn) · 空间 O(n)',
      js: `function minDistance(word1, word2) {\n  const m = word1.length, n = word2.length;\n  const dp = Array.from({ length: n + 1 }, (_, j) => j);\n  for (let i = 1; i <= m; i++) {\n    let prevDiag = dp[0];\n    dp[0] = i;\n    for (let j = 1; j <= n; j++) {\n      const tmp = dp[j];\n      if (word1[i - 1] === word2[j - 1]) dp[j] = prevDiag;\n      else dp[j] = 1 + Math.min(dp[j], dp[j - 1], prevDiag);\n      prevDiag = tmp;\n    }\n  }\n  return dp[n];\n}`,
      cpp: `class Solution {\npublic:\n    int minDistance(string a, string b) {\n        int m = a.size(), n = b.size(); vector<int> dp(n + 1);\n        iota(dp.begin(), dp.end(), 0);\n        for (int i = 1; i <= m; ++i) {\n            int diag = dp[0]; dp[0] = i;\n            for (int j = 1; j <= n; ++j) {\n                int t = dp[j];\n                dp[j] = a[i-1] == b[j-1] ? diag : 1 + min({dp[j], dp[j-1], diag});\n                diag = t;\n            }\n        }\n        return dp[n];\n    }\n};`,
      py: `class Solution:\n    def minDistance(self, a: str, b: str) -> int:\n        dp = list(range(len(b) + 1))\n        for i, ca in enumerate(a, 1):\n            diag, dp[0] = dp[0], i\n            for j, cb in enumerate(b, 1):\n                t = dp[j]\n                dp[j] = diag if ca == cb else 1 + min(dp[j], dp[j - 1], diag)\n                diag = t\n        return dp[-1]`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: ['horse', 'ros'], expected: 3 },
      { args: ['intention', 'execution'], expected: 5 },
      { args: ['', 'abc'], expected: 3 },
    ],
  },
  {
    id: 136,
    slug: 'single-number',
    title: '只出现一次的数字',
    enTitle: 'Single Number',
    categoryId: 'multi-dp-trick',
    categoryName: '多维 DP 与技巧',
    difficulty: 'easy',
    statement:
      '给你一个非空整数数组 nums，除了某个元素只出现一次以外，其余每个元素均出现两次。找出那个只出现了一次的元素。要求线性时间复杂度且 O(1) 额外空间。\n约束：1 <= nums.length <= 3 * 10^4。',
    examples: [
      { input: 'nums = [2,2,1]', output: '1' },
      { input: 'nums = [4,1,2,1,2]', output: '4' },
    ],
    funcName: 'singleNumber',
    starterCode: {
      js: `function singleNumber(nums) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int singleNumber(vector<int>& nums) {\n        \n    }\n};`,
      py: `class Solution:\n    def singleNumber(self, nums: List[int]) -> int:\n        pass`,
    },
    hint: '按位异或性质：a ^ a = 0 且 a ^ 0 = a，将全部元素累异或即消去成对数字。时间 O(n)，空间 O(1)。',
    solution: {
      approach: '异或运算满足交换律与结合律，成对出现的元素全部抵消为 0，最终剩下的就是唯一出现一次的元素。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function singleNumber(nums) {\n  let ans = 0;\n  for (const x of nums) ans ^= x;\n  return ans;\n}`,
      cpp: `class Solution {\npublic:\n    int singleNumber(vector<int>& nums) {\n        int ans = 0; for (int x : nums) ans ^= x; return ans;\n    }\n};`,
      py: `class Solution:\n    def singleNumber(self, nums: List[int]) -> int:\n        ans = 0\n        for x in nums: ans ^= x\n        return ans`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[2, 2, 1]], expected: 1 },
      { args: [[4, 1, 2, 1, 2]], expected: 4 },
      { args: [[1]], expected: 1 },
    ],
  },
  {
    id: 169,
    slug: 'majority-element',
    title: '多数元素',
    enTitle: 'Majority Element',
    categoryId: 'multi-dp-trick',
    categoryName: '多维 DP 与技巧',
    difficulty: 'easy',
    statement:
      '给定一个大小为 n 的数组 nums，返回其中的多数元素（在数组中出现次数严格大于 ⌊n / 2⌋ 的元素，题目保证一定存在）。进阶：时间 O(n)、空间 O(1)。\n约束：1 <= nums.length <= 5 * 10^4。',
    examples: [
      { input: 'nums = [3,2,3]', output: '3' },
      { input: 'nums = [2,2,1,1,1,2,2]', output: '2' },
    ],
    funcName: 'majorityElement',
    starterCode: {
      js: `function majorityElement(nums) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int majorityElement(vector<int>& nums) {\n        \n    }\n};`,
      py: `class Solution:\n    def majorityElement(self, nums: List[int]) -> int:\n        pass`,
    },
    hint: 'Boyer-Moore 摩尔投票法：同票 +1、异票 -1、归零换候选人，最终留下的必为多数元素。时间 O(n)，空间 O(1)。',
    solution: {
      approach: '维护候选人 cand 与净票数 count：count === 0 时将当前元素设为新候选人，随后相同加 1、不同减 1，因多数元素过半，最终必胜出。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function majorityElement(nums) {\n  let cand = 0, cnt = 0;\n  for (const x of nums) {\n    if (cnt === 0) cand = x;\n    cnt += x === cand ? 1 : -1;\n  }\n  return cand;\n}`,
      cpp: `class Solution {\npublic:\n    int majorityElement(vector<int>& nums) {\n        int cand = 0, cnt = 0;\n        for (int x : nums) { if (!cnt) cand = x; cnt += (x == cand ? 1 : -1); }\n        return cand;\n    }\n};`,
      py: `class Solution:\n    def majorityElement(self, nums: List[int]) -> int:\n        cand = cnt = 0\n        for x in nums:\n            if cnt == 0: cand = x\n            cnt += 1 if x == cand else -1\n        return cand`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[3, 2, 3]], expected: 3 },
      { args: [[2, 2, 1, 1, 1, 2, 2]], expected: 2 },
      { args: [[6, 5, 5]], expected: 5 },
    ],
  },
  {
    id: 75,
    slug: 'sort-colors',
    title: '颜色分类',
    enTitle: 'Sort Colors',
    categoryId: 'multi-dp-trick',
    categoryName: '多维 DP 与技巧',
    difficulty: 'medium',
    statement:
      '给定一个包含红色、白色和蓝色、共 n 个元素的数组 nums（分别用 0、1、2 表示），原地对它们进行排序，使得相同颜色的元素相邻，并按照红、白、蓝顺序排列。不使用内置 sort 函数。\n约束：1 <= nums.length <= 300。',
    examples: [
      { input: 'nums = [2,0,2,1,1,0]', output: '[0,0,1,1,2,2]' },
      { input: 'nums = [2,0,1]', output: '[0,1,2]' },
    ],
    funcName: 'sortColors',
    starterCode: {
      js: `function sortColors(nums) {\n  // 请原地排序 nums\n}`,
      cpp: `class Solution {\npublic:\n    void sortColors(vector<int>& nums) {\n        \n    }\n};`,
      py: `class Solution:\n    def sortColors(self, nums: List[int]) -> None:\n        pass`,
    },
    hint: '荷兰国旗三指针 (p0, cur, p2)：遇 0 换到 p0 处并同步推进，遇 2 换到 p2 处且 cur 不动，遇 1 直接推进 cur。一趟 O(n)。',
    solution: {
      approach: '维护 [0..p0-1] 全为 0、[p2+1..n-1] 全为 2。cur 从左向右扫描至 p2：为 0 与 p0 交换后双双右移；为 2 与 p2 交换后 p2 左移；为 1 则 cur 右移。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function sortColors(nums) {\n  let p0 = 0, cur = 0, p2 = nums.length - 1;\n  while (cur <= p2) {\n    if (nums[cur] === 0) {\n      [nums[p0], nums[cur]] = [nums[cur], nums[p0]];\n      p0++; cur++;\n    } else if (nums[cur] === 2) {\n      [nums[cur], nums[p2]] = [nums[p2], nums[cur]];\n      p2--;\n    } else {\n      cur++;\n    }\n  }\n}`,
      cpp: `class Solution {\npublic:\n    void sortColors(vector<int>& a) {\n        int l = 0, i = 0, r = (int)a.size() - 1;\n        while (i <= r) {\n            if (a[i] == 0) swap(a[l++], a[i++]);\n            else if (a[i] == 2) swap(a[i], a[r--]);\n            else ++i;\n        }\n    }\n};`,
      py: `class Solution:\n    def sortColors(self, nums: List[int]) -> None:\n        l, i, r = 0, 0, len(nums) - 1\n        while i <= r:\n            if nums[i] == 0: nums[l], nums[i] = nums[i], nums[l]; l += 1; i += 1\n            elif nums[i] == 2: nums[i], nums[r] = nums[r], nums[i]; r -= 1\n            else: i += 1`,
    },
    judgeKind: 'in-place-first-arg',
    testCases: [
      { args: [[2, 0, 2, 1, 1, 0]], expected: [0, 0, 1, 1, 2, 2] },
      { args: [[2, 0, 1]], expected: [0, 1, 2] },
      { args: [[0]], expected: [0] },
    ],
  },
  {
    id: 31,
    slug: 'next-permutation',
    title: '下一个排列',
    enTitle: 'Next Permutation',
    categoryId: 'multi-dp-trick',
    categoryName: '多维 DP 与技巧',
    difficulty: 'medium',
    statement:
      '整数数组的「下一个排列」是指其整数的下一个字典序更大的排列。如果不存在下一个更大的排列，那么这个数组必须重排为字典序最小的排列（升序排列）。必须原地修改，仅允许常数额外空间。\n约束：1 <= nums.length <= 100。',
    examples: [
      { input: 'nums = [1,2,3]', output: '[1,3,2]' },
      { input: 'nums = [3,2,1]', output: '[1,2,3]' },
    ],
    funcName: 'nextPermutation',
    starterCode: {
      js: `function nextPermutation(nums) {\n  // 请原地修改 nums\n}`,
      cpp: `class Solution {\npublic:\n    void nextPermutation(vector<int>& nums) {\n        \n    }\n};`,
      py: `class Solution:\n    def nextPermutation(self, nums: List[int]) -> None:\n        pass`,
    },
    hint: '三步经典法：① 从右向左找首个下降点 i (nums[i] < nums[i+1])；② 从右找首个 > nums[i] 的 j 并交换；③ 反转 [i+1..n-1]。时间 O(n)。',
    solution: {
      approach: '为了使增幅尽可能小，从右侧找到第一个相邻升序对 (i, i+1)，用右侧比 nums[i] 略大的最小元素与其交换，随后将降序后缀反转为升序。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function nextPermutation(nums) {\n  const n = nums.length;\n  let i = n - 2;\n  while (i >= 0 && nums[i] >= nums[i + 1]) i--;\n  if (i >= 0) {\n    let j = n - 1;\n    while (nums[j] <= nums[i]) j--;\n    [nums[i], nums[j]] = [nums[j], nums[i]];\n  }\n  let l = i + 1, r = n - 1;\n  while (l < r) { [nums[l], nums[r]] = [nums[r], nums[l]]; l++; r--; }\n}`,
      cpp: `class Solution {\npublic:\n    void nextPermutation(vector<int>& a) {\n        int n = a.size(), i = n - 2;\n        while (i >= 0 && a[i] >= a[i + 1]) --i;\n        if (i >= 0) { int j = n - 1; while (a[j] <= a[i]) --j; swap(a[i], a[j]); }\n        reverse(a.begin() + i + 1, a.end());\n    }\n};`,
      py: `class Solution:\n    def nextPermutation(self, nums: List[int]) -> None:\n        n = len(nums); i = n - 2\n        while i >= 0 and nums[i] >= nums[i + 1]: i -= 1\n        if i >= 0:\n            j = n - 1\n            while nums[j] <= nums[i]: j -= 1\n            nums[i], nums[j] = nums[j], nums[i]\n        nums[i + 1:] = reversed(nums[i + 1:])`,
    },
    judgeKind: 'in-place-first-arg',
    testCases: [
      { args: [[1, 2, 3]], expected: [1, 3, 2] },
      { args: [[3, 2, 1]], expected: [1, 2, 3] },
      { args: [[1, 1, 5]], expected: [1, 5, 1] },
      { args: [[1, 3, 2]], expected: [2, 1, 3] },
    ],
  },
  {
    id: 287,
    slug: 'find-the-duplicate-number',
    title: '寻找重复数',
    enTitle: 'Find the Duplicate Number',
    categoryId: 'multi-dp-trick',
    categoryName: '多维 DP 与技巧',
    difficulty: 'medium',
    statement:
      '给定一个包含 n + 1 个整数的数组 nums，其数字都在 [1, n] 范围内（包括 1 和 n），可知至少存在一个重复的整数。假设 nums 只有一个重复的整数，返回这个重复的数。不修改原数组且仅使用 O(1) 额外空间。\n约束：1 <= n <= 10^5。',
    examples: [
      { input: 'nums = [1,3,4,2,2]', output: '2' },
      { input: 'nums = [3,1,3,4,2]', output: '3' },
    ],
    funcName: 'findDuplicate',
    starterCode: {
      js: `function findDuplicate(nums) {\n  // 在此编写代码\n}`,
      cpp: `class Solution {\npublic:\n    int findDuplicate(vector<int>& nums) {\n        \n    }\n};`,
      py: `class Solution:\n    def findDuplicate(self, nums: List[int]) -> int:\n        pass`,
    },
    hint: '把数组视作 i -> nums[i] 的隐式有环链表，重复值即为环入口，套用 Floyd 判圈法（LC 142）。时间 O(n)，空间 O(1)。',
    solution: {
      approach: '以索引为节点、nums[i] 为 next 指针，重复数字代表入度 >= 2 的环入口。快慢指针相遇后重置慢指针到 0，同速再次相遇处即重复数。',
      complexity: '时间 O(n) · 空间 O(1)',
      js: `function findDuplicate(nums) {\n  let slow = nums[0], fast = nums[nums[0]];\n  while (slow !== fast) {\n    slow = nums[slow];\n    fast = nums[nums[fast]];\n  }\n  slow = 0;\n  while (slow !== fast) {\n    slow = nums[slow];\n    fast = nums[fast];\n  }\n  return slow;\n}`,
      cpp: `class Solution {\npublic:\n    int findDuplicate(vector<int>& nums) {\n        int s = nums[0], f = nums[nums[0]];\n        while (s != f) { s = nums[s]; f = nums[nums[f]]; }\n        s = 0;\n        while (s != f) { s = nums[s]; f = nums[f]; }\n        return s;\n    }\n};`,
      py: `class Solution:\n    def findDuplicate(self, nums: List[int]) -> int:\n        s, f = nums[0], nums[nums[0]]\n        while s != f: s, f = nums[s], nums[nums[f]]\n        s = 0\n        while s != f: s, f = nums[s], nums[f]\n        return s`,
    },
    judgeKind: 'standard',
    testCases: [
      { args: [[1, 3, 4, 2, 2]], expected: 2 },
      { args: [[3, 1, 3, 4, 2]], expected: 3 },
      { args: [[3, 3, 3, 3, 3]], expected: 3 },
    ],
  },
] as const;

export const LEETCODE_PROBLEM_MAP: Readonly<Record<number, LeetCodeProblem>> = Object.fromEntries(
  LEETCODE_HOT_100.map((p) => [p.id, p]),
);
