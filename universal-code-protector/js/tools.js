(function (global) {
  'use strict';

  function minifyCSS(css) {
    return String(css || '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\s+/g, ' ')
      .replace(/\s*([{}:;,>~+])\s*/g, '$1')
      .replace(/;}/g, '}')
      .trim();
  }
  function formatCSS(css) {
    var min = String(css || '').replace(/\/\*[\s\S]*?\*\//g, '');
    var out = '', indent = 0, i, ch;
    var cleaned = min.replace(/\s+/g, ' ').trim();
    var lines = [];
    var current = '';
    for (i = 0; i < cleaned.length; i++) {
      ch = cleaned[i];
      if (ch === '{') {
        lines.push('  '.repeat(indent) + current.trim() + ' {');
        current = ''; indent++;
      } else if (ch === '}') {
        if (current.trim()) { lines.push('  '.repeat(indent) + current.trim()); current = ''; }
        indent = Math.max(0, indent - 1);
        lines.push('  '.repeat(indent) + '}');
      } else if (ch === ';') {
        var decl = current.trim();
        if (indent > 0) decl = decl.replace(/\s*:\s*/, ': ');
        lines.push('  '.repeat(indent) + decl + ';');
        current = '';
      } else { current += ch; }
    }
    if (current.trim()) lines.push(current.trim());
    return lines.join('\n');
  }
  function validateCSS(css) {
    var s = String(css || '');
    if (!s.trim()) return { valid: false, errors: ['Empty input'] };
    var errors = [];
    var open = 0;
    for (var i = 0; i < s.length; i++) {
      if (s[i] === '{') open++;
      if (s[i] === '}') { open--; if (open < 0) { errors.push('Unmatched closing brace at position ' + i); open = 0; } }
    }
    if (open !== 0) errors.push('Unbalanced braces: ' + open + ' unclosed');
    var paren = 0;
    for (var j = 0; j < s.length; j++) { if (s[j] === '(') paren++; if (s[j] === ')') paren--; }
    if (paren !== 0) errors.push('Unbalanced parentheses');
    // basic check: declarations inside blocks should contain colon
    return { valid: errors.length === 0, errors: errors };
  }

  function minifyJS(js) {
    var s = String(js || '');
    // Remove block comments and line comments safely-ish (avoid strings edge - acceptable for tool)
    s = s.replace(/\/\*[\s\S]*?\*\//g, '');
    s = s.replace(/(^|[^:])\/\/.*$/gm, '$1');
    s = s.replace(/\s+/g, ' ');
    s = s.replace(/\s*([{}();,=+\-*\/%<>&|!?:])\s*/g, '$1');
    // Restore needed spaces around keywords that minify may have glued? Keep simple: re-add space after var/let/const/return/function if glued to identifier by above? Our regex doesn't remove space between identifiers.
    return s.trim();
  }
  function formatJS(js) {
    var s = String(js || '');
    var out = [], indent = 0, line = '';
    // Tokenize by characters, respecting simple strings
    var inStr = null, esc = false;
    function pushLine(txt) { if (txt.trim()) out.push('  '.repeat(Math.max(0, indent)) + txt.trim()); }
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (inStr) {
        line += ch;
        if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === inStr) inStr = null;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') { inStr = ch; line += ch; continue; }
      if (ch === '{') { line += ' {'; pushLine(line); line = ''; indent++; }
      else if (ch === '}') { if (line.trim()) pushLine(line); line = ''; indent = Math.max(0, indent - 1); out.push('  '.repeat(indent) + '}'); }
      else if (ch === ';') { line += ';'; pushLine(line); line = ''; }
      else if (ch === '\n') { if (line.trim()) { /* keep accumulating unless brace handled */ line += ' '; } }
      else line += ch;
    }
    if (line.trim()) pushLine(line);
    // Clean double spaces inside lines (outside strings approximated)
    return out.map(function (l) { return l.replace(/ {2,}/g, ' '); }).join('\n');
  }
  function validateJS(js) {
    var s = String(js || '');
    if (!s.trim()) return { valid: false, errors: ['Empty input'] };
    try { new Function(s); return { valid: true, errors: [] }; }
    catch (e) { return { valid: false, errors: [e.message] }; }
  }

  function minifyHTML(html) {
    return String(html || '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\s+/g, ' ')
      .replace(/>\s+</g, '><')
      .trim();
  }
  function formatHTML(html) {
    var s = String(html || '').replace(/>\s+</g, '><').trim();
    var indent = 0, out = [];
    var tokens = s.split(/(<[^>]+>)/g).filter(function (t) { return t.length; });
    var voidTags = /^(<)(br|hr|img|input|meta|link|area|base|col|embed|source|track|wbr)[\s>]/i;
    tokens.forEach(function (tok) {
      if (/^<\//.test(tok)) { indent = Math.max(0, indent - 1); out.push('  '.repeat(indent) + tok); }
      else if (/^</.test(tok)) {
        out.push('  '.repeat(indent) + tok);
        if (!/\/>$/.test(tok) && !voidTags.test(tok) && !/^<!/.test(tok)) indent++;
      } else {
        if (tok.trim()) out.push('  '.repeat(indent) + tok.trim());
      }
    });
    return out.join('\n');
  }
  function encodeHTMLEntities(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function decodeHTMLEntities(str) {
    return String(str || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(parseInt(n, 10)); }).replace(/&amp;/g, '&');
  }
  function base64Encode(str) {
    var s = String(str || '');
    if (typeof Buffer !== 'undefined' && typeof btoa === 'undefined') return Buffer.from(s, 'utf-8').toString('base64');
    return btoa(unescape(encodeURIComponent(s)));
  }
  function base64Decode(str) {
    var s = String(str || '').trim();
    if (typeof Buffer !== 'undefined' && typeof atob === 'undefined') return Buffer.from(s, 'base64').toString('utf-8');
    return decodeURIComponent(escape(atob(s)));
  }
  function isBase64(str) {
    var s = String(str || '').trim();
    if (!s || s.length % 4 !== 0) return false;
    return /^[A-Za-z0-9+/]+={0,2}$/.test(s);
  }
  function urlEncode(str) { return encodeURIComponent(String(str || '')); }
  function urlDecode(str) { return decodeURIComponent(String(str || '')); }
  function removeExtraWhitespace(str) {
    return String(str || '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').split('\n').map(function (l) { return l.trim(); }).join('\n').trim();
  }
  function formatJSON(str) {
    var obj = JSON.parse(String(str || ''));
    return JSON.stringify(obj, null, 2);
  }
  function detectEncodedStrings(str) {
    var findings = [];
    var s = String(str || '');
    var b64 = s.match(/[A-Za-z0-9+/]{16,}={0,2}/g) || [];
    b64.forEach(function (cand) { if (isBase64(cand)) { try { var dec = base64Decode(cand); if (dec && /[\x20-\x7E]/.test(dec)) findings.push({ type: 'base64', value: cand, decoded: dec }); } catch (e) {} } });
    if (/%[0-9A-Fa-f]{2}/.test(s)) { try { findings.push({ type: 'url-encoded', value: s, decoded: urlDecode(s) }); } catch (e) {} }
    return findings;
  }

  // ---- Binary base64 helpers (browser + Node) ----
  function bytesToBase64(bytes) {
    if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
    var bin = '';
    var chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    return btoa(bin);
  }
  function base64ToBytes(b64) {
    var clean = String(b64 || '').replace(/\s+/g, '');
    if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(clean, 'base64'));
    var bin = atob(clean);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function getSubtle() {
    var c = global.crypto || (typeof require !== 'undefined' ? null : null);
    if (c && c.subtle) return c;
    throw new Error('WebCrypto (crypto.subtle) is not available in this environment');
  }
  // ---- Password Encrypt / Decrypt: AES-GCM 256 + PBKDF2-SHA256 (100k iterations) ----
  // Portable package format: "UCP1." + base64( salt[16] || iv[12] || ciphertext+tag )
  // Same algorithm runs in browser (WebCrypto) and Node >=19 (global WebCrypto) — Node tests verify the real roundtrip.
  async function passwordEncrypt(plaintext, password) {
    if (!password) throw new Error('Password is required');
    if (plaintext === undefined || plaintext === null || String(plaintext) === '') throw new Error('Text to encrypt is required');
    var cryptoObj = getSubtle();
    var enc = new TextEncoder();
    var salt = cryptoObj.getRandomValues(new Uint8Array(16));
    var iv = cryptoObj.getRandomValues(new Uint8Array(12));
    var keyMaterial = await cryptoObj.subtle.importKey('raw', enc.encode(String(password)), 'PBKDF2', false, ['deriveKey']);
    var key = await cryptoObj.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: 100000, hash: 'SHA-256' }, keyMaterial, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    var cipherBuf = await cryptoObj.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, enc.encode(String(plaintext)));
    var cipher = new Uint8Array(cipherBuf);
    var combined = new Uint8Array(salt.length + iv.length + cipher.length);
    combined.set(salt, 0); combined.set(iv, salt.length); combined.set(cipher, salt.length + iv.length);
    return 'UCP1.' + bytesToBase64(combined);
  }
  async function passwordDecrypt(packageStr, password) {
    if (!password) throw new Error('Password is required');
    var pkg = String(packageStr || '').trim();
    if (!pkg) throw new Error('Encrypted package is required');
    if (pkg.indexOf('UCP1.') === 0) pkg = pkg.slice(5);
    var combined = base64ToBytes(pkg);
    if (combined.length < 29) throw new Error('Invalid encrypted package (too short)');
    var salt = combined.slice(0, 16);
    var iv = combined.slice(16, 28);
    var cipher = combined.slice(28);
    var cryptoObj = getSubtle();
    var enc = new TextEncoder();
    var keyMaterial = await cryptoObj.subtle.importKey('raw', enc.encode(String(password)), 'PBKDF2', false, ['deriveKey']);
    var key = await cryptoObj.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: 100000, hash: 'SHA-256' }, keyMaterial, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    try {
      var plainBuf = await cryptoObj.subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, cipher);
      return new TextDecoder().decode(plainBuf);
    } catch (e) { throw new Error('Decryption failed — wrong password or corrupted package'); }
  }

  // ---- JWT Decoder (decode only, signature is NOT verified) ----
  function base64UrlDecodeToString(str) {
    var s = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bytes = base64ToBytes(s);
    return new TextDecoder('utf-8').decode(bytes);
  }
  function base64UrlEncodeString(str) {
    var bytes = new TextEncoder().encode(String(str || ''));
    return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decodeJWT(token, nowMs) {
    var t = String(token || '').trim();
    if (!t) throw new Error('JWT is required');
    var parts = t.split('.');
    if (parts.length !== 3) throw new Error('Invalid JWT: expected 3 parts separated by dots (header.payload.signature)');
    var header, payload;
    try { header = JSON.parse(base64UrlDecodeToString(parts[0])); } catch (e) { throw new Error('Invalid JWT header: not base64url JSON'); }
    try { payload = JSON.parse(base64UrlDecodeToString(parts[1])); } catch (e) { throw new Error('Invalid JWT payload: not base64url JSON'); }
    var now = (typeof nowMs === 'number' ? nowMs : Date.now());
    var result = { header: header, payload: payload, signature: parts[2] || '', expiresAt: null, issuedAt: null, isExpired: null };
    if (typeof payload.exp === 'number') { result.expiresAt = new Date(payload.exp * 1000).toISOString(); result.isExpired = now > payload.exp * 1000; }
    if (typeof payload.iat === 'number') result.issuedAt = new Date(payload.iat * 1000).toISOString();
    return result;
  }

  var api = {
    minifyCSS: minifyCSS, formatCSS: formatCSS, validateCSS: validateCSS,
    minifyJS: minifyJS, formatJS: formatJS, validateJS: validateJS,
    minifyHTML: minifyHTML, formatHTML: formatHTML,
    encodeHTMLEntities: encodeHTMLEntities, decodeHTMLEntities: decodeHTMLEntities,
    base64Encode: base64Encode, base64Decode: base64Decode, isBase64: isBase64,
    urlEncode: urlEncode, urlDecode: urlDecode,
    removeExtraWhitespace: removeExtraWhitespace, formatJSON: formatJSON,
    detectEncodedStrings: detectEncodedStrings,
    passwordEncrypt: passwordEncrypt, passwordDecrypt: passwordDecrypt,
    decodeJWT: decodeJWT, base64UrlDecodeToString: base64UrlDecodeToString, base64UrlEncodeString: base64UrlEncodeString,
    bytesToBase64: bytesToBase64, base64ToBytes: base64ToBytes
  };
  global.UCPTools = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
