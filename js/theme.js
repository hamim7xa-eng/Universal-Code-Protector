(function () {
  'use strict';
  var KEY = 'ucp-theme';
  function getStored() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function store(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }
  function apply(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    var btn = document.getElementById('themeToggle');
    if (btn) btn.textContent = theme === 'light' ? '🌙' : '☀️';
    store(theme);
  }
  function init() {
    var t = getStored() || 'dark';
    if (t !== 'dark' && t !== 'light') t = 'dark';
    apply(t);
    var btn = document.getElementById('themeToggle');
    if (btn) btn.addEventListener('click', function () {
      var cur = document.documentElement.getAttribute('data-theme') || 'dark';
      apply(cur === 'dark' ? 'light' : 'dark');
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.UCPTheme = { apply: apply };
})();
