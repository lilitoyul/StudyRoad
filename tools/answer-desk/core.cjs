'use strict';
const { randomBytes, timingSafeEqual } = require('node:crypto');
const MAX_TEXT = 100000;
const ID = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/;
function error(message, status = 400) { return Object.assign(new Error(message), {status}); }
function id(value) { if (typeof value !== 'string' || !ID.test(value)) throw error('无效的 ID'); return value; }
function str(value, max, label, required = true) {
  if(typeof value !== 'string' || value.length > max || (required && !value.trim())) throw error('无效的 '+label);
  return value;
}
/** 显式模式优先。旧题包只根据题面推断初始工具，不改变答案内容。 */
function editorSettings(q, title, prompt) {
  if(q.mode !== undefined && !['text','math','code'].includes(q.mode)) throw error('未知的作答模式');
  const language=q.language;
  if(language !== undefined && (typeof language !== 'string'|| !/^[A-Za-z][A-Za-z0-9+#_.-]{0,23}$/.test(language))) {
    throw error('无效的编程语言标识');
  }
  const text=title+'\n'+prompt;
  const code=language || /编写|补全代码|写出代码|编程实现|实现(?:一个|函数)|def \w+\s*\(|\x60{3}[a-z]+/i.test(text);
  const math=/\$[^$\n]+\$|证明|推导|手算|公式|等式|不等式|[∑∫∀∃⇒⇔]/.test(text);
  const mode=q.mode ?? (code?'code':math?'math':'text');
  return language ? {mode, language} : {mode};
}
function paper(input) {
  if(!input || !Array.isArray(input.questions) || input.questions.length < 1 || input.questions.length > 30) throw error('试卷需要 1–30 道题');
  const seen = new Set();
  return { version: 1, title: str(input.title, 180, '试卷标题'), source: str(input.source ?? '', 500, '任务来源', false),
    questions: input.questions.map(q => {
      if(!q || typeof q !== 'object') throw error('无效题目');
      const qid = id(q.id); if(seen.has(qid)) throw error('题号重复'); seen.add(qid);
      const title=str(q.title,180,'题目标题'), prompt=str(q.prompt,20000,'题面');
      return {id:qid,title,prompt,...editorSettings(q,title,prompt)};
    }) };
}
function token() { return randomBytes(32).toString('hex'); }
function equalsToken(actual, expected) {
  if(!expected || typeof actual !== 'string' || actual.length !== expected.length) return false;
  const left = Buffer.from(actual), right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left,right);
}
function createState(p) {
  return {version:1,status:'draft',createdAt:new Date().toISOString(), submittedAt:null,
    answers:Object.fromEntries(p.questions.map(q=>[q.id,{text:'',revision:0,attachments:[]}]))};
}
function question(p, qid) { const q = p.questions.find(x=>x.id===qid); if(!q) throw error('题号不存在',404); return q; }
function draft(state,p,qid,text,revision) {
  if(state.status!=='draft') throw error('已提交，不能修改',409);
  question(p,qid); const a=state.answers[qid]; str(text,MAX_TEXT,'答案',false);
  if(!Number.isInteger(revision) || revision!==a.revision) throw error('草稿版本冲突，请保留本地内容并重新加载',409);
  a.text=text; a.revision++; return a.revision;
}
function submit(state,p,allowEmpty=false) {
  if(state.status!=='draft') throw error('答卷已经提交',409);
  const empty=p.questions.filter(q=>!state.answers[q.id].text.trim()&&!state.answers[q.id].attachments.length).map(q=>q.id);
  if(empty.length && !allowEmpty) throw error('尚有未答题目：'+empty.join(', '),409);
  state.status='submitted'; state.submittedAt=new Date().toISOString(); return state;
}
function imageType(b) {
  if(!Buffer.isBuffer(b) || b.length<12) return null;
  if(b[0]===0xff&&b[1]===0xd8&&b[2]===0xff) return {ext:'jpg',mime:'image/jpeg'};
  if(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return {ext:'png',mime:'image/png'};
  if(b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP') return {ext:'webp',mime:'image/webp'};
  return null;
}
function isLoopback(ip) { return ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(ip); }
module.exports={MAX_TEXT,error,id,paper,token,equalsToken,createState,question,draft,submit,imageType,isLoopback};
