'use strict';
const $=(id)=>document.getElementById(id), app=$('app');
const phone=location.pathname==='/phone', hash=new URLSearchParams(location.hash.slice(1)), key=hash.get(phone?'phone':'desk');
const authHeader=phone?'X-Phone-Token':'X-Desk-Token';
function el(tag,cls,text){let e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function button(text,fn,cls=''){let b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b;}
let toastTimer;
function toast(text){$('toast').textContent=text;$('toast').style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').style.display='none',5000);}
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
  let busy=false;const handle=async files=>{if(busy)return;busy=true;const id=select.value;select.disabled=true;status.className='muted';await upload(id,files,t=>status.textContent=t);select.disabled=false;busy=false;};
  card.append(fileControl('📷  拍照',handle,true),fileControl('从相册选择照片',handle),status,el('p','muted','建议拍摄清晰、平整的照片。完成后回电脑查看，再提交整份答卷。'));
  app.replaceChildren(root);
}
const records=new Map();let sheet, pendingUploads=0, refreshing=false, submitted=false;
function localKey(qid){return 'studyroad-draft:'+key+':'+qid;}
function backup(r){try{localStorage.setItem(localKey(r.q.id),JSON.stringify({text:r.textarea.value,revision:r.rev}));}catch{}}
function clearBackup(r){try{localStorage.removeItem(localKey(r.q.id));}catch{}}
function setState(r,text,err=false){r.saveLabel.textContent=text;r.saveLabel.className='save-state'+(err?' error':'');}
function isAnswered(r){return r.textarea.value.trim()||r.attachments.length;}
function progress(){
  let n=0;for(const r of records.values()){const good=!!isAnswered(r);if(good)n++;r.nav.classList.toggle('answered',good);r.badge.textContent=good?'已作答':'未作答';r.badge.className='badge'+(good?' done':'');}
  if(!$('progress')||!$('footer-count'))return;
  $('progress').textContent=n+' / '+records.size+' 题已作答';$('bar').style.width=(100*n/records.size)+'%';$('footer-count').textContent=submitted?'答卷已提交':n+' / '+records.size+' 题已作答';
}
async function save(r){
  if(submitted||r.conflict)return !r.conflict;
  clearTimeout(r.timer);if(r.saving){await r.saving;if(r.conflict)return false;if(r.textarea.value!==r.saved)return save(r);return true;}
  if(r.textarea.value===r.saved)return true;
  const value=r.textarea.value,revision=r.rev;
  setState(r,'正在保存…');backup(r);
  r.saving=api('/api/draft','POST',{id:r.q.id,text:value,revision}).then(result=>{
    r.rev=result.revision;r.saved=value;if(r.textarea.value===value){clearBackup(r);setState(r,'✓ 草稿已保存');}else{backup(r);setState(r,'有新修改…');}return true;
  }).catch(e=>{r.conflict=/版本冲突/.test(e.message);backup(r);setState(r,'保存失败：'+e.message+'。当前输入仍在本页及本地草稿中。',true);return false;}).finally(()=>{r.saving=null;});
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
  for(const img of r.photos.querySelectorAll('img'))if(img.src.startsWith('blob:'))URL.revokeObjectURL(img.src);
  r.photos.replaceChildren();for(const a of attachments){const item=el('div','photo'),img=el('img');img.alt='手写草稿照片';img.addEventListener('click',()=>photoLightbox(a));item.append(img,el('small','',a.source==='phone'?'手机上传 · 点击放大':'本机图片 · 点击放大'));
    if(!submitted)item.append(button('×',async()=>{if(!confirm('从本题移除此照片？原文件仍保留在本地。'))return;try{await api('/api/remove','POST',{id:r.q.id,name:a.name});await refresh();}catch(e){toast(e.message);}}));
    r.photos.append(item);try{const blob=await(await request('/api/image/'+a.name)).blob();if(img.isConnected)img.src=URL.createObjectURL(blob);}catch{item.append(el('small','muted','暂时无法预览'));}}
  progress();
}
async function refresh(){
  if(refreshing)return;refreshing=true;
  try{const current=await api('/api/desk');if(!submitted)$('sync').textContent='编辑时自动保存 · 提交后进入批改';if(current.status==='submitted'&&!submitted){submitted=true;freeze();}
    for(const [id,r] of records){const a=current.answers[id];if(a)await renderPhotos(r,a.attachments);}
  }catch(e){if(!submitted)$('sync').textContent='连接异常：'+e.message;}
  finally{refreshing=false;}
}
async function localUpload(r,files){if(submitted)return;pendingUploads++;try{await upload(r.q.id,files,t=>{r.uploadLabel.textContent=t;});await refresh();}finally{pendingUploads--;}}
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
  const row=el('div','upload-row');row.append(fileControl('＋ 添加图片',files=>localUpload(r,files)),uploadLabel);
  editor.append(tools,textarea,pv);card.append(qhead,p,editor,saveLabel,row,photos);
  textarea.addEventListener('input',()=>changed(r));
  textarea.addEventListener('paste',e=>{const images=Array.from(e.clipboardData?.files||[]).filter(f=>f.type.startsWith('image/'));if(images.length){e.preventDefault();localUpload(r,images);}});
  card.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault();});card.addEventListener('drop',e=>{const images=Array.from(e.dataTransfer.files);if(images.length){e.preventDefault();localUpload(r,images);}});
  try{const old=JSON.parse(localStorage.getItem(localKey(q.id))||'null');if(!submitted&&old&&typeof old.text==='string'&&old.text!==answer.text){if(confirm(q.title+' 有未同步的本地草稿，是否恢复？')){textarea.value=old.text;if(old.revision!==answer.revision){r.conflict=true;setState(r,'检测到两个草稿版本：复制保留当前文字后重新载入，避免覆盖服务器内容。',true);}else changed(r);}else clearBackup(r);}}catch{}
  return card;
}
async function openPhone(){
  const dialog=$('phone-dialog'),wrap=$('phone-links');wrap.replaceChildren(el('p','muted','正在生成连接…'));dialog.showModal();
  try{const data=await api('/api/phone-link');wrap.replaceChildren();
    if(!data.enabled){
      wrap.append(el('p','','手机与电脑需连接同一可信 Wi-Fi。开启后只允许持有本次二维码的人上传照片，不可读取你的答案。'),button('启用手机传图',async()=>{try{await api('/api/phone-on','POST',{});dialog.close();await openPhone();}catch(e){toast(e.message);}},'primary'));return;
    }
    wrap.append(el('p','muted','在可信同一 Wi-Fi 下用 iPhone 相机扫码；不要转发链接。连接为本地 HTTP，不适合公共网络。若有 VPN 或多个网卡，可试另一地址。'));
    if(!data.items.length)wrap.append(el('p','','未检测到局域网 IPv4 地址。检查 Wi-Fi，或使用电脑端图片上传。'));
    for(const item of data.items){if(item.qr){const img=el('img','qr');img.src=item.qr;img.alt='手机上传二维码';wrap.append(img);}wrap.append(el('p','phone-url',item.url),button('复制链接',async()=>{try{await navigator.clipboard.writeText(item.url);toast('已复制');}catch{toast('请选择上方地址手动复制');}}));}
    wrap.append(el('p','muted','手机上传不会读取文字答案。提交答卷后会自动关闭传图。'),button('立即关闭手机传图',async()=>{await api('/api/phone-off','POST',{});dialog.close();toast('手机传图已关闭');}));
  }catch(e){wrap.replaceChildren(el('p','',e.message));}
}
function freeze(){submitted=true;for(const r of records.values()){r.textarea.readOnly=true;clearBackup(r);setState(r,'已提交 · 只读');for(const b of r.textarea.closest('.card').querySelectorAll('.tool,.photo button'))if(b!==r.previewButton)b.disabled=true;const row=r.uploadLabel.parentElement;row.hidden=true;}if($('submit'))$('submit').disabled=true;if($('save-all'))$('save-all').disabled=true;if($('phone-button'))$('phone-button').disabled=true;progress();}
async function submitAll(){
  if(pendingUploads){toast('请等待图片上传完成。');return;}
  const submitButton=$('submit');submitButton.disabled=true;
  try{
    const ok=(await Promise.all(Array.from(records.values()).map(r=>save(r)))).every(Boolean);
    if(!ok){toast('有草稿未保存，不能提交。');return;}
    if(Array.from(records.values()).some(r=>r.textarea.value!==r.saved)){toast('有新输入，请再提交一次。');return;}
    const empty=Array.from(records.values()).filter(r=>!isAnswered(r));if(empty.length&&!confirm('有 '+empty.length+' 道题未作答，仍要提交吗？'))return;
    if(!confirm('确认正式提交？提交后本次答卷锁定，订正可开启新一轮。'))return;
    const result=await api('/api/submit','POST',{allowEmpty:empty.length>0});freeze();toast('提交成功！回到 CLI 说「批改答卷」。');$('sync').textContent='答卷已保存 · '+result.sessionId;
  }catch(e){toast(e.message);}finally{if(!submitted)submitButton.disabled=false;}
}
async function startDesk(){
  sheet=await api('/api/desk');submitted=sheet.status==='submitted';
  const layout=el('div','layout'),side=el('aside','sidebar'),nav=el('nav'),work=el('div','work'),bar=el('div','bar'),fill=el('i');fill.id='bar';bar.append(fill);
  const count=el('div','muted');count.id='progress';side.append(el('strong','','答题进度'),count,bar,nav,el('p','muted','草稿保存在电脑。文字、照片均不会自动提交 Git。'));
  const heading=el('div','paperhead');heading.append(el('h1','',sheet.paper.title),el('p','muted',sheet.paper.source||'独立作答 · 可随时返回草稿'));work.append(heading);
  for(const [i,q] of sheet.paper.questions.entries()){const n=button('',()=>document.getElementById('q-'+q.id).scrollIntoView({behavior:'smooth',block:'start'}),'nav-button');n.append(el('i','status-dot'),el('span','',q.id+' · '+q.title));nav.append(n);work.append(section(q,i,sheet.rendered[i],sheet.answers[q.id],n));}
  layout.append(side,work);app.replaceChildren(layout);
  const footer=el('div','footer'),left=el('div'),c=el('strong'),sync=el('span','muted','编辑时自动保存 · 提交后进入批改');c.id='footer-count';sync.id='sync';left.append(c,sync);
  const actions=el('div','actions'),saveButton=button('保存草稿',async()=>{const ok=(await Promise.all(Array.from(records.values()).map(save))).every(Boolean);toast(ok?'草稿已保存':'有草稿保存失败');});saveButton.id='save-all';const submitButton=button('提交答卷',submitAll,'primary');submitButton.id='submit';actions.append(saveButton,submitButton);footer.append(left,actions);document.body.append(footer);
  const ph=button('📱 手机传图',openPhone);ph.id='phone-button';$('header-actions').append(ph);
  for(const [id,r] of records)await renderPhotos(r,sheet.answers[id].attachments);
  progress();if(submitted)freeze();
  setInterval(()=>{if(!submitted)refresh();},2500);
  window.addEventListener('beforeunload',e=>{if(!submitted&&Array.from(records.values()).some(r=>r.textarea.value!==r.saved)){e.preventDefault();e.returnValue='';}});
}
$('close-dialog').addEventListener('click',()=>$('phone-dialog').close());
if(!key)fatal('请从 StudyRoad CLI 打开的有效链接进入，不要手动猜测地址。');
else (phone?startPhone():startDesk()).catch(e=>fatal('无法打开答卷：'+e.message));
