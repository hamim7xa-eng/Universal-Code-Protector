/* Universal Code Protector - Configuration
   Edit this file to set your website URL and social links.
   Do NOT invent usernames - leave empty if not provided, UI will show "Link coming soon".
*/
(function (global) {
  'use strict';
  var CONFIG = {
    // Your live website URL - it appears in the credit comment on every protected / encrypted output
    siteUrl: "https://universal-code-protector.vercel.app/",
    developerName: "Sabbir Hasan",
    siteName: "Universal Code Protector",
    socials: {
      telegram: "https://t.me/AIDeveloperCommunity",
      github: "",   // e.g. https://github.com/yourusername
      facebook: "", // e.g. https://facebook.com/yourusername
      contact: "https://t.me/AIDeveloperCommunity"
    }
  };
  global.UCP_CONFIG = CONFIG;
  if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG;
})(typeof window !== 'undefined' ? window : globalThis);
