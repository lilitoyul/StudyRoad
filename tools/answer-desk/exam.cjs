/**
 * 只从题面生成独立试卷。CLI 的用户成品保留，HTTP 下载和浏览器的临时文件用完即清理。
 */
'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const {execFile} = require('node:child_process');
const {promisify} = require('node:util');
const {createHash} = require('node:crypto');
const {pathToFileURL} = require('node:url');
const C = require('./core.cjs');

const runBrowser = promisify(execFile);
const PRINT_TIMEOUT_MS = 45000;
const PRINT_HELP = '请下载 HTML，用浏览器打开后选择「打印空白卷」，以 A4 纸张另存为 PDF。';
const templateDir = path.join(__dirname, 'ui');
const pendingPrints = new Map();

function escapeHtml(text) {
  return text.replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
}

// KaTeX 依赖与字体一起打包，离线打开或直接打印时不用 CDN。
async function mathStyles() {
  const dir = path.join(__dirname, 'node_modules', 'katex');
  const css = await fs.readFile(path.join(dir, 'dist', 'katex.min.css'), 'utf8');
  const license = await fs.readFile(path.join(dir, 'LICENSE'), 'utf8');
  const files = new Map();
  for (const [, name] of css.matchAll(/url\(fonts\/(KaTeX_[\w-]+\.woff2)\)/g)) {
    const font = await fs.readFile(path.join(dir, 'dist', 'fonts', name));
    files.set(name, font.toString('base64'));
  }
  const localCss = css.replace(/src:url\(fonts\/(KaTeX_[\w-]+\.woff2)\)[^}]+/g,
    (_, name) => 'src:url(data:font/woff2;base64,' + files.get(name) + ') format("woff2")');
  return '/* ' + license + ' */\n' + localCss;
}

// 这段函数会独立运行在 file: 页面，不依赖答题台服务、桌面令牌或浏览器存储。
function offlineExam() {
  const editors = Array.from(document.querySelectorAll('textarea'));
  const status = document.querySelector('#status');
  let dirty = false;
  function count() {
    return editors.filter(field => field.value.trim()).length + ' / ' + editors.length + ' 题已填写';
  }
  document.querySelector('#print').onclick = () => window.print();
  document.querySelector('#save').onclick = () => {
    const copy = document.documentElement.cloneNode(true);
    // 仅以纯文本形式回填，防止手写 HTML、代码或 </textarea> 改变文件结构。
    copy.querySelectorAll('textarea').forEach((node, i) => {
      // HTML 解析器会跳过 textarea 起始标签后的首个换行。
      node.textContent = '\n' + editors[i].value;
    });
    copy.querySelector('#status').textContent = count();
    const file = new Blob(['<!doctype html>\n', copy.outerHTML], {type:'text/html;charset=utf-8'});
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = 'StudyRoad-作答-' + Date.now() + '.html';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    dirty = false;
    status.textContent = count() + ' · 已请求下载，请确认副本已保存';
  };
  editors.forEach(editor => editor.addEventListener('input', () => {
    dirty = true;
    status.textContent = count() + ' · 尚未保存';
  }));
  window.addEventListener('beforeunload', event => {
    if (dirty) { event.preventDefault(); event.returnValue = ''; }
  });
  status.textContent = count();
}

function questionHtml(q, index, render) {
  const title = escapeHtml(q.title);
  const code = q.mode === 'code';
  return `<section class="question">
    <h2 id="q${index}"><b>${String(index + 1).padStart(2,'0')}</b>${title} <small>${q.id}</small></h2>
    <div class="statement">${render(q.prompt)}</div>
    <div class="space" aria-hidden="true"><span>${q.id}　·　作答区</span>${'<i></i>'.repeat(8)}</div>
    <label class="screen" for="a${index}">${code ? '代码作答' : '我的作答'}</label>
    <textarea class="screen${code ? ' code' : ''}" aria-labelledby="q${index}" id="a${index}"
      spellcheck="false" autocomplete="off" placeholder="在此输入，离开前请保存作答副本。"></textarea>
  </section>`;
}

/** 只接受经 core.paper 筛选的字段，render 复用答题台禁用 HTML 和外部图片的渲染器。 */
async function makeHtml(raw, render) {
  const paper = C.paper(raw);
  const title = escapeHtml(paper.title);
  const questions = paper.questions.map((q, i) => questionHtml(q, i, render)).join('\n');
  const script = '(' + offlineExam.toString().replace(/\r\n?/g, '\n') + ')();';
  const digest = createHash('sha256').update(script).digest('base64');
  const csp = "default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; " +
    "font-src data:; script-src 'sha256-" + digest + "'";
  const css = await fs.readFile(path.join(templateDir,'exam.css'), 'utf8');
  const math = questions.includes('class="katex') ? await mathStyles() : '';
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · StudyRoad</title><style>${math}\n${css}</style></head>
<body class="exam-paper">
  <div class="exam-actions screen">
    <span id="status" role="status"></span>
    <button id="print" type="button">打印空白卷</button>
    <button id="save" type="button">保存作答副本</button>
  </div>
  <main>
    <header>
      <div>StudyRoad <span>／</span> 自测卷　·　共 ${paper.questions.length} 题</div>
      <h1>${title}</h1>
      <p class="screen">本卷可离线作答。保存后打开下载的 HTML 副本继续填写。答案仅在副本中，不会自动交卷。</p>
      <p class="print-name">姓名　________________　　日期　________________</p>
    </header>
    ${questions}
  </main>
<script>${script}</script></body></html>`;
}

/** 仅查找常用本机浏览器安装位置，不接受来自题包或 HTTP 的启动参数。 */
async function browserPath() {
  const locations = [];
  if (process.platform === 'win32') {
    for (const root of [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA]) {
      if (!root) continue;
      locations.push(path.join(root,'Google/Chrome/Application/chrome.exe'),
        path.join(root,'Microsoft/Edge/Application/msedge.exe'));
    }
  } else if (process.platform === 'darwin') {
    locations.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium');
  } else {
    locations.push('/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
      '/usr/bin/microsoft-edge', '/snap/bin/chromium');
  }
  for (const file of locations) {
    try { if ((await fs.stat(file)).isFile()) return file; }
    catch (err) { if (err.code !== 'ENOENT' && err.code !== 'EACCES') throw err; }
  }
  return null;
}

async function printPdf(html, parent) {
  const browser = await browserPath();
  if (!browser) throw C.error('未找到 Chrome 或 Edge。' + PRINT_HELP, 503);
  const temp = await fs.mkdtemp(path.join(parent, '.print-'));
  const input = path.join(temp, 'paper.html');
  const output = path.join(temp, 'paper.pdf');
  try {
    await fs.writeFile(input, html, {flag:'wx',mode:0o600});
    await runBrowser(browser, [
      '--headless', '--no-first-run', '--no-default-browser-check',
      '--disable-background-networking', '--disable-component-update', '--disable-extensions',
      '--disable-sync', '--no-pdf-header-footer', '--user-data-dir=' + path.join(temp,'profile'),
      '--print-to-pdf=' + output, pathToFileURL(input).href
    ], {timeout:PRINT_TIMEOUT_MS, windowsHide:true});
    const pdf = await fs.readFile(output);
    if (!pdf.subarray(0,5).equals(Buffer.from('%PDF-'))) throw new Error('Invalid PDF');
    return pdf;
  } catch (err) {
    const reason = err.killed ? '生成 PDF 超时。' : '浏览器未能生成 PDF。';
    throw C.error(reason + PRINT_HELP, 503);
  } finally {
    await fs.rm(temp, {recursive:true,force:true,maxRetries:4,retryDelay:150});
  }
}

/**
 * 从同一题包导出两份空白试卷。每次独占创建子目录，避免覆盖旧试卷或作答。
 * @returns {Promise<{html:string,pdf:string|null,warning?:string}>} 绝对路径与打印失败说明。
 */
async function exportExam({paper,render,outDir}) {
  const content = await makeHtml(paper,render);
  const root = path.resolve(outDir);
  await fs.mkdir(root, {recursive:true,mode:0o700});
  const folder = await fs.mkdtemp(path.join(root, 'exam-'));
  const html = path.join(folder, 'StudyRoad.html');
  const pdf = path.join(folder, 'StudyRoad.pdf');
  await fs.writeFile(html, content, {flag:'wx',mode:0o600});
  try {
    const data = await printPdf(content, folder);
    await fs.writeFile(pdf, data, {flag:'wx',mode:0o600});
    return {html,pdf};
  } catch (e) {
    return {html,pdf:null,warning:e.status === 503 ? e.message : '无法写入 PDF。' + PRINT_HELP};
  }
}

/** 同一卷并发下载共用一次打印，避免重复启动浏览器。 */
async function sharedPrint(p, render, directory) {
  if (!pendingPrints.has(directory)) {
    const job = makeHtml(p, render).then(html => printPdf(html, directory));
    pendingPrints.set(directory, job.finally(() => pendingPrints.delete(directory)));
  }
  return pendingPrints.get(directory);
}

/** 仅向通过桌面鉴权的请求返回空卷，下载文件不写入答题状态。 */
async function handleExam({route,method,req,res,auth,send,render,p,f}) {
  if (!route.startsWith('/api/exam/')) return false;
  auth(req,'desk');
  if (method !== 'POST') throw C.error('请使用 POST 导出试卷',405);
  if (!['/api/exam/pdf','/api/exam/html'].includes(route)) throw C.error('找不到此试卷格式',404);
  const pdf = route.endsWith('/pdf');
  const content = pdf ? await sharedPrint(p,render,f.d) : await makeHtml(p,render);
  res.setHeader('Content-Disposition','attachment; filename="StudyRoad.' + (pdf ? 'pdf' : 'html') + '"');
  send(res,200,content,pdf ? 'application/pdf' : 'text/html; charset=utf-8');
  return true;
}

module.exports = {exportExam,handleExam};
