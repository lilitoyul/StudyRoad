'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {spawn} = require('node:child_process');
const {setTimeout: delay} = require('node:timers/promises');

// 每次测试使用独立目录。模拟 IDEA 写入导航回执，页面就绪走实际本机 HTTP 服务。
async function fixture(t, library = false) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'studyroad-open-'));
  const src = path.join(root, 'tools', 'answer-desk');
  fs.mkdirSync(src, {recursive:true});
  for (const name of ['core.cjs','desk.cjs']) {
    fs.copyFileSync(path.resolve(__dirname, '..', name), path.join(src, name));
  }
  fs.cpSync(path.resolve(__dirname,'../ui'),path.join(src,'ui'),{recursive:true});
  const script = path.join(src, 'desk.cjs');
  const desk = require(script);
  const sid = library ? 'library' : desk.init({title:'测试',questions:[{id:'Q',title:'题目',prompt:'题面'}]});
  const f = desk.files(sid);
  fs.mkdirSync(f.d, {recursive:true});
  const bridge = name => path.join(path.dirname(f.d), 'ide-' + name + '.txt');
  const child = spawn(process.execPath, [script,'serve',sid], {windowsHide:true,stdio:'ignore'});
  t.after(async()=>{
    if (child.exitCode===null) {
      const exited = new Promise(resolve=>child.once('exit',resolve));
      child.kill();
      await exited;
    }
    fs.rmSync(root, {recursive:true,force:true,maxRetries:4});
  });
  for (let i=0; i<60 && !fs.existsSync(f.runtime); i++) await delay(100);
  const rt = JSON.parse(fs.readFileSync(f.runtime));
  const base = 'http://127.0.0.1:' + rt.port;
  const url = base + '/#desk=' + rt.deskToken;
  const get = async()=> (await fetch(base+'/api/desk',{headers:{'X-Desk-Token':rt.deskToken}})).json();
  const ready = (payload,allowed=true)=>fetch(base+'/api/ready',{
    method:'POST',headers:{'X-Desk-Token':allowed?rt.deskToken:'','Content-Type':'application/json'},
    body:JSON.stringify(payload)
  });
  const ack = ()=>fs.copyFileSync(bridge('request'), bridge('ack'));
  const open = (pause, runtime=rt)=>desk.openInIdea(runtime, f, pause);
  return {rt,bridge,url,get,ready,ack,open};
}

test('首个导航只有插件回执时重试一次，只接受新页面回执',async t=>{
  const {get,ready,ack,open} = await fixture(t);
  const seen = new Set();
  const status = await open(async()=>{
    ack();
    const {openRequestId} = await get();
    assert.match(openRequestId,/^[a-f0-9]{16}$/);
    seen.add(openRequestId);
    if (seen.size===2) {
      assert.equal((await ready({openRequestId:[...seen][0]})).status,409);
      assert.equal((await ready({openRequestId})).status,200);
    }
  });
  assert.equal(status,'ready');
  assert.equal(seen.size,2);
});

test('复习页可先就绪再收到 IDEA 导航回执，仍需两种回执',async t=>{
  const {get,ready,ack,open} = await fixture(t,true);
  let polls = 0;
  const status = await open(async()=>{
    if (++polls===1) {
      const page = await get();
      assert.equal(page.libraryOnly,true);
      assert.equal((await ready({openRequestId:page.openRequestId})).status,200);
    } else ack();
  });
  assert.equal(status,'ready');
  assert.equal(polls,2);
});

test('旧服务兼容、插件缺席和页面超时分别返回可判断的状态',async t=>{
  const {rt,open,ack,get} = await fixture(t);
  assert.equal(await open(async()=>{}),'unavailable');
  assert.equal((await get()).openRequestId,undefined);
  assert.equal(await open(ack,{...rt,pageReady:undefined}),'legacy');
  const seen = new Set();
  const result = await open(async()=>{
    ack();
    seen.add((await get()).openRequestId);
  });
  assert.equal(result,'timeout');
  assert.equal(seen.size,2);
  assert.equal((await get()).openRequestId,undefined);
});

test('新打开请求会抢占尚未完成的旧请求，不得重发或覆盖',async t=>{
  const {bridge,ack,open} = await fixture(t);
  const status = await open(async()=>{
    ack();
    fs.writeFileSync(bridge('request'),'newer');
  });
  assert.equal(status,'superseded');
  assert.equal(fs.readFileSync(bridge('request'),'utf8'),'newer');
});

test('桌面页面回执拒绝无授权、未请求、异卷、格式错误和过期记录', async t=>{
  const {url,bridge,ready,get} = await fixture(t);
  const openRequestId='fedcba9876543210';
  assert.equal((await ready({openRequestId},false)).status,403);
  assert.equal((await ready({openRequestId})).status,409);
  assert.equal((await ready({openRequestId,extra:true})).status,400);
  assert.equal((await ready({openRequestId:'abcdef'})).status,400);
  for(const message of [openRequestId+'\n'+url+'?bad\n',openRequestId+'\n'+url+'\nmalformed\n']) {
    fs.writeFileSync(bridge('request'),message);
    assert.equal((await get()).openRequestId,undefined);
    assert.equal((await ready({openRequestId})).status,409);
  }
  fs.writeFileSync(bridge('request'),openRequestId+'\n'+url+'\n');
  const old=new Date(Date.now()-30000);
  fs.utimesSync(bridge('request'),old,old);
  assert.equal((await get()).openRequestId,undefined);
  assert.equal((await ready({openRequestId})).status,409);
});

if(process.env.STUDYROAD_CENTER_BROWSER_TEST==='1'){
  test('模拟首次停留在等待页，重发后由真实 Chrome 页面完成就绪确认',async t=>{
    const {open,bridge,ack,url}=await fixture(t);
    const browser=await require('playwright').chromium.launch({channel:'chrome',headless:true});
    t.after(()=>browser.close());
    const page=await browser.newPage();
    page.setDefaultTimeout(7000);
    let first;
    const status=await open(async()=>{
      ack();
      const id=fs.readFileSync(bridge('request'),'utf8').split('\n')[0];
      first??=id;
      if(id===first)return;
      const finished=page.waitForResponse('**/api/ready');
      await page.goto(url);
      assert.equal((await finished).status(),200);
      assert.equal(await page.locator('#q-Q textarea').isVisible(),true);
    });
    assert.equal(status,'ready');
  });
}
