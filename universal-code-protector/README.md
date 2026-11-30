# Universal Code Protector

Premium CSS, JavaScript & HTML protection tool — by **Sabbir Hasan**.
Workflow inspired by [web0x1.vercel.app](https://web0x1.vercel.app/), protection powered by
[CSSGuard](https://github.com/worm0x1/CSSGuard) (`CSSProtector.protect`) and
[JSArmor](https://github.com/worm0x1/JSArmor) (`JSProtector.protect`) by **worm0x1**.

> ⚠️ Obfuscation makes code harder to read — it is **not** unbreakable encryption.

## Setup

No build step. Just open `index.html` in a browser, or host the folder on any static host
(Vercel, Netlify, GitHub Pages, etc.). An internet connection is needed once to load the
`javascript-obfuscator` library from CDN (the CSSGuard/JSArmor files themselves are bundled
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
- When HTML is detected, inline `<style>` blocks are protected with CSSGuard and inline
  `<script>` blocks (without `src`) with JSArmor; external scripts are left untouched and a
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
Password Encrypt/Decrypt, JWT Decoder, HTML Live Editor/Preview, About Developer, Contact.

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
siteUrl: "https://your-website.com", // CHANGE THIS to your website URL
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
js/vendor/CSSGuard.js  js/vendor/JSArmor.js
tests/run-tests.js
```

## License / Attribution
This project bundles CSSGuard and JSArmor by worm0x1 — please respect the licenses in their
repositories: https://github.com/worm0x1/CSSGuard and https://github.com/worm0x1/JSArmor

## Protection strength (matched against web0x1, live-tested 2026-11-21)

web0x1 was tested live with a sample function: its output hid ALL identifiers including the top-level function name. Stock JSArmor keeps global names readable (`renameGlobals: false`), so this site wraps standalone JavaScript in an IIFE before protecting — every identifier becomes local and gets renamed, exactly like web0x1's output. Module-style code (`import`/`export`/`require`/`module.exports`) is never wrapped. Note: the underlying library disables `console` output inside protected code (`disableConsoleOutput`) — that is the library's own behaviour, same as the reference. Verified: same sample in → 44 KB of fully obfuscated code out, no readable names/strings, and the protected code still executes correctly; domain lock blocks wrong domains and allows the locked domain (incl. `www.`).
