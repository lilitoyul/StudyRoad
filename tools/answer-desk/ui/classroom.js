'use strict';

// 保持与课堂题卡共用一个 textarea。放大编辑、换工具时都复用它的选区、草稿版本及冲突处理。
window.StudyClassroom = (() => {
  const FILE_TYPES = '.pdf,.txt,.md,.tex,.csv,.json,.ipynb,.py,.js,.ts,.java,.go,.rs,.c,.h,.cpp,.hpp,.sql';
  const INDENT = '    ';
  const FORMULAS = [
    ['分式', '\\frac{', '}{}'], ['根号', '\\sqrt{', '}'], ['上标', '^{', '}'], ['下标', '_{', '}'],
    ['求和', '\\sum_{i=1}^{n} ', ''], ['积分', '\\int_{a}^{b} ', '\\,dx'],
    ['∀', '\\forall ', ''], ['∃', '\\exists ', ''], ['⇒', '\\Rightarrow ', ''], ['⇔', '\\Leftrightarrow ', ''],
  ];

  function changeText(textarea, start, end, text, selectionStart, selectionEnd) {
    if (textarea.readOnly || textarea.hidden) return;
    if (textarea.value.length - (end - start) + text.length > textarea.maxLength) {
      toast('内容超过答题字数上限，请先精简');
      return;
    }
    textarea.setRangeText(text, start, end);
    textarea.setSelectionRange(selectionStart, selectionEnd);
    textarea.focus();
    textarea.dispatchEvent(new Event('input', {bubbles: true}));
  }

  function formula(textarea, left, right) {
    const {value, selectionStart: start, selectionEnd: end} = textarea;
    let delimiter = '';
    for (const match of value.slice(0, start).matchAll(/(?<!\\)\${1,2}/g)) {
      if (!delimiter) delimiter = match[0];
      else if (delimiter === match[0]) delimiter = '';
    }
    const wrap = delimiter ? '' : '$';
    const result = wrap + left + value.slice(start, end) + right + wrap;
    const offset = wrap.length + left.length;
    changeText(textarea, start, end, result, start + offset, end + offset);
  }

  function indent(textarea, decrease) {
    const {value, selectionStart: start, selectionEnd: end} = textarea;
    const from = start ? value.lastIndexOf('\n', start - 1) + 1 : 0;
    const until = end > start && value[end - 1] === '\n' ? end - 1 : end;
    const original = value.slice(from, until);
    const result = decrease ? original.replace(/^(?: {1,4}|\t)/gm, '') : original.replace(/^/gm, INDENT);
    const firstChange = decrease ? -(original.match(/^(?: {1,4}|\t)/)?.[0].length || 0) : INDENT.length;
    const newStart = Math.max(from, start + firstChange);
    changeText(textarea, from, until, result, newStart, Math.max(newStart, end + result.length - original.length));
  }

  function codeKeys(event) {
    if (event.isComposing || event.target.readOnly) return;
    if ((event.ctrlKey || event.metaKey) && ['[', ']'].includes(event.key)) {
      event.preventDefault();
      indent(event.target, event.key === '[');
      return;
    }
    const {selectionStart: start, selectionEnd: end, value} = event.target;
    if (event.key !== 'Enter' || start !== end || event.ctrlKey || event.metaKey || event.altKey) return;
    const line = value.slice(start ? value.lastIndexOf('\n', start - 1) + 1 : 0, start);
    const spaces = line.match(/^[ \t]*/)[0];
    if (spaces) {
      event.preventDefault();
      changeText(event.target, start, end, '\n' + spaces, start + 1 + spaces.length, start + 1 + spaces.length);
    }
  }

  function expandEditor(r, card, editor, expand) {
    const dialog = el('dialog', 'class-dialog');
    dialog.setAttribute('aria-label', r.q.title + ' · 专注编辑');
    card.insertBefore(dialog, editor);
    dialog.append(editor);
    expand.textContent = '收起';
    dialog.addEventListener('close', () => {
      dialog.replaceWith(editor);
      expand.textContent = '放大编辑';
      expand.focus();
    }, {once: true});
    dialog.showModal();
    r.textarea.focus();
  }

  function setupEditor(r, card) {
    const {textarea, q, preview, previewButton} = r;
    const editor = textarea.closest('.editor');
    const toolbar = editor.querySelector('.toolbar');
    const strip = el('div', 'class-strip');
    const selector = el('select', 'class-select');
    selector.setAttribute('aria-label', q.title + ' · 作答工具');
    for (const [value, label] of [['text', '文本'], ['math', '数学公式'], ['code', '代码']]) {
      selector.append(new Option(label, value));
    }
    selector.value = q.mode || 'text';
    const info = el('span', 'class-info');
    const expand = button('放大编辑', () => {
      const dialog = editor.closest('dialog.class-dialog');
      if (dialog) dialog.close();
      else expandEditor(r, card, editor, expand);
    }, 'quiet');
    strip.append(selector, info, expand);
    editor.prepend(strip);
    previewButton.classList.add('class-preview');
    for (const control of toolbar.querySelectorAll('button')) {
      if (['公式', '独立公式'].includes(control.textContent)) control.classList.add('class-delimiter');
    }
    const math = el('div', 'class-math'), code = el('div', 'class-code');
    toolbar.prepend(math, code);
    for (const [label, left, right] of FORMULAS) {
      math.append(button(label, () => formula(textarea, left, right), 'tool'));
    }
    code.append(button('缩进', () => indent(textarea, false), 'tool'),
      button('取消缩进', () => indent(textarea, true), 'tool'));

    const initialPlaceholder = textarea.placeholder;
    function showMode() {
      const mode = selector.value;
      editor.dataset.mode = mode;
      info.textContent = mode === 'code' ? (q.language || '纯代码') + ' · 仅编辑' : mode === 'math' ? 'LaTeX' : 'Markdown';
      textarea.placeholder = mode === 'code' ? '在这里编写代码，Ctrl + ] / [ 调整缩进' : initialPlaceholder;
      textarea.spellcheck = mode === 'text';
      if (!preview.hidden) previewButton.click();
    }
    selector.addEventListener('change', showMode);
    textarea.addEventListener('keydown', event => { if (selector.value === 'code') codeKeys(event); });
    // 代码预览采用纯文本，不把标签、美元符号、反引号等当作富文本语法。
    previewButton.addEventListener('click', event => {
      if (selector.value !== 'code' || !preview.hidden) return;
      event.stopImmediatePropagation();
      preview.replaceChildren(el('pre', '', textarea.value));
      preview.hidden = false;
      textarea.hidden = true;
      previewButton.textContent = '返回编辑';
    }, true);
    showMode();
  }

  async function uploadFiles(r, files) {
    if (submitted || !files.length) return;
    pendingUploads++;
    const report = r.fileStatus;
    try {
      if (!await save(r) || submitted) {
        report.textContent = '请先处理本题的草稿保存问题。';
        return;
      }
      let uploaded = 0;
      for (const file of files) {
        report.textContent = '正在上传 ' + (uploaded + 1) + ' / ' + files.length;
        await api('/api/files/' + r.q.id + '?name=' + encodeURIComponent(file.name), 'POST', file);
        uploaded++;
      }
      report.textContent = '已上传 ' + uploaded + ' 个文件';
    } catch (error) {
      report.textContent = '上传中断，' + error.message;
    } finally {
      await refresh();
      pendingUploads--;
    }
  }

  function setupFiles(r, card) {
    const label = el('label', 'button class-file-button', '＋ 添加文件');
    const input = el('input', 'file-input');
    input.type = 'file';
    input.multiple = true;
    input.accept = FILE_TYPES;
    input.addEventListener('change', () => {
      const files = Array.from(input.files);
      input.value = '';
      uploadFiles(r, files);
    });
    label.append(input);
    r.fileStatus = el('span', 'muted class-file-status', 'PDF、文本、Markdown、源码等');
    r.fileStatus.setAttribute('role', 'status');
    r.uploadLabel.before(label);
    r.uploadLabel.after(r.fileStatus);
    r.files = el('div', 'class-files');
    r.photos.after(r.files);
    card.addEventListener('drop', event => {
      const dropped = Array.from(event.dataTransfer.files);
      const isImage = f => f.type.startsWith('image/') || /\.(?:heic|heif|jpeg|jpg|png|webp)$/i.test(f.name);
      const docs = dropped.filter(f => !isImage(f));
      if (!docs.length) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (submitted) return;
      const images = dropped.filter(isImage);
      if (images.length) localUpload(r, images);
      uploadFiles(r, docs);
    }, true);
  }

  async function download(file) {
    try {
      const response = await request('/api/files/' + file.name);
      const url = URL.createObjectURL(await response.blob());
      const link = el('a');
      link.href = url;
      link.download = file.originalName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (error) {
      toast(error.message);
    }
  }

  /** 同时兼容旧图片元数据与新附件。相同列表保留焦点，交卷后移除所有写入口。 */
  function renderFiles(r, attachments, readonly) {
    if (!r.files) return;
    const files = attachments.filter(a => a.kind === 'file');
    const fingerprint = JSON.stringify([readonly, files]);
    if (r.filesState === fingerprint) return;
    r.filesState = fingerprint;
    r.files.replaceChildren();
    for (const file of files) {
      const row = el('div', 'class-file');
      row.append(el('span', 'class-name', file.originalName),
        el('small', 'muted', Math.max(1, Math.ceil(file.size / 1024)) + ' KB'),
        button('下载', () => download(file), 'quiet'));
      if (!readonly) row.append(button('移除', async () => {
        if (submitted || !await confirmInPage('移除文件？', '仅从本题移除，私有目录中仍保留原文件。', '移除') || submitted) return;
        try {
          await api('/api/remove', 'POST', {id: r.q.id, name: file.name});
          await refresh();
        } catch (error) { toast(error.message); }
      }, 'quiet tool'));
      r.files.append(row);
    }
  }

  /** 挂载到既有题卡。题目和答案仍由答题台统一创建、保存及锁定。 */
  function mount(r, card) {
    setupEditor(r, card);
    setupFiles(r, card);
  }

  return {mount, renderFiles};
})();
