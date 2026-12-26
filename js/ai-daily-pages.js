(function () {
  'use strict';

  function sync() {
    if (document.querySelector('.ai-daily-scope')) {
      document.body.setAttribute('data-ai-daily', 'true');
    } else {
      document.body.removeAttribute('data-ai-daily');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', sync);
  } else {
    sync();
  }

  document.addEventListener('pjax:send', function () {
    document.body.removeAttribute('data-ai-daily');
  });
  document.addEventListener('pjax:complete', sync);
  document.addEventListener('pjax:success', sync);
})();
