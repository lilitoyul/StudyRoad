"""算法 005 · 和为 K 的连续子数组计数

任务文件  tasks/2026-12-29-extra.md · 自愿加练 · 算法 005
难度      导师未标注
用时      建议 20–40 分钟，单独计时

给定整数数组 nums 和整数 k，统计其中和恰好等于 k 的非空连续子数组的数量。
起止下标不同的子数组分别计数，即使它们的元素序列完全相同。
无解返回 0。不得修改输入数组。

约束
    0 ≤ len(nums) ≤ 200000
    −10⁹ ≤ nums[i] ≤ 10⁹
    −10¹⁴ ≤ k ≤ 10¹⁴
    期望时间 O(n)，辅助空间 O(n) 或更少。

示例
    nums = [1, 1, 1],       k = 2   -> 2
    nums = [1, -1, 1, -1],  k = 0   -> 4
    nums = [3, -1, -2, 3],  k = 3   -> 3
    nums = [-2, -1, 2, -1], k = -1  -> 3
    nums = [0, 0, 0],       k = 0   -> 6
    nums = [7],             k = 0   -> 0
    nums = [],              k = 0   -> 0

第一个示例的两个合法下标区间分别为 [0, 1] 和 [1, 2]，均为闭区间。

独立思考与实现
    先写出直接枚举的思路和复杂度，再寻找可复用的计算或状态，无需先实现暴力版本。
    完成后说明为什么每个合法非空区间都恰好计数一次。
    重点考虑重复状态、k = 0、负数、空数组和历史计数。
    检查输入保持不变，考虑 200000 个零且 k = 0 时计数超过 32 位整数范围。
    有余力可用小规模暴力枚举验证。完成后按仓库规则归档，必要时生成复习 Notebook。
    本题为自愿加练，不取代下一日正式任务，未完成不计欠课。

本人分析
    直接枚举思路与复杂度  待填写
    时间复杂度            待填写
    辅助空间复杂度        待填写
"""

import unittest


def count_subarrays_with_sum_k(nums: list[int], k: int) -> int:
    # 定义前缀和map，key为前缀和，value是历史前缀和的出现次数
    index_count_by_sum = {0: 1}

    result = 0
    prefix_sum = 0

    # 开始遍历
    for i, num in enumerate(nums, start=1):
        # 更新Sj
        prefix_sum += num
        # 先做查询，如果目标前缀和已有，result加上下标个数
        if prefix_sum - k in index_count_by_sum:
            result += index_count_by_sum[prefix_sum - k]
        # 先查询再登记当前前缀和，避免 k = 0 时当前前缀匹配自身，误计空区间。
        if prefix_sum not in index_count_by_sum:
            index_count_by_sum[prefix_sum] = 1
        else:
            index_count_by_sum[prefix_sum] += 1
    return result


class TestCountSubarraysWithSumK(unittest.TestCase):
    """核对课包示例、特殊区间、大规模计数及输入是否保持不变。"""

    def assert_subarray_count(self, nums: list[int], k: int, expected: int) -> None:
        """逐例检查数组内容、顺序以及返回的整数计数。"""
        original = nums.copy()
        actual = count_subarrays_with_sum_k(nums, k)
        self.assertEqual(nums, original)
        self.assertIs(type(actual), int)
        self.assertEqual(actual, expected)

    def test_example_1_overlapping_ranges(self) -> None:
        self.assert_subarray_count([1, 1, 1], 2, 2)

    def test_example_2_alternating_signs(self) -> None:
        self.assert_subarray_count([1, -1, 1, -1], 0, 4)

    def test_example_3_singletons_and_whole_array(self) -> None:
        self.assert_subarray_count([3, -1, -2, 3], 3, 3)

    def test_example_4_negative_target(self) -> None:
        self.assert_subarray_count([-2, -1, 2, -1], -1, 3)

    def test_example_5_all_zeros(self) -> None:
        self.assert_subarray_count([0, 0, 0], 0, 6)

    def test_example_6_no_empty_range(self) -> None:
        self.assert_subarray_count([7], 0, 0)

    def test_example_7_empty_array(self) -> None:
        self.assert_subarray_count([], 0, 0)

    def test_single_zero(self) -> None:
        self.assert_subarray_count([0], 0, 1)

    def test_single_nonzero_match(self) -> None:
        self.assert_subarray_count([7], 7, 1)

    def test_non_contiguous_elements_cannot_be_combined(self) -> None:
        self.assert_subarray_count([2, 9, 1], 3, 0)

    def test_zeros_on_both_sides_of_target(self) -> None:
        self.assert_subarray_count([0, 3, 0, 0], 3, 6)

    def test_only_negative_elements(self) -> None:
        self.assert_subarray_count([-1, -1, -1], -2, 2)

    def test_zero_values_with_nonzero_target(self) -> None:
        self.assert_subarray_count([0, 0, 0], 1, 0)

    def test_both_element_limits(self) -> None:
        self.assert_subarray_count([10 ** 9, -(10 ** 9)], 0, 1)

    def test_largest_target(self) -> None:
        self.assert_subarray_count([10 ** 9] * 200_000, 10 ** 14, 100_001)

    def test_smallest_target(self) -> None:
        self.assert_subarray_count([-(10 ** 9)] * 200_000, -(10 ** 14), 100_001)

    def test_maximum_count_exceeds_32_bits(self) -> None:
        self.assert_subarray_count([0] * 200_000, 0, 20_000_100_000)


if __name__ == "__main__":
    unittest.main()
