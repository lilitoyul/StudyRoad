# StudyRoad · 学习中心

从 Codex CLI 打开本地题包，在同一页切换课堂、复习和考试。IDEA 工具窗口和系统浏览器共用同一套页面。见[需求与实施计划](docs/learning-center.md)。

| 入口 | 用途 |
| --- | --- |
| [课堂作答](docs/classroom.md) | 按题目选择数学公式、代码草稿或文本，保留草稿版本和附件。 |
| [复习资料](docs/library.md) | 从本地已提交的日期日志查找题目、笔记、错题和作答。按学科、类型、题号或正文筛选。 |
| [考试导出](docs/exam.md) | 同一题包导出平板手写 PDF 与可离线作答、保存副本的 HTML。 |

## 首次使用（Windows，仓库根目录）

要求 Node.js 18+（推荐仍受支持的 LTS）。检查：

```powershell
node --version
npm.cmd ci --prefix tools/answer-desk --ignore-scripts
npm.cmd test --prefix tools/answer-desk
node tools/answer-desk/desk.cjs demo
```

体验卷不计学习进度。Linux/macOS 用 `npm` 替代 `npm.cmd`。安装依赖后，可使用 Markdown 预览、KaTeX 数学公式和二维码。没有安装依赖时，基本本地作答仍可使用（降级为纯文本预览和手动复制手机链接）。

升级前请在原页面确认草稿已保存。旧服务仍运行时，用下表中的 `stop` 停止对应 ID，再用 `resume` 打开同一答卷。不要删除答卷目录。仅更新网页或 Node 服务时无需重装 IDEA 插件。

## 实际学习

在项目的 Codex CLI 中说「开始今日学习」或「打开答题台」。当助教要你独立作答一组问题，或需要手写证明，它会按 [answer-desk Skill](../../.agents/skills/answer-desk/SKILL.md) 创建并打开试卷。问题之间有依赖时仍先做前一步；短问题继续在 CLI 回答。

- **电脑**：试卷式多题布局、进度导航、文字/Markdown 编辑器和格式工具栏、LaTeX 预览、自动保存、图片上传/截图粘贴/拖入及放大查看。
- **手机**　点题目下的「扫码上传」→「启用手机传图」，扫码后自动选中对应题号。右上角「手机传图」可打开通用码。手机只看到题号和标题，拍照或从相册选择后，电脑自动显示图片。点「关闭手机传图」或提交可撤销链接。
- **设备不在同一 Wi-Fi**　二维码指向电脑的局域网地址。可以让电脑连接手机热点，或让两端接入同一可信且允许设备互访的网络，再点「重新获取」。热点隔离、访客网络或防火墙都可能阻止互访。无法互访时先把文件传到电脑，在题目下点「本机图片」或「添加文件」。服务不提供公网中转。
- **提交**　点「检查并提交」，在页内核对作答数量和未作答题号。点「继续作答」或按 Esc 可取消。只有点「确认提交」才会锁定整份答卷。回 CLI 说「批改答卷」。订正时另开新卷，不覆盖原始尝试。

## CLI 命令

在 StudyRoad 根目录：

| 命令 | 功能 |
|---|---|
| `node tools/answer-desk/desk.cjs new <题包.json>` | 新建答卷并打开 |
| `node tools/answer-desk/desk.cjs library` | 单独打开复习资料，不创建答卷。用 `stop library` 关闭 |
| `node tools/answer-desk/desk.cjs exam <题包.json>` | 在本机私有目录导出两份空白卷 |
| `node tools/answer-desk/desk.cjs list` | 列出本机答卷及状态 |
| `node tools/answer-desk/desk.cjs resume <ID>` | 重开已有答卷 |
| `node tools/answer-desk/desk.cjs status <ID>` | 查看是否已提交 |
| `node tools/answer-desk/desk.cjs read <ID>` | 读取正式答卷（未提交会拒绝） |
| `node tools/answer-desk/desk.cjs stop <ID>` | 关闭服务，保留本机答卷 |

题包 JSON 示例（只含题面，不含参考答案）：

```json
{
  "title": "数学分析 · 课堂练习",
  "source": "tasks/2026-12-30.md",
  "questions": [
    {"id":"M01","title":"证明","prompt":"证明 $a^2-b^2=(a-b)(a+b)$。","mode":"math"},
    {"id":"A01","title":"代码草稿","prompt":"写出自己的循环条件。","mode":"code","language":"python"}
  ]
}
```

## IDEA 内嵌工具窗口（可选）

默认自动打开系统浏览器，不需要 IDE 插件。附带 [StudyRoad IDEA 插件源码](idea-plugin/)：安装后由本地项目内的打开请求唤起右侧「StudyRoad 答题台」工具窗口，通过 JCEF 加载本机答题页面；不读取其他项目或远程地址，不调用模型接口，项目关闭后停止监听。

该插件针对 **IDEA 2026.2–2026.3**、JDK 25，依赖官方随 IDE 提供的 JCEF 模块。插件 0.1.1 使用独立的等待提示，避免等待页与答卷争用浏览器。新版答题服务会核对插件接收请求和页面完成绘制两次回执。只收到前者时自动重试一次，仍未就绪时改用系统浏览器。旧版服务只检测插件回执，保存后可用 `stop` 和 `resume` 重开同一卷以启用新功能。

本地 Codex 可以先核对 Help → About 中 IDEA 版本和 JCEF 插件是否启用，再按以下说明构建（源代码不需要另下载一整套 IDEA）：

- 准备 Gradle 9+ 与 JDK 25（不是项目的普通 Java/Python 运行时）。将 `ideaHome` 指向已安装 IDEA 的根目录。
- 从仓库根目录执行：
  ```powershell
  gradle -p tools/answer-desk/idea-plugin -PideaHome="C:\Program Files\JetBrains\IntelliJ IDEA 2026.3" buildPlugin
  ```
  实际目录因安装方式而异；应先查找产品路径，不盲目复制示例路径。输出在 `idea-plugin/build/distributions/`。
- 在 IDEA Settings → Plugins → 齿轮 → Install Plugin from Disk 选择构建出的 ZIP，按提示重启；打开 StudyRoad 单独测试 `node tools/answer-desk/desk.cjs demo`。看到 IDE 内答题页并能输入、保存和提交才算通过。
- 若构建或 JCEF 不兼容，保留浏览器模式，不需要关闭 IDE 安全功能。源码依赖和版本需根据实际安装版核对。

JetBrains 官方参考：[JCEF](https://plugins.jetbrains.com/docs/intellij/embedded-browser-jcef.html) · [Tool Windows](https://plugins.jetbrains.com/docs/intellij/tool-windows.html) · [IntelliJ Platform Gradle Plugin](https://plugins.jetbrains.com/docs/intellij/tools-intellij-platform-gradle-plugin.html)

## 私有数据、网络与故障处理

- 所有答卷、草稿、原始照片、访问令牌和临时状态位于仓库根目录 `.studyroad-private/answer-desk/`，已配置 Git 忽略。不要强制添加该目录。没有自动提交、自动推送或云同步。
- 桌面服务绑定 127.0.0.1；手机上传仅在手动开启后启动单独 LAN 端口，随机会话令牌授权上传，不能读取桌面答案。关闭传图或提交即撤销手机令牌。仅在可信私有网络使用；局域网传输为 HTTP，不是跨网安全通道。不要将端口映射至互联网。
- Windows 若弹出防火墙提示，仅在确认为自己的可信专用网络时允许相应访问，公共网络不放行。VPN、多网卡时可以选择显示的另一个 IP；若列出的地址不对，可查电脑 Wi-Fi 的 IPv4，并用 `$env:STUDYROAD_PHONE_IP = '192.168.1.23'`（替换为实际地址）后停止并重开答卷。局域网隔离（访客网络、企业 Wi-Fi、手机蜂窝网络）下可用 ChatGPT Library 手动传图或已有可信同步方式，下载到电脑后从答题台上传。
- 支持 JPEG、PNG、WebP，图片与文件共用限额，单件最多 15 MiB、每题最多 12 件、每卷本地附件总量 200 MiB。手机 HEIC 若浏览器可解码则自动转换；否则选择 JPEG 或调整相机兼容格式。直接上传的原图可能包含 EXIF，文件默认仅本机保留；如需分享，请检查个人信息及位置元数据。
- 自动保存失败会显示具体错误并保留浏览器当前文字与本地缓存。多开同一题时版本冲突不会静默覆盖；先保存现有文字，再重新载入。照片移除只解除与答卷的关联，保留私有原文件以便恢复。
- 云端无可验证的本地 Codex CLI 自动文件夹同步接口；[ChatGPT Library](https://help.openai.com/en/articles/20001052-using-library-to-manage-files-in-chatgpt) 可作为手动备选，但局域网传图减少额外步骤。

## 验证

```powershell
npm.cmd ci --prefix tools/answer-desk --ignore-scripts
npm.cmd test --prefix tools/answer-desk
```

单测与 HTTP 联调覆盖题包校验、版本冲突、部分提交、附件、手机权限隔离、关停重开、只读归档和考试导出。传图测试服务只监听回环地址。

本机已有 Chrome 和全局 Playwright 时，可在仓库根目录的新 PowerShell 会话中增加浏览器验证。

```powershell
$env:NODE_PATH = (npm.cmd root --global)
$env:STUDYROAD_CENTER_BROWSER_TEST = '1'
$env:STUDYROAD_EXAM_BROWSER_TEST = '1'
npm.cmd test --prefix tools/answer-desk
```

真实手机互访、平板导入与 IDEA 内嵌窗口需在目标设备上分别验证。
