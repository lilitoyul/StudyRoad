"""算法 006 · 寻找第一个不小于目标值的下标

任务文件  tasks/2026-12-30.md · 每日算法 006
难度      导师未标注
用时      建议 20–40 分钟，独立于数学课计时

给定已按非降序排列的整数数组 nums 和整数 target，返回满足 nums[i] ≥ target
的最小下标 i。下标从 0 开始。若不存在这样的下标，返回 len(nums)。
空数组返回 0。允许负数与重复值，不得修改输入。

约束
    0 ≤ len(nums) ≤ 200000
    −10⁹ ≤ nums[i], target ≤ 10⁹
    目标时间 O(log(n+1))，空数组用时为常数。辅助空间 O(1)。
    不得直接调用 bisect 或其他现成查找函数代替自行实现。
    题目保证输入有序，无需排序或遍历验证。

示例
    nums = [-3, -1, -1, 2, 7], target = -1   -> 1
    nums = [-3, -1, -1, 2, 7], target =  0   -> 3
    nums = [-3, -1, -1, 2, 7], target =  8   -> 5
    nums = [5, 5, 5],          target =  5   -> 0
    nums = [5, 5, 5],          target =  6   -> 3
    nums = [],                 target =  0   -> 0
    nums = [0],                target = -1   -> 0
    nums = [0],                target =  1   -> 1

独立思考与实现
    先描述线性枚举法，再观察有序数组中哪些候选可以安全地一次排除。
    自行选择算法，说明下标范围、何时移动边界、为何不漏掉首个满足条件的下标，
    以及何时终止。注意 n = len(nums) 可以作为返回值，但不能访问 nums[n]。
    结合循环次数说明复杂度，检查重复值、极端目标、单元素与空数组。
    有余力可用小规模线性查找对照。

本人分析（根据课堂口述整理）
    线性枚举  从左到右查找第一个达标位置，最坏时间 O(n)，辅助空间 O(1)。
    区间选择  使用左闭右开区间 [left, right)，相等时停止，返回 left。
    时间复杂度  每轮把范围缩小到至多一半，约 log₂ n 轮，时间为 O(log n)。
    辅助空间  只维护固定数量的下标，辅助空间 O(1)。

助教补充
    下标 i < left 的元素都小于目标，下标 i ≥ right 的元素都大于或等于目标。
    区间长度为 1 时仍要检查一次。非空时最多比较 ⌊log₂ n⌋ + 1 次。
    空数组不进入循环，耗时为常数。若全部元素都小于目标，最终返回 n。
"""

import unittest


def first_at_least(nums: list[int], target: int) -> int:
    # 在左闭右开区间 [left, right) 中查找。right 可以等于 n，此时不能访问 nums[right]。
    left, right = 0, len(nums)

    # 区间为空时，两侧已确定的部分恰好在答案处相接。
    while left < right:
        mid = (left + right) // 2
        if nums[mid] >= target:
            # 从 mid 起都达标。继续向左查找，mid 仍可能是最终答案。
            right = mid
        else:
            # 数组非降序，直到 mid 的元素都小于目标，连同 mid 一起排除。
            left = mid + 1
    return left


class FirstAtLeastTests(unittest.TestCase):
    """检查首个满足条件的下标及输入是否保持不变。"""

    def assert_index(self, nums: list[int], target: int, expected: int) -> None:
        original = nums.copy()
        actual = first_at_least(nums, target)
        self.assertEqual(nums, original, "不得修改输入数组")
        self.assertIs(type(actual), int)
        self.assertEqual(actual, expected)

    def test_example_1_first_duplicate(self) -> None:
        self.assert_index([-3, -1, -1, 2, 7], -1, 1)

    def test_example_2_target_between_values(self) -> None:
        self.assert_index([-3, -1, -1, 2, 7], 0, 3)

    def test_example_3_target_above_maximum(self) -> None:
        self.assert_index([-3, -1, -1, 2, 7], 8, 5)

    def test_example_4_all_equal_to_target(self) -> None:
        self.assert_index([5, 5, 5], 5, 0)

    def test_example_5_all_below_target(self) -> None:
        self.assert_index([5, 5, 5], 6, 3)

    def test_example_6_empty_array(self) -> None:
        self.assert_index([], 0, 0)

    def test_example_7_single_larger_value(self) -> None:
        self.assert_index([0], -1, 0)

    def test_example_8_single_smaller_value(self) -> None:
        self.assert_index([0], 1, 1)

    def test_single_exact_match(self) -> None:
        self.assert_index([-7], -7, 0)

    def test_first_of_repeated_larger_values(self) -> None:
        self.assert_index([-8, -5, -5, -2], -6, 1)

    def test_target_smaller_than_every_value(self) -> None:
        self.assert_index([-2, -2, 1, 4], -3, 0)

    def test_smallest_target_and_value(self) -> None:
        self.assert_index([-1_000_000_000, 0, 1_000_000_000], -1_000_000_000, 0)

    def test_largest_target_matches_last_element(self) -> None:
        self.assert_index([-1_000_000_000, 0, 1_000_000_000], 1_000_000_000, 2)

    def test_maximum_length_with_duplicates(self) -> None:
        self.assert_index([-1] * 100_000 + [1] * 100_000, 1, 100_000)


if __name__ == "__main__":
    unittest.main()
