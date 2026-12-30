'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {candidates,buildLibrary,blocks,handleLibrary} = require('../library.cjs');
const {markdownRenderer} = require('../desk.cjs');

const log = 'logs/2026-12-29.md';
const task = 'tasks/2026-12-29.md';
const note = 'mathematics/analysis/notes/00-02-sets.md';
const exercise = 'mathematics/analysis/exercises/00-02-m1.py';
const book = 'algorithms/notebooks/004_count.ipynb';
const mistake = 'algorithms/mistakes/004_count.md';

function tree(names, mode='100644') {
  return names.map(name=>mode+' blob '+ 'b'.repeat(40)+'     148\t'+name+'\0').join('');
}
function link(name) { return '[资料](../'+name+')'; }
function load(data, read=[]) {
  const names = candidates(tree(Object.keys(data)),'2026-12-29');
  return buildLibrary(names, async files=>{
    read.push(...files);
    return new Map(files.map(name=>[name,data[name]]));
  });
}

test('only dated archive documents and conventional regular files before today are eligible',()=>{
  const safe = [log,task,note,exercise,book,mistake];
  const names = [...safe,'logs/README.md','logs/2026-12-30.md','tasks/2026-12-30-extra.md',
    'logs/../tasks/2026-12-29.md','mathematics/../notes/00-01.md','algorithms/solutions/001_draft.py',
    'mathematics/private/notes/00-01.md',
    'algorithms/solutions/001-草稿.py','algorithms/notebooks/.ipynb_checkpoints/001.ipynb',
    '.studyroad-private/answers.json','algorithms/solutions/001.py.exe','research/papers/private.md'];
  const listing = tree(names)+tree(['algorithms/solutions/001_link.py'],'120000')
    +tree(['algorithms/solutions/001_large.py']).replace(' 148\t',' 3000000\t');
  assert.deepEqual([...candidates(listing,'2026-12-29').keys()],safe);
});

test('logs select completed work, not all teaching tasks or unlinked drafts',async()=>{
  const unlinked='algorithms/solutions/005_other.py';
  const unused='tasks/2026-12-29-extra.md';
  const read=[];
  const {rows}=await load({
    [log]:[link(task),link(note)+' ',link(unused),'[原实验](../'+exercise+'#实验)'].join('\n'),
    [task]:'# 正式课\n## 一、数学分析 0.2\n求差集。\n## 二、每日算法 004\n待学习的模块',
    [note]:'# 0.2 · 集合\n[原题](../../../'+task+')',
    [exercise]:'"""集合实验\n任务文件 '+task+'\n"""\nprint(1)',
    [unlinked]:'尚未归档', [unused]:'无成果的课包'
  },read);
  assert.deepEqual(read.sort(),[log,task,note,exercise].sort());
  assert.equal(rows.length,3);
  assert.equal(rows[0].meta.kind,'题目');
  assert.equal(rows[0].meta.subject,'数学');
  assert.match(rows[0].search,/求差集/);
  assert.doesNotMatch(rows[0].search,/待学习的模块/);
  assert.equal(rows.find(r=>r.meta.path===exercise).cells[0].type,'code');
  assert.equal(rows.find(r=>r.meta.path===note).task,task);
});

test('mixed tasks are split by subject once and dates use the first archived record',async()=>{
  const original='tasks/2026-12-28.md';
  const {rows}=await load({
    [log]:[link(original),link(note),link(mistake)].join('\n'),
    'logs/2026-12-28.md':link(note),
    [original]:'## 数学分析\n集合\n## 每日算法 004\n数对',
    [note]:'# 集合\n'+original, [mistake]:'# 004 · 边界\n'+original
  });
  assert.deepEqual(rows.filter(r=>r.meta.kind==='题目').map(r=>r.meta.subject).sort(),['数学','算法'].sort());
  assert.equal(new Set(rows.map(r=>r.meta.id)).size,4);
  assert.equal(rows.find(r=>r.meta.path===note).meta.date,'2026-12-28');
  assert.equal(rows.find(r=>r.meta.path===mistake).meta.kind,'错题');
});

test('later review references do not replace the original problem or link unrelated answers',async()=>{
  const origin='tasks/2026-12-28-warmup.md';
  const {rows}=await load({
    [log]:[link(task),link(origin),link(mistake)].join('\n'),
    [task]:'## 每日算法 004\n数对', [origin]:'## 算法题 01\n最长子数组',
    [mistake]:'# 001\n[原题](../../'+origin+')\n[隔日复习](../../'+task+')'
  });
  assert.deepEqual(rows.filter(r=>r.meta.kind==='题目').map(r=>r.meta.path),[origin]);
});

test('Notebook reads markdown and code only, omits output, and collapses hints even if open',async()=>{
  const {rows}=await load({
    [log]:link(book),
    [book]:JSON.stringify({metadata:{key:'private'},cells:[
      {cell_type:'markdown',source:['# 004 · 证明\n','求 $x^2$。\n',
        '<details open><summary>想一想</summary>\n<p>hidden-hint</p>\n</details>'],
        attachments:{'a.png':'private'}},
      {cell_type:'code',source:'print("test")',outputs:[{text:'private'}]},
      {cell_type:'raw',source:'private'}
    ]})
  });
  assert.equal(rows.length,1);
  assert.doesNotMatch(rows[0].search,/hidden-hint|private/);
  const result=blocks(rows[0].cells,markdownRenderer());
  assert.deepEqual(result.map(r=>r.type),['markdown','hint','code']);
  assert.equal(result[1].label,'想一想');
  assert.match(result[1].html,/hidden-hint/);
  assert.equal(result[2].text,'print("test")');
  assert.doesNotMatch(JSON.stringify(result),/private|<details open>/);
});

test('a corrupt Notebook does not block other materials',async()=>{
  const {rows,unreadable}=await load({[log]:link(book)+link(note),[book]:'{', [note]:'# 集合'});
  assert.equal(rows.length,1);
  assert.equal(unreadable,1);
  assert.deepEqual(await load({}),{rows:[],unreadable:0});
});

test('untrusted raw HTML, external images and hint attributes stay inert',()=>{
  const content='<script>alert(1)</script>\n![x](https://example.test/1.png)\n'
    +'<details ontoggle="evil()"><summary>提示</summary><img src=x onerror=evil()></details>';
  const result=blocks([{type:'markdown',text:content}],markdownRenderer());
  assert.doesNotMatch(JSON.stringify(result),/<script|<img|ontoggle/);
});

test('all library routes require desktop scope and reject mutations',async()=>{
  const auth=(_,scope)=>{ assert.equal(scope,'desk'); throw Object.assign(Error('denied'),{status:403}); };
  assert.equal(await handleLibrary({route:'/api/desk',auth}),false);
  for (const route of ['/api/library','/api/library/item','/api/library/../answers']) {
    await assert.rejects(handleLibrary({route,method:'GET',auth}),{status:403});
  }
  await assert.rejects(handleLibrary({route:'/api/library',method:'POST',auth(){}}),{status:405});
  await assert.rejects(handleLibrary({route:'/api/library/file',method:'GET',auth(){}}),{status:404});
});
