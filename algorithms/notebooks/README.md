# 算法复习 Notebook

已完成题目的 `.ipynb` 沿用[正式实现](../solutions/)的题号与题名。Notebook 调用原 `.py`，后续复习只补充 Notebook；同目录旧 Markdown 保留为历史来源，不再同步改写。

| 题号 | 任务 | 复习入口 | 历史来源 | 正式实现 |
| --- | --- | --- | --- | --- |
| 001 | [2026-12-28 课前摸底](../../tasks/2026-12-28-warmup.md) | [和为 K 的最长连续子数组](001_longest_subarray.ipynb) | [原推导记录](001_longest_subarray.md) | [实现与测试](../solutions/001_longest_subarray.py) |
| 002 | [2026-12-28 正式课 01](../../tasks/2026-12-28.md) | [和不超过 K 的最长连续子数组](002_longest_subarray_at_most_k.ipynb) | [错题复盘](../mistakes/002_longest_subarray_at_most_k.md) | [实现与测试](../solutions/002_longest_subarray_at_most_k.py) |
| 003 | [2026-12-28 自愿加练](../../tasks/2026-12-28-extra.md) | [最长无重复元素的连续子数组](003_longest_distinct_subarray.ipynb) | [原推导记录](003_longest_distinct_subarray.md) · [错题复盘](../mistakes/003_longest_distinct_subarray.md) | [实现与测试](../solutions/003_longest_distinct_subarray.py) |
| 004 | [2026-12-29 正式课 02](../../tasks/2026-12-29.md) | [和不超过 K 的数对计数](004_count_pairs_at_most_k.ipynb) | [原推导记录](004_count_pairs_at_most_k.md) · [错题复盘](../mistakes/004_count_pairs_at_most_k.md) | [实现与测试](../solutions/004_count_pairs_at_most_k.py) |
| 005 | [2026-12-29 自愿加练](../../tasks/2026-12-29-extra.md) | [和为 K 的连续子数组计数](005_count_subarrays_with_sum_k.ipynb) | [原推导记录](005_count_subarrays_with_sum_k.md) · [错题复盘](../mistakes/005_count_subarrays_with_sum_k.md) | [实现与测试](../solutions/005_count_subarrays_with_sum_k.py) |
| 006 | [2026-12-30 正式课 03](../../tasks/2026-12-30.md) | [寻找第一个不小于目标值的下标](006_first_at_least.ipynb) | [错题复盘](../mistakes/006_first_at_least.md) | [实现与测试](../solutions/006_first_at_least.py) |

## 运行与验证

使用 Python 3.11 或更新版本与 Python Jupyter 内核。Notebook 的算法、状态输出和测试只用标准库；编辑器运行需 `ipykernel`，命令行验证另需 `nbformat` 与 `nbclient`。从仓库根目录或本目录启动，打开 Notebook 后选择 **Restart Kernel and Run All**。先顺序执行，之后可重复运行某个示例单元格。复习问题先独立作答，再按需展开提示或本人的历史作答记录。

在本机仓库根目录，用已安装上述依赖的隔离环境运行：

```powershell
python .agents/skills/learning-notes/scripts/validate_notebook.py algorithms/notebooks/001_longest_subarray.ipynb
python .agents/skills/learning-notes/scripts/validate_notebook.py algorithms/notebooks/002_longest_subarray_at_most_k.ipynb
python .agents/skills/learning-notes/scripts/validate_notebook.py algorithms/notebooks/003_longest_distinct_subarray.ipynb
python .agents/skills/learning-notes/scripts/validate_notebook.py algorithms/notebooks/004_count_pairs_at_most_k.ipynb
python .agents/skills/learning-notes/scripts/validate_notebook.py algorithms/notebooks/005_count_subarrays_with_sum_k.ipynb
python .agents/skills/learning-notes/scripts/validate_notebook.py algorithms/notebooks/006_first_at_least.ipynb
```

验证脚本使用当前 Python 启动全新内核，默认以 Notebook 目录为工作目录，执行副本不写回文件。提交前清除无需保留的输出和执行计数，检查代码、附件及元数据中的敏感内容。详见 [Notebook 归档规范](../../AGENTS.md#jupyter-notebook-归档规范)。

**实际完成情况**：001–003 均有本人实现及引导下的推导。复习时可分别观察前缀和、窗口和、重复值的最近下标，验证范围见[当日日志](../../logs/2026-12-28.md)。

[2026-12-29 正式课 02](../../logs/2026-12-29.md) 新增 004 的双指针计数过程与穷举对照，并在 001 末尾补充隔日手算记录。同日加练 005 可逐轮查看前缀和的历史频次，对照 001 理解求最长与求数量时字典各保存什么。

[2026-12-30 正式课 03](../../logs/2026-12-30.md) 的 006 直接跟踪原函数，比较重复值、无解和空数组时的区间边界。可对照旧版反例，检查待查区间与合法返回值范围的区别。

**待解决问题**：独立重建证明和复做结果仍待学习者记录，导师验收状态不因生成 Notebook 而改变。
