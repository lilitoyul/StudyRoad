"""算法题 01 · 和为 K 的最长连续子数组

任务文件  tasks/2026-12-28-warmup.md
难度      课前摸底，导师未标注难度等级

给定整数数组 nums 与整数 k，返回元素之和恰好等于 k 的最长连续子数组长度。
如果不存在这样的连续子数组，返回 0。数组中可以包含正数、负数和零。

示例
    nums = [1, -1, 5, -2, 3], k = 3  -> 4
    nums = [2, -2, 2, -2],    k = 0  -> 4
    nums = [1, 2],            k = 4  -> 0

约束
    1 ≤ len(nums) ≤ 100000
    使用 Python，目标时间复杂度为 O(n)。

先独立思考 10–20 分钟，写出思路和实现，再测试边界并说明复杂度。
本题为课前摸底，单独计时。卡住时可请求一级提示。

本人分析
    时间复杂度  待填写
    空间复杂度  待填写
"""

import unittest


def longest_subarray(nums: list[int], k: int) -> int:
    first_index_by_sum = {0: 0}
    length = 0
    prefix_sum = 0
    # 遍历计算前缀和map
    for i, num in enumerate(nums,start=1):
        prefix_sum += num
        if prefix_sum not in first_index_by_sum:
            first_index_by_sum[prefix_sum] = i
        if prefix_sum - k in first_index_by_sum:
            length = max(length, i - first_index_by_sum[prefix_sum - k])
    return length


class TestLongestSubarray(unittest.TestCase):
    def test_example_1(self):
        self.assertEqual(longest_subarray([1, -1, 5, -2, 3], 3), 4)

    def test_example_2(self):
        self.assertEqual(longest_subarray([2, -2, 2, -2], 0), 4)

    def test_example_3(self):
        self.assertEqual(longest_subarray([1, 2], 4), 0)

    def test_single_match(self):
        self.assertEqual(longest_subarray([-7], -7), 1)

    def test_single_no_match(self):
        self.assertEqual(longest_subarray([1], 0), 0)

    def test_all_zeros(self):
        self.assertEqual(longest_subarray([0, 0, 0, 0], 0), 4)

    def test_negative_target(self):
        self.assertEqual(longest_subarray([-1, -2, -3, -4], -5), 2)

    def test_non_contiguous_elements_do_not_count(self):
        self.assertEqual(longest_subarray([2, 10, 3], 5), 0)

    def test_longest_match_at_end(self):
        self.assertEqual(longest_subarray([3, 9, 1, 0, 2], 3), 3)

    def test_maximum_length(self):
        self.assertEqual(longest_subarray([1] * 100_000, 100_000), 100_000)


if __name__ == "__main__":
    unittest.main()
