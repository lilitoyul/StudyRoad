'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {pathToFileURL} = require('node:url');
const {createHash} = require('node:crypto');
const {markdownRenderer} = require('../desk.cjs');
const {exportExam,handleExam} = require('../exam.cjs');

const render = markdownRenderer();
const paper = {
  title: '数学分析 · 自测 <script>bad()</script>',
  source: 'hiddenSource',
  solution: 'hiddenSolution',
  questions: [
    {id:'M1',title:'公式与区间',prompt:'**中文** $x^2$\n\n$$\\frac{a}{b}$$',answer:'hiddenAnswer'},
    {id:'M2',title:'长题',prompt:Array.from({length:60},(_,i) => '第 ' + (i+1) + ' 行测试题。').join('\n')},
    {id:'A1',title:'代码 </h2>',prompt:'<img src="https://example.invalid/">',mode:'code'}
  ]
};

async function scratch(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'studyroad-exam-test-'));
  t.after(() => fs.rm(dir,{recursive:true,force:true,maxRetries:3}));
  return dir;
}

async function download(route, overrides={}) {
  const result = {headers:{}};
  result.handled = await handleExam({
    route,method:'POST',req:{},p:paper,render,
    auth:(_, kind) => { assert.equal(kind,'desk'); result.authenticated=true; },
    res:{setHeader:(key,value) => { result.headers[key]=value; }},
    send:(_,status,body,type) => Object.assign(result,{status,body,type}),
    ...overrides
  });
  return result;
}

test('HTML 只带题面，内联公式和字体，对数据转义，离线脚本与 CSP 一致', async () => {
  const response = await download('/api/exam/html');
  assert.ok(response.handled && response.authenticated);
  assert.equal(response.status,200);
  assert.equal(response.type,'text/html; charset=utf-8');
  assert.match(response.headers['Content-Disposition'],/attachment; filename="StudyRoad.html"/);
  const html = response.body;
  assert.match(html,/&lt;script&gt;bad\(\)&lt;\/script&gt;/);
  assert.match(html,/代码 &lt;\/h2&gt;/);
  assert.doesNotMatch(html,/hiddenAnswer|hiddenSource|hiddenSolution|<img src=|<link |<script src=|url\(fonts\//);
  assert.match(html,/class="katex-display"/);
  assert.match(html,/data:font\/woff2;base64/);
  assert.match(html,/M1　·　作答区/);
  assert.equal(html.match(/<textarea /g).length,paper.questions.length);
  assert.match(html,/size: A4/);
  const script = html.match(/<script>([\s\S]+?)<\/script>/)[1];
  const hash = createHash('sha256').update(script).digest('base64');
  assert.ok(html.includes("script-src 'sha256-" + hash + "'"));
});

test('手机及未授权请求、未知格式和非 POST 均不可导出，不截获其他 API', async () => {
  assert.equal((await download('/api/desk')).handled,false);
  for (const format of ['html','pdf']) {
    const route = '/api/exam/' + format;
    await assert.rejects(download(route,{auth:()=>{ throw new Error('forbidden'); }}),/forbidden/);
    await assert.rejects(download(route,{method:'GET'}),{status:405});
  }
  await assert.rejects(download('/api/exam/other'),{status:404});
});

test('无效题包写入前拒绝，原目录不变', async t => {
  const outDir = await scratch(t);
  await assert.rejects(exportExam({paper:{...paper,questions:[]},render,outDir}),{status:400});
  assert.deepEqual(await fs.readdir(outDir),[]);
});

test('浏览器缺失仍保留 HTML 与手工打印说明，同名卷不覆盖', async t => {
  const outDir = await scratch(t);
  const original = fs.stat;
  t.mock.method(fs,'stat', async (...args) => {
    if (/(?:chrome|msedge|chromium|edge|chrome\.exe|msedge\.exe)(?:-browser)?$/i.test(args[0])) {
      throw Object.assign(new Error('missing'),{code:'ENOENT'});
    }
    return original(...args);
  });
  const first = await exportExam({paper,render,outDir});
  assert.equal(first.pdf,null);
  assert.match(first.warning,/打印空白卷/);
  assert.ok(path.isAbsolute(first.html));
  const firstContent = await fs.readFile(first.html,'utf8');
  const second = await exportExam({paper:{...paper,title:'其他试卷'},render,outDir});
  assert.notEqual(second.html,first.html);
  assert.equal(await fs.readFile(first.html,'utf8'),firstContent);
  await assert.rejects(download('/api/exam/pdf',{f:{d:outDir}}),{status:503});
});

// 可选的本机浏览器端到端测试，使用已有 Playwright，不改变答题台的依赖。
if (process.env.STUDYROAD_EXAM_BROWSER_TEST === '1') {
  test('Chrome 从空白 HTML 作答、下载、离线重开，并实际输出 A4 PDF', async t => {
    const outDir = await scratch(t);
    const result = await exportExam({paper,render,outDir});
    assert.ok(result.pdf, result.warning);
    const pdf = (await fs.readFile(result.pdf)).toString('latin1');
    assert.ok(pdf.startsWith('%PDF-'));
    const sizes = Array.from(pdf.matchAll(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/g));
    assert.ok(sizes.length > paper.questions.length);
    for (const [,w,h] of sizes) assert.ok(Math.abs(w-595)<2 && Math.abs(h-842)<2);
    const {chromium} = require('playwright');
    const browser = await chromium.launch({channel:'chrome',headless:true});
    t.after(() => browser.close());
    const page = await browser.newPage({offline:true,viewport:{width:420,height:740}});
    const problems = [];
    page.on('pageerror', e => problems.push(e.message));
    page.on('request', r => { if (/^https?:/.test(r.url())) problems.push(r.url()); });
    page.setDefaultTimeout(9000);
    await page.goto(pathToFileURL(result.html).href);
    await page.locator('.statement .katex-display').waitFor();
    assert.equal(await page.locator('#status').textContent(),'0 / 3 题已填写');
    const answer = '\n测试</textarea><script>bad()</script>\n中文&<>';
    await page.locator('#a0').fill(answer);
    await page.locator('#a2').fill('if n:\n    print(n)');
    const started = page.waitForEvent('download');
    await page.locator('#save').click();
    const copy = path.join(outDir,'作答.html');
    await (await started).saveAs(copy);
    await page.goto(pathToFileURL(copy).href);
    assert.equal(await page.locator('#a0').inputValue(),answer);
    assert.equal(await page.locator('#a2').inputValue(),'if n:\n    print(n)');
    assert.equal(await page.locator('#status').textContent(),'2 / 3 题已填写');
    assert.equal(await page.locator('script').count(),1);
    assert.equal(await page.locator('textarea').count(),3);
    assert.deepEqual(problems,[]);
    await page.goto(pathToFileURL(result.html).href);
    assert.equal(await page.locator('#a0').inputValue(),'');
  });
}
