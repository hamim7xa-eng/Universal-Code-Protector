(function () {
  'use strict';
  // Toast system
  window.UCPToast = function (msg, type) {
    var container = document.getElementById('toastContainer');
    if (!container) { container = document.createElement('div'); container.id = 'toastContainer'; document.body.appendChild(container); }
    var t = document.createElement('div');
    t.className = 'toast ' + (type || 'success');
    t.textContent = msg;
    container.appendChild(t);
    requestAnimationFrame(function () { t.classList.add('show'); });
    setTimeout(function () { t.classList.remove('show'); setTimeout(function () { t.remove(); }, 300); }, 3200);
  };

  function showView(id) {
    document.querySelectorAll('.view').forEach(function (v) { v.classList.remove('active'); });
    var el = document.getElementById(id);
    if (el) el.classList.add('active');
    document.querySelectorAll('.drawer a[data-view]').forEach(function (a) { a.classList.toggle('active', a.getAttribute('data-view') === id); });
    var drawer = document.getElementById('drawer');
    var overlay = document.getElementById('drawerOverlay');
    if (drawer) drawer.classList.remove('open');
    if (overlay) overlay.classList.remove('show');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  window.UCPShowView = showView;

  function copyText(text, msg) {
    if (!text) { window.UCPToast('Nothing to copy', 'error'); return; }
    navigator.clipboard.writeText(text).then(function () { window.UCPToast(msg || 'Copied!', 'success'); }).catch(function () { window.UCPToast('Copy failed', 'error'); });
  }
  function downloadText(text, filename) {
    if (!text) { window.UCPToast('Nothing to download', 'error'); return; }
    var blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  // ---- Shared Upload: one hidden file input reused by every tool view ----
  var toolUploadInput = null;
  var toolUploadTarget = null;
  function uploadInto(targetId) {
    var ta = document.getElementById(targetId);
    if (!ta) { window.UCPToast('Upload target not found', 'error'); return; }
    if (!toolUploadInput) {
      toolUploadInput = document.createElement('input');
      toolUploadInput.type = 'file';
      toolUploadInput.accept = '.js,.css,.txt,.html,.htm,.json';
      toolUploadInput.hidden = true;
      document.body.appendChild(toolUploadInput);
      toolUploadInput.addEventListener('change', function () {
        var file = toolUploadInput.files[0];
        toolUploadInput.value = '';
        if (!file || !toolUploadTarget) return;
        if (!/\.(js|css|txt|html?|json)$/i.test(file.name)) { window.UCPToast('Invalid file type. Allowed: .js, .css, .txt, .html, .json', 'error'); return; }
        if (file.size > 2 * 1024 * 1024) { window.UCPToast('File too large. Max 2MB', 'error'); return; }
        var reader = new FileReader();
        reader.onload = function () {
          var target = document.getElementById(toolUploadTarget);
          if (!target) return;
          target.value = String(reader.result);
          target.dispatchEvent(new Event('input', { bubbles: true }));
          window.UCPToast('File loaded: ' + file.name, 'success');
        };
        reader.onerror = function () { window.UCPToast('Failed to read file', 'error'); };
        reader.readAsText(file);
      });
    }
    toolUploadTarget = targetId;
    toolUploadInput.click();
  }
  window.UCPUploadInto = uploadInto;

  // Add a working Upload button to every tool card's button row (the main
  // protector already has its own Upload button, so cards that already have
  // one are skipped). The upload fills the card's MAIN/first input textarea.
  function injectUploadButtons() {
    // Wire every static Upload button (data-upload-for="inputId") in the HTML.
    document.querySelectorAll('button[data-upload-for]').forEach(function (btn) {
      if (btn.dataset.bound) return;
      btn.dataset.bound = '1';
      btn.addEventListener('click', function () { uploadInto(btn.getAttribute('data-upload-for')); });
    });
    document.querySelectorAll('.card').forEach(function (card) {
      var ta = card.querySelector('textarea.code');
      if (!ta || !ta.id) return;
      var row = card.querySelector('.btn-row');
      if (!row) return;
      if (row.querySelector('[data-upload-for]')) return;
      var hasUpload = Array.prototype.some.call(row.querySelectorAll('.btn'), function (b) { return /Upload/i.test(b.textContent); });
      if (hasUpload) return;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn';
      btn.setAttribute('data-upload-for', ta.id);
      btn.textContent = '📤 Upload';
      btn.addEventListener('click', function () { uploadInto(ta.id); });
      row.appendChild(btn);
    });
  }

  // Generic tool runner: binds input/output/copy/download/transform for elements with data-tool
  function bindSimpleTool(prefix, transformFn, outExt) {
    var runBtn = document.getElementById(prefix + 'Run');
    if (!runBtn) return;
    runBtn.addEventListener('click', function () {
      var inp = document.getElementById(prefix + 'Input').value;
      if (!inp.trim()) { window.UCPToast('Please enter input first', 'error'); return; }
      try {
        var result = transformFn(inp);
        if (typeof result === 'object' && result !== null && 'valid' in result) {
          document.getElementById(prefix + 'Output').value = result.valid ? '✓ Valid — no errors found.' : '✗ Invalid:\n' + result.errors.join('\n');
          window.UCPToast(result.valid ? 'Valid!' : 'Validation failed', result.valid ? 'success' : 'error');
        } else {
          document.getElementById(prefix + 'Output').value = result;
          window.UCPToast('Done!', 'success');
        }
      } catch (e) { window.UCPToast('Error: ' + e.message, 'error'); }
    });
    var c = document.getElementById(prefix + 'Copy'); if (c) c.addEventListener('click', function () { copyText(document.getElementById(prefix + 'Output').value); });
    var d = document.getElementById(prefix + 'Download'); if (d) d.addEventListener('click', function () { downloadText(document.getElementById(prefix + 'Output').value, 'output.' + (outExt || 'txt')); });
  }

  async function hashText(text, algo) {
    var enc = new TextEncoder().encode(text);
    var buf = await crypto.subtle.digest(algo, enc);
    return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }

  function init() {
    // Drawer
    var ham = document.getElementById('hamburgerBtn');
    var drawer = document.getElementById('drawer');
    var overlay = document.getElementById('drawerOverlay');
    if (ham) ham.addEventListener('click', function () { drawer.classList.toggle('open'); overlay.classList.toggle('show'); });
    if (overlay) overlay.addEventListener('click', function () { drawer.classList.remove('open'); overlay.classList.remove('show'); });
    document.querySelectorAll('.drawer a[data-view]').forEach(function (a) {
      a.addEventListener('click', function (e) { e.preventDefault(); showView(a.getAttribute('data-view')); });
    });
    document.querySelectorAll('[data-nav]').forEach(function (el) {
      el.addEventListener('click', function () { showView(el.getAttribute('data-nav')); });
    });

    var T = window.UCPTools, C = window.UCPCore;
    injectUploadButtons();
    // Decoder page tools
    bindSimpleTool('decJsFormat', function (v) { return T.formatJS(v); });
    bindSimpleTool('decJsMin', function (v) { return T.minifyJS(v); });
    bindSimpleTool('decJsValid', function (v) { return T.validateJS(v); });
    bindSimpleTool('decCssFormat', function (v) { return T.formatCSS(v); });
    bindSimpleTool('decCssMin', function (v) { return T.minifyCSS(v); });
    bindSimpleTool('decCssValid', function (v) { return T.validateCSS(v); });
    bindSimpleTool('decJson', function (v) { return T.formatJSON(v); });
    bindSimpleTool('decB64', function (v) { return T.base64Decode(v); });
    bindSimpleTool('decUrl', function (v) { return T.urlDecode(v); });
    bindSimpleTool('decWs', function (v) { return T.removeExtraWhitespace(v); });
    var inspectBtn = document.getElementById('decInspectRun');
    if (inspectBtn) inspectBtn.addEventListener('click', function () {
      var v = document.getElementById('decInspectInput').value;
      if (!v.trim()) { window.UCPToast('Enter code to inspect', 'error'); return; }
      var f = T.detectEncodedStrings(v);
      document.getElementById('decInspectOutput').value = f.length ? f.map(function (x) { return '[' + x.type + '] ' + x.value + '\n→ ' + x.decoded; }).join('\n\n') : 'No common encoded strings detected.';
    });

    // Standalone tools
    bindSimpleTool('htmlMin', function (v) { return T.minifyHTML(v); }, 'html');
    bindSimpleTool('htmlFmt', function (v) { return T.formatHTML(v); }, 'html');
    bindSimpleTool('htmlEntEnc', function (v) { return T.encodeHTMLEntities(v); });
    bindSimpleTool('htmlEntDec', function (v) { return T.decodeHTMLEntities(v); });
    bindSimpleTool('cssMin', function (v) { return T.minifyCSS(v); }, 'css');
    bindSimpleTool('cssBeaut', function (v) { return T.formatCSS(v); }, 'css');
    bindSimpleTool('jsMin', function (v) { return T.minifyJS(v); }, 'js');
    bindSimpleTool('jsBeaut', function (v) { return T.formatJS(v); }, 'js');
    bindSimpleTool('jsValid', function (v) { return T.validateJS(v); });
    bindSimpleTool('b64Enc', function (v) { return T.base64Encode(v); });
    bindSimpleTool('b64Dec', function (v) { return T.base64Decode(v); });
    bindSimpleTool('urlEnc', function (v) { return T.urlEncode(v); });
    bindSimpleTool('urlDec', function (v) { return T.urlDecode(v); });

    // Hash tools (async)
    [['hash256', 'SHA-256'], ['hash512', 'SHA-512']].forEach(function (pair) {
      var btn = document.getElementById(pair[0] + 'Run'); if (!btn) return;
      btn.addEventListener('click', async function () {
        var v = document.getElementById(pair[0] + 'Input').value;
        if (!v) { window.UCPToast('Enter text to hash', 'error'); return; }
        try { document.getElementById(pair[0] + 'Output').value = await hashText(v, pair[1]); window.UCPToast('Hash generated', 'success'); }
        catch (e) { window.UCPToast('Hash failed: ' + e.message, 'error'); }
      });
      var c = document.getElementById(pair[0] + 'Copy'); if (c) c.addEventListener('click', function () { copyText(document.getElementById(pair[0] + 'Output').value); });
    });
    var thBtn = document.getElementById('textHashRun');
    if (thBtn) thBtn.addEventListener('click', async function () {
      var v = document.getElementById('textHashInput').value;
      var algo = document.getElementById('textHashAlgo').value;
      if (!v) { window.UCPToast('Enter text', 'error'); return; }
      document.getElementById('textHashOutput').value = await hashText(v, algo);
      window.UCPToast('Hash generated', 'success');
    });
    var thCopy = document.getElementById('textHashCopy'); if (thCopy) thCopy.addEventListener('click', function () { copyText(document.getElementById('textHashOutput').value); });

    // HTML Encrypt / Decrypt
    var encBtn = document.getElementById('htmlEncRun');
    if (encBtn) encBtn.addEventListener('click', function () {
      var v = document.getElementById('htmlEncInput').value;
      if (!v.trim()) { window.UCPToast('Enter HTML first', 'error'); return; }
      var mode = document.getElementById('htmlEncMode').value;
      var credit = C.creditCommentHTML(window.UCP_CONFIG.siteUrl, window.UCP_CONFIG.developerName);
      document.getElementById('htmlEncOutput').value = credit + '\n' + C.htmlEncrypt(v, mode);
      window.UCPToast('HTML encrypted!', 'success');
    });
    var decBtn = document.getElementById('htmlDecRun');
    if (decBtn) decBtn.addEventListener('click', function () {
      var v = document.getElementById('htmlEncOutput').value || document.getElementById('htmlEncInput').value;
      if (!v.trim()) { window.UCPToast('Nothing to decrypt', 'error'); return; }
      document.getElementById('htmlEncInput').value = C.htmlDecrypt(v);
      window.UCPToast('Decrypted into input box', 'success');
    });
    var prevBtn = document.getElementById('htmlPreviewRun');
    if (prevBtn) prevBtn.addEventListener('click', function () {
      var out = document.getElementById('htmlEncOutput').value;
      var html = out ? C.htmlDecrypt(out) : document.getElementById('htmlEncInput').value;
      var frame = document.getElementById('htmlPreviewFrame');
      frame.srcdoc = html;
      document.getElementById('htmlPreviewWrap').style.display = 'block';
    });
    var eCopy = document.getElementById('htmlEncCopy'); if (eCopy) eCopy.addEventListener('click', function () { copyText(document.getElementById('htmlEncOutput').value); });
    var eDl = document.getElementById('htmlEncDownload'); if (eDl) eDl.addEventListener('click', function () { downloadText(document.getElementById('htmlEncOutput').value, 'encrypted.html'); });

    // Password Encrypt / Decrypt (AES-GCM + PBKDF2, WebCrypto)
    var pwdEncBtn = document.getElementById('pwdEncryptRun');
    if (pwdEncBtn) pwdEncBtn.addEventListener('click', async function () {
      var text = document.getElementById('pwdInput').value;
      var pw = document.getElementById('pwdPassword').value;
      if (!text) { window.UCPToast('Enter text to encrypt', 'error'); return; }
      if (!pw) { window.UCPToast('Enter a password', 'error'); return; }
      try { document.getElementById('pwdOutput').value = await T.passwordEncrypt(text, pw); window.UCPToast('Encrypted with your password!', 'success'); }
      catch (e) { window.UCPToast('Encryption failed: ' + e.message, 'error'); }
    });
    var pwdDecBtn = document.getElementById('pwdDecryptRun');
    if (pwdDecBtn) pwdDecBtn.addEventListener('click', async function () {
      var text = document.getElementById('pwdInput').value;
      var pw = document.getElementById('pwdPassword').value;
      if (!text.trim()) { window.UCPToast('Paste a UCP1.… package first', 'error'); return; }
      if (!pw) { window.UCPToast('Enter the password', 'error'); return; }
      try { document.getElementById('pwdOutput').value = await T.passwordDecrypt(text, pw); window.UCPToast('Decrypted successfully!', 'success'); }
      catch (e) { window.UCPToast(e.message, 'error'); }
    });
    var pwdCopy = document.getElementById('pwdCopy'); if (pwdCopy) pwdCopy.addEventListener('click', function () { copyText(document.getElementById('pwdOutput').value); });
    var pwdDl = document.getElementById('pwdDownload'); if (pwdDl) pwdDl.addEventListener('click', function () { downloadText(document.getElementById('pwdOutput').value, 'password-output.txt'); });
    var pwdSwap = document.getElementById('pwdSwap'); if (pwdSwap) pwdSwap.addEventListener('click', function () {
      var out = document.getElementById('pwdOutput').value;
      if (!out) { window.UCPToast('No output to use as input', 'error'); return; }
      document.getElementById('pwdInput').value = out; document.getElementById('pwdOutput').value = '';
    });

    // JWT Decoder
    var jwtBtn = document.getElementById('jwtRun');
    if (jwtBtn) jwtBtn.addEventListener('click', function () {
      var v = document.getElementById('jwtInput').value;
      if (!v.trim()) { window.UCPToast('Paste a JWT first', 'error'); return; }
      try {
        var r = T.decodeJWT(v);
        document.getElementById('jwtHeaderOutput').value = JSON.stringify(r.header, null, 2);
        document.getElementById('jwtOutput').value = JSON.stringify(r.payload, null, 2);
        var meta = document.getElementById('jwtMeta');
        if (r.expiresAt) meta.textContent = (r.isExpired ? '⛔ Expired: ' : '✅ Expires: ') + r.expiresAt + (r.issuedAt ? ' | Issued: ' + r.issuedAt : '') + ' | Signature (not verified): ' + (r.signature ? r.signature.slice(0, 16) + '…' : '(none)');
        else meta.textContent = 'No exp (expiry) claim in this token.' + (r.issuedAt ? ' Issued: ' + r.issuedAt : '');
        window.UCPToast('JWT decoded!', 'success');
      } catch (e) { window.UCPToast(e.message, 'error'); }
    });
    var jwtCopy = document.getElementById('jwtCopy'); if (jwtCopy) jwtCopy.addEventListener('click', function () {
      var h = document.getElementById('jwtHeaderOutput').value, p = document.getElementById('jwtOutput').value;
      copyText(h || p ? ('Header:\n' + h + '\n\nPayload:\n' + p) : '');
    });

    // HTML Live Editor / Preview (sandboxed iframe srcdoc only — never innerHTML)
    var liveFrame = document.getElementById('livePreviewFrame');
    var liveInput = document.getElementById('liveEditorInput');
    function runLive() { if (liveFrame && liveInput) liveFrame.srcdoc = liveInput.value; }
    var liveRunBtn = document.getElementById('liveRun');
    if (liveRunBtn) liveRunBtn.addEventListener('click', function () { runLive(); window.UCPToast('Preview updated', 'success'); });
    if (liveInput) {
      var liveTimer = null;
      liveInput.addEventListener('input', function () { clearTimeout(liveTimer); liveTimer = setTimeout(runLive, 600); });
      runLive();
    }
    var liveCopy = document.getElementById('liveCopy'); if (liveCopy) liveCopy.addEventListener('click', function () { copyText(liveInput ? liveInput.value : ''); });
    var liveDl = document.getElementById('liveDownload'); if (liveDl) liveDl.addEventListener('click', function () { downloadText(liveInput ? liveInput.value : '', 'live-page.html'); });

    // Social buttons from CONFIG
    var cfg = window.UCP_CONFIG;
    document.querySelectorAll('[data-social]').forEach(function (btn) {
      var key = btn.getAttribute('data-social');
      var url = cfg.socials[key];
      if (url) { btn.href = url; btn.classList.remove('disabled'); }
      else { btn.removeAttribute('href'); btn.classList.add('disabled'); btn.title = 'Link coming soon'; var s = btn.querySelector('small'); if (s) s.textContent = 'Link coming soon'; }
    });
    var siteEls = document.querySelectorAll('.site-url-display');
    siteEls.forEach(function (el) { el.textContent = cfg.siteUrl; });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
