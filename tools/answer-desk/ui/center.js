'use strict';

// 切换页面时保留编辑器、选区和滚动位置。复习入口不创建空白答卷。
window.StudyCenter = {
  mount(paper) {
    const nav = $('center-nav');
    const footer = document.querySelector('.footer');
    const pages = [
      {id:'class', name:'课堂作答', node:app},
      {id:'library', name:'复习资料', node:$('library-panel'), init:node=>window.StudyLibrary.mount(node)},
      {id:'exam', name:'考试导出', node:$('exam-panel'), init:node=>window.StudyExam.mount(node,paper)}
    ].filter(page=>paper || page.id==='library');
    let current;
    async function select(page) {
      if (page===current) return;
      if (current) current.scroll=window.scrollY;
      current=page;
      for (const item of pages) {
        item.node.hidden=item!==page;
        if (item===page) item.button.setAttribute('aria-current','page');
        else item.button.removeAttribute('aria-current');
      }
      const inClass=page.id==='class';
      if (footer) footer.hidden=!inClass;
      $('header-actions').hidden=!inClass;
      document.title=page.name+' · StudyRoad';
      if (!page.loaded && page.init) {
        page.loaded=true;
        try { await page.init(page.node); }
        catch(error) {
          page.loaded=false;
          const retry=button('重试',()=>{current=null;select(page);});
          page.node.replaceChildren(el('p','empty',page.name+'载入失败。'+error.message),retry);
        }
      }
      if (page===current) window.scrollTo(0,page.scroll || 0);
    }
    for (const page of pages) {
      page.button=button(page.name,()=>select(page),'center-tab');
      page.button.id='open-'+page.id;
      page.button.setAttribute('aria-controls',page.node.id);
      nav.append(page.button);
    }
    nav.hidden=false;
    select(pages[0]);
  }
};
