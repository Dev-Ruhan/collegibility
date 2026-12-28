/* pages.js — fills the publisher details into privacy.html and support.html. */
(() => {
  'use strict';
  const c = self.AppConfig || {};
  document.querySelectorAll('[data-contact]').forEach((el) => {
    el.textContent = '';
    if (c.supportEmail) { const a = document.createElement('a'); a.href = 'mailto:' + c.supportEmail; a.textContent = c.supportEmail; el.append(a); }
    else el.textContent = 'the contact shown on the page where you got the app';
  });
  document.querySelectorAll('[data-publisher]').forEach((el) => { el.textContent = c.publisher || 'the publisher of Collegibility'; });
  document.querySelectorAll('[data-back]').forEach((a) => a.addEventListener('click', (e) => { if (history.length > 1 && document.referrer) { e.preventDefault(); history.back(); } }));
  if (matchMedia('(prefers-color-scheme: dark)').matches) document.documentElement.dataset.theme = 'dark';
})();
