/* INV-GN | Actualización de toma física, Bloque 1.
 * Instalar después del script original de index.html.
 * Conserva la sesión, add(), la cola local, el autoguardado y los filtros.
 */
(() => {
  'use strict';

  const byId = (id) => document.getElementById(id);
  const scan = byId('scan');
  const manual = byId('manual');
  const work = byId('work');
  const unreadable = byId('unreadable');
  const tape = byId('tape');
  const register = byId('register');
  const families = byId('families');
  const shell = work?.closest('.shell');
  const scanCard = scan?.closest('.card');
  const zone = [...(scanCard?.querySelectorAll('select') || [])].find((el) => {
    const names = [...el.options].map((option) => option.textContent.trim().toLowerCase());
    return ['bodega', 'vitrina', 'caja'].every((name) => names.includes(name));
  });

  // No intervenir una versión distinta ni duplicar la instalación.
  if (document.getElementById('invgn-v2-style')) return;
  if (!scan || !manual || !work || !unreadable || !tape || !register ||
      !families || !shell || !scanCard || !zone || typeof add !== 'function' ||
      typeof setReason !== 'function') {
    console.warn('INV-GN V2: versión incompatible. No se aplicaron cambios.');
    return;
  }

  function commonAncestor(a, b) {
    let parent = a.parentElement;
    while (parent && !parent.contains(b)) parent = parent.parentElement;
    return parent;
  }

  let oldManual = commonAncestor(manual, unreadable);
  if (!oldManual?.contains(tape) || !oldManual.contains(register)) {
    oldManual = commonAncestor(oldManual || manual, register);
  }
  let scanSection = scanCard;
  while (scanSection.parentElement && scanSection.parentElement !== work) {
    scanSection = scanSection.parentElement;
  }
  const below = [...work.children].slice([...work.children].indexOf(scanSection) + 1);
  const header = document.querySelector('header');
  if (!oldManual || oldManual.contains(scan) || !scanCard.contains(oldManual) ||
      scanSection.parentElement !== work || !below.some((el) => el.contains(families)) || !header) {
    console.warn('INV-GN V2: distribución no reconocida. No se aplicaron cambios.');
    return;
  }

  // Mantener el panel anterior en el DOM: sus referencias siguen disponibles.
  oldManual.classList.add('invgn-old-manual');
  shell.classList.add('invgn-shell');
  work.classList.add('invgn-work');
  header.classList.add('invgn-header');
  scanCard.classList.add('invgn-scan-card');

  const lower = document.createElement('div');
  lower.className = 'invgn-scroll';
  lower.setAttribute('aria-label', 'Detalle desplazable del inventario');
  work.append(lower);
  below.forEach((element) => lower.append(element));

  // Tarjetas superiores: colores de estado sin alterar los valores originales.
  const kpis = [
    ['theory', 'teorico'], ['physical', 'registrado'],
    ['missing', 'pendiente'], ['extra', 'sobrante'],
    ['surplus', 'sobrante']
  ];
  for (const [id, kind] of kpis) {
    const value = byId(id);
    if (!value) continue;
    const card = value.closest('.kpi, .stat, .metric, .stat-box') || value.parentElement;
    if (card && !kpis.some(([other]) => other !== id && card.contains(byId(other)))) {
      card.classList.add('invgn-kpi', `invgn-${kind}`);
      card.parentElement.classList.add('invgn-kpis');
    }
  }

  // Selector de zona: utiliza el select original y conserva su onchange.
  const zoneButtons = document.createElement('div');
  zoneButtons.className = 'invgn-zones';
  zoneButtons.setAttribute('role', 'group');
  zoneButtons.setAttribute('aria-label', 'Zona de pistoleo');
  const options = [...zone.options].filter((option) =>
    ['bodega', 'vitrina', 'caja'].includes(option.textContent.trim().toLowerCase())
  );
  const zoneItems = options.map((option) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = option.textContent.trim();
    button.addEventListener('click', () => {
      if (zone.disabled) return;
      zone.value = option.value;
      zone.dispatchEvent(new Event('change', { bubbles: true }));
      paintZones();
      // No abrir el teclado virtual al cambiar de zona.
      if (!matchMedia('(pointer: coarse)').matches) scan.focus({ preventScroll: true });
    });
    zoneButtons.append(button);
    return { button, option };
  });
  function paintZones() {
    zoneItems.forEach(({ button, option }) => {
      button.setAttribute('aria-pressed', String(zone.value === option.value));
      button.disabled = zone.disabled;
    });
  }
  zone.classList.add('invgn-original-zone');
  zone.insertAdjacentElement('afterend', zoneButtons);
  zone.addEventListener('change', paintZones);
  new MutationObserver(paintZones).observe(zone, { attributes: true, attributeFilter: ['disabled'] });
  paintZones();

  // Un único campo VISIBLE y operativo: se conserva el input scan original.
  // El campo manual anterior no se utiliza; add() recibe el motivo directamente.
  const field = document.createElement('div');
  field.className = 'invgn-code';
  scan.before(field);
  field.append(scan);
  scan.setAttribute('autocomplete', 'off');
  scan.setAttribute('autocapitalize', 'off');
  scan.setAttribute('spellcheck', 'false');
  scan.setAttribute('aria-label', 'Código del producto');
  scan.setAttribute('enterkeyhint', 'done');

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'invgn-menu-toggle';
  toggle.textContent = '☰';
  toggle.setAttribute('aria-label', 'Elegir motivo de ingreso manual');
  toggle.setAttribute('aria-expanded', 'false');
  field.append(toggle);

  const menu = document.createElement('div');
  menu.className = 'invgn-menu';
  menu.hidden = true;
  menu.id = 'invgn-manual-menu';
  toggle.setAttribute('aria-controls', menu.id);
  const hint = document.createElement('small');
  hint.textContent = 'Selecciona el motivo del ingreso manual:';
  menu.append(hint);
  const reasons = [
    ['Código no legible', 'Código no legible'],
    ['Código en cinta', 'En cinta']
  ];
  reasons.forEach(([label, value]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', () => chooseReason(value));
    menu.append(button);
  });
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'invgn-cancel';
  cancel.textContent = 'Cancelar / volver a pistola';
  cancel.addEventListener('click', () => resetInput(true));
  menu.append(cancel);
  field.append(menu);

  const manualSubmit = document.createElement('button');
  manualSubmit.type = 'button';
  manualSubmit.className = 'invgn-confirm';
  manualSubmit.textContent = 'Registrar';
  manualSubmit.hidden = true;
  field.append(manualSubmit);
  const notice = document.createElement('div');
  notice.className = 'invgn-mode';
  notice.setAttribute('aria-live', 'polite');
  field.after(notice);

  let selectedReason = '';
  let needsReason = false;
  let lastInput = 0;
  let previousValue = '';
  let timer = 0;
  const GAP_MS = 85;
  const IDLE_MS = 180;

  function showMenu(open) {
    menu.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }
  function paintMode() {
    field.classList.toggle('invgn-manual-active', Boolean(selectedReason));
    manualSubmit.hidden = !selectedReason;
    manualSubmit.disabled = scan.disabled;
    toggle.disabled = scan.disabled;
    notice.textContent = selectedReason
      ? `Ingreso manual: ${selectedReason === 'En cinta' ? 'Código en cinta' : selectedReason}`
      : needsReason ? 'Selecciona un motivo para continuar.' : 'Pistola lista · una lectura = una unidad';
  }
  function clearTiming() {
    clearTimeout(timer);
    lastInput = 0;
    previousValue = scan.value;
  }
  function resetInput(clear = false) {
    if (clear) scan.value = '';
    selectedReason = '';
    needsReason = false;
    scan.placeholder = 'Escanea el código aquí…';
    clearTiming();
    showMenu(false);
    paintMode();
  }
  function requireReason() {
    if (selectedReason || scan.disabled || !scan.value) return;
    clearTimeout(timer);
    needsReason = true;
    showMenu(true);
    paintMode();
  }
  function chooseReason(value) {
    if (scan.disabled) return;
    selectedReason = value;
    needsReason = false;
    clearTiming();
    showMenu(false);
    scan.placeholder = 'Escribe el código aquí…';
    paintMode();
    scan.focus({ preventScroll: true });
  }
  function submitCode() {
    clearTimeout(timer);
    if (scan.disabled || !scan.value.trim()) return;
    if (!selectedReason && (needsReason || !lastInput || performance.now() - lastInput > GAP_MS)) {
      requireReason();
      return;
    }
    const saved = add(scan.value, selectedReason);
    if (saved) {
      resetInput(true);
      if (!matchMedia('(pointer: coarse)').matches || document.activeElement === scan) {
        scan.focus({ preventScroll: true });
      }
    }
  }
  toggle.addEventListener('click', () => {
    if (!menu.hidden) { showMenu(false); return; }
    if (!selectedReason) needsReason = true;
    showMenu(true);
    paintMode();
  });
  manualSubmit.addEventListener('click', submitCode);

  // Bloqueo de los mecanismos comunes de pegado (incluido menú del móvil).
  function blockPaste(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (typeof message === 'function') message('Pegado bloqueado. Escribe el código o usa la pistola.');
  }
  for (const type of ['paste', 'drop', 'contextmenu']) scan.addEventListener(type, blockPaste, true);
  scan.addEventListener('beforeinput', (event) => {
    if (/paste|drop|replacement|yank/i.test(event.inputType || '')) blockPaste(event);
  }, true);

  // Captura el teclado antes del handler viejo; la persistencia continúa en add().
  scan.addEventListener('keydown', (event) => {
    if (((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'v') ||
        (event.shiftKey && event.key === 'Insert')) { blockPaste(event); return; }
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      event.stopImmediatePropagation();
      submitCode();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      resetInput(true);
    }
    // No dejar que el detector anterior borre una digitación lenta.
    event.stopImmediatePropagation();
  }, true);

  scan.addEventListener('input', (event) => {
    const now = performance.now();
    const value = scan.value;
    clearTimeout(timer);
    if (!value) { clearTiming(); return; }
    if (!selectedReason) {
      const singleAppend = value.startsWith(previousValue) && value.length === previousValue.length + 1;
      if (needsReason || !singleAppend || (lastInput && now - lastInput > GAP_MS) || event.isComposing) {
        requireReason();
      } else {
        timer = setTimeout(requireReason, IDLE_MS);
      }
    }
    lastInput = now;
    previousValue = value;
  }, true);

  new MutationObserver(() => {
    if (scan.disabled) { showMenu(false); clearTimeout(timer); }
    paintMode();
  }).observe(scan, { attributes: true, attributeFilter: ['disabled'] });

  // Estilos exclusivos de index.html. El archivo admin.html no se modifica.
  const style = document.createElement('style');
  style.id = 'invgn-v2-style';
  style.textContent = `
    .invgn-old-manual, .invgn-original-zone { display: none !important; }
    .invgn-work [hidden] { display: none !important; }
    body:has(.invgn-work:not(.hidden)) {
      height: 100vh; height: 100dvh; overflow: hidden;
      display: flex; flex-direction: column;
    }
    .invgn-header { flex: 0 0 auto; box-shadow: 0 5px 18px #11284235; z-index: 4; }
    .invgn-shell:has(.invgn-work:not(.hidden)) {
      flex: 1 1 auto; min-height: 0; width: 100%; max-width: 1240px;
      margin: 0 auto !important; padding: 12px 16px 8px;
      display: flex; flex-direction: column; overflow: hidden;
    }
    .invgn-work:not(.hidden) {
      flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column;
      gap: 8px; overflow: hidden;
    }
    .invgn-work > :not(.invgn-scroll) { flex: 0 0 auto; margin-bottom: 0 !important; }
    .invgn-scroll {
      flex: 1 1 0; min-height: 0; overflow: auto; overscroll-behavior: contain;
      scrollbar-gutter: stable; padding: 5px 3px 16px; overflow-anchor: none;
    }
    .invgn-scroll .card { min-width: 0; }
    .invgn-shell:has(.invgn-work:not(.hidden)) > .footer { display: none; }
    .invgn-work .card { border: 1px solid #d9e2ed; border-radius: 15px;
      box-shadow: 0 7px 17px #16365b17, 0 2px 4px #16365b10; }
    .invgn-kpis { display: grid !important; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 9px !important; }
    .invgn-kpi { min-width: 0; padding: 12px !important; border: 1px solid #dce5ef !important;
      border-top: 4px solid var(--kpi-color,#2563eb) !important; border-radius: 12px;
      background: var(--kpi-bg,#eff6ff) !important; box-shadow: 0 5px 12px #16365b1f; }
    .invgn-kpi > * { overflow-wrap: anywhere; }
    .invgn-teorico { --kpi-color:#2563eb; --kpi-bg:#eff6ff; }
    .invgn-registrado { --kpi-color:#087a50; --kpi-bg:#edfbf4; }
    .invgn-pendiente { --kpi-color:#b42332; --kpi-bg:#fff1f1; }
    .invgn-sobrante { --kpi-color:#a45c07; --kpi-bg:#fff7e7; }
    .invgn-zones { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 5px; min-width: 240px; }
    .invgn-zones button { min-height: 44px; border: 1px solid #aabdd1; border-radius: 9px;
      background: #eef4fa; color:#16365b; font-size: 14px; font-weight: 700; cursor:pointer; padding: 5px 9px; }
    .invgn-zones button[aria-pressed='true'] { background:#16365b; color:white; border-color:#16365b;
      box-shadow: 0 4px 10px #16365b45; }
    .invgn-code { display: flex; align-items: stretch; position: relative; gap: 7px; min-width: 0; }
    .invgn-code #scan { flex: 1 1 0; min-width: 0; width: 100%; min-height: 48px;
      border: 2px solid #648bb9; border-radius: 10px; font-size: 17px;
      box-shadow: 0 4px 12px #16365b20; }
    .invgn-menu-toggle, .invgn-confirm { flex: 0 0 auto; min-height: 44px; border: 0;
      border-radius: 9px; padding: 8px 13px; background:#16365b; color:white; font-weight: 700; cursor:pointer; }
    .invgn-menu-toggle { font-size: 22px; }
    .invgn-manual-active #scan { border-color:#a45c07; background:#fffaf0; }
    .invgn-confirm { background:#087a50; }
    .invgn-menu { position:absolute; top:calc(100% + 5px); right:0; z-index:20;
      width:min(100%,340px); display:grid; gap:6px; padding:10px; border:1px solid #b4c6d9;
      border-radius:12px; background:white; box-shadow:0 10px 26px #10284240; }
    .invgn-menu button { text-align:left; min-height:44px; padding:8px 12px; border:1px solid #d6e0eb;
      background:#f4f7fb; color:#16365b; font-weight:700; border-radius:8px; cursor:pointer; }
    .invgn-menu .invgn-cancel { color:#64748b; background:white; font-size:12px; }
    .invgn-mode { min-height:18px; margin-top:4px; font-size:12px; color:#53647a; }
    .invgn-scan-card { position:relative; z-index:3; }
    @media (max-width: 640px) {
      .invgn-shell:has(.invgn-work:not(.hidden)) { padding: 7px 8px 4px; }
      .invgn-header { padding:8px 12px !important; gap:4px !important; }
      .invgn-header strong { font-size:15px !important; }
      .invgn-header small { font-size:11px !important; margin-top:2px !important; }
      .invgn-work { gap:6px !important; }
      .invgn-work > .card { padding:9px !important; }
      .invgn-kpis { gap:5px !important; }
      .invgn-kpi { padding:6px 4px !important; font-size:11px; }
      .invgn-kpi strong { font-size:16px !important; }
      .invgn-zones { min-width:0; width:100%; }
      .invgn-zones button { font-size:12px; padding:5px; }
      .invgn-code #scan { min-height:44px; font-size:16px !important; }
      .invgn-menu-toggle, .invgn-confirm { padding:6px 9px; }
      .invgn-mode { font-size:11px; }
      .invgn-scroll { scrollbar-gutter:auto; }
    }
    /* En horizontal o con el teclado abierto, no recortar los controles. */
    @media (max-height: 520px) {
      .invgn-work:not(.hidden) { overflow-y:auto; }
      .invgn-scroll { flex: 0 0 auto; max-height:40vh; min-height:120px; }
    }
  `;
  document.head.append(style);
  // Limpiar el motivo viejo antes de empezar, sin afectar registros ni sesión.
  setReason('');
  resetInput(false);
})();