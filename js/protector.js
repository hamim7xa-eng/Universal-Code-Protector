(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  var state = { mode: 'auto', fileName: '', lastOutput: '', lastType: 'unknown' };

  function toast(msg, type) { if (window.UCPToast) window.UCPToast(msg, type); }
  function setStatus(msg, state) {
    var el = $('statusLine');
    if (!el) return;
    el.textContent = msg;
    el.setAttribute('data-state', state || 'info');
  }

  // Auto-grow a textarea with its content, up to a cap (percent of viewport height).
  // Keeps the line-number gutter in sync by matching its height/scroll.
  function autoGrow(ta, capVh) {
    if (!ta) return;
    ta.style.height = 'auto';
    // On phones the cap is lower (45vh) so the console never swallows the whole screen.
    var effCap = window.innerWidth <= 640 ? Math.min(capVh || 60, 45) : (capVh || 60);
    var cap = Math.floor(window.innerHeight * effCap / 100);
    ta.style.height = Math.min(ta.scrollHeight, cap) + 'px';
    var gutter = $('lineNumbers');
    if (gutter && ta.id === 'codeEditor') {
      gutter.style.height = ta.style.height;
      gutter.scrollTop = ta.scrollTop;
    }
  }

  function getDomains() {
    var toggle = $('domainToggle');
    if (!toggle || !toggle.checked) return { valid: true, domains: [], options: {} };
    var val = $('domainInput').value.trim();
    var res = window.UCPCore.validateDomains(val);
    if (!res.valid) return res;
    var options = {};
    if (res.domains.length === 1) options = { lockToDomain: res.domains[0] };
    else if (res.domains.length > 1) options = { lockToDomain: res.domains };
    return { valid: true, domains: res.domains, options: options };
  }

  // The protection library does not rename GLOBAL names, so a top-level
  // function like `calculateTotal` would stay readable. Wrapping standalone
  // JS in an IIFE makes every user identifier local, so the obfuscator
  // renames ALL of them. Module-style code (import/export/require/
  // module.exports) is left unwrapped so its semantics stay intact.
  function wrapForProtection(code) {
    if (/^\s*(import|export)\s/m.test(code) || code.indexOf('module.exports') !== -1 || code.indexOf('require(') !== -1) return code;
    return '(function(){\n' + code + '\n})();';
  }

  function updateMeta() {
    var code = $('codeEditor').value;
    $('charCount').textContent = code.length + ' characters';
    $('sizeIndicator').textContent = (new Blob([code]).size / 1024).toFixed(2) + ' KB';
    var gutter = $('lineNumbers');
    var lines = code ? code.split('\n').length : 1;
    if (gutter) {
      var html = '';
      for (var i = 1; i <= lines; i++) html += i + '\n';
      gutter.textContent = html;
    }
    autoGrow($('codeEditor'), 60);
    var detected = state.mode === 'auto' ? window.UCPCore.detectCodeType(code, state.fileName || undefined) : state.mode;
    state.lastType = detected;
    var chip = $('detectChip');
    if (chip) { chip.textContent = 'Detected: ' + detected.toUpperCase(); chip.setAttribute('data-type', detected); }
    var fn = $('fileNameDisplay');
    if (fn) fn.textContent = state.fileName ? state.fileName : ('main.' + (detected === 'css' ? 'css' : detected === 'html' ? 'html' : 'js'));
  }

  async function protectCode() {
    var editor = $('codeEditor');
    var code = editor.value;
    if (!code.trim()) { toast('Please paste or upload code first', 'error'); setStatus('Error: Empty input', 'error'); return; }
    var dom = getDomains();
    if (!dom.valid) { toast('Invalid domain: ' + dom.errors.join(', '), 'error'); setStatus('Error: ' + dom.errors[0], 'error'); return; }
    var type = state.mode === 'auto' ? window.UCPCore.detectCodeType(code, state.fileName || undefined) : state.mode;
    // Library check
    if (type === 'js' && typeof window.JSProtector === 'undefined') { toast('Protection library failed to load — check internet connection', 'error'); return; }
    if (type === 'css' && typeof window.CSSProtector === 'undefined') { toast('Protection library failed to load — check internet connection', 'error'); return; }
    if (type === 'html' && typeof window.JSProtector === 'undefined' && typeof window.CSSProtector === 'undefined') { toast('Protection library failed to load — check internet connection', 'error'); return; }

    var spinner = $('loadingSpinner'); if (spinner) spinner.style.display = 'flex';
    setStatus('Protecting...', 'working');
    var start = performance.now();
    try {
      var cfg = window.UCP_CONFIG;
      var creditJS = window.UCPCore.creditCommentJS(cfg.siteUrl, cfg.developerName);
      var creditHTML = window.UCPCore.creditCommentHTML(cfg.siteUrl, cfg.developerName);
      var output = '', summary = '';
      if (type === 'css') {
        var prot = await window.CSSProtector.protect(code, dom.options);
        output = creditJS + '\n' + prot;
        summary = 'CSS protected';
      } else if (type === 'js' || type === 'unknown') {
        var prot2 = await window.JSProtector.protect(wrapForProtection(code), dom.options);
        output = creditJS + '\n' + prot2;
        summary = 'JavaScript protected';
      } else if (type === 'html') {
        var parts = window.UCPCore.splitHTML(code);
        if (parts.styles.length === 0 && parts.scripts.length === 0) {
          var enc = window.UCPCore.htmlEncrypt(code, 'utf8');
          output = creditHTML + '\n' + enc;
          summary = 'No inline CSS/JS found — HTML encrypted (UTF-8 mode)';
        } else {
          var pStyles = [], pScripts = [], i;
          for (i = 0; i < parts.styles.length; i++) pStyles.push(await window.CSSProtector.protect(parts.styles[i], dom.options));
          for (i = 0; i < parts.scripts.length; i++) pScripts.push(await window.JSProtector.protect(parts.scripts[i], dom.options));
          output = window.UCPCore.rebuildProtectedHTML(code, pStyles, pScripts, creditHTML);
          summary = parts.styles.length + ' CSS block(s), ' + parts.scripts.length + ' JS block(s) protected';
        }
      }
      var elapsed = Math.round(performance.now() - start);
      state.lastOutput = output;
      $('outputEditor').value = output;
      autoGrow($('outputEditor'), 60);
      $('outputMeta').textContent = 'Size: ' + (new Blob([output]).size / 1024).toFixed(2) + ' KB | Time: ' + elapsed + ' ms | Status: Protected ✓ | ' + summary;
      $('resultSection').style.display = 'block';
      setStatus('Ready — ' + summary + ' in ' + elapsed + ' ms', 'success');
      toast('Code protected successfully!', 'success');
    } catch (e) {
      toast('Protection failed: ' + e.message, 'error');
      setStatus('Error: ' + e.message, 'error');
    } finally { if (spinner) spinner.style.display = 'none'; }
  }

  function downloadOutput(content, type) {
    var ext = type === 'css' ? 'js' : type === 'html' ? 'html' : 'js'; // CSS protection output is JS
    if (state.lastType === 'html') ext = 'html'; else if (content === $('outputEditor').value) ext = (state.lastType === 'html' ? 'html' : 'js');
    var blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'protected.' + ext;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  function init() {
    var editor = $('codeEditor'); if (!editor) return;
    editor.addEventListener('input', updateMeta);
    editor.addEventListener('scroll', function () { var g = $('lineNumbers'); if (g) g.scrollTop = editor.scrollTop; });
    var outputEditor = $('outputEditor');
    if (outputEditor) outputEditor.addEventListener('input', function () { autoGrow(outputEditor, 60); });
    window.addEventListener('resize', function () { autoGrow(editor, 60); if (outputEditor && outputEditor.value) autoGrow(outputEditor, 60); });
    // Fullscreen / expand editor
    var expandBtn = $('expandBtn');
    var editorCard = $('editorCard');
    function setExpanded(on) {
      if (!editorCard) return;
      editorCard.classList.toggle('fullscreen', on);
      if (expandBtn) expandBtn.innerHTML = on ? '✕ <span class="btn-label">Exit Fullscreen</span>' : '⛶ <span class="btn-label">Expand</span>';
      document.body.classList.toggle('no-scroll', on);
      autoGrow(editor, on ? 95 : 60);
    }
    if (expandBtn) expandBtn.addEventListener('click', function () { setExpanded(!editorCard.classList.contains('fullscreen')); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && editorCard && editorCard.classList.contains('fullscreen')) setExpanded(false); });
    document.querySelectorAll('[data-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelectorAll('[data-mode]').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active'); state.mode = btn.getAttribute('data-mode'); updateMeta();
      });
    });
    $('domainToggle').addEventListener('change', function (e) { $('domainInput').disabled = !e.target.checked; });
    $('pasteBtn').addEventListener('click', async function () {
      try { var t = await navigator.clipboard.readText(); editor.value = t; state.fileName = ''; updateMeta(); toast('Pasted from clipboard', 'success'); }
      catch (e) { toast('Clipboard access denied — paste manually (Ctrl+V)', 'error'); }
    });
    $('copyInputBtn').addEventListener('click', function () {
      if (!editor.value) { toast('Nothing to copy', 'error'); return; }
      navigator.clipboard.writeText(editor.value).then(function () { toast('Input copied', 'success'); });
    });
    $('clearInputBtn').addEventListener('click', function () { clearAll(); });
    $('protectBtn').addEventListener('click', protectCode);
    $('copyOutputBtn').addEventListener('click', function () {
      var out = $('outputEditor').value; if (!out) { toast('No output to copy', 'error'); return; }
      navigator.clipboard.writeText(out).then(function () { toast('Output copied!', 'success'); });
    });
    $('downloadBtn').addEventListener('click', function () {
      var out = $('outputEditor').value; if (!out) { toast('No output to download', 'error'); return; }
      downloadOutput(out, state.lastType); toast('Download started', 'success');
    });
    $('clearBtn').addEventListener('click', function () { clearAll(); });
    $('uploadBtn').addEventListener('click', function () { $('fileInput').click(); });
    $('fileInput').addEventListener('change', function (e) {
      var file = e.target.files[0]; if (!file) return;
      var allowed = /\.(js|css|txt|html?)$/i;
      if (!allowed.test(file.name)) { toast('Invalid file type. Allowed: .js, .css, .txt, .html', 'error'); return; }
      if (file.size > 2 * 1024 * 1024) { toast('File too large. Max 2MB', 'error'); return; }
      var reader = new FileReader();
      reader.onload = function () { editor.value = String(reader.result); state.fileName = file.name; updateMeta(); autoGrow(editor, 60); toast('File loaded: ' + file.name, 'success'); setStatus('Loaded ' + file.name, 'success'); };
      reader.onerror = function () { toast('Failed to read file', 'error'); };
      reader.readAsText(file);
    });
    function clearAll() {
      if (editor.value.length > 500 && !confirm('Clear ' + editor.value.length + ' characters?')) return;
      editor.value = ''; var o = $('outputEditor'); if (o) { o.value = ''; autoGrow(o, 60); }
      state.fileName = ''; state.lastOutput = ''; updateMeta(); autoGrow(editor, 60); setStatus('Ready to obfuscate...', 'info');
      toast('Cleared', 'success');
    }
    updateMeta();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.UCPProtector = { protectCode: protectCode };
})();
