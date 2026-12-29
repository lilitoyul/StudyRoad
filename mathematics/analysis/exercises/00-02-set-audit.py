"""数学分析 0.2 · 评估报告检查器（7 分钟）

相关任务  tasks/2026-12-29.md · 正式课 02 · 数学第 4 节
关联练习  M02.1 工程建模

输入预期 ID 集合和实际报告 ID 列表，列表中允许重复。
依次返回缺失 ID 集合、额外 ID 集合、是否有重复 ID。
可使用 Python 内置 set，不引入额外依赖。

先自行构造至少三种情形，写下预期结果，再实现检查器并核对输出。

实验记录（填写输入、预期结果和实际结果）
    覆盖完整
    存在漏测或额外项
    存在重复
    实验的局限

思考
    将报告 ID 列表转换为集合时，为什么会丢失重复次数？
"""


def audit_report(
    expected_ids: set[str], report_ids: list[str],
) -> tuple[set[str], set[str], bool]:
    # report_ids转set
    report_set = set(report_ids)
    # 缺项
    missing_set = expected_ids - report_set
    extra_set = report_set - expected_ids
    duplicated = len(report_set) != len(report_ids)
    return missing_set, extra_set, duplicated


def run_experiment() -> None:
    """逐组核对助教提供的样本，全部运行后汇总不符合预期的结果。"""
    expected_ids = {"A", "B", "C"}
    # 每组依次给出场景、报告列表、预期的（缺失 ID、额外 ID、有重复）。
    cases = [
        ("覆盖完整", ["A", "B", "C"], (set(), set(), False)),
        ("仅漏测", ["A", "C"], ({"B"}, set(), False)),
        ("仅有额外项", ["A", "B", "C", "D"], (set(), {"D"}, False)),
        ("漏测且有额外项", ["A", "C", "D"], ({"B"}, {"D"}, False)),
        ("预期 ID 重复", ["A", "B", "C", "C"], (set(), set(), True)),
        ("额外 ID 重复", ["A", "B", "C", "D", "D"], (set(), {"D"}, True)),
        ("空报告", [], ({"A", "B", "C"}, set(), False)),
    ]

    failures = []
    for name, report_ids, expected in cases:
        actual = audit_report(expected_ids, report_ids)
        print(f"{name} {report_ids}，预期 {expected}，实际 {actual}")
        if actual != expected:
            failures.append(name)

    print(f"通过 {len(cases) - len(failures)}/{len(cases)} 组")
    if failures:
        raise AssertionError(f"未通过的场景有{'、'.join(failures)}")


if __name__ == "__main__":
    run_experiment()
