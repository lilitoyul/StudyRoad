"""数学分析 0.1 · 小实验与验收（5 分钟）

相关任务  tasks/2026-12-28.md · 正式课 01 · 数学第 4 节
关联练习  M01.2 论域与反例

自行选取两组有限样本，一组为整数，另一组为包含非整数的实数。
用 Python 逐个检验谓词 x² ≥ x，输出每个样本及对应的判断结果。

实验记录（运行后填写）
    实际样本与结果：
    实验的局限：

思考
    为什么有限测试可能发现反例，却一般不能证明无限论域上的全称命题？
    实验与证明有什么不同？
"""


def run_experiment() -> None:
    """选取样本，检验谓词并输出结果。"""
    z_set = {-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9}
    r_set = {-2, -1.5, -1, -0.5, 0, 2, 1.5, 1, 0.5}
    z_result = True
    z_result_num = {}
    r_result = True
    r_result_num = {}
    # z_set
    for z in z_set:
        z_sum = z * z - z
        z_result = (z_sum >= 0) and z_result
        z_result_num[z] = z_sum >= 0
    # r_set
    for r in r_set:
        r_sum = r * r - r
        r_result = (r_sum >= 0) and r_result
        r_result_num[r] = r_sum >= 0
    print(
        f"整数下整体结论为{z_result}，逐项结论为{z_result_num}，实数下结论为{r_result},逐项结论为{r_result_num}",
    )


if __name__ == "__main__":
    run_experiment()
