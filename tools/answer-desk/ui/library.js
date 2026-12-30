'use strict';

window.StudyLibrary = (() => {
  function filter(id,label,options) {
    const input=el('select');
    input.id=id;
    input.setAttribute('aria-label',label);
    for (const option of [label,...options]) {
      const item=el('option','',option);
      item.value=option===label ? '' : option;
      input.append(item);
    }
    return input;
  }

  function row(item, open) {
    const result=button('',()=>open(item),'library-row');
    const meta=el('span','library-meta');
    meta.append(el('span','library-kind',item.kind),el('span','',item.subject),el('span','',item.format));
    result.append(meta,el('span','library-title',item.title));
    result.title=item.path;
    result.dataset.id=item.id;
    return result;
  }

  function readingBlock(block) {
    if (block.type==='code') {
      const code=el('pre','library-code');
      code.append(el('code','',block.text));
      return code;
    }
    const body=el('div','library-prose');
    // 服务端只返回关闭原始 HTML 与远程图片的 Markdown 和 KaTeX 渲染结果。
    body.innerHTML=block.html;
    if (block.type!=='hint') return body;
    const hint=el('details','library-hint');
    hint.append(el('summary','',block.label),body);
    return hint;
  }

  function renderReading(data,open,back) {
    const reading=el('article','library-reading');
    const top=el('div','library-top');
    top.append(button('← 返回目录',back,'quiet'),el('span','library-meta',data.date+' · '+data.subject+' · '+data.kind));
    const source=el('div','library-source',data.path);
    const links=el('div','library-links');
    const task=data.related.find(r=>r.kind==='题目');
    if (task) links.append(button('查看原题',()=>open(task),'library-origin'));
    const others=data.related.filter(r=>r!==task);
    if (others.length) {
      const related=el('details','library-related');
      related.append(el('summary','','同课资料（'+others.length+'）'));
      for (const item of others) related.append(row(item,open));
      links.append(related);
    }
    const main=el('div','library-content');
    if (data.format==='Python') main.append(el('h1','',data.title));
    main.append(...data.blocks.map(readingBlock));
    reading.append(top,source,links,main);
    return reading;
  }

  /** 在独立容器内加载只读归档。选择与筛选只在当前页面生效。 */
  function mount(container) {
    const page=el('div','study-library');
    const bar=el('div','library-bar');
    const heading=el('h1','','复习目录');
    const refresh=button('刷新目录',()=>load(true),'quiet');
    const search=el('input');
    search.type='search';
    search.id='library-search';
    search.maxLength=120;
    search.placeholder='搜索题号、标题或正文';
    search.setAttribute('aria-label',search.placeholder);
    const subject=filter('library-subject','全部学科',['数学','算法']);
    const kind=filter('library-kind','全部类型',['题目','笔记','错题','作答']);
    const filters=el('div','library-filters');
    filters.append(search,subject,kind);
    bar.append(heading,refresh,filters);

    const layout=el('div','library-layout');
    const catalog=el('div','library-catalog');
    const status=el('div','library-status');
    status.setAttribute('role','status');
    const list=el('div','library-list');
    list.setAttribute('aria-label','归档资料');
    list.setAttribute('role','group');
    const reader=el('div','library-reader');
    reader.tabIndex=-1;
    reader.setAttribute('aria-label','资料正文');
    reader.setAttribute('role','region');
    catalog.append(status,list);
    layout.append(catalog,reader);
    page.append(bar,layout);
    container.replaceChildren(page);
    start({page,search,subject,kind,status,list,reader});
  }

  function start({page,search,subject,kind,status,list,reader}) {
    let searchId=0,detailId=0,delay;
    let items=[],unreadable=0,selected=null;
    const narrow=()=>window.matchMedia('(max-width: 820px)').matches;
    const alive=()=>page.isConnected;
    function highlight(id) {
      for (const item of list.querySelectorAll('button')) {
        if (item.dataset.id===id) item.setAttribute('aria-current','true');
        else item.removeAttribute('aria-current');
      }
    }
    function back() {
      page.classList.remove('is-reading');
      (list.querySelector('[aria-current]') || list.querySelector('button') || search).focus();
    }
    async function open(item,automatic=false) {
      const seq=++detailId;
      selected=item;
      highlight(item.id);
      if (!automatic) page.classList.add('is-reading');
      reader.replaceChildren(el('p','library-notice','正在打开资料…'));
      reader.scrollTop=0;
      if (!automatic) reader.focus();
      try {
        const data=await api('/api/library/item?id='+encodeURIComponent(item.id));
        if (detailId!==seq || !alive()) return;
        reader.replaceChildren(renderReading(data,open,back));
      } catch (error) {
        if (detailId!==seq || !alive()) return;
        reader.replaceChildren(button('← 返回目录',back,'quiet'),el('p','library-notice',error.message),
          button('重新打开',()=>open(item)));
      }
    }
    function clear() {
      subject.value='';kind.value='';search.value='';
      search.focus();
      load();
    }
    function show() {
      const visible=items.filter(entry=>(!subject.value || entry.subject===subject.value)
        && (!kind.value || entry.kind===kind.value));
      status.textContent=visible.length+' 份归档'+(unreadable?' · '+unreadable+' 份无法解析':'')+' · 只读';
      page.classList.remove('is-reading');
      list.replaceChildren();
      let date='';
      for (const entry of visible) {
        if (entry.date!==date) {
          date=entry.date;
          list.append(el('h2','library-date',date));
        }
        list.append(row(entry,open));
      }
      if (!visible.length) {
        const filtered=search.value || subject.value || kind.value;
        const message=filtered?'没有匹配的资料。':'暂无归档。完成学习并提交日期日志后，可在这里查阅。';
        list.append(el('p','library-notice',message));
        if (filtered) list.append(button('清空筛选',clear));
        resetReader();
      } else if (!narrow()) {
        open(visible.find(item=>item.id===selected?.id) || visible[0],true);
      } else {
        resetReader();
        highlight(selected?.id);
      }
    }
    function resetReader() {
      detailId++;
      reader.replaceChildren(el('p','library-notice','在目录中选择一份资料阅读。'));
    }
    async function load(refresh=false) {
      clearTimeout(delay);
      const requestId=++searchId;
      status.textContent='正在读取已提交的归档…';
      const query=new URLSearchParams({q:search.value.trim()});
      if (refresh) query.set('refresh','1');
      try {
        const data=await api('/api/library?'+query);
        if (requestId!==searchId || !alive()) return;
        items=data.items;unreadable=data.unreadable;
        show();
      } catch (error) {
        if (requestId!==searchId || !alive()) return;
        status.textContent='目录读取失败';
        items=[];
        list.replaceChildren(el('p','library-notice',error.message),button('重试',()=>load(true)));
        resetReader();
      }
    }
    search.addEventListener('input',()=>{
      searchId++;
      clearTimeout(delay);
      delay=setTimeout(()=>load(),180);
    });
    subject.addEventListener('change',show);
    kind.addEventListener('change',show);
    reader.addEventListener('keydown',e=>{if(e.key==='Escape') back();});
    list.addEventListener('keydown',event=>{
      if (!['ArrowUp','ArrowDown','Home','End'].includes(event.key)) return;
      const buttons=Array.from(list.querySelectorAll('.library-row'));
      const index=buttons.indexOf(event.target);
      if (index<0) return;
      event.preventDefault();
      const target={ArrowUp:index-1,ArrowDown:index+1,Home:0,End:buttons.length-1}[event.key];
      buttons[target]?.focus();
    });
    load();
  }
  return {mount};
})();
