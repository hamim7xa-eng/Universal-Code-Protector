# Universal Code Protector

Premium CSS, JavaScript & HTML protection tool — by **Sabbir Hasan**.
Protection is powered by the bundled obfuscation engine (multi-layer encoding,
domain lock, identifier renaming) running entirely in your browser.

> ⚠️ Obfuscation makes code harder to read — it is **not** unbreakable encryption.

## Setup

No build step. Just open `index.html` in a browser, or host the folder on any static host
(Vercel, Netlify, GitHub Pages, etc.). An internet connection is needed once to load the
`javascript-obfuscator` library from CDN (the protection engine files themselves are bundled
locally in `js/vendor/`).

## Usage

### Main Protector (Home)
1. Paste code, or **Upload File** (.js / .css / .txt / .html, max 2MB).
2. Type is **always auto-detected** — paste, type or upload code and the language (JavaScript, CSS or HTML) is detected automatically. There are no manual language buttons.
3. Optional: turn on **Domain Lock** and enter a domain (`example.com`) or multiple
   comma-separated domains (`example.com, www.example.com`). The protected code will only run there.
4. Press **🛡 Protect Code**. Output appears below with size, processing time and status.
5. **Copy Output** or **Download Protected File**.

### Auto-Detect & HTML Protection
- Detection uses the file extension first (.js/.css/.html), then content heuristics for pasted code / .txt files.
- When HTML is detected, inline `<style>` blocks are protected as CSS and inline
  `<script>` blocks (without `src`) as JavaScript; external scripts are left untouched and a
  protected HTML document is rebuilt. A parts summary is shown (e.g. "2 CSS block(s), 1 JS block(s) protected").
- HTML with no inline CSS/JS falls back to HTML encryption (UTF-8 mode), stated in the status line.

### Credit Comment
Every protected/encrypted output starts with:
```
/* Protected by Universal Code Protector | Developer: Sabbir Hasan | Website: <your siteUrl> */
```
(HTML outputs use `<!-- ... -->`.)

### Other Tools
Left drawer (☰): Code Decoder/Formatter, HTML Minifier, CSS Minifier, JavaScript Minifier,
Base64 Encoder/Decoder, URL Encoder/Decoder, Hash Generator (SHA-256/SHA-512 via Web Crypto),
HTML Encrypt/Decrypt (Normal / Full / UTF-8 modes, with sandboxed preview),
Password Encrypt/Decrypt, JWT Decoder, HTML Live Editor/Preview, Help & Support,
About Developer, Contact. Every tool view has its own working Upload button.

### Editor
The main editor grows automatically with your code (up to 75% of the screen height)
and has an **Expand** button for a fullscreen editing mode (press **Esc** to exit).
The status line and the editor/output frames use a colorful animated gradient style,
with green (success), red (error) and cyan (working) states.

### Password Encrypt / Decrypt
AES-GCM 256 with PBKDF2-SHA256 (100,000 iterations) via WebCrypto. Output is a portable
package string: `UCP1.` + base64(salt[16] ‖ iv[12] ‖ ciphertext). Same password decrypts it;
a wrong password fails cleanly (GCM authentication). The password is never stored or sent anywhere.

### JWT Decoder
Paste a JWT to decode its header and payload (base64url → JSON, pretty-printed) and see
expiry info when an `exp` claim exists. **Decode only — the signature is NOT verified.**

### HTML Live Editor / Preview
One textarea for a full HTML/CSS/JS document with live preview in a **sandboxed iframe**
(`srcdoc`, `sandbox="allow-scripts"`) plus a manual Run button. Code is never injected
into the page itself via `innerHTML`.

> Decoder limitation: not all obfuscated code can be restored to original source — formatting
> makes it readable, it cannot undo real obfuscation.

## Configuration — `js/config.js`

```js
siteUrl: "https://universal-code-protector.vercel.app/", // your live website URL
socials: { telegram: "", github: "", facebook: "", contact: "" } // paste real URLs; empty = "Link coming soon"
```

## Privacy
All processing is 100% local in the browser. Your code is never sent to a server
(except loading the obfuscator library from CDN). User code is never rendered with
`innerHTML` — only via textarea values / `textContent`.

## Tests

```bash
node tests/run-tests.js
node --check js/*.js js/vendor/*.js
```

## Structure
```
index.html
css/style.css
js/config.js  js/theme.js  js/protector-core.js  js/protector.js  js/tools.js  js/app.js
js/vendor/engine-css.js  js/vendor/engine-js.js
tests/run-tests.js
```

## Protection strength (live-tested 2026-11-21)

A reference protection site was tested live with a sample function: its output hid ALL identifiers including the top-level function name. The stock protection library keeps global names readable, so this site wraps standalone JavaScript in an IIFE before protecting — every identifier becomes local and gets renamed, matching the reference output. Module-style code (`import`/`export`/`require`/`module.exports`) is never wrapped. Note: the protection engine disables `console` output inside protected code — that is the engine's own behaviour. Verified: same sample in → 44 KB of fully obfuscated code out, no readable names/strings, and the protected code still executes correctly; domain lock blocks wrong domains and allows the locked domain (incl. `www.`).

## Update 2026-12-01 — auto-detect only, fixed decoder/minifiers, gold console

- **Auto-detect only:** the manual JavaScript / CSS / HTML mode buttons are removed. Typing, pasting or uploading code always auto-detects the language (fixed 2026-12-01 bug: a plain JS function was detected as CSS).
- **Removed buttons:** Paste Code and Copy Input are gone (paste with Ctrl+V / long-press). No Explain button ever existed in the project, so nothing to remove there.
- **Drawer order:** HTML Encrypt / Decrypt and Password Encrypt / Decrypt now sit at the top, right under the protector, before Code Decoder / Formatter.
- **Gold premium console:** the status line and editor/output frames use a static gold theme (gold = ready, amber = working, green = success, red = error), with clearer status texts (✅ Done — … in … ms).
- **Fixed with real samples (all verified in Node tests, 68/68):** JS Minifier no longer eats `//` inside strings and keeps template-literal newlines; JS Formatter now indents properly, puts object props on their own lines, attaches `} else {`, handles for-loops, regex, ternary, try/catch, do-while and switch; CSS Formatter no longer splits `url(data:...;base64,...)`; CSS Minifier keeps `/* */` inside strings and `calc()` spaces; HTML Minifier/Formatter never touch `<pre>`/`<textarea>`/`<script>`/`<style>` content and keep the space between inline elements; HTML Encrypt Normal mode no longer turns emoji (👋) into `=K` (surrogate-pair bug); Code Inspection now finds short padded Base64 strings.
- **Preserved untouched:** the main protector, HTML Encrypt (all 3 modes) and Password Encrypt/Decrypt (AES-GCM) logic — all roundtrips verified; Base64/URL/entities/JSON/hash/JWT/live-editor all tested with real samples.

## Support
Support channel: https://t.me/AIDeveloperCommunity — set in `js/config.js` (`socials.telegram` / `socials.contact`). GitHub and Facebook are empty until real URLs are added.
