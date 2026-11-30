'use strict';
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const core = require('../js/protector-core.js');
const tools = require('../js/tools.js');
const config = require('../js/config.js');

let passed = 0, failed = 0;
const _tests = [];
function test(name, fn) { _tests.push({ name, fn }); }
async function runAll() {
  for (const t of _tests) {
    try { await t.fn(); passed++; console.log('✓ ' + t.name); }
    catch (e) { failed++; console.log('✗ ' + t.name + ' :: ' + e.message); }
  }
  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
}

// detectCodeType
test('detect CSS by content', () => assert.strictEqual(core.detectCodeType('body { color: red; margin: 0; }'), 'css'));
test('detect JS by content', () => assert.strictEqual(core.detectCodeType('const x = 1; function hi(){ console.log(x); }'), 'js'));
test('detect HTML by content', () => assert.strictEqual(core.detectCodeType('<!DOCTYPE html><html><body><p>Hi</p></body></html>'), 'html'));
test('detect by extension .css', () => assert.strictEqual(core.detectCodeType('anything', 'style.css'), 'css'));
test('detect by extension .js', () => assert.strictEqual(core.detectCodeType('anything', 'app.js'), 'js'));
test('detect by extension .html', () => assert.strictEqual(core.detectCodeType('anything', 'page.html'), 'html'));
test('detect .txt sniffs CSS', () => assert.strictEqual(core.detectCodeType('.box { background: blue; padding: 10px; }', 'notes.txt'), 'css'));
test('detect .txt sniffs JS', () => assert.strictEqual(core.detectCodeType('let a = () => { return 42; };', 'notes.txt'), 'js'));

// splitHTML + rebuild
const sampleHTML = '<!DOCTYPE html><html><head><style>body{color:red}</style><style>.a{margin:0}</style></head><body><p>Hi</p><script>var a=1;</script><script src="x.js"></script><script>console.log(a)</script></body></html>';
test('splitHTML extracts 2 styles, 2 inline scripts (src excluded)', () => {
  const p = core.splitHTML(sampleHTML);
  assert.strictEqual(p.styles.length, 2);
  assert.strictEqual(p.scripts.length, 2);
  assert.strictEqual(p.html, sampleHTML);
});
test('rebuildProtectedHTML replaces blocks, keeps external script', () => {
  const out = core.rebuildProtectedHTML(sampleHTML, ['PROTECTED_CSS_0', 'PROTECTED_CSS_1'], ['PROTECTED_JS_0', 'PROTECTED_JS_1'], '<!-- CREDIT -->');
  assert.ok(out.startsWith('<!-- CREDIT -->'));
  assert.ok(out.includes('PROTECTED_CSS_0') && out.includes('PROTECTED_JS_1'));
  assert.ok(out.includes('<script src="x.js"></script>'));
  assert.ok(!out.includes('body{color:red}'));
});

// HTML encrypt/decrypt roundtrips
['normal', 'full', 'utf8'].forEach(mode => {
  test('html encrypt->decrypt roundtrip [' + mode + '] incl. unicode', () => {
    const html = '<p title="a&b">Hello বিশ্ব 100% ✓</p>';
    const enc = core.htmlEncrypt(html, mode);
    assert.ok(enc.includes('document.write(decodeURIComponent('));
    assert.strictEqual(core.htmlDecrypt(enc), html);
  });
});
test('htmlDecrypt is repeat-safe on plain HTML', () => {
  assert.strictEqual(core.htmlDecrypt('<p>plain</p>'), '<p>plain</p>');
});

// CSS tools
test('CSS minify', () => assert.strictEqual(tools.minifyCSS('body { color : red ; margin : 0 ; }'), 'body{color:red;margin:0}'));
test('CSS format contains newline + brace structure', () => {
  const f = tools.formatCSS('body{color:red;margin:0}');
  assert.ok(f.includes('body {') && f.includes('color: red;') && f.includes('}'));
});
test('CSS validate valid', () => assert.strictEqual(tools.validateCSS('a{color:red}').valid, true));
test('CSS validate invalid unbalanced', () => assert.strictEqual(tools.validateCSS('a{color:red').valid, false));

// JS tools
test('JS minify removes comments/extra space', () => {
  const m = tools.minifyJS('var a = 1; // hi\nvar b = 2;');
  assert.ok(!m.includes('hi') && m.includes('var a=1'));
});
test('JS format multi-line', () => {
  const f = tools.formatJS('function x(){var a=1;return a;}');
  assert.ok(f.split('\n').length >= 3);
});
test('JS validate valid', () => assert.strictEqual(tools.validateJS('var a = 1;').valid, true));
test('JS validate invalid', () => assert.strictEqual(tools.validateJS('var a = ;;; {{{').valid, false));

// HTML tools
test('HTML minify', () => assert.strictEqual(tools.minifyHTML('<div>  <p> hi </p>  </div>'), '<div><p> hi </p></div>'));
test('HTML format indents', () => assert.ok(tools.formatHTML('<div><p>hi</p></div>').includes('\n')));
test('entity encode/decode roundtrip', () => {
  const s = '<a href="x">&\'</a>';
  assert.strictEqual(tools.decodeHTMLEntities(tools.encodeHTMLEntities(s)), s);
});

// Encoding roundtrips
test('base64 roundtrip unicode', () => assert.strictEqual(tools.base64Decode(tools.base64Encode('Hello বিশ্ব ✓')), 'Hello বিশ্ব ✓'));
test('URL roundtrip', () => assert.strictEqual(tools.urlDecode(tools.urlEncode('a b&c=d?বিশ্ব')), 'a b&c=d?বিশ্ব'));
test('isBase64', () => { assert.ok(tools.isBase64('aGVsbG8=')); assert.ok(!tools.isBase64('not base64!')); });
test('JSON format', () => assert.strictEqual(tools.formatJSON('{"a":1}'), '{\n  "a": 1\n}'));
test('removeExtraWhitespace', () => assert.strictEqual(tools.removeExtraWhitespace('a   b\n\n\n\nc'), 'a b\n\nc'));

// Domain validation
test('domain valid single', () => { const r = core.validateDomains('example.com'); assert.ok(r.valid && r.domains[0] === 'example.com'); });
test('domain strips https://', () => { const r = core.validateDomains('https://example.com/path'); assert.ok(r.valid && r.domains[0] === 'example.com'); });
test('domain multiple comma-separated', () => { const r = core.validateDomains('example.com, www.example.com'); assert.ok(r.valid && r.domains.length === 2); });
test('domain invalid rejected', () => { const r = core.validateDomains('not a domain!!'); assert.ok(!r.valid && r.errors.length > 0); });
test('domain empty is valid (no lock)', () => { const r = core.validateDomains(''); assert.ok(r.valid && r.domains.length === 0); });

// SHA-256 known vector
test('SHA-256 of "abc" known vector', () => {
  const h = crypto.createHash('sha256').update('abc').digest('hex');
  assert.strictEqual(h, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

// Credit comments
test('credit comments contain site URL + developer', () => {
  assert.ok(core.creditCommentJS('https://x.com', 'Sabbir Hasan').includes('https://x.com'));
  assert.ok(core.creditCommentHTML('https://x.com', 'Sabbir Hasan').startsWith('<!--'));
});

// ---- Password Encrypt / Decrypt (real WebCrypto AES-GCM + PBKDF2, same code as browser) ----
test('password encrypt->decrypt roundtrip incl. unicode', async () => {
  const pkg = await tools.passwordEncrypt('Secret message বিশ্ব ✓ 123', 'MyP@ssw0rd!');
  assert.ok(pkg.startsWith('UCP1.'));
  assert.ok(!pkg.includes('Secret message'));
  const back = await tools.passwordDecrypt(pkg, 'MyP@ssw0rd!');
  assert.strictEqual(back, 'Secret message বিশ্ব ✓ 123');
});
test('password decrypt with wrong password fails', async () => {
  const pkg = await tools.passwordEncrypt('top secret', 'right-password');
  await assert.rejects(() => tools.passwordDecrypt(pkg, 'wrong-password'), /Decryption failed/);
});
test('password encrypt produces different packages (random salt/iv)', async () => {
  const a = await tools.passwordEncrypt('same text', 'pw123456');
  const b = await tools.passwordEncrypt('same text', 'pw123456');
  assert.notStrictEqual(a, b);
  assert.strictEqual(await tools.passwordDecrypt(a, 'pw123456'), 'same text');
  assert.strictEqual(await tools.passwordDecrypt(b, 'pw123456'), 'same text');
});
test('password encrypt rejects empty password', async () => {
  await assert.rejects(() => tools.passwordEncrypt('x', ''), /Password is required/);
});

// ---- JWT Decoder ----
function makeJWT(header, payload, sig) {
  return tools.base64UrlEncodeString(JSON.stringify(header)) + '.' + tools.base64UrlEncodeString(JSON.stringify(payload)) + '.' + (sig || 'fakesig');
}
test('JWT decode header + payload', () => {
  const tok = makeJWT({ alg: 'HS256', typ: 'JWT' }, { sub: '123', name: 'Sabbir Hasan' });
  const r = tools.decodeJWT(tok);
  assert.strictEqual(r.header.alg, 'HS256');
  assert.strictEqual(r.payload.name, 'Sabbir Hasan');
  assert.strictEqual(r.expiresAt, null);
  assert.strictEqual(r.isExpired, null);
});
test('JWT expiry info — future exp not expired', () => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const r = tools.decodeJWT(makeJWT({ alg: 'none' }, { sub: '1', exp: exp }));
  assert.strictEqual(r.expiresAt, new Date(exp * 1000).toISOString());
  assert.strictEqual(r.isExpired, false);
});
test('JWT expiry info — past exp is expired', () => {
  const exp = Math.floor(Date.now() / 1000) - 3600;
  const r = tools.decodeJWT(makeJWT({ alg: 'none' }, { sub: '1', exp: exp }));
  assert.strictEqual(r.isExpired, true);
});
test('JWT invalid token rejected', () => {
  assert.throws(() => tools.decodeJWT('not-a-jwt'), /Invalid JWT/);
  assert.throws(() => tools.decodeJWT('aaa.bbb'), /Invalid JWT/);
});

// ---- Update round 2026-11-30: contacts, help page, no third-party branding, upload everywhere, editor fixes ----
test('config: Telegram + Contact point to the support channel', () => {
  assert.strictEqual(config.socials.telegram, 'https://t.me/AIDeveloperCommunity');
  assert.strictEqual(config.socials.contact, 'https://t.me/AIDeveloperCommunity');
  assert.strictEqual(config.socials.github, '');
  assert.strictEqual(config.socials.facebook, '');
});
test('help view exists with drawer entry + support link', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes('id="view-help"'), 'view-help section missing');
  assert.ok(html.includes('data-view="view-help"'), 'drawer Help & Support entry missing');
  assert.ok(html.includes('https://t.me/AIDeveloperCommunity'), 'support channel URL missing');
  assert.ok(html.includes('How to protect JavaScript'), 'help guide content missing');
  assert.ok(html.includes('Frequently Asked Questions'), 'help FAQ missing');
});
test('no third-party branding in site files', () => {
  const files = ['index.html', 'css/style.css', 'js/config.js', 'js/app.js', 'js/protector.js', 'js/protector-core.js', 'js/theme.js', 'js/tools.js', 'README.md'];
  const banned = /worm0x1|CSSGuard|JSArmor|web0x1/i;
  for (const f of files) {
    const content = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    assert.ok(!banned.test(content), 'banned brand name found in ' + f);
  }
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(!html.includes('Credits &amp; Attribution'), 'credits card still present');
  assert.ok(!html.includes('Powered by'), 'powered-by footer still present');
  assert.ok(html.includes('Developed by <strong>Sabbir Hasan</strong>'), 'footer developer credit missing');
});
test('editor: expand button + auto-grow + static accent frames present (no RGB animation)', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes('id="expandBtn"'), 'expandBtn missing');
  assert.ok(html.includes('id="editorCard"'), 'editorCard missing');
  assert.ok(html.includes('class="card accent-frame" id="editorCard"'), 'editor accent frame missing');
  assert.ok(html.includes('class="card accent-frame" id="resultSection"'), 'output accent frame missing');
  assert.ok(!html.includes('rgb-frame'), 'animated RGB frame class still present');
  const prot = fs.readFileSync(path.join(__dirname, '..', 'js/protector.js'), 'utf8');
  assert.ok(prot.includes('function wrapForProtection'), 'IIFE wrap removed!');
  assert.ok(prot.includes('function autoGrow'), 'autoGrow missing');
  assert.ok(prot.includes("setExpanded"), 'fullscreen toggle missing');
  const css = fs.readFileSync(path.join(__dirname, '..', 'css/style.css'), 'utf8');
  assert.ok(css.includes('min-height:45vh'), 'editor not compact on all devices');
  assert.ok(css.includes('#outputEditor{min-height:28vh}'), 'output console not compact on all devices');
  assert.ok(css.includes('min-height:30vh'), 'mobile editor not compact (must not eat the whole phone screen)');
  assert.ok(css.includes('#outputEditor{min-height:160px}'), 'mobile output console not compact');
});
test('mobile: compact hero + no blur/shadows/gradients + deferred scripts (no lag)', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'css/style.css'), 'utf8');
  const mq = css.split('@media(max-width:640px)')[1];
  assert.ok(mq, 'mobile media query missing');
  assert.ok(mq.includes('body{background:var(--bg)}'), 'mobile background gradients still on');
  assert.ok(mq.includes('backdrop-filter:none'), 'mobile backdrop blur still on (main lag cause)');
  assert.ok(mq.includes('.view{animation:none}'), 'mobile view animation still on');
  assert.ok(mq.includes('.hero h1{font-size:24px'), 'mobile hero title not compact');
  assert.ok(mq.includes('.hero p{font-size:13px'), 'mobile hero text not compact');
  assert.ok(mq.includes('.editor-head .btn{flex:1 1 0'), 'editor-head buttons not equal-width on mobile');
  assert.ok(mq.includes('.editor-head strong{flex:1 1 100%}'), 'editor title not on its own row on mobile');
  assert.ok(mq.includes('.editor-head .btn .btn-label{display:none}'), 'editor-head buttons not icon-only on mobile (text overlaps)');
  assert.ok(mq.includes('.mode-tabs{display:grid;grid-template-columns:1fr 1fr'), 'mode tabs not equal 2x2 grid on mobile');
  assert.ok(mq.includes('#view-protector .btn-row{display:grid;grid-template-columns:1fr 1fr'), 'main actions not 2 per line on mobile');
  assert.ok(mq.includes('#view-protector #downloadBtn{grid-column:1/-1}'), 'download button not full-width last row on mobile');
  const protHtml = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(protHtml.indexOf('id="uploadBtn"') < protHtml.indexOf('id="protectBtn"'), 'Upload must come before Protect');
  assert.ok(protHtml.indexOf('id="clearBtn"') < protHtml.indexOf('id="protectBtn"'), 'Clear must come before Protect');
  assert.ok(protHtml.indexOf('id="downloadBtn"') > protHtml.indexOf('id="copyOutputBtn"'), 'Download must come last');
  assert.ok(protHtml.includes('class="btn-label"'), 'button labels not wrapped for icon-only mobile mode');
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(!html.includes('<script src='), 'a script still loads without defer (blocks first paint)');
  assert.ok(html.includes('<script defer src="https://cdn.jsdelivr.net/npm/javascript-obfuscator'), 'obfuscator script not deferred');
  assert.ok(css.includes('.accent-frame'), 'static accent frame missing');
  assert.ok(!css.includes('rgbBorder'), 'RGB border animation still present (mobile lag)');
  assert.ok(css.includes('grid-template-columns:1fr;gap:10px') || css.includes('grid-template-columns:1fr'), 'mobile 1-column button grid missing');
});
test('upload helper exists and covers every tool card', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'js/app.js'), 'utf8');
  assert.ok(app.includes('function uploadInto'), 'uploadInto helper missing');
  assert.ok(app.includes('data-upload-for'), 'upload button injection missing');
  assert.ok(app.includes('injectUploadButtons()'), 'injectUploadButtons not called');
  assert.ok(app.includes('.json'), 'upload validation must accept .json');
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const cardCount = (html.match(/<div class="card">/g) || []).length;
  assert.ok(cardCount >= 25, 'expected 25+ tool cards, found ' + cardCount);
});
test('vendor engine files renamed, script tags updated', () => {
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'js/vendor/engine-css.js')));
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'js/vendor/engine-js.js')));
  assert.ok(!fs.existsSync(path.join(__dirname, '..', 'js/vendor/CSSGuard.js')));
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes('js/vendor/engine-css.js') && html.includes('js/vendor/engine-js.js'));
});

runAll();
