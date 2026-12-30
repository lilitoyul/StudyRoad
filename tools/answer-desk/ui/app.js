'use strict';
const $=(id)=>document.getElementById(id), app=$('app');
const phone=location.pathname==='/phone', hash=new URLSearchParams(location.hash.slice(1)), key=hash.get(phone?'phone':'desk');
const authHeader=phone?'X-Phone-Token':'X-Desk-Token';
function el(tag,cls,text){let e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function button(text,fn,cls=''){let b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b;}
let toastTimer;
function toast(text){$('toast').textContent=text;$('toast').style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').style.display='none',5000);}
// 内嵌浏览器可能不显示原生 confirm。关闭、Esc 和取消均不授权写操作。
function confirmInPage(title, message, acceptLabel, cancelLabel='取消'){
  if($('confirm-dialog'))return Promise.resolve(false);
  const dialog=el('dialog','desk-confirm');
  dialog.id='confirm-dialog';
  dialog.setAttribute('aria-labelledby','confirm-title');
  dialog.setAttribute('aria-describedby','confirm-message');
  const heading=el('h2','',title), description=el('p','',message);
  heading.id='confirm-title';
  description.id='confirm-message';
  const actions=el('div','confirm-actions');
  const cancel=button(cancelLabel,()=>dialog.close('cancel'));
  const accept=button(acceptLabel,()=>dialog.close('accept'),'primary');
  cancel.id='confirm-cancel';
  accept.id='confirm-accept';
  cancel.autofocus=true;
  actions.append(cancel,accept);
  dialog.append(heading,description,actions);
  document.body.append(dialog);
  return new Promise((resolve,reject)=>{
    dialog.addEventListener('close',()=>{
      dialog.remove();
      resolve(dialog.returnValue==='accept');
    },{once:true});
    try{dialog.showModal();}
    catch(error){dialog.remove();reject(error);}
  });
}
async function request(route,method='GET',payload){
  const headers={[authHeader]:key||''};let body=payload;
  if(payload!==undefined&&!(payload instanceof Blob)){headers['Content-Type']='application/json';body=JSON.stringify(payload);}
  const r=await fetch(route,{method,headers,body,cache:'no-store'});
  if(!r.ok){let data;try{data=await r.json();}catch{}throw Error(data?.error||('请求失败 '+r.status));}
  return r;
}
async function api(...args){return (await request(...args)).json();}
function fatal(message){app.replaceChildren(el('div','empty',message));}
function fileControl(name,fn,camera=false){
  const label=el('label','button',name),input=el('input','file-input');input.type='file';input.accept='image/*';
  if(camera)input.setAttribute('capture','environment');else input.multiple=true;
  input.addEventListener('change',async()=>{const files=Array.from(input.files);input.value='';if(files.length)await fn(files);});label.append(input);return label;
}
async function normalized(file){
  // iOS Safari may choose HEIC; if the browser can decode it, convert to JPEG and remove EXIF.
  if(file.size<=15*1024*1024&&['image/jpeg','image/png','image/webp'].includes(file.type))return file;
  const url=URL.createObjectURL(file);
  try{const image=new Image();image.src=url;await image.decode();const canvas=document.createElement('canvas');const scale=Math.min(1,2800/Math.max(image.width,image.height));canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.92));if(!blob)throw Error('无法转换照片');return blob;}
  catch{throw Error('此照片无法解码，请使用 JPEG、PNG 或 WebP（iPhone 可在相机设为兼容性最佳）。');}
  finally{URL.revokeObjectURL(url);}
}
async function upload(qid,files,onProgress){
  let success=0;
  for(const [index,file] of files.entries()){try{onProgress('上传 '+(index+1)+' / '+files.length+'…');await api('/api/upload/'+encodeURIComponent(qid),'POST',await normalized(file));success++;}catch(e){onProgress('上传失败：'+e.message);return;}}
  onProgress('已上传 '+success+' 张照片，电脑端会自动显示。');
}
async function startPhone(){
  const {title,questions}=await api('/api/phone');
  const root=el('div','mobile'),h=el('h1','',title),card=el('section','card'),select=el('select'),status=el('p','muted','仅上传照片，不读取电脑的作答。');
  root.append(h,el('p','muted','手机传图 · 请选择对应题目'),card);card.append(el('h2','','上传草稿纸'),select);
  for(const q of questions){const o=el('option','',q.id+' · '+q.title);o.value=q.id;select.append(o);}
  const target=hash.get('question');
  if(questions.some(q=>q.id===target))select.value=target;
  select.setAttribute('aria-label','上传到题目');
  let busy=false;const handle=async files=>{if(busy)return;busy=true;const id=select.value;select.disabled=true;status.className='muted';await upload(id,files,t=>status.textContent=t);select.disabled=false;busy=false;};
  card.append(fileControl('📷  拍照',handle,true),fileControl('从相册选择照片',handle),status,el('p','muted','建议拍摄清晰、平整的照片。完成后回电脑查看，再提交整份答卷。'));
  app.replaceChildren(root);
}
const records=new Map();let sheet, pendingUploads=0, refreshing=false, submitted=false;
function localKey(qid){return 'studyroad-draft:'+sheet.sessionId+':'+qid;}
function recoverBackup(qid){
  const current=localKey(qid), legacy='studyroad-draft:'+key+':'+qid;
  const saved=localStorage.getItem(current);
  if(saved!==null)return saved;
  const old=localStorage.getItem(legacy);
  if(old!==null){
    localStorage.setItem(current,old);
    localStorage.removeItem(legacy);
  }
  return old;
}
function backup(r){try{localStorage.setItem(localKey(r.q.id),JSON.stringify({text:r.textarea.value,revision:r.rev}));}catch{}}
function clearBackup(r){
  try{
    const name=localKey(r.q.id), data=JSON.parse(localStorage.getItem(name)||'null');
    if(data?.text===r.saved)localStorage.removeItem(name);
  }catch{}
}
// 另一页已提交时，正式内容与当前未同步的文字分开显示。
function showLocalCopy(r,text){
  const details=el('details','local-copy');
  details.append(el('summary','','未交卷的本地草稿 · 展开复制'),el('pre','',text));
  r.saveLabel.after(details);
}
function setState(r,text,err=false){r.saveLabel.textContent=text;r.saveLabel.className='save-state'+(err?' error':'');}
function isAnswered(r){return r.textarea.value.trim()||r.attachments.length;}
function progress(){
  let n=0;for(const r of records.values()){const good=!!isAnswered(r);if(good)n++;r.nav.classList.toggle('answered',good);r.badge.textContent=good?'已作答':'未作答';r.badge.className='badge'+(good?' done':'');}
  if(!$('progress')||!$('footer-count'))return;
  $('progress').textContent=n+' / '+records.size+' 题已作答';$('bar').style.width=(100*n/records.size)+'%';$('footer-count').textContent=submitted?'答卷已提交':n+' / '+records.size+' 题已作答';
}
async function save(r){
  if(submitted||r.conflict)return !r.conflict;
  clearTimeout(r.timer);
  if(r.saving){
    if(!await r.saving)return false;
    if(r.textarea.value!==r.saved)return save(r);
    return true;
  }
  if(r.textarea.value===r.saved)return true;
  const value=r.textarea.value,revision=r.rev;
  setState(r,'正在保存…');backup(r);
  r.saving=api('/api/draft','POST',{id:r.q.id,text:value,revision}).then(result=>{
    if(submitted)return false;
    r.rev=result.revision;r.saved=value;if(r.textarea.value===value){clearBackup(r);setState(r,'✓ 草稿已保存');}else{backup(r);setState(r,'有新修改…');}return true;
  }).catch(e=>{if(submitted)return false;r.conflict=/版本冲突/.test(e.message);backup(r);setState(r,'保存失败：'+e.message+'。当前输入仍在本页及本地草稿中。',true);return false;}).finally(()=>{r.saving=null;});
  return await r.saving;
}
function changed(r){backup(r);setState(r,'等待自动保存…');clearTimeout(r.timer);r.timer=setTimeout(()=>save(r),600);progress();}
function insert(r,left,right=left){const t=r.textarea,s=t.selectionStart,e=t.selectionEnd,selected=t.value.slice(s,e);t.setRangeText(left+selected+right,s,e,'select');t.focus();if(!selected)t.setSelectionRange(s+left.length,s+left.length);changed(r);}
async function preview(r){
  if(r.preview.hidden){try{r.preview.innerHTML=(await api('/api/preview','POST',{text:r.textarea.value})).html;r.preview.hidden=false;r.textarea.hidden=true;r.previewButton.textContent='返回编辑';}catch(e){toast(e.message);}}
  else{r.preview.hidden=true;r.textarea.hidden=false;r.previewButton.textContent='预览';r.textarea.focus();}
}
async function photoLightbox(meta){try{const blob=await(await request('/api/image/'+meta.name)).blob(),url=URL.createObjectURL(blob),d=el('dialog','lightbox'),img=el('img');img.src=url;d.append(button('关闭照片',()=>d.close(),'quiet'),img);d.addEventListener('close',()=>{URL.revokeObjectURL(url);d.remove();});document.body.append(d);d.showModal();}catch(e){toast(e.message);}}
async function renderPhotos(r,attachments){
  if(JSON.stringify(r.attachments)===JSON.stringify(attachments)&&r.photos.dataset.loaded)return;
  r.attachments=attachments;r.photos.dataset.loaded='yes';
  window.StudyClassroom.renderFiles(r,attachments,submitted);
  for(const img of r.photos.querySelectorAll('img'))if(img.src.startsWith('blob:'))URL.revokeObjectURL(img.src);
  r.photos.replaceChildren();for(const a of attachments.filter(a=>a.kind!=='file')){const item=el('div','photo'),img=el('img');img.alt='手写草稿照片';img.addEventListener('click',()=>photoLightbox(a));item.append(img,el('small','',a.source==='phone'?'手机上传 · 点击放大':'本机图片 · 点击放大'));
    if(!submitted)item.append(button('×',async()=>{
      if(!await confirmInPage('移除照片？','仅从本题移除，原文件仍保留在本地。','移除')||submitted)return;
      try{await api('/api/remove','POST',{id:r.q.id,name:a.name});await refresh();}catch(e){toast(e.message);}
    }));
    r.photos.append(item);try{const blob=await(await request('/api/image/'+a.name)).blob();if(img.isConnected)img.src=URL.createObjectURL(blob);}catch{item.append(el('small','muted','暂时无法预览'));}}
  progress();
}
async function refresh(){
  if(refreshing)return;refreshing=true;
  try{
    const current=await api('/api/desk');
    if(sheet.openRequestId)reportReady(current.openRequestId);
    if(submitted && current.status!=='submitted')return;
    if(!submitted)$('sync').textContent='编辑时自动保存 · 提交后进入批改';
    if(current.status==='submitted'&&!submitted)freeze(current.answers);
    for(const [id,r] of records){const a=current.answers[id];if(a)await renderPhotos(r,a.attachments);}
  }catch(e){if(!submitted)$('sync').textContent='连接异常：'+e.message;}
  finally{refreshing=false;}
}
async function localUpload(r,files){
  if(submitted)return;
  pendingUploads++;
  try{
    if(!await save(r)||submitted){toast('请先处理本题的草稿保存问题。');return;}
    await upload(r.q.id,files,t=>{r.uploadLabel.textContent=t;});
    await refresh();
  }finally{pendingUploads--;}
}
function section(q,index,prompt,answer,nav){
  const card=el('section','card');card.id='q-'+q.id;const qhead=el('div','qhead'),title=el('div','question-title');title.append(el('h2','',q.title));const badge=el('span','badge','未作答');qhead.append(el('span','number',String(index+1).padStart(2,'0')),title,badge);
  const p=el('div','prompt');p.innerHTML=prompt;
  const editor=el('div','editor'),tools=el('div','toolbar'),textarea=el('textarea'),pv=el('div','preview');pv.hidden=true;
  textarea.placeholder='在这里输入你的答案、推导过程或思路…';textarea.value=answer.text;textarea.maxLength=100000;textarea.setAttribute('aria-label',q.title+' 答案');
  const saveLabel=el('div','save-state','草稿自动保存'),photos=el('div','attachments'),uploadLabel=el('span','muted','支持粘贴截图、拖入或上传照片');
  const r={q,textarea,preview:pv,rev:answer.revision,saved:answer.text,saving:null,conflict:false,attachments:[],photos,saveLabel,uploadLabel,nav,badge};
  records.set(q.id,r);
  for(const [label,left,right] of [['B','**','**'],['斜体','*','*'],['公式','$','$'],['独立公式','\n$$','$$\n'],['代码','\n\x60\x60\x60python\n','\n\x60\x60\x60\n'],['列表','\n- ','']])tools.append(button(label,()=>insert(r,left,right),'tool'));
  tools.append(el('span','spacer'));r.previewButton=button('预览',()=>preview(r),'tool');tools.append(r.previewButton);
  const row=el('div','upload-row');
  const scan=button('扫码上传',()=>openPhone(q.id),'scan-button');
  scan.setAttribute('aria-label','扫码上传到 '+q.id);
  row.append(fileControl('＋ 本机图片',files=>localUpload(r,files)),scan,uploadLabel);
  editor.append(tools,textarea,pv);card.append(qhead,p,editor,saveLabel,row,photos);
  textarea.addEventListener('input',()=>changed(r));
  textarea.addEventListener('paste',e=>{const images=Array.from(e.clipboardData?.files||[]).filter(f=>f.type.startsWith('image/'));if(images.length){e.preventDefault();localUpload(r,images);}});
  card.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault();});card.addEventListener('drop',e=>{const images=Array.from(e.dataTransfer.files);if(images.length){e.preventDefault();localUpload(r,images);}});
  try{
    const old=JSON.parse(recoverBackup(q.id)||'null');
    if(old && typeof old.text==='string' && old.text!==answer.text){
      if(submitted)showLocalCopy(r,old.text);
      else r.unsynced=old;
    }
  }catch{}
  window.StudyClassroom.mount(r,card);
  return card;
}
let phoneRequest=0;
async function openPhone(qid=''){
  const serial=++phoneRequest;
  const dialog=$('phone-dialog'),wrap=$('phone-links');
  wrap.replaceChildren(el('p','muted','正在读取连接状态…'));
  if(!dialog.open)dialog.showModal();
  const hint=el('p','network-hint','手机和电脑要能在同一局域网内互访。手机用流量时，可让电脑连接手机热点，再重新获取二维码。请勿在公共网络开启。');
  try{
    const data=await api('/api/phone-link'+(qid?'?question='+encodeURIComponent(qid):''));
    if(!dialog.open||serial!==phoneRequest)return;
    wrap.replaceChildren();
    const state=el('p','phone-state',qid?'扫码后默认上传到 '+qid:'扫码后在手机选择题号');
    wrap.append(state,hint);
    if(!data.enabled){
      const enable=button('启用手机传图',async()=>{
        enable.disabled=true;
        try{
          await api('/api/phone-on','POST',{});
          if(serial!==phoneRequest)return;
          if(!dialog.open){await api('/api/phone-off','POST',{});return;}
          await openPhone(qid);
        }catch(e){state.textContent=e.message;enable.disabled=false;}
      },'primary');
      wrap.append(el('p','muted','开启后将临时监听局域网。持码者可查看题号和标题、上传图片，无法读取答案。关闭传图或交卷后二维码失效。'),enable);
      return;
    }
    const disable=button('关闭手机传图',async()=>{
      try{await api('/api/phone-off','POST',{});if(serial!==phoneRequest)return;dialog.close();toast('手机传图已关闭，本次二维码已失效。');}
      catch(e){state.textContent=e.message;}
    });
    wrap.append(button('重新获取',()=>openPhone(qid),'quiet'),disable);
    if(!data.items.length)wrap.append(el('p','','未找到可用的局域网 IPv4 地址。请连接可信 Wi-Fi 或手机热点后点击「重新获取」。'));
    for(const item of data.items){
      const host=new URL(item.url).hostname;
      const group=el('div','phone-target');
      if(item.qr){
        const img=el('img','qr');img.src=item.qr;img.alt='手机上传二维码';group.append(img);
      }else group.append(el('p','','二维码组件未加载，请检查 npm 依赖或复制链接到手机。'));
      const copy=button('复制链接',async()=>{
        try{await navigator.clipboard.writeText(item.url);copy.textContent='已复制';}
        catch{const input=el('input');input.readOnly=true;input.value=item.url;group.append(input);input.select();}
      });
      group.append(el('span','muted',host),copy);
      wrap.append(group);
    }
    wrap.append(el('p','muted','仅限可信网络，链接通过 HTTP 传输，请勿转发。关闭窗口仍可继续上传。'));
  }catch(e){if(serial===phoneRequest)wrap.replaceChildren(el('p','',e.message));}
}
function freeze(finalAnswers){
  submitted=true;
  phoneRequest++;
  $('phone-dialog').close();
  $('confirm-dialog')?.close('cancel');
  for(const r of records.values()){
    r.textarea.readOnly=true;
    clearTimeout(r.timer);
    if(finalAnswers){
      const text=finalAnswers[r.q.id].text;
      if(r.textarea.value!==text && r.textarea.value!==r.saved){
        backup(r);
        showLocalCopy(r,r.textarea.value);
      }
      r.textarea.value=r.saved=text;
      r.preview.hidden=true;
      r.textarea.hidden=false;
      r.previewButton.textContent='预览';
      $('sync').textContent='已在其他窗口提交，当前显示正式答卷。';
    }
    clearBackup(r);
    setState(r,'已提交 · 只读');
    for(const b of r.textarea.closest('.card').querySelectorAll('.tool,.photo button')){
      if(b!==r.previewButton)b.disabled=true;
    }
    r.uploadLabel.parentElement.hidden=true;
    window.StudyClassroom.renderFiles(r,r.attachments,true);
  }
  for(const id of ['submit','save-all','phone-button'])if($(id))$(id).disabled=true;
  progress();
}
async function submitAll(){
  if(submitted||$('submit').disabled)return;
  if(pendingUploads){toast('请等待附件上传完成。');return;}
  const submitButton=$('submit');
  submitButton.disabled=true;
  submitButton.textContent='正在保存…';
  try{
    const ok=(await Promise.all(Array.from(records.values()).map(r=>save(r)))).every(Boolean);
    if(submitted)return;
    if(!ok){toast('有草稿未保存，不能提交。');return;}
    if(Array.from(records.values()).some(r=>r.textarea.value!==r.saved)){toast('有新输入，请再提交一次。');return;}
    const empty=Array.from(records.values()).filter(r=>!isAnswered(r));
    const count='已作答 '+(records.size-empty.length)+' / '+records.size+' 题。';
    const missing=empty.length?'\n未作答：'+empty.map(r=>r.q.id).join('、')+'。':'';
    submitButton.textContent='等待确认';
    const agreed=await confirmInPage('确认提交答卷？',count+missing+'\n提交后本次答卷将锁定，不能再修改。','确认提交','继续作答');
    if(submitted||!agreed)return;
    submitButton.textContent='正在提交…';
    const revisions=Object.fromEntries(Array.from(records,([id,r])=>[id,r.rev]));
    const result=await api('/api/submit','POST',{allowEmpty:empty.length>0,revisions});
    freeze();toast('提交成功！回到 CLI 说「批改答卷」。');$('sync').textContent='答卷已保存 · '+result.sessionId;
  }catch(e){toast(e.message);}
  finally{
    submitButton.textContent=submitted?'已提交':'检查并提交';
    submitButton.disabled=submitted;
    if(!submitted)submitButton.focus({preventScroll:true});
  }
}

async function restoreUnsynced(){
  for(const r of records.values()){
    const old=r.unsynced;
    if(!old||submitted)continue;
    const restore=await confirmInPage('恢复本地草稿？',r.q.title+' 有未同步的文字。保留当前版本时，仍可展开本地副本复制。','恢复草稿','保留当前版本');
    if(!restore||submitted){showLocalCopy(r,old.text);continue;}
    r.textarea.value=old.text;
    if(old.revision!==r.rev){
      r.conflict=true;
      setState(r,'检测到两个草稿版本，请先复制保留当前文字，再重新载入。',true);
    }else changed(r);
  }
  progress();
}

// 首次加载等页面绘制完成。同一地址被再次激活时，JCEF 可能复用原文档。
let lastReady;
function reportReady(openRequestId){
  if(!openRequestId||openRequestId===lastReady||document.visibilityState!=='visible')return;
  lastReady=openRequestId;
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(lastReady!==openRequestId)return;
    if(document.visibilityState!=='visible'){lastReady=undefined;return;}
    api('/api/ready','POST',{openRequestId}).catch(()=>{
      if(lastReady===openRequestId)lastReady=undefined;
    });
  }));
}
function observeOpenRequests(){
  if(!sheet.openRequestId)return;
  reportReady(sheet.openRequestId);
  let pending=false;
  const check=async()=>{
    if(pending||document.visibilityState!=='visible')return;
    pending=true;
    try{reportReady((await api('/api/status')).openRequestId);}
    catch{/* 连接提示由答卷刷新逻辑处理。 */}
    finally{pending=false;}
  };
  window.addEventListener('focus',check);
  document.addEventListener('visibilitychange',check);
  // 草稿使用已有的刷新周期。只读状态没有答卷轮询，不需要取回作答。
  setInterval(()=>{if(sheet.libraryOnly||submitted)check();},2000);
}
async function startDesk(){
  sheet=await api('/api/desk');
  if(sheet.libraryOnly){app.replaceChildren();window.StudyCenter.mount(null);observeOpenRequests();return;}
  submitted=sheet.status==='submitted';
  const layout=el('div','layout'),side=el('aside','sidebar'),nav=el('nav'),work=el('div','work'),bar=el('div','bar'),fill=el('i');fill.id='bar';bar.append(fill);
  const count=el('div','muted');count.id='progress';side.append(el('strong','','答题进度'),count,bar,nav,el('p','muted','草稿保存在电脑。文字、照片均不会自动提交 Git。'));
  const heading=el('div','paperhead');heading.append(el('h1','',sheet.paper.title),el('p','muted',sheet.paper.source||'独立作答 · 可随时返回草稿'));work.append(heading);
  for(const [i,q] of sheet.paper.questions.entries()){const n=button('',()=>document.getElementById('q-'+q.id).scrollIntoView({behavior:'smooth',block:'start'}),'nav-button');n.append(el('i','status-dot'),el('span','',q.id+' · '+q.title));nav.append(n);work.append(section(q,i,sheet.rendered[i],sheet.answers[q.id],n));}
  layout.append(side,work);app.replaceChildren(layout);
  const footer=el('div','footer'),left=el('div'),c=el('strong'),sync=el('span','muted','编辑时自动保存 · 提交后进入批改');c.id='footer-count';sync.id='sync';left.append(c,sync);
  const actions=el('div','actions'),saveButton=button('保存草稿',async()=>{const ok=(await Promise.all(Array.from(records.values()).map(save))).every(Boolean);toast(ok?'草稿已保存':'有草稿保存失败');});saveButton.id='save-all';const submitButton=button('检查并提交',submitAll,'primary');submitButton.id='submit';actions.append(saveButton,submitButton);footer.append(left,actions);document.body.append(footer);
  const ph=button('手机传图',()=>openPhone(),'scan-button');ph.id='phone-button';$('header-actions').append(ph);
  window.StudyCenter.mount(sheet.paper);
  observeOpenRequests();
  for(const [id,r] of records)await renderPhotos(r,sheet.answers[id].attachments);
  if(!submitted)await restoreUnsynced();
  progress();if(submitted)freeze();
  setInterval(()=>{if(!submitted)refresh();},2500);
  window.addEventListener('beforeunload',e=>{if(!submitted&&Array.from(records.values()).some(r=>r.textarea.value!==r.saved)){e.preventDefault();e.returnValue='';}});
}
$('close-dialog').addEventListener('click',()=>$('phone-dialog').close());
if(!key)fatal('请从 StudyRoad CLI 打开的有效链接进入，不要手动猜测地址。');
else (phone?startPhone():startDesk()).catch(e=>fatal('无法打开答卷：'+e.message));
