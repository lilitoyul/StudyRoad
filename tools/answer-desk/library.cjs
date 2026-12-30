'use strict';

const {execFile} = require('node:child_process');
const path = require('node:path').posix;
const C = require('./core.cjs');

const MAX_FILE = 2 * 1024 * 1024;
const MAX_BATCH = 32 * 1024 * 1024;
const LOG = /^logs\/(\d{4}-\d{2}-\d{2})\.md$/;
const TASK = /^tasks\/(\d{4}-\d{2}-\d{2})(?:-[\w-]+)?\.md$/;
const WORK = /^(?:algorithms\/(solutions|notebooks|mistakes)|mathematics\/[\w-]+\/(notes|exercises|mistakes))\/(\d[\p{L}\p{N}_.-]*)\.(md|py|ipynb)$/u;
const KINDS = {solutions:'作答', notebooks:'笔记', mistakes:'错题', notes:'笔记', exercises:'作答'};
const FORMATS = {'.md':'Markdown', '.py':'Python', '.ipynb':'Notebook'};

function today() {
  return new Date(Date.now() + 8 * 3600_000).toISOString().slice(0,10);
}

// 只读 HEAD 中的普通文件。文件名和用户查询都不进入 Git 命令行。
function git(root, args, input = '') {
  return new Promise((resolve, reject) => {
    const child = execFile('git', ['--no-optional-locks', '--no-replace-objects', ...args], {
      cwd:root, windowsHide:true, timeout:12000, maxBuffer:MAX_BATCH, encoding:'buffer',
      env:{...process.env, GIT_TERMINAL_PROMPT:'0', GIT_NO_LAZY_FETCH:'1'}
    }, (error, stdout) => error ? reject(error) : resolve(stdout));
    child.stdin.on('error', reject);
    child.stdin.end(input);
  });
}

/** 仅选择日志、课包和符合学科目录约定的资料，拒绝符号链接、未来日期和非正文文件。 */
function candidates(tree, date) {
  const entries = new Map();
  for (const row of tree.split('\0')) {
    const parts = /^100(?:644|755) blob ([a-f0-9]{40,64}) +(\d+)\t(.+)$/.exec(row);
    if (!parts) continue;
    const [,hash,length,name] = parts;
    const dated = LOG.exec(name) || TASK.exec(name);
    const work = WORK.exec(name);
    if (dated ? dated[1] > date : !work) continue;
    if (/\.\.|(?:^|[\/_.-])(?:draft|private|backup|secret|tmp)(?:[\/_.-]|$)|草稿|未归档/i.test(name)) continue;
    if (Number(length) > MAX_FILE) continue;
    entries.set(name,{hash,size:Number(length)});
  }
  return entries;
}

async function blobs(root, entries, names) {
  const rows = Array.from(names, name => ({name,...entries.get(name)}));
  if (!rows.length) return new Map();
  if (rows.reduce((n,row)=>n+row.size+100,0)>MAX_BATCH) throw C.error('归档资料过大，请检查单份文件大小。',413);
  const data = await git(root, ['cat-file','--batch'], rows.map(row=>row.hash+'\n').join(''));
  const files = new Map();
  let offset = 0;
  for (const {name, hash, size} of rows) {
    const end = data.indexOf(10,offset);
    if (end < 0 || data.toString('ascii', offset, end) !== hash+' blob '+size) {
      throw C.error('归档版本已变化，请刷新目录。',409);
    }
    files.set(name, data.toString('utf8', end+1,end+1+size).replace(/^\uFEFF/,''));
    offset = end+size+2;
  }
  return files;
}

function cellsOf(name, content) {
  if (name.endsWith('.py')) return [{type:'code',text:content}];
  if (!name.endsWith('.ipynb')) return [{type:'markdown',text:content}];
  let book;
  try { book = JSON.parse(content); } catch { return []; }
  if (!Array.isArray(book?.cells)) return [];
  const cells = [];
  for (const cell of book.cells) {
    if (!['markdown','code'].includes(cell?.cell_type)) continue;
    const source = cell.source;
    const text = Array.isArray(source) && source.every(s=>typeof s==='string') ? source.join('') : source;
    if (typeof text==='string' && text.trim()) cells.push({type:cell.cell_type, text});
  }
  return cells;
}

function titleOf(text,name) {
  const first = text.trim().split('\n',1)[0].replace(/^(?:#+|"{3}|'{3})\s*/,'').trim();
  return first.slice(0,140) || path.basename(name);
}

function entry(name,subject,kind,date,cells) {
  const text = cells.map(cell=>cell.text).join('\n');
  const title = titleOf(text,name);
  const meta = {id:name,path:name,title,subject,kind,date,format:FORMATS[path.extname(name)]};
  const search = (name+'\n'+text.replace(/<details\b[^>]*>[\s\S]*?<\/details>/gi,'')).toLowerCase();
  // 归档首个课包引用是原题。后续复习记录可能引用另一天的课包，不能据此改写题目归属。
  const task = text.match(/tasks\/\d{4}-\d{2}-\d{2}(?:-[\w-]+)?\.md\b/)?.[0];
  return {meta,cells,search,task};
}

// 混合课包按学科拆出原题。只收录同时有日志和相应学科成果支持的部分。
function taskEntries(name, content, subjects) {
  const headings = Array.from(content.matchAll(/^##\s+(.+)$/gm));
  const parts = [];
  for (const [i,heading] of headings.entries()) {
    const subject = /^(?:[一二三四五六七八九十\d]+[、.]\s*)?(?:每日)?(数学|算法)/.exec(heading[1])?.[1];
    if (!subject) continue;
    const text = content.slice(heading.index, headings[i+1]?.index).trim();
    parts.push({subject,text});
  }
  if (!parts.length && subjects.size===1) parts.push({subject:[...subjects][0],text:content});
  return parts.filter(p=>subjects.has(p.subject)).map(({subject,text},index)=>{
    const item = entry(name,subject,'题目',TASK.exec(name)[1],[{type:'markdown',text}]);
    item.meta.id += '#' + index;
    item.task=name;
    return item;
  });
}

/** 根据已归档日期日志建立索引。只读取被日志明确链接的成果，再按成果引用加载课包。 */
async function buildLibrary(entries, read) {
  const logs = await read([...entries.keys()].filter(name=>LOG.test(name)).sort());
  const links = new Map();
  for (const [log, source] of logs) {
    const date = LOG.exec(log)[1];
    for (const match of source.matchAll(/\]\(\.\.\/([^\s)#?]+)(?:#[^)]*)?\)/g)) {
      const name = match[1];
      if (entries.has(name) && !LOG.test(name) && !links.has(name)) links.set(name,date);
    }
  }
  const works = await read([...links.keys()].filter(name=>WORK.test(name)));
  const rows = [];
  const taskSubjects = new Map();
  let unreadable = 0;
  for (const [name,source] of works) {
    const cells = cellsOf(name,source);
    if (!cells.length) { unreadable++; continue; }
    const [,algo,math] = WORK.exec(name);
    const subject = algo ? '算法' : '数学';
    const work = entry(name,subject,KINDS[algo||math],links.get(name),cells);
    const {task}=work;
    if (task && links.has(task) && TASK.exec(task)[1]<=work.meta.date) {
      if (!taskSubjects.has(task)) taskSubjects.set(task,new Set());
      taskSubjects.get(task).add(subject);
    } else {
      work.task=undefined;
    }
    rows.push(work);
  }
  const tasks = await read([...taskSubjects.keys()]);
  for (const [name,source] of tasks) rows.push(...taskEntries(name,source,taskSubjects.get(name)));
  const order = ['题目','笔记','错题','作答'];
  rows.sort((a,b)=>b.meta.date.localeCompare(a.meta.date)
    || order.indexOf(a.meta.kind)-order.indexOf(b.meta.kind)
    || a.meta.path.localeCompare(b.meta.path));
  return {rows,unreadable};
}

let cached;
async function archive(root,refresh) {
  const now = Date.now();
  if (!refresh && cached?.root===root && now < cached.expires) return cached.promise;
  const promise = git(root,['ls-tree','-r','-z','-l','--full-tree','HEAD','--','logs','mathematics','algorithms','tasks'])
    .then(tree=>{
      const entries = candidates(tree.toString('utf8'), today());
      return buildLibrary(entries,names=>blobs(root,entries,names));
    });
  cached = {root,expires:now+60_000,promise};
  try { return await promise; }
  catch (error) {
    if (cached?.promise===promise) cached = undefined;
    throw error;
  }
}

// 只把安全渲染后的 Markdown 作为 HTML。提示外层使用静态 details 结构，忽略原文件属性。
function blocks(cells, render) {
  const result = [];
  for (const {type,text} of cells) {
    if (type==='code') {result.push({type,text}); continue;}
    let offset = 0;
    const markdown = source => {
      if (source.trim()) result.push({type:'markdown',html:render(source)});
    };
    for (const match of text.matchAll(/<details\b[^>]*>([\s\S]*?)<\/details>/gi)) {
      markdown(text.slice(offset,match.index));
      const body = match[1];
      const summary = /<summary\b[^>]*>([\s\S]*?)<\/summary>/i.exec(body);
      const label = summary?.[1].replace(/<[^>]+>/g,'').trim() || '展开提示';
      const contents = (summary ? body.replace(summary[0],'') : body).replace(/<\/?p>|<br\s*\/?>/gi,'\n');
      result.push({type:'hint',label,html:render(contents)});
      offset=match.index+match[0].length;
    }
    markdown(text.slice(offset));
  }
  return result;
}

/** 桌面只读接口。详情 ID 只匹配索引中的记录，不把请求参数解析为路径。 */
async function handleLibrary({route,method,u,req,res,auth,send,render,ROOT}) {
  if (route!=='/api/library' && !route.startsWith('/api/library/')) return false;
  auth(req,'desk');
  if (method!=='GET') throw C.error('复习资料只支持读取。',405);
  if (route!=='/api/library' && route!=='/api/library/item') throw C.error('没有此复习页面。',404);
  try {
    const {rows,unreadable} = await archive(ROOT,u.searchParams.get('refresh')==='1');
    if (route==='/api/library') {
      const q = (u.searchParams.get('q')||'').trim().toLowerCase();
      if (q.length>120) throw C.error('请缩短搜索词。');
      const items = rows.filter(r=>!q || r.search.includes(q)).map(r=>r.meta);
      send(res,200,{items,unreadable});
    } else {
      const item = rows.find(r=>r.meta.id===u.searchParams.get('id'));
      if (!item) throw C.error('未找到这份归档，请刷新目录。',404);
      const related = rows.filter(r=>r!==item && r.meta.subject===item.meta.subject
        && item.task && r.task===item.task).map(r=>r.meta);
      send(res,200,{...item.meta,blocks:blocks(item.cells,render),related});
    }
    return true;
  } catch(error) {
    if (error.status) throw error;
    throw C.error('无法读取已提交的归档。请检查本机 Git 和仓库版本，再刷新目录。',503);
  }
}

module.exports = {handleLibrary,candidates,buildLibrary,blocks};
