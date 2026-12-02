(function (global) {
  'use strict';

  function normalizeDomainEntry(raw) {
    var d = String(raw).trim();
    d = d.replace(/^https?:\/\//i, '');
    d = d.replace(/\/.*$/, '');
    d = d.trim().toLowerCase();
    return d;
  }

  function validateDomains(str) {
    var errors = [];
    var domains = [];
    if (!str || !String(str).trim()) return { valid: true, domains: [], errors: [] };
    var parts = String(str).split(',');
    for (var i = 0; i < parts.length; i++) {
      var raw = parts[i];
      if (!raw.trim()) continue;
      var d = normalizeDomainEntry(raw);
      if (!d) { errors.push('Empty domain entry'); continue; }
      if (/\s/.test(d)) { errors.push('Invalid domain (contains spaces): ' + raw.trim()); continue; }
      if (d === 'localhost') { domains.push(d); continue; }
      // domain: labels separated by dots, at least one dot, TLD >=2 chars
      if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(d)) {
        errors.push('Invalid domain: ' + raw.trim());
        continue;
      }
      var labels = d.split('.');
      var tld = labels[labels.length - 1];
      if (tld.length < 2 || !/^[a-z]+$/.test(tld)) { errors.push('Invalid domain TLD: ' + raw.trim()); continue; }
      domains.push(d);
    }
    return { valid: errors.length === 0, domains: domains, errors: errors };
  }

  function detectCodeType(code, filename) {
    if (filename) {
      var lower = String(filename).toLowerCase();
      if (/\.css$/.test(lower)) return 'css';
      if (/\.m?js$/.test(lower)) return 'js';
      if (/\.html?$/.test(lower)) return 'html';
      // .txt falls through to content sniffing
    }
    if (!code || !String(code).trim()) return 'unknown';
    var text = String(code);
    var trimmed = text.trim();
    // HTML detection
    if (/^<!doctype\s+html/i.test(trimmed) || /^<html[\s>]/i.test(trimmed)) return 'html';
    if (/<(head|body|div|section|article|header|footer|main|nav|p|span|a|ul|li|table|form|input|button|img|h[1-6])[\s>]/i.test(trimmed) && /<\//.test(trimmed)) return 'html';
    if (/<style[\s>]/i.test(trimmed) || /<script[\s>]/i.test(trimmed)) return 'html';

    var jsScore = 0, cssScore = 0;
    // JS signals
    if (/\b(function|const|let|var)\b/.test(text)) jsScore += 2;
    // A named function declaration (function hello(...) {) is JS-only:
    // the old CSS "starts with a word then {" rule scored it as a selector.
    if (/\bfunction\s+[A-Za-z_$][\w$]*\s*\(/.test(text)) jsScore += 3;
    if (/\bfunction\s*\(/.test(text)) jsScore += 2;
    if (/=>/.test(text)) jsScore += 2;
    if (/\b(console\.|document\.|window\.|addEventListener|querySelector)/.test(text)) jsScore += 3;
    if (/;\s*$/.test(trimmed) || /;\s*\n/.test(text)) jsScore += 1;
    if (/\b(if|for|while|switch)\s*\(/.test(text)) jsScore += 2;
    // bare `return` (return x;) — CSS never has it; the old rule needed `return(`.
    if (/\breturn\b/.test(text)) jsScore += 2;
    if (/^\s*import\s|^\s*export\s|require\(/.test(text)) jsScore += 3;
    // CSS signals
    if (/[.#a-zA-Z][^{}]*\{[^{}]*:[^{}]*\}/.test(text)) cssScore += 3;
    if (/\b(color|margin|padding|background|font-size|display|border|width|height)\s*:/.test(text)) cssScore += 3;
    if (/@(media|keyframes|import|font-face)/.test(text)) cssScore += 3;
    // Selector start: no `(` before `{`, so `function hello(name){` no longer scores as CSS.
    if (/^\s*[.#:a-zA-Z*][^{()]*\{/.test(text)) cssScore += 2;
    // CSS rarely has semicolon-terminated statements outside braces, JS rarely has colon properties outside objects - tie break
    if (cssScore > jsScore) return 'css';
    if (jsScore > cssScore) return 'js';
    if (cssScore > 0) return 'css';
    if (jsScore > 0) return 'js';
    return 'unknown';
  }

  function splitHTML(html) {
    var styles = [];
    var scripts = [];
    var source = String(html || '');
    var styleRegex = /<style[^>]*>([\s\S]*?)<\/style>/gi;
    var m;
    while ((m = styleRegex.exec(source)) !== null) {
      if (m[1].trim()) styles.push(m[1]);
    }
    var scriptRegex = /<script([^>]*)>([\s\S]*?)<\/script>/gi;
    while ((m = scriptRegex.exec(source)) !== null) {
      var attrs = m[1] || '';
      if (/\bsrc\s*=/i.test(attrs)) continue;
      if (m[2].trim()) scripts.push(m[2]);
    }
    var template = source
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, function (match) {
        var inner = match.replace(/<style[^>]*>/i, '').replace(/<\/style>/i, '');
        if (!inner.trim()) return match;
        var idx = styles.indexOf(inner);
        return '\u0000UCP_STYLE_' + idx + '\u0000';
      })
      .replace(/<script([^>]*)>([\s\S]*?)<\/script>/gi, function (match, attrs, inner) {
        if (/\bsrc\s*=/i.test(attrs || '')) return match;
        if (!inner.trim()) return match;
        var idx = scripts.indexOf(inner);
        return '\u0000UCP_SCRIPT_' + idx + '\u0000';
      });
    return { styles: styles, scripts: scripts, html: source, template: template };
  }

  function rebuildProtectedHTML(html, protectedStyles, protectedScripts, creditComment) {
    var source = String(html || '');
    var sIdx = 0, jIdx = 0;
    // Use placeholder tokens first so the script pass cannot overwrite the CSS blocks just inserted as <script>
    var out = source.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, function (match) {
      var inner = match.replace(/<style[^>]*>/i, '').replace(/<\/style>/i, '');
      if (!inner.trim()) return match;
      var prot = (protectedStyles && protectedStyles[sIdx]) ? protectedStyles[sIdx] : inner;
      var token = '\u0001UCP_CSS_' + sIdx + '\u0001';
      sIdx++;
      return token.replace('\u0001UCP_CSS_' + (sIdx - 1) + '\u0001', '\u0001UCP_CSS_' + (sIdx - 1) + ':' + encodeURIComponent(prot) + '\u0001');
    });
    out = out.replace(/<script([^>]*)>([\s\S]*?)<\/script>/gi, function (match, attrs, inner) {
      if (/\bsrc\s*=/i.test(attrs || '')) return match;
      if (!inner.trim()) return match;
      var prot = (protectedScripts && protectedScripts[jIdx]) ? protectedScripts[jIdx] : inner;
      jIdx++;
      return '<script>\n' + prot + '\n</script>';
    });
    out = out.replace(/\u0001UCP_CSS_(\d+):([\s\S]*?)\u0001/g, function (m, idx, enc) {
      return '<script>\n' + decodeURIComponent(enc) + '\n</script>';
    });
    if (creditComment) out = creditComment + '\n' + out;
    return out;
  }

  // --- HTML Encrypt / Decrypt ---
  function utf8ByteArray(str) {
    // Returns array of bytes for UTF-8 encoding, browser+Node safe
    var encoded;
    try { encoded = unescape(encodeURIComponent(str)); } catch (e) { encoded = str; }
    var bytes = [];
    for (var i = 0; i < encoded.length; i++) bytes.push(encoded.charCodeAt(i) & 0xff);
    return bytes;
  }
  function percentEncodeBytes(bytes) {
    return bytes.map(function (b) { return '%' + b.toString(16).toUpperCase().padStart(2, '0'); }).join('');
  }
  function normalizeMode(mode) {
    var m = String(mode || 'utf8').toLowerCase();
    if (m.indexOf('full') !== -1) return 'full';
    if (m.indexOf('normal') !== -1) return 'normal';
    return 'utf8';
  }
  function htmlEncrypt(html, mode) {
    var m = normalizeMode(mode);
    var payload;
    if (m === 'full') {
      payload = percentEncodeBytes(utf8ByteArray(String(html)));
    } else if (m === 'normal') {
      // Keep alphanumerics readable, percent-encode everything else via UTF-8 bytes.
      // Loop by CODE POINT (not UTF-16 unit): an emoji like 👋 is a surrogate
      // pair, and encoding its two halves separately produced "%3D%4B" ("=K").
      var out = '';
      var str = String(html);
      for (var i = 0; i < str.length;) {
        var cp = str.codePointAt(i);
        var ch = String.fromCodePoint(cp);
        i += ch.length;
        if (/[a-zA-Z0-9]/.test(ch)) out += ch;
        else out += percentEncodeBytes(utf8ByteArray(ch));
      }
      payload = out;
    } else {
      payload = encodeURIComponent(String(html));
    }
    return '<script>document.write(decodeURIComponent("' + payload + '"))</script>';
  }
  function decodePercentPayload(payload) {
    var p = String(payload).trim();
    // Handle %uXXXX (legacy escape style)
    if (/%u[0-9a-fA-F]{4}/.test(p)) {
      try { return unescape(p); } catch (e) {}
    }
    try { return decodeURIComponent(p); } catch (e) {
      // Fallback: decode %XX byte by byte
      try { return decodeURIComponent(p.replace(/%(?![0-9a-fA-F]{2})/g, '%25')); } catch (e2) { return p; }
    }
  }
  function htmlDecrypt(text) {
    var current = String(text || '').trim();
    for (var round = 0; round < 5; round++) {
      var match = current.match(/decodeURIComponent\(\s*['"]([\s\S]*?)['"]\s*\)/);
      var payload = null;
      if (match) payload = match[1];
      else if (/^(%[0-9a-fA-F]{2}|%u[0-9a-fA-F]{4}|[^%])+$/.test(current) && current.indexOf('%') !== -1 && !/<[a-z]/i.test(current)) payload = current;
      else break;
      var decoded = decodePercentPayload(payload);
      if (decoded === current) break;
      current = decoded.trim();
      // If decoded result is plain HTML, stop
      if (!/decodeURIComponent\(/.test(current)) break;
    }
    return current;
  }

  function creditCommentJS(siteUrl, developerName) {
    return '/* Protected by Universal Code Protector | Developer: ' + (developerName || 'Sabbir Hasan') + ' | Website: ' + (siteUrl || '') + ' */';
  }
  function creditCommentHTML(siteUrl, developerName) {
    return '<!-- Protected by Universal Code Protector | Developer: ' + (developerName || 'Sabbir Hasan') + ' | Website: ' + (siteUrl || '') + ' -->';
  }

  var api = {
    detectCodeType: detectCodeType,
    splitHTML: splitHTML,
    rebuildProtectedHTML: rebuildProtectedHTML,
    validateDomains: validateDomains,
    htmlEncrypt: htmlEncrypt,
    htmlDecrypt: htmlDecrypt,
    creditCommentJS: creditCommentJS,
    creditCommentHTML: creditCommentHTML,
    normalizeMode: normalizeMode
  };
  global.UCPCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
