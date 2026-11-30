/* Universal Code Protector - Configuration
   Edit this file to set your website URL and social links.
   Do NOT invent usernames - leave empty if not provided, UI will show "Link coming soon".
*/
(function (global) {
  'use strict';
  var CONFIG = {
    // CHANGE THIS to your website URL - it appears in the credit comment on every protected / encrypted output
    siteUrl: "https://your-website.com",
    developerName: "Sabbir Hasan",
    siteName: "Universal Code Protector",
    socials: {
      telegram: "", // e.g. https://t.me/yourusername
      github: "",   // e.g. https://github.com/yourusername
      facebook: "", // e.g. https://facebook.com/yourusername
      contact: ""   // e.g. https://t.me/yourusername or mailto:you@example.com
    }
  };
  global.UCP_CONFIG = CONFIG;
  if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG;
})(typeof window !== 'undefined' ? window : globalThis);
