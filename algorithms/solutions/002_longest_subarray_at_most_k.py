"""算法 002 · 和不超过 K 的最长连续子数组

任务文件  tasks/2026-12-28.md · 正式课 01 · 第二部分
难度      导师未标注
用时      建议独立思考与实现 20–40 分钟，和数学课分开计时

给定非负整数数组 nums 和非负整数 k，返回元素之和不超过 k 的非空连续
子数组的最大长度。如果没有符合条件的非空子数组，返回 0。
连续子数组中的元素必须在原数组中相邻，不能跳选。允许和小于或等于 k。

约束
    0 ≤ len(nums) ≤ 200000
    0 ≤ nums[i] ≤ 10⁹
    0 ≤ k ≤ 10¹⁴
    目标最坏时间 O(n)，额外空间 O(1)，不计输入。

示例
    nums = [2, 1, 3, 0, 2, 1], k = 4  -> 3
    nums = [0, 0, 5, 0, 0, 0], k = 0  -> 3
    nums = [5, 6],             k = 4  -> 0
    nums = [4, 0, 0],          k = 4  -> 3
    nums = [],                 k = 0  -> 0

第一个示例中，[1, 3, 0] 的和为 4，长度为 3。

练习要求
    先分析约束对算法选择的影响，比较想到的候选方案。
    说明为什么不会漏掉更长的合法区间，并分析时间及辅助空间复杂度。
    独立实现下方函数并自测，特别检查零、和恰好等于 k、所有元素都太大
    以及空数组。有余力时可用小数组穷举对照。
    记录失败用例、修正前后的思路和验证结果。测试通过不能代替正确性解释。

本人分析
    时间复杂度  待填写
    空间复杂度  待填写
"""

import unittest


def longest_subarray_at_most_k(nums: list[int], k: int) -> int:
    # 定义左右指针
    left = right = 0
    # 定义窗口和与最大长度
    window_sum = 0
    max_length = 0
    # 开始遍历
    while right < len(nums):
        window_sum += nums[right]
        while window_sum > k:
            if window_sum >= 0:
                window_sum -= nums[left]
            left += 1
        max_length = max(max_length, right - left + 1)
        right += 1
    return max_length


class TestLongestSubarrayAtMostK(unittest.TestCase):
    """检查课包示例、连续性、边界值和最大输入规模。"""

    def test_example_1_longest_in_middle(self) -> None:
        self.assertEqual(longest_subarray_at_most_k([2, 1, 3, 0, 2, 1], 4), 3)

    def test_example_2_zero_limit(self) -> None:
        self.assertEqual(longest_subarray_at_most_k([0, 0, 5, 0, 0, 0], 0), 3)

    def test_example_3_all_too_large(self) -> None:
        self.assertEqual(longest_subarray_at_most_k([5, 6], 4), 0)

    def test_example_4_exact_limit_with_trailing_zeros(self) -> None:
        self.assertEqual(longest_subarray_at_most_k([4, 0, 0], 4), 3)

    def test_example_5_empty_input(self) -> None:
        self.assertEqual(longest_subarray_at_most_k([], 0), 0)

    def test_single_zero(self) -> None:
        self.assertEqual(longest_subarray_at_most_k([0], 0), 1)

    def test_single_value_above_limit(self) -> None:
        self.assertEqual(longest_subarray_at_most_k([1], 0), 0)

    def test_single_maximum_value_at_limit(self) -> None:
        self.assertEqual(longest_subarray_at_most_k([10 ** 9], 10 ** 9), 1)

    def test_total_strictly_below_limit(self) -> None:
        self.assertEqual(longest_subarray_at_most_k([1, 0, 2, 1], 7), 4)

    def test_nonadjacent_values_cannot_be_combined(self) -> None:
        self.assertEqual(longest_subarray_at_most_k([1, 9, 1], 2), 1)

    def test_longest_at_start(self) -> None:
        self.assertEqual(longest_subarray_at_most_k([1, 1, 1, 8, 2], 3), 3)

    def test_longest_at_end(self) -> None:
        self.assertEqual(longest_subarray_at_most_k([6, 2, 0, 1, 0], 3), 4)

    def test_all_zeros(self) -> None:
        self.assertEqual(longest_subarray_at_most_k([0, 0, 0, 0], 0), 4)

    def test_maximum_length_values_and_limit(self) -> None:
        nums = [10 ** 9] * 200_000
        self.assertEqual(longest_subarray_at_most_k(nums, 10 ** 14), 100_000)


if __name__ == "__main__":
    unittest.main()
