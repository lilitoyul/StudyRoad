# StudyRoad · 学习之路

长期记录数学基础、AI 原理、算法训练与研究实验。目标是理解、推导、实现、复现，而非单纯刷题或追求完成速度。

## 开始今日学习

1. 用 `git status` 检查本地工作。需要同步时先保存改动，工作区干净后用 `git pull --ff-only` 更新。
2. 在 [每日任务](tasks/) 中找当天的课包，对照[学习日志](logs/)和实际练习，确认上次停在哪里。可以直接对 Codex 说「开始今日学习」。
3. 数学从[数学分析](mathematics/analysis/)第零章起步，每次 30 分钟，含练习，时间充裕可延长到 60–120 分钟。算法单独计时。[课前算法摸底](tasks/2026-12-28-warmup.md)单独安排。
4. 先独立推导或编程，卡住时请 Codex 给一级提示。保存自己的尝试和疑问，按掌握程度推进，不补积压任务。
5. 学完说「归档」。Codex 会整理笔记、错题和学习过程，把导师验收材料写进[当天日志](logs/)，并展示摘要、文件清单和推送目标。你确认一次后，Codex 会提交并推送所列内容。单独说「准备今日验收」也可以只查看验收材料。

## 资料归档

| 内容 | 位置 |
| --- | --- |
| 课程与协作 | [课程路线与章节索引](curriculum/ROADMAP.md) · [导师任务](tasks/) · [助教规则](AGENTS.md) |
| 数学分析 | [笔记](mathematics/analysis/notes/) · [习题](mathematics/analysis/exercises/) · [错题](mathematics/analysis/mistakes/) |
| 算法 | [解答与测试](algorithms/solutions/) · [复习 Notebook](algorithms/notebooks/) · [错题复盘](algorithms/mistakes/) |
| AI 与研究 | [论文阅读](research/papers/) · [可复现实验](research/experiments/) |
| 学习记录 | [日志与阶段总结](logs/) |

新开数学课时再按 `mathematics/<课程名>/` 建立该课的笔记、习题和错题目录。算法文件名保留题号，解答与复盘都关联原任务。论文与配套实验通过相对链接互相引用。

每份笔记和日志都写明**相关任务、实际完成情况、待解决问题**。可复制[记录模板](logs/README.md)，只填写本人实际做过的内容。

这是公开仓库。不要写入或提交密钥、登录信息、私人聊天或个人敏感记录。提交和推送由学习者确认。
