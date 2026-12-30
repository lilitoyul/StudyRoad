'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const C = require('../core.cjs');
const {handleFiles} = require('../classroom.cjs');

function question(extra = {}) {
  return C.paper({title: '测试', questions: [{id: 'Q', title: '题目', prompt: '描述思路', ...extra}]}).questions[0];
}

test('显式工具优先，旧题可按题面推断，保留合法语言并丢弃答案字段', () => {
  assert.equal(question().mode, 'text');
  assert.equal(question({prompt: '证明命题'}).mode, 'math');
  assert.equal(question({prompt: '判断 $x$'}).mode, 'math');
  assert.equal(question({prompt: '编写函数'}).mode, 'code');
  assert.equal(question({prompt: '编写函数', mode: 'text'}).mode, 'text');
  assert.deepEqual(question({language: 'C++', solution: '不应保留'}), {
    id: 'Q', title: '题目', prompt: '描述思路', mode: 'code', language: 'C++',
  });
  assert.throws(() => question({mode: 'run'}), /作答模式/);
  assert.throws(() => question({language: '<img>'}), /编程语言/);
});

function fixture(t) {
  const images = fs.mkdtempSync(path.join(os.tmpdir(), 'studyroad-attachment-'));
  t.after(() => fs.rmSync(images, {recursive: true, force: true}));
  const p = C.paper({title: '测试', questions: [question()]});
  const state = C.createState(p);
  const answers = state.answers.Q.attachments;
  const name = '草稿.py';
  const headers = {};
  const ctx = {
    route: '/api/files/Q', method: 'POST', p, state, f: {images},
    req: {url: '/api/files/Q?name=' + encodeURIComponent(name)},
    res: {setHeader(k, v) {headers[k] = v;}},
    auth(req, who) { assert.equal(who, 'desk'); },
    async body(req, limit) {assert.equal(limit, 1024); return Buffer.from('样本');},
    send(res, status, data, type) {ctx.result = {status, data, type};},
    persist() {ctx.saved = structuredClone(state);},
    MAX_UPLOAD: 1024, MAX_ATTACH: 3, MAX_TOTAL: 2048,
  };
  return {ctx, images, answers, headers, name};
}

test('只处理专属路由，手机和无授权请求无法读取或上传文件', async t => {
  const {ctx, images} = fixture(t);
  ctx.auth = (_, who) => {assert.equal(who, 'desk'); throw C.error('未授权', 403);};
  assert.equal(await handleFiles({...ctx, route: '/api/image/name'}), false);
  for (const method of ['POST', 'GET']) await assert.rejects(handleFiles({...ctx, method}), {status: 403});
  assert.deepEqual(fs.readdirSync(images), []);
});

test('附件作为独立作答计入进度，交卷后可按原名下载但不能写入', async t => {
  const {ctx, images, answers, headers, name} = fixture(t);
  assert.equal(await handleFiles(ctx), true);
  assert.equal(ctx.result.status, 201);
  assert.equal(answers[0].kind, 'file');
  assert.equal(answers[0].originalName, name);
  assert.deepEqual(ctx.saved.answers.Q.attachments, answers);
  assert.match(answers[0].name, /^[a-f0-9]{32}\.bin$/);
  assert.deepEqual(fs.readdirSync(images), [answers[0].name]);
  C.submit(ctx.state, ctx.p, false);
  await assert.rejects(handleFiles(ctx), {status: 409});
  await handleFiles({...ctx, method: 'GET', route: '/api/files/' + answers[0].name});
  assert.equal(ctx.result.type, 'application/octet-stream');
  assert.equal(ctx.result.data.toString(), '样本');
  assert.equal(headers['Content-Disposition'], "attachment; filename*=UTF-8''" + encodeURIComponent(name));
});

test('拒绝路径、伪装 PDF、二进制文本和未支持类型，不留下文件', async t => {
  const {ctx, images} = fixture(t);
  for (const name of ['../a.py', 'D:\\x.txt', 'bad\n.js', 'a.html', 'a.exe', 'note.pdf', 'a\u202E.txt', 'NUL.md']) {
    const req = {url: '/api/files/Q?name=' + encodeURIComponent(name)};
    await assert.rejects(handleFiles({...ctx, req}), {status: 400});
  }
  for (const sample of ['', [0xff], [65, 0], '%PDF-1.7']) {
    await assert.rejects(handleFiles({...ctx, body: async () => Buffer.from(sample)}), {status: 400});
  }
  assert.deepEqual(fs.readdirSync(images), []);
});

test('按关联关系下载，已移除 PDF 即使磁盘保留也不可再读', async t => {
  const {ctx, answers} = fixture(t);
  ctx.req.url = '/api/files/Q?name=sheet.pdf';
  ctx.body = async () => Buffer.from('%PDF-1.7\n%%EOF\n');
  await handleFiles(ctx);
  assert.equal(answers[0].mime, 'application/pdf');
  const file = answers.pop();
  for (const name of [file.name, '../outside', 'photo.png']) {
    await assert.rejects(handleFiles({...ctx, route: '/api/files/' + name, method: 'GET'}), {status: 404});
  }
});

test('图片和文件共用数量与磁盘上限，同时上传只允许剩余额度', async t => {
  const {ctx, images, answers} = fixture(t);
  answers.push({name: 'old.png'});
  fs.writeFileSync(path.join(images, 'old.png'), 'photo');
  ctx.MAX_TOTAL = 10;
  await assert.rejects(handleFiles(ctx), {status: 413});
  ctx.MAX_TOTAL = 2048;
  ctx.MAX_ATTACH = 2;
  const outcomes = await Promise.allSettled([handleFiles(ctx), handleFiles(ctx)]);
  assert.equal(outcomes.filter(o => o.status === 'fulfilled').length, 1);
  assert.equal(outcomes.find(o => o.status === 'rejected').reason.status, 409);
  assert.equal(answers.length, 2);
});

test('读取上传数据期间交卷，或保存答卷失败，均不能产生新关联', async t => {
  const {ctx, images, answers} = fixture(t);
  const broken = {...ctx, persist() {throw new Error('保存失败');}};
  await assert.rejects(handleFiles(broken), /保存失败/);
  assert.deepEqual(answers, []);
  ctx.body = async () => { C.submit(ctx.state, ctx.p, true); return Buffer.from('已交卷'); };
  await assert.rejects(handleFiles(ctx), {status: 409});
  assert.deepEqual(answers, []);
  assert.deepEqual(fs.readdirSync(images), []);
});
