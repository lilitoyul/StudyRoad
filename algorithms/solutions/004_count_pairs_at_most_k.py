"""算法 004 · 和不超过 K 的数对计数

任务文件  tasks/2026-12-29.md · 正式课 02 · 每日算法 004
难度      导师未标注
用时      建议 20–40 分钟，算法单独计时

给定整数数组 nums 和整数 k，返回同时满足以下条件的下标数对 (i, j) 的数量。
    0 ≤ i < j < len(nums)
    nums[i] + nums[j] ≤ k

两个下标不要求连续。即使元素的值相同，不同的下标数对也要分别计数。
不得改变输入数组。若不存在符合条件的数对，返回 0。

约束
    0 ≤ len(nums) ≤ 200000
    −10⁹ ≤ nums[i] ≤ 10⁹
    −2×10⁹ ≤ k ≤ 2×10⁹
    普通比较排序模型下，最坏时间 O(n log n) 或更优，辅助空间 O(n) 或更少。

示例
    nums = [3, 1, 2, 4],  k = 5   -> 4
    nums = [1, 1, 1],     k = 2   -> 3
    nums = [-3, -1, 0, 2], k = -1 -> 4
    nums = [5, 6, 7],     k = 10  -> 0
    nums = [],            k = 0   -> 0
    nums = [0, 0, 0],     k = 0   -> 3

例一中合法取值对为 (3, 1)、(3, 2)、(1, 2)、(1, 4)。

独立思考与实现
    先描述直接枚举法，分析其时间复杂度并找出瓶颈，可不写正式暴力实现。
    根据输入规模与计数目标选择更有效的方法，不必强求 O(n)。
    解释为什么不漏数、不重复计数，并分析时间和辅助空间复杂度。
    考虑重复元素、负数、空数组、单元素、和恰好等于 k、计数超过 32 位整数上限。
    确认输入未变。有余力可用小规模直接枚举做对照，测试不能替代正确性证明。

本人分析
    时间复杂度      待填写
    辅助空间复杂度  待填写
"""

import unittest


def count_pairs_at_most_k(nums: list[int], k: int) -> int:
    # 先做排序
    sorted_nums = sorted(nums)

    left, right = 0, len(sorted_nums) - 1
    result = 0

    # 开始遍历，循环条件为小于，因为等于时只有一个元素无意义
    while left < right:
        if sorted_nums[left] + sorted_nums[right] <= k:
            # 满足时，因为单调非减，所以left与left+1~right所有元素对都满足
            result += right - left
            # 以当前 left 为左端的合法数对已全部计入，right 仍可能与其他下标配对。
            left += 1
        else:
            # 固定 right 时，与 left 配对的和最小。连这个和都超过 k，就可以排除当前右端点。
            right -= 1
    return result


class TestCountPairsAtMostK(unittest.TestCase):
    """检查六个原题示例、计数边界和输入是否保持不变。"""

    def assert_pair_count(self, nums: list[int], k: int, expected: int) -> None:
        """核对整数计数及调用前后的元素和顺序。"""
        original = nums.copy()
        actual = count_pairs_at_most_k(nums, k)
        self.assertEqual(nums, original)
        self.assertIs(type(actual), int)
        self.assertEqual(actual, expected)

    def test_example_1_mixed_order(self) -> None:
        self.assert_pair_count([3, 1, 2, 4], 5, 4)

    def test_example_2_equal_values(self) -> None:
        self.assert_pair_count([1, 1, 1], 2, 3)

    def test_example_3_negative_limit(self) -> None:
        self.assert_pair_count([-3, -1, 0, 2], -1, 4)

    def test_example_4_no_pairs(self) -> None:
        self.assert_pair_count([5, 6, 7], 10, 0)

    def test_example_5_empty(self) -> None:
        self.assert_pair_count([], 0, 0)

    def test_example_6_all_zeros(self) -> None:
        self.assert_pair_count([0, 0, 0], 0, 3)

    def test_single_element_cannot_pair_with_itself(self) -> None:
        self.assert_pair_count([-5], 0, 0)

    def test_two_elements_at_limit(self) -> None:
        self.assert_pair_count([7, -2], 5, 1)

    def test_two_elements_just_above_limit(self) -> None:
        self.assert_pair_count([7, -2], 4, 0)

    def test_only_non_adjacent_pair_qualifies(self) -> None:
        self.assert_pair_count([4, 100, -5], -1, 1)

    def test_multiple_groups_of_repeated_values(self) -> None:
        self.assert_pair_count([2, 1, 2, 1], 3, 5)

    def test_minimum_limit(self) -> None:
        self.assert_pair_count([-10**9, 0, -10**9, 10**9], -2 * 10**9, 1)

    def test_maximum_limit(self) -> None:
        self.assert_pair_count([10**9, -10**9, 10**9], 2 * 10**9, 3)

    def test_maximum_length_count_exceeds_32_bits(self) -> None:
        self.assert_pair_count([0] * 200_000, 0, 19_999_900_000)


if __name__ == "__main__":
    unittest.main()
