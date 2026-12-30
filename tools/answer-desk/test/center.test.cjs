'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {spawn} = require('node:child_process');
const {setTimeout: delay} = require('node:timers/promises');

// 在临时项目里运行真实桌面服务和手机页，端口只绑定回环地址。
async function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'studyroad-center-'));
  const target = path.join(root,'tools','answer-desk');
  fs.mkdirSync(target,{recursive:true});
  for(const name of ['desk.cjs','core.cjs','classroom.cjs','exam.cjs','library.cjs','ui']){
    fs.cpSync(path.resolve(__dirname,'..',name),path.join(target,name),{recursive:true});
  }
  const script = path.join(target,'desk.cjs');
  const desk = require(script);
  const sid = desk.init({title:'集成测试',questions:[
    {id:'M1',title:'公式',prompt:'输入 $x$。'},
    {id:'A1',title:'代码',prompt:'填写草稿。',mode:'code',language:'python'}
  ]});
  const files = desk.files(sid);
  const runner = "require(process.argv[1]).serve(process.argv[2],false,'127.0.0.1')";
  const child = spawn(process.execPath,['-e',runner,script,sid],{
    windowsHide:true,stdio:'ignore',
    env:{...process.env,STUDYROAD_PHONE_IP:'192.168.1.100',
      NODE_PATH:path.resolve(__dirname,'../node_modules')}
  });
  t.after(async()=>{
    if(child.exitCode===null){
      const exited = new Promise(resolve=>child.once('exit',resolve));
      child.kill();
      await exited;
    }
    fs.rmSync(root,{recursive:true,force:true,maxRetries:4});
  });
  for(let i=0;i<60&&!fs.existsSync(files.runtime);i++)await delay(100);
  const rt=JSON.parse(fs.readFileSync(files.runtime));
  const browser=await require('playwright').chromium.launch({channel:'chrome',headless:true});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:380,height:820}});
  context.setDefaultTimeout(9000);
  const open=async()=>{
    const page=await context.newPage();
    await page.goto('http://127.0.0.1:'+rt.port+'/#desk='+rt.deskToken);
    await page.locator('#q-A1 textarea').waitFor();
    return page;
  };
  return {open,context,desk,rt,files};
}

async function validatePageReady(t) {
  const {open,desk,rt,files}=await fixture(t);
  const dir=path.dirname(files.d);
  let page;
  const status=await desk.openInIdea(rt,files,async()=>{
    if(!page){
      fs.copyFileSync(path.join(dir,'ide-request.txt'),path.join(dir,'ide-ack.txt'));
      page=await open();
    }
    await delay(100);
  });
  assert.equal(status,'ready');
  assert.equal(await page.locator('#q-M1 textarea').isVisible(),true);
  assert.equal(await page.locator('.class-select').count(),2);
  // 模拟 JCEF 激活同一页面而没有重新加载，草稿和只读页都须响应新请求。
  const reactivate=async()=>{
    const requests=new Set();
    const result=await desk.openInIdea(rt,files,async ms=>{
      const request=path.join(dir,'ide-request.txt');
      requests.add(fs.readFileSync(request,'utf8').split('\n')[0]);
      fs.copyFileSync(request,path.join(dir,'ide-ack.txt'));
      await delay(ms);
    });
    assert.equal(result,'ready');
    assert.equal(requests.size,1);
  };
  await page.locator('#q-M1 textarea').fill('保留草稿');
  await reactivate();
  assert.equal(await page.locator('#q-M1 textarea').inputValue(),'保留草稿');
  await page.locator('#submit').click();
  await page.locator('#confirm-accept').click();
  await page.locator('#footer-count').filter({hasText:'答卷已提交'}).waitFor();
  await reactivate();
  assert.equal(await page.locator('textarea[readonly]').count(),2);
}

async function validateUpload(t) {
  const {open,context}=await fixture(t);
  const page=await open();
  assert.equal(await page.locator('#q-M1 .class-select').inputValue(),'math');
  assert.equal(await page.locator('#q-A1 .class-select').inputValue(),'code');
  const input=page.locator('#q-A1 textarea');
  await input.fill('    draft');
  await page.locator('#q-A1 .class-file-button input').setInputFiles({
    name:'测试.py',mimeType:'text/plain',buffer:Buffer.from('# example')
  });
  await page.locator('.class-file').waitFor();
  // 不人为等自动保存计时器，附件显示后立刻刷新也应保留最新文本。
  await page.reload();
  assert.equal(await input.inputValue(),'    draft');
  await page.locator('.class-file').waitFor();
  await page.locator('#open-exam').click();
  await page.locator('.exam-option').first().waitFor();
  await page.locator('#open-class').click();
  assert.equal(await input.inputValue(),'    draft');
  const image=await page.locator('#q-M1 .prompt').screenshot();
  const route='**/api/phone-link?question=M1';
  let release;
  const blocked=new Promise(resolve=>{release=resolve;});
  await page.route(route,async r=>{await blocked;await r.continue();});
  const waiting=page.waitForRequest(route);
  await page.locator('#q-M1 .scan-button').click();
  await waiting;
  await page.locator('#close-dialog').click();
  await page.locator('#q-A1 .scan-button').click();
  await page.locator('.phone-state').filter({hasText:'A1'}).waitFor();
  const returned=page.waitForResponse(route);
  release();
  await returned;
  await page.getByRole('button',{name:'启用手机传图'}).click();
  await page.locator('.qr').waitFor();
  await page.locator('.phone-state').filter({hasText:'A1'}).waitFor();
  const data=await page.evaluate(async()=>{
    const response=await fetch('/api/phone-link?question=A1',{headers:{'X-Desk-Token':new URLSearchParams(location.hash.slice(1)).get('desk')}});
    return response.json();
  });
  assert.ok(await page.locator('.qr').evaluate((img,src)=>img.src===src,data.items[0].qr));
  const scan=new URL(data.items[0].url);
  scan.hostname='127.0.0.1';
  const phone=await context.newPage();
  await phone.goto(scan.href);
  assert.equal(await phone.locator('select').inputValue(),'A1');
  await phone.locator('input[type=file]').last().setInputFiles({name:'mobile.png',mimeType:'image/png',buffer:image});
  await page.locator('#q-A1 .photo img').waitFor({state:'attached'});
  assert.equal(await page.locator('#q-M1 .photo').count(),0);
  await page.getByRole('button',{name:'关闭手机传图'}).click();
  await page.locator('#phone-dialog').waitFor({state:'hidden'});
  await assert.rejects(fetch(scan.origin+'/api/phone',{signal:AbortSignal.timeout(1500)}));
}

async function validateSubmission(t) {
  const {open}=await fixture(t);
  const first=await open();
  const second=await open();
  const control='#q-M1 textarea';
  await first.locator(control).fill('正式内容');
  await first.locator('#q-M1 .save-state').filter({hasText:'草稿已保存'}).waitFor();
  await second.locator(control).fill('另一页的内容');
  await second.locator('#q-M1 .save-state').filter({hasText:'版本冲突'}).waitFor();
  await first.locator('#submit').click();
  await first.locator('#confirm-dialog').getByText(/未作答/).waitFor();
  await first.locator('#confirm-accept').click();
  await second.locator('#footer-count').filter({hasText:'答卷已提交'}).waitFor();
  assert.equal(await second.locator(control).inputValue(),'正式内容');
  assert.equal(await second.locator('.local-copy pre').textContent(),'另一页的内容');
  assert.equal(await second.locator('textarea[readonly]').count(),2);
  await second.reload();
  assert.equal(await second.locator('.local-copy pre').textContent(),'另一页的内容');
}

async function validateEmbeddedConfirm(t) {
  const {open}=await fixture(t);
  const page=await open();
  // 有些内嵌浏览器未提供原生对话框处理器，confirm() 会立即返回 false。
  await page.evaluate(()=>{window.confirm=()=>false;});
  const requests=[];
  page.on('request',req=>{if(req.url().endsWith('/api/submit'))requests.push(req.method());});
  await page.locator('#q-M1 textarea').fill('测试一');
  await page.locator('#q-A1 textarea').fill('测试二');
  const submit=page.locator('#submit'), dialog=page.locator('#confirm-dialog');
  await submit.click();
  await dialog.waitFor({timeout:2500});
  assert.match(await dialog.innerText(),/2\s*\/\s*2/);
  assert.deepEqual(requests,[]);
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  await submit.click();
  await page.locator('#confirm-cancel').click();
  await dialog.waitFor({state:'hidden'});
  assert.deepEqual(requests,[]);
  await page.reload();
  assert.equal(await page.locator('#q-M1 textarea').inputValue(),'测试一');
  assert.equal(await page.locator('#q-A1 textarea').inputValue(),'测试二');
  await submit.click();
  await page.locator('#confirm-accept').click();
  await page.locator('#footer-count').filter({hasText:'答卷已提交'}).waitFor();
  assert.deepEqual(requests,['POST']);
  await page.reload();
  await page.locator('#footer-count').filter({hasText:'答卷已提交'}).waitFor();
  assert.equal(await submit.isDisabled(),true);
  assert.equal(await page.locator('textarea[readonly]').count(),2);
}

if (process.env.STUDYROAD_CENTER_BROWSER_TEST==='1'){
  test('页面首次挂载及草稿、只读页同址再次激活均可确认就绪',validatePageReady);
  test('内嵌浏览器拒绝原生确认时，页内确认可取消并仅提交一次',validateEmbeddedConfirm);
  test('代码与附件连续保存、页面切换、扫码响应乱序和手机上传',validateUpload);
  test('多页交卷后显示正式快照，另页未保存内容保留为本地副本',validateSubmission);
}
