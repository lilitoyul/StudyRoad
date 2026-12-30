'use strict';

window.StudyExam = (() => {
  const formats = [
    {format:'pdf', label:'A4 · PDF', title:'平板手写',
      description:'每道题另起一页，保留横线和推导空间。在平板笔记软件中导入 PDF 即可手写。'},
    {format:'html', label:'HTML', title:'电脑作答',
      description:'无需联网。下载后用浏览器打开，点击「保存作答副本」，下次打开副本即可接着写。'}
  ];

  async function download(format, trigger, status) {
    trigger.disabled = true;
    status.classList.remove('error');
    status.textContent = format === 'pdf' ? '正在本机排版，请稍候…' : '正在准备离线试卷…';
    try {
      const response = await request('/api/exam/' + format, 'POST', {});
      const file = await response.blob();
      const link = el('a');
      link.href = URL.createObjectURL(file);
      link.download = 'StudyRoad.' + format;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      status.textContent = '已请求下载 ' + link.download + '，请在浏览器下载列表中确认。';
    } catch (error) {
      status.classList.add('error');
      status.textContent = error.message || '无法导出，请检查答题台服务后重试。';
    } finally {
      trigger.disabled = false;
    }
  }

  /** 显示当前题包的空白卷导出入口，不访问桌面答案。 */
  function mount(container, paper) {
    const root = el('div', 'exam-hub');
    if (!paper?.questions?.length) {
      root.append(el('h1', '', '考试'), el('p','muted','请先打开一份题包，再导出试卷。'));
      container.replaceChildren(root);
      return;
    }
    const note = el('p','muted','两个版本使用同一份题面，均不包含作答、附件或评语。');
    const options = el('div','exam-formats');
    for (const {format, label, title, description} of formats) {
      const card = el('section', 'exam-option');
      const status = el('div', 'exam-result');
      status.setAttribute('role','status');
      const trigger = button('下载 ' + format.toUpperCase(),
        () => download(format, trigger, status), format === 'pdf' ? 'primary' : '');
      card.append(el('span','exam-format',label), el('h2','',title),
        el('p','',description),trigger,status);
      options.append(card);
    }
    root.append(el('p','exam-label','导出空白试卷　·　' + paper.questions.length + ' 题'),
      el('h1','',paper.title),note, options,
      el('p','muted','离线填写的答案不会同步到答题台。需要批改时，请在课堂作答页提交。'));
    container.replaceChildren(root);
  }
  return {mount};
})();
