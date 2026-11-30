'use strict';
const assert = require('assert');
const crypto = require('crypto');
const core = require('../js/protector-core.js');
const tools = require('../js/tools.js');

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

runAll();
