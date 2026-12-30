'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawn}=require('node:child_process');
const script=path.resolve(__dirname,'../desk.cjs');
const {setTimeout:delay}=require('node:timers/promises');
test('HTTP workflow, LAN isolation, image upload, resume and immutable submission',async t=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'desk-test-'));const target=path.join(folder,'tools','answer-desk');
  fs.mkdirSync(target,{recursive:true});
  for(const name of ['desk.cjs','core.cjs','classroom.cjs','library.cjs','exam.cjs','ui'])fs.cpSync(path.join(path.dirname(script),name),path.join(target,name),{recursive:true});
  const childScript=path.join(target,'desk.cjs'),m=require(childScript);
  const sid=m.init({title:'测试卷',questions:[{id:'Q1',title:'公式',prompt:'$x^2$'},{id:'Q2',title:'照片',prompt:'拍照'}]});
  const f=m.files(sid);let child;
  t.after(async()=>{if(child&&child.exitCode===null){child.kill();await Promise.race([new Promise(r=>child.once('exit',r)),delay(2000)]);}fs.rmSync(folder,{recursive:true,force:true});});
  async function server(phone){
    const bootstrap="require(process.argv[1]).serve(process.argv[2],process.argv[3]==='1','127.0.0.1')";
    child=spawn(process.execPath,['-e',bootstrap,childScript,sid,phone?'1':'0'],{
      stdio:'inherit',windowsHide:true,
      env:{...process.env,STUDYROAD_PHONE_IP:'192.168.1.100',NODE_PATH:path.resolve(__dirname,'../node_modules')}
    });
    for(let i=0;i<40;i++){
      if(fs.existsSync(f.runtime)){
        const r=JSON.parse(fs.readFileSync(f.runtime));
        if(r.pid===child.pid)return r;
      }
      await delay(100);
    }
    throw Error('server not ready');
  }
  let r=await server(false),base='http://127.0.0.1:'+r.port,token=r.deskToken;
  const desk=(url,method='GET',data)=>fetch(base+url,{method,headers:{'X-Desk-Token':token,...(data===undefined?{}:{'Content-Type':'application/json'})},body:data===undefined?undefined:JSON.stringify(data)});
  assert.equal((await fetch(base+'/api/desk')).status,403);
  assert.equal((await desk('/api/desk')).status,200);
  assert.equal((await desk('/api/draft','POST',{id:'Q1',text:'推导',revision:0})).status,200);
  assert.equal((await desk('/api/draft','POST',{id:'Q1',text:'覆盖',revision:0})).status,409);
  assert.equal((await desk('/api/submit','POST',{allowEmpty:true,revisions:{Q1:0,Q2:0}})).status,409);
  assert.equal((await desk('/api/status')).status,200);
  assert.equal((await(await desk('/api/phone-link')).json()).enabled,false);
  assert.equal((await desk('/api/phone-on','POST',{})).status,200);
  const scan=await(await desk('/api/phone-link?question=Q2')).json();
  assert.ok(scan.items[0].qr?.startsWith('data:image/png;base64,'));
  assert.equal(new URLSearchParams(new URL(scan.items[0].url).hash.slice(1)).get('question'),'Q2');
  assert.equal((await desk('/api/phone-link?question=unknown')).status,404);
  const oldToken=new URLSearchParams(new URL(scan.items[0].url).hash.slice(1)).get('phone');
  assert.equal((await desk('/api/phone-off','POST',{})).status,200);
  assert.equal((await desk('/api/phone-on','POST',{})).status,200);
  const links=await(await desk('/api/phone-link')).json();assert.equal(links.enabled,true);
  // A phone token is deliberately restricted to question titles and upload.
  if(links.items.length){const u=new URL(links.items[0].url),pt=new URLSearchParams(u.hash.slice(1)).get('phone');
    const headers={'X-Phone-Token':pt}, phoneBase='http://127.0.0.1:'+u.port;
    assert.equal((await fetch(phoneBase+'/api/phone',{headers:{'X-Phone-Token':oldToken}})).status,403);
    for(const route of ['/api/library','/api/files/file.bin','/api/exam/html']){
      assert.equal((await fetch(phoneBase+route,{headers})).status,403);
      assert.equal((await fetch(base+route,{headers})).status,403);
    }
    assert.equal((await fetch(phoneBase+'/api/desk',{headers})).status,403);
    assert.equal((await fetch(phoneBase+'/api/desk',{headers:{'X-Desk-Token':token}})).status,403);
    const metadata=await(await fetch(phoneBase+'/api/phone',{headers})).json();assert.equal(metadata.questions[0].prompt,undefined);
    const payload=Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]);
    assert.equal((await fetch(phoneBase+'/api/upload/Q2',{method:'POST',headers,body:payload})).status,201);
  }else{assert.equal((await fetch(base+'/api/upload/Q2',{method:'POST',headers:{'X-Desk-Token':token},body:Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0])})).status,201);}
  assert.equal((await fetch(base+'/api/upload/Q2',{method:'POST',headers:{'X-Desk-Token':token},body:Buffer.from('<svg></svg>')})).status,400);
  assert.equal((await desk('/api/submit','POST',{allowEmpty:false})).status,200);
  assert.equal(JSON.parse(fs.readFileSync(f.submission)).answers.Q1.text,'推导');
  assert.equal((await desk('/api/draft','POST',{id:'Q1',text:'再次覆盖',revision:1})).status,409);
  assert.equal((await desk('/api/stop','POST',{})).status,200);
  await new Promise(resolve=>{if(child.exitCode!==null)resolve();else child.once('exit',resolve);});
  r=await server(false);base='http://127.0.0.1:'+r.port;token=r.deskToken;
  assert.equal((await(await desk('/api/desk')).json()).status,'submitted');
  assert.equal((await desk('/api/submit','POST',{allowEmpty:true})).status,409);
});
