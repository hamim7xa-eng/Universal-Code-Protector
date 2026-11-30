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
2. Type is **auto-detected** (Auto Detect mode, default) — or pick JavaScript / CSS / HTML mode manually.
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

## Support
Support channel: https://t.me/AIDeveloperCommunity — set in `js/config.js` (`socials.telegram` / `socials.contact`). GitHub and Facebook are empty until real URLs are added.
