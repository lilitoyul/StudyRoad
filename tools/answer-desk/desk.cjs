#!/usr/bin/env node
'use strict';
const fs=require('node:fs'), path=require('node:path'), os=require('node:os'), http=require('node:http');
const {spawn}=require('node:child_process');
const C=require('./core.cjs');
const ROOT=path.resolve(__dirname,'../..');
const DATA=path.join(ROOT,'.studyroad-private','answer-desk');
const UI=path.join(__dirname,'ui');
const LIBRARY_ID='library';
const SERVICE_VERSION=2;
const IDE_REQUEST=path.join(DATA,'ide-request.txt'), IDE_ACK=path.join(DATA,'ide-ack.txt');
const OPEN_ID=/^[a-f0-9]{16}$/;
const IDE_REQUEST_TTL_MS=25_000, POLL_MS=200, ACK_WAIT_MS=3000, PAGE_WAIT_MS=3200;
const UI_ASSETS=/^\/(app|style|center|classroom|library|exam)\.(js|css)$/;
const MAX_UPLOAD=15*1024*1024, MAX_ATTACH=12, MAX_TOTAL=200*1024*1024, LIMIT=4*60*60*1000;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const json=(file)=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
function write(file, value) {
  fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
  const temp=file+'.'+C.token().slice(0,12)+'.tmp';
  try {fs.writeFileSync(temp,JSON.stringify(value,null,2)+'\n',{mode:0o600,flag:'wx'});fs.renameSync(temp,file);}
  finally {try{fs.unlinkSync(temp);}catch(e){if(e.code!=='ENOENT')throw e;}}
}
function textFile(file,text){fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});const tmp=file+'.'+C.token().slice(0,12)+'.tmp';fs.writeFileSync(tmp,text,{mode:0o600,flag:'wx'});fs.renameSync(tmp,file);}
const exists=fs.existsSync;
function dir(sid){return path.join(DATA,C.id(sid));}
function files(sid){const d=dir(sid);return {d,paper:path.join(d,'paper.json'),state:path.join(d,'answers.json'),runtime:path.join(d,'runtime.json'),images:path.join(d,'images'),submission:path.join(d,'submitted.json'),lock:path.join(d,'server.lock')};}
function localIPs(){
  const privateIP=ip=>/^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(ip)&&ip.split('.').length===4&&ip.split('.').every(x=>/^\d{1,3}$/.test(x)&&Number(x)<=255);
  const manual=process.env.STUDYROAD_PHONE_IP;
  if(manual&&privateIP(manual))return [manual];
  try{return [...new Set(Object.values(os.networkInterfaces()).flat().filter(x=>x&&x.family==='IPv4'&&!x.internal&&privateIP(x.address)).map(x=>x.address))];}catch{return [];}
}
function readRuntime(f){try{return json(f.runtime);}catch{return null;}}
function validRuntime(r){return r&&Number.isInteger(r.port)&&r.port>0&&r.port<=65535&&typeof r.deskToken==='string'&&/^[a-f0-9]{64}$/.test(r.deskToken);}
async function alive(r){
  if(!validRuntime(r))return false;
  try {const res=await fetch('http://127.0.0.1:'+r.port+'/api/status',{headers:{'X-Desk-Token':r.deskToken},signal:AbortSignal.timeout(700)});return res.ok;}catch{return false;}
}
function init(p){
  const validated=C.paper(p);
  const sid=new Date().toISOString().slice(0,10)+'-'+C.token().slice(0,12),f=files(sid);
  fs.mkdirSync(DATA,{recursive:true,mode:0o700});fs.mkdirSync(f.d,{mode:0o700});
  write(f.paper,validated);write(f.state,C.createState(validated));return sid;
}
function openBrowser(url){
  let command,args;
  if(process.platform==='win32'){command='rundll32.exe';args=['url.dll,FileProtocolHandler',url];}
  else if(process.platform==='darwin'){command='open';args=[url];}
  else {command='xdg-open';args=[url];}
  const child=spawn(command,args,{detached:true,stdio:'ignore'});child.on('error',()=>console.error('未能打开系统浏览器，请检查默认浏览器后重试。'));child.unref();
}
function deskUrl(runtime){return 'http://127.0.0.1:'+runtime.port+'/#desk='+runtime.deskToken;}
function bridgeText(file){
  try{
    const stat=fs.lstatSync(file);
    const age=Date.now()-stat.mtimeMs;
    if(stat.isFile()&&stat.size<=300&&age>=-1000&&age<=IDE_REQUEST_TTL_MS)return fs.readFileSync(file,'utf8');
  }catch{/* 插件未安装或回执尚未写完。 */}
  return '';
}
function activeOpenId(runtime){
  const message=bridgeText(IDE_REQUEST);
  const id=message.slice(0,16);
  return OPEN_ID.test(id)&&message===id+'\n'+deskUrl(runtime)+'\n'?id:undefined;
}

/** 插件回执仅说明已经调用 loadURL。若页面没有完成挂载，只重新导航一次。 */
async function openInIdea(runtime,f,pause=wait){
  const ready=path.join(f.d,'ide-ready.txt');
  let previous;
  for(let attempt=0;attempt<2;attempt++){
    if(previous && bridgeText(IDE_REQUEST)!==previous)return 'superseded';
    const id=C.token().slice(0,16);
    const message=id+'\n'+deskUrl(runtime)+'\n';
    textFile(IDE_REQUEST,message);
    previous=message;
    let acknowledged=false,remaining=ACK_WAIT_MS;
    while(remaining>0){
      await pause(POLL_MS);
      remaining-=POLL_MS;
      if(bridgeText(IDE_REQUEST)!==message)return 'superseded';
      if(!acknowledged && bridgeText(IDE_ACK)===message){
        if(!runtime.pageReady)return 'legacy';
        acknowledged=true;
        remaining=PAGE_WAIT_MS;
      }
      if(acknowledged && bridgeText(ready)===id)return 'ready';
    }
    if(!acknowledged){
      if(bridgeText(IDE_REQUEST)===message)textFile(IDE_REQUEST,'');
      return 'unavailable';
    }
  }
  // 回退浏览器前使本次邀请失效，避免外部页面代替内嵌窗口确认后续请求。
  if(bridgeText(IDE_REQUEST)===previous)textFile(IDE_REQUEST,'');
  return 'timeout';
}

async function launch(sid, opts){
  const f=files(sid);
  if(sid===LIBRARY_ID)fs.mkdirSync(f.d,{recursive:true,mode:0o700});
  else if(!exists(f.paper))throw C.error('找不到答卷');
  let r=readRuntime(f);
  const running=await alive(r);
  if(running && r.version!==SERVICE_VERSION){
    throw C.error('该答卷仍由旧版服务运行。请先在原页面保存草稿，然后执行 node tools/answer-desk/desk.cjs stop '+sid+'，待服务退出后再重开。');
  }
  if(!running){
    const log=fs.openSync(path.join(f.d,'server.log'),'a',0o600);
    const child=spawn(process.execPath,[__filename,'serve',sid,...(opts.phone?['--phone']:[])],{detached:true,stdio:['ignore',log,log],windowsHide:true});
    child.on('error',e=>console.error('启动失败：'+e.message));child.unref();fs.closeSync(log);
    for(let i=0;i<50;i++){await wait(200);r=readRuntime(f);if(await alive(r))break;}
    if(!(await alive(r)))throw C.error('答题台未启动，请检查 '+path.join(f.d,'server.log'));
  }
  if(opts.phone&&!r.phone)console.error('已有答卷服务，请在答题台点击「手机传图」启用。');
  if(!opts.noOpen){
    const result=await openInIdea(r,f);
    if(result==='ready')console.log('IDEA 工具窗口已打开，页面已就绪。');
    else if(result==='legacy')console.log('IDEA 已接收打开请求，旧服务未验证页面显示。');
    else if(result==='superseded')console.log('新的打开请求已替代本次请求。');
    else{
      openBrowser(deskUrl(r));
      console.log(result==='timeout'?'IDEA 重试后仍未确认页面就绪，已请求系统浏览器打开。':'已请求在系统浏览器打开（IDE 插件未响应）。');
    }
  }
  if(sid===LIBRARY_ID)console.log('复习资料已就绪。关闭服务可运行 node tools/answer-desk/desk.cjs stop library');
  else console.log('答卷 ID：'+sid+'\n提交后：node tools/answer-desk/desk.cjs read '+sid+'\n如未自动打开：node tools/answer-desk/desk.cjs resume '+sid);
}
function markdownRenderer(){
  try {
    const md=require('markdown-it')({html:false,linkify:false,breaks:true});
    const katex=require('katex');
    md.disable('image'); // never load remote images from question or answer
    md.inline.ruler.before('escape','desk_math',(state,silent)=>{
      const start=state.pos, src=state.src;
      if(src[start]!=='$')return false;
      const delimiter=src[start+1]==='$'?'$$':'$';
      const end=src.indexOf(delimiter,start+delimiter.length);
      if(end<0||end===start+delimiter.length)return false;
      if(!silent){const t=state.push('desk_math','',0);t.content=src.slice(start+delimiter.length,end);t.meta={display:delimiter==='$$'};}
      state.pos=end+delimiter.length;return true;
    });
    md.renderer.rules.desk_math=(tokens,i)=>{try{return katex.renderToString(tokens[i].content,{displayMode:tokens[i].meta.display,throwOnError:false,trust:false,strict:'ignore'});}catch{return md.utils.escapeHtml(tokens[i].content);}};
    // Keep preview links inert; avoid navigating away from an answer in progress.
    md.renderer.rules.link_open=()=>'<span class="preview-link">';md.renderer.rules.link_close=()=>'</span>';
    return t=>md.render(t);
  }catch{return t=>'<pre>'+t.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))+'</pre>';}
}
// 测试可把传图监听限制在回环地址。正常使用需在桌面手动开启或显式传入 --phone。
async function serve(sid,phone,phoneHost='0.0.0.0'){
  const libraryOnly=sid===LIBRARY_ID;
  const f=files(sid), p=libraryOnly?null:C.paper(json(f.paper)), state=libraryOnly?{status:'library'}:json(f.state);
  if(exists(f.lock)){
    let old;try{old=json(f.lock);}catch{}
    // An invalid recent startup lock is not assumed stale.
    if(old?.pid){try{process.kill(old.pid,0);return;}catch(e){if(e.code!=='ESRCH')throw e;}}
    else if(Date.now()-fs.statSync(f.lock).mtimeMs<15000)throw C.error('另一个服务正在启动');
    fs.unlinkSync(f.lock);
  }
  fs.writeFileSync(f.lock,JSON.stringify({pid:process.pid}),{flag:'wx',mode:0o600});
  fs.mkdirSync(f.images,{recursive:true,mode:0o700});
  const deskToken=C.token(), render=markdownRenderer();
  let phoneToken=null, phoneEnabled=false, phoneServer=null, server, runtime, last=Date.now(), startingPhone=null;
  const uploadCounts=new Map();
  function persist(){write(f.state,state);}
  function send(res,status,data,type='application/json; charset=utf-8'){
    const body=type.startsWith('application/json')?JSON.stringify(data):data;
    res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
      'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"});
    res.end(body);
  }
  function auth(req,kind){
    const desk=req.socket.localPort===server.address()?.port&&C.isLoopback(req.socket.remoteAddress)&&C.equalsToken(req.headers['x-desk-token'],deskToken);
    const mobile=phoneEnabled&&req.socket.localPort===phoneServer?.address()?.port&&C.equalsToken(req.headers['x-phone-token'],phoneToken);
    if(kind==='desk'?!desk:kind==='phone'?!mobile:!desk&&!mobile)throw C.error('链接无效、过期或权限不足',403);
    if(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)throw C.error('跨来源请求已拒绝',403);
    last=Date.now();return desk?'desk':'phone';
  }
  async function body(req,limit){
    const size=Number(req.headers['content-length']);
    if(!Number.isSafeInteger(size)||size<0||size>limit||req.headers['transfer-encoding'])throw C.error('文件或请求过大，或缺少长度',413);
    let n=0;const chunks=[];
    for await(const chunk of req){n+=chunk.length;if(n>limit)throw C.error('请求过大',413);chunks.push(chunk);}
    return Buffer.concat(chunks);
  }
  async function js(req){try{return JSON.parse((await body(req,512*1024)).toString('utf8'));}catch(e){if(e.status)throw e;throw C.error('请求格式错误');}}
  function asset(res,file,mime){send(res,200,fs.readFileSync(file),mime);}
  function publicState(){return libraryOnly?{libraryOnly:true}:{sessionId:sid,paper:p,status:state.status,submittedAt:state.submittedAt,answers:state.answers,rendered:p.questions.map(q=>render(q.prompt)),phoneEnabled};}
  function phoneUrls(){return phoneEnabled?localIPs().map(ip=>'http://'+ip+':'+phoneServer.address().port+'/phone#phone='+phoneToken):[];}
  async function phoneOn(){
    if(state.status!=='draft')throw C.error('答卷已提交',409);
    if(phoneEnabled)return;
    if(startingPhone)return startingPhone;
    startingPhone=(async()=>{
      const candidate=http.createServer(handler);candidate.requestTimeout=45000;candidate.headersTimeout=10000;
      try{await new Promise((resolve,reject)=>{candidate.once('error',reject);candidate.listen(0,phoneHost,resolve);});}
      catch(e){candidate.close();throw C.error('无法开启局域网传图：'+e.message,503);}
      if(state.status!=='draft'){candidate.close();throw C.error('答卷已提交',409);}
      phoneServer=candidate;phoneToken=C.token();phoneEnabled=true;
      runtime.phone=true;write(f.runtime,runtime);
    })();
    try{await startingPhone;}finally{startingPhone=null;}
  }
  function phoneOff(){
    phoneEnabled=false;phoneToken=null;
    if(phoneServer){phoneServer.close();phoneServer.closeAllConnections?.();phoneServer=null;}
    if(runtime){runtime.phone=false;write(f.runtime,runtime);}
  }
  function complete(){
    const snapshot={version:1,sessionId:sid,paper:p,submittedAt:state.submittedAt,answers:Object.fromEntries(p.questions.map(q=>[q.id,{text:state.answers[q.id].text,attachments:state.answers[q.id].attachments.map(a=>({...a,path:path.relative(ROOT,path.join(f.images,a.name)).split(path.sep).join('/')}))}]))};
    // The authoritative submitted snapshot is written first, then draft state marked submitted.
    if(!exists(f.submission))write(f.submission,snapshot);
    phoneOff();persist();
  }
  // If the process stopped after writing the immutable submission, recover as submitted.
  if(exists(f.submission)&&state.status!=='submitted'){state.status='submitted';state.submittedAt=json(f.submission).submittedAt;persist();}
  if(state.status==='submitted')phoneEnabled=false;
  async function handler(req,res){
    try{
      const u=new URL(req.url,'http://127.0.0.1'), route=u.pathname, method=req.method;
      if(method==='GET'&&(route==='/'||route==='/phone'))return asset(res,path.join(UI,'index.html'),'text/html; charset=utf-8');
      if(method==='GET'&&UI_ASSETS.test(route)){
        const resource=path.join(UI,route.slice(1));
        if(!exists(resource))throw C.error('资源不存在',404);
        return asset(res,resource,route.endsWith('.js')?'text/javascript; charset=utf-8':'text/css; charset=utf-8');
      }
      if(method==='GET'&&route==='/katex.css'){
        const file=path.join(__dirname,'node_modules/katex/dist/katex.min.css');
        return exists(file)?asset(res,file,'text/css; charset=utf-8'):send(res,200,'','text/css; charset=utf-8');
      }
      if(method==='GET'&&/^\/fonts\/KaTeX_[a-zA-Z0-9-]+\.(woff2|woff|ttf)$/.test(route)){
        return asset(res,path.join(__dirname,'node_modules/katex/dist',route.slice(1)),route.endsWith('.woff2')?'font/woff2':route.endsWith('.woff')?'font/woff':'font/ttf');
      }
      if(method==='GET'&&route==='/api/status'){
        auth(req,'desk');
        return send(res,200,{status:state.status,sessionId:sid,openRequestId:activeOpenId(runtime)});
      }
      if(method==='GET'&&route==='/api/desk'){
        auth(req,'desk');
        return send(res,200,{...publicState(),openRequestId:activeOpenId(runtime)});
      }
      if(method==='POST'&&route==='/api/ready'){
        auth(req,'desk');
        const data=await js(req),id=data?.openRequestId;
        if(typeof id!=='string'||!OPEN_ID.test(id)||Object.keys(data).length!==1)throw C.error('无效的打开请求');
        if(id!==activeOpenId(runtime))throw C.error('打开请求已过期或被替代',409);
        textFile(path.join(f.d,'ide-ready.txt'),id);
        return send(res,200,{ok:true});
      }
      if(method==='POST'&&route==='/api/stop'){auth(req,'desk');send(res,200,{ok:true});setTimeout(()=>{phoneOff();server.close(()=>process.exit(0));server.closeAllConnections?.();},100).unref();return;}
      if(route.startsWith('/api/library')){
        auth(req,'desk');
        if(await require('./library.cjs').handleLibrary({route,method,u,req,res,auth,send,render,ROOT,C}))return;
      }
      if(libraryOnly)throw C.error('复习窗口只提供归档资料',404);
      if(route.startsWith('/api/exam/')){
        auth(req,'desk');
        if(await require('./exam.cjs').handleExam({route,method,u,req,res,auth,send,render,ROOT,C,p,sid,f,js}))return;
      }
      if(route.startsWith('/api/files/')){
        auth(req,'desk');
        if(await require('./classroom.cjs').handleFiles({route,method,u,req,res,auth,body,js,send,state,p,f,persist,C,MAX_UPLOAD,MAX_ATTACH,MAX_TOTAL}))return;
      }
      if(method==='POST'&&route==='/api/preview'){auth(req,'desk');const data=await js(req);return send(res,200,{html:render(String(data?.text??'').slice(0,C.MAX_TEXT))});}
      if(method==='POST'&&route==='/api/draft'){
        auth(req,'desk');const data=await js(req);C.question(p,data.id);const old=structuredClone(state.answers[data.id]);
        const revision=C.draft(state,p,data.id,data.text,data.revision);
        try{persist();}catch(e){state.answers[data.id]=old;throw e;}
        return send(res,200,{revision});
      }
      if(method==='GET'&&route==='/api/phone-link'){
        auth(req,'desk');const urls=phoneEnabled?phoneUrls():[],items=[];
        const questionId=u.searchParams.get('question');
        if(questionId!==null)C.question(p,questionId);
        for(const base of urls){
          const url=questionId?base+'&question='+encodeURIComponent(questionId):base;
          let qr=null;
          try{qr=await require('qrcode').toDataURL(url,{width:320,margin:4});}catch{ /* 未安装依赖时保留手动链接 */ }
          items.push({url,qr});
        }
        return send(res,200,{enabled:phoneEnabled,items});
      }
      if(method==='POST'&&route==='/api/phone-on'){auth(req,'desk');await phoneOn();return send(res,200,{ok:true});}
      if(method==='POST'&&route==='/api/phone-off'){auth(req,'desk');phoneOff();return send(res,200,{ok:true});}
      if(method==='GET'&&route==='/api/phone'){
        auth(req,'phone');if(state.status!=='draft')throw C.error('答卷已提交',409);
        return send(res,200,{title:p.title,questions:p.questions.map(({id,title})=>({id,title}))});
      }
      if(method==='POST'&&route.startsWith('/api/upload/')){
        const who=auth(req,'either'), uploadToken=phoneToken;const qid=route.slice('/api/upload/'.length);C.question(p,qid);
        if(state.status!=='draft')throw C.error('答卷已提交',409);
        if(who==='phone'){const n=uploadCounts.get(req.socket.remoteAddress)||0;if(n>=50)throw C.error('上传次数达上限',429);uploadCounts.set(req.socket.remoteAddress,n+1);}
        const bytes=await body(req,MAX_UPLOAD),kind=C.imageType(bytes);
        if(!kind)throw C.error('仅接收 JPEG、PNG、WebP；若手机为 HEIC，请选兼容格式');
        if(state.status!=='draft'||(who==='phone'&&(!phoneEnabled||uploadToken!==phoneToken)))throw C.error('提交或关闭传图后不能再上传',409);
        const a=state.answers[qid];if(a.attachments.length>=MAX_ATTACH)throw C.error('本题附件数量达上限',409);
        const total=fs.readdirSync(f.images).reduce((sum,n)=>sum+fs.statSync(path.join(f.images,n)).size,0);
        if(total+bytes.length>MAX_TOTAL)throw C.error('本次答卷的本地附件总量达 200 MB 上限',413);
        const name=C.token().slice(0,32)+'.'+kind.ext;
        fs.writeFileSync(path.join(f.images,name),bytes,{flag:'wx',mode:0o600});
        a.attachments.push({name,mime:kind.mime,size:bytes.length,source:who,addedAt:new Date().toISOString()});
        try{persist();}catch(e){a.attachments.pop();throw e;}
        return send(res,201,{ok:true,name});
      }
      if(method==='GET'&&route.startsWith('/api/image/')){
        auth(req,'desk');const name=route.slice('/api/image/'.length);
        if(!/^[a-f0-9]{32}\.(jpg|png|webp)$/.test(name))throw C.error('图片不存在',404);
        const a=Object.values(state.answers).flatMap(x=>x.attachments).find(x=>x.name===name);
        if(!a)throw C.error('图片不存在',404);return asset(res,path.join(f.images,name),a.mime);
      }
      if(method==='POST'&&route==='/api/remove'){
        auth(req,'desk');const {id,name}=await js(req);C.question(p,id);
        if(state.status!=='draft')throw C.error('答卷已提交',409);
        const a=state.answers[id],old=a.attachments;a.attachments=old.filter(x=>x.name!==name);
        try{persist();}catch(e){a.attachments=old;throw e;}return send(res,200,{ok:true}); // keep original file in private dir for recovery
      }
      if(method==='POST'&&route==='/api/submit'){
        auth(req,'desk');const data=await js(req),old=structuredClone(state);
        if(data?.revisions && p.questions.some(q=>data.revisions[q.id]!==state.answers[q.id].revision)){
          throw C.error('另一窗口已更新作答。请保留未同步内容，刷新核对后再交卷。',409);
        }
        C.submit(state,p,data?.allowEmpty===true);
        try{complete();}catch(e){if(!exists(f.submission))Object.assign(state,old);throw e;}
        return send(res,200,{ok:true,sessionId:sid,submittedAt:state.submittedAt});
      }
      throw C.error('页面不存在',404);
    }catch(e){if(!res.headersSent)send(res,e.status||500,{error:e.status?e.message:'本地服务出错，请查看日志。'});if(!e.status)console.error(e.message);}
  }
  server=http.createServer(handler);
  server.requestTimeout=45000;server.headersTimeout=10000;
  function cleanup(){try{if(json(f.lock).pid===process.pid)fs.unlinkSync(f.lock);}catch{}try{if(json(f.runtime).pid===process.pid)fs.unlinkSync(f.runtime);}catch{}}
  process.once('exit',cleanup);
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{phoneOff();server.close(()=>process.exit(0));server.closeAllConnections?.();});
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  runtime={version:SERVICE_VERSION,pageReady:true,pid:process.pid,port:server.address().port,deskToken,phone:false};write(f.runtime,runtime);
  if(phone&&state.status==='draft')try{await phoneOn();}catch(e){console.error(e.message);}
  setInterval(()=>{if(Date.now()-last>LIMIT){phoneOff();server.close(()=>process.exit(0));server.closeAllConnections?.();}},60000).unref();
}
async function main(){
  const [cmd,...args]=process.argv.slice(2);const opts={phone:args.includes('--phone'),noOpen:args.includes('--no-open')};const arg=args.find(x=>!x.startsWith('--'));
  if(cmd==='new'){if(!arg)throw C.error('需要题包 JSON 路径');const sid=init(json(path.resolve(arg)));await launch(sid,opts);return;}
  if(cmd==='library'){await launch(LIBRARY_ID,{...opts,phone:false});return;}
  if(cmd==='exam'){
    if(!arg)throw C.error('需要题包 JSON 路径');
    const paper=C.paper(json(path.resolve(arg)));
    const outDir=path.join(DATA,'exports');
    fs.mkdirSync(outDir,{recursive:true,mode:0o700});
    const result=await require('./exam.cjs').exportExam({paper,render:markdownRenderer(),outDir});
    console.log('电脑试卷 '+result.html);
    if(result.pdf)console.log('平板试卷 '+result.pdf);
    else {console.error(result.warning||'PDF 导出失败，请打开 HTML 打印。');process.exitCode=1;}
    return;
  }
  if(cmd==='demo'){
    const sid=init({title:'学习中心体验卷',source:'演示，不计学习进度',questions:[
      {id:'M1',title:'简短推导',mode:'math',prompt:'用自己的语言说明 $a^2-b^2=(a-b)(a+b)$。'},
      {id:'M2',title:'手写证明',mode:'text',prompt:'请在草稿纸上写一个简单证明，再从本机或手机上传图片。'},
      {id:'A1',title:'代码草稿',mode:'code',language:'python',prompt:'试写一段线性扫描的代码草稿，用注释说明时间复杂度。'}
    ]});
    await launch(sid,opts);
    return;
  }
  if(cmd==='serve'){await serve(arg,opts.phone);return;}
  if(cmd==='resume'){await launch(arg,opts);return;}
  if(cmd==='status'){const f=files(arg);const s=json(f.state);console.log(JSON.stringify({id:arg,status:exists(f.submission)?'submitted':s.status,answered:Object.values(s.answers).filter(a=>a.text.trim()||a.attachments.length).length,total:Object.keys(s.answers).length},null,2));return;}
  if(cmd==='list'){if(!exists(DATA))return;for(const sid of fs.readdirSync(DATA)){try{const f=files(sid),p=json(f.paper),s=json(f.state);console.log(sid+'\t'+(exists(f.submission)?'submitted':s.status)+'\t'+p.title);}catch{}}return;}
  if(cmd==='read'){const f=files(arg);if(!exists(f.submission))throw C.error('答卷还没有正式提交；不能把草稿当作作答。');console.log(JSON.stringify(json(f.submission),null,2));return;}
  if(cmd==='stop'){const f=files(arg),r=readRuntime(f);if(await alive(r)){const res=await fetch('http://127.0.0.1:'+r.port+'/api/stop',{method:'POST',headers:{'X-Desk-Token':r.deskToken}});if(!res.ok)throw C.error('关闭失败');}console.log('本地服务关闭请求已完成，保留答卷。');return;}
  console.log('StudyRoad 学习中心\nnew <题包.json> [--phone] [--no-open]\nlibrary [--no-open]\nexam <题包.json>\nresume <答卷ID> [--phone]\nstatus <答卷ID>\nread <答卷ID>\nlist\nstop <答卷ID|library>\ndemo [--phone]');
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={init,files,serve,markdownRenderer,openInIdea};
