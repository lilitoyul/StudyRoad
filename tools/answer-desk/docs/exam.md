# 考试导出

同一份题包可以生成两种空白试卷。导出只使用试卷标题、题目编号、题目标题、题面及作答模式。请把答案、提示和评语单独保存，写在题面里的内容会原样显示。

| 用途 | 操作 | 如何保存 |
| --- | --- | --- |
| 平板手写 | 在「考试导出」下载 PDF，导入平板笔记软件 | A4 纸张，每题另起一页，长题自动分页，作答区标有原题号。手写内容由笔记软件保存。 |
| 电脑离线 | 下载 HTML，用浏览器打开并填写 | 点击「保存作答副本」，确认文件已下载。下次打开带有作答的副本继续填写。 |
| 在线交卷 | 返回同一份试卷的「课堂作答」 | 在答题台填写或上传作答材料，核对后提交。离线副本不会自动同步或提交。 |

保存的副本含有你的作答，分享前请确认选择了空卷。离线 HTML 不依赖答题台服务，不缓存到浏览器存储。每次离开前请手动保存。打印空白卷会隐藏编辑框和已填写的答案。

## 命令行生成

在 StudyRoad 仓库根目录运行。将示例中的 `paper.json` 替换为[题包格式](../README.md)对应的本地文件名。CLI 导出无需新建答卷，也不会覆盖同名文件。

```powershell
node tools/answer-desk/desk.cjs exam .studyroad-private/answer-desk/inbox/paper.json
```

每次在已被 Git 忽略的 `.studyroad-private/answer-desk/exports/` 下创建独立的 `exam-*` 目录。输出为 `StudyRoad.html` 和 `StudyRoad.pdf`。网页下载的位置由浏览器决定。若内嵌窗口未提供下载管理，可使用上面的命令。

## 依赖与限制

- 安装[答题台依赖](../README.md)后，Markdown 和数学公式随试卷导出。HTML 内嵌 KaTeX 字体，无需联网。未安装依赖时题面只显示纯文本。
- 自动生成 PDF 需要常规安装目录中的本机 Chrome、Edge 或兼容的 Chromium。使用独立的临时浏览器目录，单次打印限时 45 秒。找不到浏览器或打印失败时，下载 HTML，用浏览器打开，点「打印空白卷」，选择 A4 和「另存为 PDF」。
- 离线编辑器只记录纯文本，不运行代码。需要上传文件、预览作答公式或交卷时，请使用课堂作答页。
- 本地服务仅接受经过桌面鉴权的 `POST /api/exam/html` 和 `POST /api/exam/pdf`，返回附件。手机传图链接没有导出权限。

## 测试

Windows PowerShell，在仓库根目录运行基础测试。

```powershell
node --test tools/answer-desk/test/exam.test.cjs
```

若已安装本机 Chrome 和全局 Playwright，可在独立 PowerShell 会话中运行浏览器端到端测试。

```powershell
$env:NODE_PATH = (npm.cmd root --global)
$env:STUDYROAD_EXAM_BROWSER_TEST = '1'
node --test tools/answer-desk/test/exam.test.cjs
```

测试使用临时目录和合成题面，包含长题分页、A4 纸张、中文与公式、离线作答、保存后重开、空卷保护、权限拒绝和浏览器缺失时的回退。
