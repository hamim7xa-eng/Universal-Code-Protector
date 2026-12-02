(function (global) {
  'use strict';

  // String-aware CSS minifier: comments inside strings (content:"/* x */")
  // are kept, and spaces that CSS needs (calc(100% - 20px)) are kept.
  function minifyCSS(css) {
    var s = String(css || '');
    var out = '', inStr = null, i = 0, n = s.length;
    while (i < n) {
      var ch = s[i];
      if (inStr) {
        out += ch;
        if (ch === '\\' && i + 1 < n) { out += s[i + 1]; i += 2; continue; }
        if (ch === inStr) inStr = null;
        i++; continue;
      }
      if (ch === '"' || ch === "'") { inStr = ch; out += ch; i++; continue; }
      if (ch === '/' && s[i + 1] === '*') { var e = s.indexOf('*/', i + 2); i = e === -1 ? n : e + 2; continue; }
      if (/\s/.test(ch)) {
        var j = i;
        while (j < n && /\s/.test(s[j])) j++;
        var prevC = out[out.length - 1], nextC = s[j];
        if (prevC && nextC && !/[{}:;,>~+]/.test(prevC) && !/[{}:;,>~+]/.test(nextC)) out += ' ';
        i = j; continue;
      }
      out += ch; i++;
    }
    return out.replace(/;}/g, '}').trim();
  }
  // Paren/string-aware CSS formatter: a ';' inside url(data:...;base64,...)
  // or inside a string must NOT split the declaration, and ':' inside
  // parentheses (data URIs, media queries) is left untouched.
  function formatCSS(css) {
    var s = String(css || '');
    var lines = [], line = '', indent = 0, paren = 0, inStr = null, i, ch;
    function flush() { if (line.trim()) lines.push('  '.repeat(indent) + line.trim()); line = ''; }
    for (i = 0; i < s.length; i++) {
      ch = s[i];
      if (inStr) {
        line += ch;
        if (ch === '\\' && i + 1 < s.length) { line += s[i + 1]; i++; continue; }
        if (ch === inStr) inStr = null;
        continue;
      }
      if (ch === '"' || ch === "'") { inStr = ch; line += ch; continue; }
      if (ch === '/' && s[i + 1] === '*') {
        var e = s.indexOf('*/', i + 2);
        var comment = e === -1 ? s.slice(i) : s.slice(i, e + 2);
        line += (line && !/ $/.test(line) ? ' ' : '') + comment;
        i = e === -1 ? s.length - 1 : e + 1;
        continue;
      }
      if (ch === '(') { paren++; line += ch; continue; }
      if (ch === ')') { paren = Math.max(0, paren - 1); line += ch; continue; }
      if (ch === '{' && paren === 0) { lines.push('  '.repeat(indent) + line.trim() + ' {'); line = ''; indent++; continue; }
      if (ch === '}' && paren === 0) { flush(); indent = Math.max(0, indent - 1); lines.push('  '.repeat(indent) + '}'); continue; }
      if (ch === ';' && paren === 0) { if (line.trim()) lines.push('  '.repeat(indent) + line.trim() + ';'); line = ''; continue; }
      if (ch === ':' && paren === 0) { line = line.replace(/\s+$/, '') + ': '; continue; }
      if (ch === ',' && paren === 0) { line += ', '; continue; }
      if (/\s/.test(ch)) { if (line && !/ $/.test(line)) line += ' '; continue; }
      line += ch;
    }
    flush();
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

  // ---- JavaScript tokenizer (shared by minify + format) ----
  // Understands strings, template literals with ${...}, regex literals,
  // line/block comments and numbers, so // inside a string or a newline
  // inside a template literal is never mistaken for code.
  var JS_OPS3 = ['===', '!==', '>>>', '<<=', '>>=', '**=', '...'];
  var JS_OPS2 = ['==', '!=', '<=', '>=', '&&', '||', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '>>', '**', '=>', '?.', '??'];
  function tokenizeJS(src) {
    var s = String(src || '');
    var toks = [], i = 0, n = s.length;
    function scanString(quote) {
      var start = i;
      i++; // opening quote
      while (i < n) {
        var c = s[i];
        if (c === '\\') { i += 2; continue; }
        if (c === quote) { i++; break; }
        i++;
      }
      return s.slice(start, i);
    }
    function scanTemplate() {
      var out = '`'; i++; // opening backtick
      while (i < n) {
        var c = s[i];
        if (c === '\\') { out += s.slice(i, i + 2); i += 2; continue; }
        if (c === '`') { out += '`'; i++; break; }
        if (c === '$' && s[i + 1] === '{') {
          // Minify the ${...} expression, keeping its braces balanced.
          var j = i + 2, depth = 1;
          while (j < n && depth > 0) {
            var d = s[j];
            if (d === '"' || d === "'") { var q = d; j++; while (j < n && s[j] !== q) { if (s[j] === '\\') j++; j++; } j++; continue; }
            if (d === '`') { var t = j; var tmp = i; i = j; var inner = scanTemplate(); j = i; i = tmp; continue; }
            if (d === '{') depth++;
            if (d === '}') depth--;
            j++;
          }
          var innerCode = s.slice(i + 2, j - 1);
          out += '${' + minifyJS(innerCode) + '}';
          i = j;
          continue;
        }
        out += c; i++;
      }
      return out;
    }
    function scanRegex() {
      var start = i;
      i++; // opening /
      var inClass = false;
      while (i < n) {
        var c = s[i];
        if (c === '\\') { i += 2; continue; }
        if (c === '[') inClass = true;
        if (c === ']') inClass = false;
        if (c === '/' && !inClass) { i++; break; }
        if (c === '\n') break; // unterminated — stop, do not swallow the file
        i++;
      }
      while (i < n && /[a-z]/i.test(s[i])) i++; // flags
      return s.slice(start, i);
    }
    while (i < n) {
      var ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (ch === '/' && s[i + 1] === '/') { var eol = s.indexOf('\n', i); toks.push({ type: 'comment', text: s.slice(i, eol === -1 ? n : eol) }); i = eol === -1 ? n : eol; continue; }
      if (ch === '/' && s[i + 1] === '*') { var e = s.indexOf('*/', i + 2); var end = e === -1 ? n : e + 2; toks.push({ type: 'comment', text: s.slice(i, end) }); i = end; continue; }
      if (ch === '"' || ch === "'") { toks.push({ type: 'str', text: scanString(ch) }); continue; }
      if (ch === '`') { toks.push({ type: 'str', text: scanTemplate() }); continue; }
      if (ch === '/') {
        var prev = toks.length ? toks[toks.length - 1] : null;
        var regexOk = !prev || (prev.type === 'punct' && prev.text !== ')' && prev.text !== ']' && prev.text !== '++' && prev.text !== '--') || (prev.type === 'comment');
        if (regexOk) { toks.push({ type: 'regex', text: scanRegex() }); continue; }
        toks.push({ type: 'punct', text: '/' }); i++; continue;
      }
      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(s[i + 1] || ''))) {
        var start = i;
        if (ch === '0' && /[xXbBoO]/.test(s[i + 1] || '')) { i += 2; while (i < n && /[0-9a-fA-F_]/.test(s[i])) i++; }
        else {
          while (i < n && /[0-9_]/.test(s[i])) i++;
          if (s[i] === '.' && /[0-9]/.test(s[i + 1] || '')) { i++; while (i < n && /[0-9_]/.test(s[i])) i++; }
          if (/[eE]/.test(s[i] || '')) { var k = i + 1; if (s[k] === '+' || s[k] === '-') k++; if (/[0-9]/.test(s[k] || '')) { i = k; while (i < n && /[0-9_]/.test(s[i])) i++; } }
        }
        if (s[i] === 'n') i++; // BigInt suffix
        toks.push({ type: 'num', text: s.slice(start, i) }); continue;
      }
      if (/[A-Za-z_$]/.test(ch)) { var ws = i; while (i < n && /[A-Za-z0-9_$]/.test(s[i])) i++; toks.push({ type: 'word', text: s.slice(ws, i) }); continue; }
      var three = s.slice(i, i + 3), two = s.slice(i, i + 2), op = null;
      if (JS_OPS3.indexOf(three) !== -1) op = three;
      else if (JS_OPS2.indexOf(two) !== -1) op = two;
      else op = ch;
      toks.push({ type: 'punct', text: op }); i += op.length;
    }
    return toks;
  }
  function minifyJS(js) {
    var toks = tokenizeJS(js);
    var out = '', prev = null;
    function needSpace(p, t) {
      if (!p) return false;
      if ((p.type === 'word' || p.type === 'num') && (t.type === 'word' || t.type === 'num')) return true;
      if ((p.type === 'str' || p.type === 'regex') && t.type === 'word') return true;
      if ((p.text === ')' || p.text === ']') && t.type === 'word') return true;
      if (p.type === 'num' && t.text === '.') return true; // 1.toString() is invalid
      if ((p.text === '+' || p.text === '-') && (t.text === '+' || t.text === '-' || t.text === '++' || t.text === '--')) return true;
      if ((p.text === '++' || p.text === '--') && (t.text === '+' || t.text === '-')) return true;
      return false;
    }
    toks.forEach(function (t) {
      if (t.type === 'comment') return; // comments are dropped by the minifier
      if (needSpace(prev, t)) out += ' ';
      out += t.text;
      prev = t;
    });
    return out;
  }
  function formatJS(js) {
    var toks = tokenizeJS(js);
    var lines = [], line = '', indent = 0, paren = 0;
    var braceStack = []; // 'block' | 'object' | 'array'
    var OBJECT_PREV = ['=', '(', ',', ':', '['];
    function ind() { return '  '.repeat(Math.max(0, indent)); }
    function flush() { if (line.trim()) { lines.push(ind() + line.trim()); line = ''; } }
    function spaceBefore(tok, prev) {
      if (!line || !prev) return false;
      if (/\s$/.test(line)) return false;
      // No space after an attached unary/prefix operator: ++a, !x, -3.
      if (/(?:\+\+|--|!|~)$/.test(line) && tok.text !== 'in' && tok.text !== 'instanceof') return false;
      if (/(?:\+|-)$/.test(line)) return false; // attached unary + / -
      if (prev.type === 'punct' && '([{.,;:'.indexOf(prev.text) !== -1) return false;
      if (tok.text === '(' || tok.text === '[' || tok.text === '.' || tok.text === '?.' || tok.text === ',' || tok.text === ';') return false;
      if (prev.text === '.' || prev.text === '?.') return false;
      if (tok.type === 'word' || tok.type === 'num' || tok.type === 'str' || tok.type === 'regex') return true;
      if (tok.text === '{') return true;
      return false;
    }
    for (var idx = 0; idx < toks.length; idx++) {
      var t = toks[idx], prev = idx > 0 ? toks[idx - 1] : null;
      var next = idx + 1 < toks.length ? toks[idx + 1] : null;
      if (t.type === 'comment') {
        if (t.text.indexOf('//') === 0) { line += (line ? ' ' : '') + t.text; flush(); }
        else line += (line ? ' ' : '') + t.text + ' ';
        continue;
      }
      if (t.text === '{') {
        var isObj = prev && ((prev.type === 'punct' && OBJECT_PREV.indexOf(prev.text) !== -1) || prev.text === 'return' || prev.text === '{');
        if (spaceBefore(t, prev)) line += ' ';
        line += '{';
        flush();
        indent++;
        braceStack.push(isObj ? 'object' : 'block');
        continue;
      }
      if (t.text === '}') {
        flush();
        indent = Math.max(0, indent - 1);
        braceStack.pop();
        line = '}';
        if (next && (next.text === 'else' || next.text === 'catch' || next.text === 'finally' || next.text === 'while')) {
          line += ' ' + next.text; idx++;
          if (next.text === 'while') { /* do-while: condition follows, then ; ends the line */ }
          continue;
        }
        if (next && (next.text === ',' || next.text === ';' || next.text === ')' || next.text === ']' || next.text === '.')) { continue; }
        flush();
        continue;
      }
      if (t.text === ';') {
        line += ';';
        if (paren > 0) line += ' ';
        else flush();
        continue;
      }
      if (t.text === ',') {
        line += ',';
        if (paren === 0 && braceStack.length && braceStack[braceStack.length - 1] === 'object') flush();
        else line += ' ';
        continue;
      }
      if (t.text === '(') { if (prev && prev.type === 'word' && /^(if|for|while|switch|catch|return|typeof|function)$/.test(prev.text)) line += ' '; line += '('; paren++; continue; }
      if (t.text === ')') { paren = Math.max(0, paren - 1); line += ')'; continue; }
      if (t.text === '[') { line += '['; braceStack.push('array'); continue; }
      if (t.text === ']') { braceStack.pop(); line += ']'; continue; }
      if (t.text === ':') {
        // case/default label: the ':' follows the value (case 1:), so detect
        // it from the line start, not from the previous token.
        if (/^(case\b|default\b)/.test(line.trim())) { line += ':'; flush(); continue; }
        if (braceStack.length && braceStack[braceStack.length - 1] === 'object') { line += ': '; continue; }
        line += ' : '; continue;
      }
      if (t.text === '?') { line += ' ? '; continue; }
      if (t.text === '.' || t.text === '?.') { line += t.text; continue; }
      if (t.text === '++' || t.text === '--') { line += t.text; continue; }
      // Unary + / - / ! / ~ attach to the operand. A + or - is unary only
      // where an operand is expected — never after ++, --, ), ], a word,
      // a number or a string (a++ + ++a must not become a+++++a).
      var UNARY_AFTER_PUNCT = ['(', '[', '{', ',', ';', ':', '?', '=', '==', '===', '!=', '!==', '<', '>', '<=', '>=', '&&', '||', '&', '|', '^', '<<', '>>', '>>>', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=', '**=', '=>', '!', '~', '+', '-', '*', '/', '%'];
      var isUnary = false;
      if (t.text === '!' || t.text === '~') isUnary = true;
      else if (t.text === '+' || t.text === '-') {
        if (!prev) isUnary = true;
        else if (prev.type === 'punct' && UNARY_AFTER_PUNCT.indexOf(prev.text) !== -1) isUnary = true;
        else if (prev.type === 'word' && /^(return|typeof|case|delete|void|new|in|instanceof)$/.test(prev.text)) isUnary = true;
      }
      if (isUnary) { line += t.text; continue; }
      if (t.type === 'punct') { line += ' ' + t.text + ' '; continue; } // binary operator
      if (spaceBefore(t, prev)) line += ' ';
      line += t.text;
    }
    flush();
    return lines.join('\n').replace(/[ \t]+$/gm, '');
  }
  function validateJS(js) {
    var s = String(js || '');
    if (!s.trim()) return { valid: false, errors: ['Empty input'] };
    try { new Function(s); return { valid: true, errors: [] }; }
    catch (e) { return { valid: false, errors: [e.message] }; }
  }

  var HTML_BLOCK_TAGS = { address: 1, article: 1, aside: 1, blockquote: 1, body: 1, div: 1, dl: 1, dt: 1, dd: 1, fieldset: 1, figcaption: 1, figure: 1, footer: 1, form: 1, h1: 1, h2: 1, h3: 1, h4: 1, h5: 1, h6: 1, head: 1, header: 1, hr: 1, html: 1, li: 1, main: 1, nav: 1, ol: 1, p: 1, pre: 1, section: 1, table: 1, thead: 1, tbody: 1, tfoot: 1, tr: 1, td: 1, th: 1, ul: 1, video: 1 };
  var HTML_RAW_TAGS = { pre: 1, textarea: 1, script: 1, style: 1, xmp: 1 };
  function htmlTagName(tag) {
    var m = String(tag || '').match(/^<\/?([a-zA-Z][\w-]*)/);
    return m ? m[1].toLowerCase() : '';
  }
  // HTML minifier that never touches <pre>/<textarea>/<script>/<style>
  // content, and never removes the space between two inline elements
  // (<span>a</span> <span>b</span> must stay "a b", not "ab").
  function minifyHTML(html) {
    var s = String(html || '');
    var raw = [];
    s = s.replace(/<(pre|textarea|script|style)(\s[^>]*)?>[\s\S]*?<\/\1>/gi, function (m) { raw.push(m); return '\u0000RAW' + (raw.length - 1) + '\u0000'; });
    s = s.replace(/<!--[\s\S]*?-->/g, '');
    var parts = s.split(/(<[^>]+>)/g);
    function nearestTag(idx, dir) {
      var k = idx + dir;
      while (k >= 0 && k < parts.length) {
        if (parts[k] && parts[k].charAt(0) === '<') return parts[k];
        k += dir;
      }
      return null;
    }
    var out = '';
    for (var k = 0; k < parts.length; k++) {
      var tok = parts[k];
      if (!tok) continue;
      if (tok.charAt(0) === '<') { out += tok; continue; }
      if (tok.indexOf('\u0000RAW') !== -1) { out += tok; continue; } // raw placeholder: never touched
      var t = tok.replace(/\s+/g, ' ');
      if (!t.trim()) {
        // Whitespace-only between two tags: keep ONE space only when both
        // neighbours are inline elements; drop it next to any block tag.
        var prevTag = nearestTag(k, -1), nextTag = nearestTag(k, 1);
        var prevBlock = prevTag && HTML_BLOCK_TAGS[htmlTagName(prevTag)];
        var nextBlock = nextTag && HTML_BLOCK_TAGS[htmlTagName(nextTag)];
        if (!prevBlock && !nextBlock && prevTag && nextTag) out += ' ';
        continue;
      }
      out += t;
    }
    out = out.replace(/\u0000RAW(\d+)\u0000/g, function (m, n) { return raw[parseInt(n, 10)] || ''; });
    return out.trim();
  }
  // HTML formatter: block tags get their own indented line; inline tags and
  // text stay together; <pre>/<textarea>/<script>/<style> content is copied
  // out verbatim — re-indenting it would change what the page shows.
  function formatHTML(html) {
    var s = String(html || '').trim();
    var tokens = s.split(/(<[^>]+>)/g).filter(function (t) { return t.length; });
    var lines = [], cur = '', indent = 0;
    function ind() { return '  '.repeat(Math.max(0, indent)); }
    function flush() { if (cur.trim()) { lines.push(ind() + cur.trim()); cur = ''; } }
    for (var i = 0; i < tokens.length; i++) {
      var tok = tokens[i];
      if (tok.charAt(0) === '<') {
        var name = htmlTagName(tok);
        var isClose = /^<\//.test(tok);
        var isComment = /^<!--/.test(tok) || /^<!/.test(tok);
        var isVoid = /\/>$/.test(tok) || /^(br|hr|img|input|meta|link|area|base|col|embed|source|track|wbr)$/.test(name);
        if (isComment) { flush(); lines.push(ind() + tok); continue; }
        if (HTML_RAW_TAGS[name] && !isClose) {
          flush();
          lines.push(ind() + tok);
          var raw = '';
          i++;
          while (i < tokens.length) {
            if (tokens[i].charAt(0) === '<' && new RegExp('^</' + name + '\\b', 'i').test(tokens[i])) break;
            raw += tokens[i]; i++;
          }
          raw.replace(/^\n/, '').replace(/\n$/, '').split('\n').forEach(function (l) { lines.push(l); });
          if (i < tokens.length) lines.push(ind() + tokens[i]);
          continue;
        }
        if (isClose) {
          if (HTML_BLOCK_TAGS[name]) { flush(); indent = Math.max(0, indent - 1); lines.push(ind() + tok); }
          else cur += tok;
          continue;
        }
        if (HTML_BLOCK_TAGS[name]) {
          flush();
          lines.push(ind() + tok);
          if (!isVoid) indent++;
        } else {
          cur += tok;
        }
      } else {
        var t = tok.replace(/\s+/g, ' ').trim();
        if (t) cur += (cur && !/[>\s]$/.test(cur) ? ' ' : '') + t; // no space right after a tag
      }
    }
    flush();
    return lines.join('\n');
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
    var b64 = s.match(/[A-Za-z0-9+/]{8,}={0,2}/g) || [];
    b64.forEach(function (cand) {
      // Short padded strings (e.g. "aGVsbG8gd29ybGQ=") are real Base64 too;
      // require valid padding/length and a fully printable decode so plain
      // words like "function" are not reported as encoded strings.
      if (!isBase64(cand)) return;
      if (cand.indexOf('=') === -1 && cand.length < 16) return;
      try { var dec = base64Decode(cand); if (dec && /^[\x20-\x7E\r\n\t]+$/.test(dec)) findings.push({ type: 'base64', value: cand, decoded: dec }); } catch (e) {}
    });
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
