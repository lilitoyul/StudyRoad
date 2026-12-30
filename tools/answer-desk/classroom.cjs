'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { TextDecoder } = require('node:util');
const C = require('./core.cjs');

const TEXT_TYPES = new Set(['txt', 'md', 'tex', 'csv', 'json', 'ipynb', 'py', 'js', 'ts', 'java',
  'go', 'rs', 'c', 'h', 'cpp', 'hpp', 'sql']);
const FILES_PREFIX = '/api/files/';
const PDF_TAIL_SIZE = 1024;

// 原名只用于显示和下载。私有目录只用随机名存放普通数据文件，避免被当作脚本加载。
function validateName(name) {
  if (typeof name !== 'string' || !name.trim() || Buffer.byteLength(name) > 240 ||
      /^[. ]|[\\/:*?"<>|\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(name) ||
      /^(?:CON|PRN|AUX|NUL|COM\d|LPT\d)\./i.test(name)) {
    throw C.error('附件名无效，请使用较短的普通文件名');
  }
  const ext = path.extname(name).slice(1).toLowerCase();
  if (ext !== 'pdf' && !TEXT_TYPES.has(ext)) throw C.error('仅支持 PDF、UTF-8 文档和指定的源文件');
  return ext;
}

function fileType(bytes, ext) {
  if (!bytes.length) throw C.error('附件为空');
  if (ext === 'pdf') {
    if (!/^%PDF-\d\.\d/.test(bytes.subarray(0, 8).toString('latin1')) ||
        !bytes.subarray(-PDF_TAIL_SIZE).includes('%%EOF')) throw C.error('PDF 文件头或末尾不完整');
    return 'application/pdf';
  }
  try {
    if (!bytes.includes(0) && !bytes.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
      new TextDecoder('utf-8', {fatal: true}).decode(bytes);
      return 'text/plain';
    }
  } catch {
    // 二进制内容和不支持的字符编码都交由用户转换，不把附件片段带入错误信息。
  }
  throw C.error('请上传 UTF-8 编码的文本文件');
}

function requireDraft(state) {
  if (state.status !== 'draft') throw C.error('答卷已提交，不能添加附件', 409);
}

async function uploadFile(ctx, id) {
  const { state, p, req, body, f, MAX_UPLOAD, MAX_ATTACH, MAX_TOTAL, persist } = ctx;
  C.question(p, id);
  requireDraft(state);
  const originalName = new URL(req.url, 'http://127.0.0.1').searchParams.get('name');
  const ext = validateName(originalName);
  const bytes = await body(req, MAX_UPLOAD);
  // 读取文件期间可能已经交卷。复查后到同步落盘之间不可让出执行权，避免与图片争抢配额。
  requireDraft(state);
  const attachments = state.answers[id].attachments;
  if (attachments.length >= MAX_ATTACH) throw C.error('本题附件数量已达上限', 409);
  const used = fs.readdirSync(f.images).reduce((n, file) => n + fs.statSync(path.join(f.images, file)).size, 0);
  if (used + bytes.length > MAX_TOTAL) throw C.error('答卷附件总量已达上限', 413);
  const mime = fileType(bytes, ext);
  const name = C.token().slice(0, 32) + '.bin';
  const file = path.join(f.images, name);
  fs.writeFileSync(file, bytes, {flag: 'wx', mode: 0o600});
  attachments.push({kind: 'file', name, originalName, mime, size: bytes.length, source: 'desk',
    addedAt: new Date().toISOString()});
  try {
    persist();
  } catch (error) {
    attachments.pop();
    fs.unlinkSync(file);
    throw error;
  }
  ctx.send(ctx.res, 201, {ok: true, name});
}

function downloadFile(ctx, name) {
  const { state, f, res, send, MAX_UPLOAD } = ctx;
  if (!/^[a-f0-9]{32}\.bin$/.test(name)) throw C.error('附件不存在', 404);
  const meta = Object.values(state.answers).flatMap(a => a.attachments)
    .find(a => a.kind === 'file' && a.name === name);
  if (!meta) throw C.error('附件已移除或不存在', 404);
  const file = path.join(f.images, name);
  const stat = fs.lstatSync(file, {throwIfNoEntry: false});
  if (!stat?.isFile() || stat.size !== meta.size || stat.size > MAX_UPLOAD) throw C.error('附件丢失或已变化', 404);
  validateName(meta.originalName);
  const encoded = encodeURIComponent(meta.originalName).replace(/['()*]/g, ch => '%' + ch.charCodeAt(0).toString(16));
  res.setHeader('Content-Disposition', "attachment; filename*=UTF-8''" + encoded);
  send(res, 200, fs.readFileSync(file), 'application/octet-stream');
}

/** 处理桌面端附件上传与下载。只在匹配附件路径且响应已发送时返回 true。 */
async function handleFiles(ctx) {
  const { route, method, req, auth } = ctx;
  if (!route.startsWith(FILES_PREFIX)) return false;
  auth(req, 'desk');
  const id = route.slice(FILES_PREFIX.length);
  if (method === 'POST') await uploadFile(ctx, id);
  else if (method === 'GET') downloadFile(ctx, id);
  else throw C.error('不支持的附件操作', 405);
  return true;
}

module.exports = {handleFiles};
