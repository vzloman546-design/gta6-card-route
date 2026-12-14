(() => {
  const panel = document.getElementById('collection-drawer');
  const trigger = document.getElementById('collection-toggle');
  const closeButton = document.getElementById('collection-close');
  if (!panel || !trigger || !closeButton) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let pending = 0;
  const finish = () => {
    window.clearTimeout(pending);
    pending = 0;
    if (panel.open) panel.close();
  };
  const close = () => {
    if (!panel.open || pending) return;
    panel.classList.remove('is-open');
    trigger.setAttribute('aria-expanded', 'false');
    if (reduced.matches) finish();
    else pending = window.setTimeout(finish, 240);
  };
  trigger.addEventListener('click', () => {
    if (panel.open) return close();
    panel.showModal();
    trigger.setAttribute('aria-expanded','true');
    void panel.offsetWidth;
    panel.classList.add('is-open');
  });
  closeButton.addEventListener('click', close);
  document.getElementById('collection-tab-close')?.addEventListener('click', close);
  panel.addEventListener('cancel', (event) => { event.preventDefault(); close(); });
  panel.addEventListener('click', (event) => {
    if (event.target !== panel) return;
    const r = panel.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) close();
  });
  panel.addEventListener('transitionend', (event) => {
    if (event.target === panel && !event.pseudoElement && event.propertyName === 'transform' && pending) finish();
  });
  panel.addEventListener('close', () => {
    panel.classList.remove('is-open');
    trigger.setAttribute('aria-expanded','false');
    trigger.focus({preventScroll:true});
  });
})();
