"""算法 003 · 最长无重复元素的连续子数组

任务文件  tasks/2026-12-28-extra.md · 自愿加练
难度      导师未标注
用时      建议 20–40 分钟，单独计时

给定整数数组 nums，返回其中所有元素互不相同的非空连续子数组的最大长度。
空数组返回 0。连续子数组必须由原数组中相邻的元素组成，不能跳选。

约束
    0 ≤ len(nums) ≤ 200000
    −10⁹ ≤ nums[i] ≤ 10⁹
    目标平均时间 O(n)，辅助空间 O(n) 或更少。不要一开始枚举全部子数组。

示例
    nums = [3, 1, 3, 2, 1, 4]     -> 4
    nums = [1, 2, 3, 2, 4, 5, 6]  -> 5
    nums = [7, 7, 7]              -> 1
    nums = []                     -> 0
    nums = [0, -1, 0, -2, 3]      -> 4

例一中，[3, 2, 1, 4] 的四个元素互不相同。

独立思考与实现
    先明确合法区间的性质，分析改变边界时这一性质如何变化。
    独立实现函数，解释所选算法为什么不会漏解，以及答案为何是全局最长。
    检查重复元素相距很远、全部不重复、空数组和连续重复等情形。
    本题为自愿加练，不取代下一日的学习任务，未完成也不计入次日欠课。

本人分析
    时间复杂度  待填写
    空间复杂度  待填写
"""

import unittest


def longest_distinct_subarray(nums: list[int]) -> int:
    # 定义最后一次出现坐标map
    last_index = {}
    # 定义最大长度
    max_len = 0
    # 定义左右指针
    left = 0
    # 开始遍历
    for i, num in enumerate(nums):
        if num in last_index and last_index[num] >= left:
            left = last_index[num] + 1
        last_index[num] = i
        curr_len = i - left + 1
        max_len = max(curr_len, max_len)
    return max_len


class TestLongestDistinctSubarray(unittest.TestCase):
    """检查五个原题示例、重复位置、数值边界和最大输入规模。"""

    def test_example_1(self) -> None:
        self.assertEqual(longest_distinct_subarray([3, 1, 3, 2, 1, 4]), 4)

    def test_example_2(self) -> None:
        self.assertEqual(longest_distinct_subarray([1, 2, 3, 2, 4, 5, 6]), 5)

    def test_example_3_all_equal(self) -> None:
        self.assertEqual(longest_distinct_subarray([7, 7, 7]), 1)

    def test_example_4_empty(self) -> None:
        self.assertEqual(longest_distinct_subarray([]), 0)

    def test_example_5_negative_values_and_zero(self) -> None:
        self.assertEqual(longest_distinct_subarray([0, -1, 0, -2, 3]), 4)

    def test_single_zero(self) -> None:
        self.assertEqual(longest_distinct_subarray([0]), 1)

    def test_both_value_limits(self) -> None:
        self.assertEqual(longest_distinct_subarray([-10 ** 9, 0, 10 ** 9, -10 ** 9]), 3)

    def test_longest_at_start(self) -> None:
        self.assertEqual(longest_distinct_subarray([4, 5, 6, 7, 7, 7]), 4)

    def test_longest_in_middle(self) -> None:
        self.assertEqual(longest_distinct_subarray([2, 2, 3, 4, 5, 5]), 4)

    def test_same_value_at_both_ends(self) -> None:
        self.assertEqual(longest_distinct_subarray([1, 2, 2, 1]), 2)

    def test_alternating_values(self) -> None:
        self.assertEqual(longest_distinct_subarray([1, 2, 1, 2, 1]), 2)

    def test_consecutive_repeats_before_longest(self) -> None:
        self.assertEqual(longest_distinct_subarray([0, 0, 0, -1, 1, 2]), 4)

    def test_distant_repeated_value(self) -> None:
        nums = list(range(199_999)) + [0]
        self.assertEqual(longest_distinct_subarray(nums), 199_999)

    def test_maximum_length_all_distinct(self) -> None:
        nums = list(range(200_000))
        self.assertEqual(longest_distinct_subarray(nums), 200_000)


if __name__ == "__main__":
    unittest.main()
