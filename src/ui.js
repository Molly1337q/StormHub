import '@fontsource/roboto/400.css';
import '@fontsource/roboto/500.css';
import '@fontsource/roboto/700.css';
import 'material-symbols/rounded.css';
import '@material/web/button/filled-button.js';
import '@material/web/button/outlined-button.js';
import '@material/web/iconbutton/icon-button.js';
import '@material/web/labs/segmentedbuttonset/outlined-segmented-button-set.js';
import '@material/web/labs/segmentedbutton/outlined-segmented-button.js';
import '@material/web/switch/switch.js';
import '@material/web/slider/slider.js';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { load } from '@tauri-apps/plugin-store';
import lottie from 'lottie-web';
import './styles.css';

const appWindow = getCurrentWindow();

document.addEventListener('contextmenu', (e) => e.preventDefault());

const INTERACTIVE_SELECTOR =
  'button, a, input, select, textarea, md-filled-button, md-outlined-button, md-icon-button, md-outlined-segmented-button, md-outlined-segmented-button-set, md-switch, md-slider, .sidebar, .sidebar-backdrop, .preset-card, .custom-macro-card, .xhair-layer-row, .xhair-slot-card, .xhair-bg-dot, .custom-ctx-menu, #macros-list, #macro-status-pill, .color-picker-popover, .custom-mode-menu, .custom-mode-option, [data-no-drag]';

document.addEventListener('mousedown', (e) => {
  if (e.button !== 0 || !(e.target instanceof Element)) return;
  if (!e.target.closest('.titlebar')) return;
  if (e.target.closest(INTERACTIVE_SELECTOR) || e.target.closest('.floating-dock')) {
    return;
  }
  appWindow.startDragging();
});

const pageMain = document.getElementById('page-main');
const pageSettings = document.getElementById('page-settings');
const sidebar = document.getElementById('sidebar');
const sidebarBackdrop = document.getElementById('sidebar-backdrop');
const btnSidebarToggle = document.getElementById('btn-sidebar-toggle');
const btnSidebarClose = document.getElementById('btn-sidebar-close');
const sidebarItems = document.querySelectorAll('.sidebar-item');
const sidebarSectionPages = document.querySelectorAll('.sidebar-section-page');
const tabPresets = document.getElementById('tab-presets');
const tabMacros = document.getElementById('tab-macros');
const modeSwitch = document.getElementById('mode-switch');
const xhairModeSwitch = document.getElementById('xhair-mode-switch');
const fconfigModeSwitch = document.getElementById('fconfig-mode-switch');
const zapretModeSwitch = document.getElementById('zapret-mode-switch');
const btnLaunchFnEl = document.getElementById('btn-launch-fn');
const titlebarCenter = document.querySelector('.titlebar-center');
const btnSettings = document.getElementById('btn-settings');
let activeTab = 'presets';
let activeXhairTab = 'editor';
let activeFconfigTab = 'configs';
let activeZapretTab = 'overview';
let activeSection = 'main';

function updateTopSwitchVisibility(mode) {
  const showMain = mode === 'main' || mode === true;
  const showXhair = mode === 'crosshair';
  const showFconfig = mode === 'fconfig';
  const showZapret = mode === 'zapret';
  if (modeSwitch) modeSwitch.hidden = !showMain;
  if (xhairModeSwitch) xhairModeSwitch.hidden = !showXhair;
  if (fconfigModeSwitch) fconfigModeSwitch.hidden = !showFconfig;
  if (zapretModeSwitch) zapretModeSwitch.hidden = !showZapret;
  if (btnLaunchFnEl) btnLaunchFnEl.hidden = !showFconfig;
  titlebarCenter?.classList.toggle('is-hidden', !showMain && !showXhair && !showFconfig && !showZapret);
}

function setZapretSwitchSelection(tabName) {
  const pill = zapretModeSwitch?.querySelector('.floating-dock-pill');
  let activeBtn = null;
  zapretModeSwitch?.querySelectorAll('.floating-dock-btn').forEach((btn) => {
    const isMatch = tabName ? btn.dataset.zapretTab === tabName : false;
    btn.classList.toggle('is-active', isMatch);
    if (isMatch) activeBtn = btn;
  });
  if (pill && activeBtn) {
    pill.style.opacity = '1';
    pill.style.width = `${activeBtn.offsetWidth}px`;
    pill.style.transform = `translateX(${activeBtn.offsetLeft - 4}px)`;
  }
}

zapretModeSwitch?.querySelectorAll('.floating-dock-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const next = btn.dataset.zapretTab || 'overview';
    activeZapretTab = next;
    setZapretSwitchSelection(next);
    document.querySelectorAll('#page-zapret .zp-pane').forEach((pane) => {
      pane.hidden = pane.id !== `zp-tab-${next}`;
    });
    window.__zapretOnTabChange?.(next);
  });
});

function setFconfigSwitchSelection(tabName) {
  const pill = fconfigModeSwitch?.querySelector('.floating-dock-pill');
  let activeBtn = null;
  fconfigModeSwitch?.querySelectorAll('.floating-dock-btn').forEach((btn) => {
    const isMatch = tabName ? btn.dataset.fconfigTab === tabName : false;
    btn.classList.toggle('is-active', isMatch);
    if (isMatch) activeBtn = btn;
  });
  if (pill && activeBtn) {
    pill.style.opacity = '1';
    pill.style.width = `${activeBtn.offsetWidth}px`;
    pill.style.transform = `translateX(${activeBtn.offsetLeft - 4}px)`;
  }
}

fconfigModeSwitch?.querySelectorAll('.floating-dock-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const next = btn.dataset.fconfigTab || 'configs';
    activeFconfigTab = next;
    setFconfigSwitchSelection(next);
    const tConfigs = document.getElementById('fconfig-tab-configs');
    const tRes = document.getElementById('fconfig-tab-res');
    if (tConfigs) tConfigs.hidden = next !== 'configs';
    if (tRes) tRes.hidden = next !== 'res';
    closePresetDetail(true);
  });
});

function setXhairSwitchSelection(tabName) {
  const pill = xhairModeSwitch?.querySelector('.floating-dock-pill');
  let activeBtn = null;
  xhairModeSwitch?.querySelectorAll('.floating-dock-btn').forEach((btn) => {
    const isMatch = tabName ? btn.dataset.xhairTab === tabName : false;
    btn.classList.toggle('is-active', isMatch);
    if (isMatch) activeBtn = btn;
  });
  if (pill && activeBtn) {
    pill.style.opacity = '1';
    pill.style.width = `${activeBtn.offsetWidth}px`;
    pill.style.transform = `translateX(${activeBtn.offsetLeft - 4}px)`;
  }
}

xhairModeSwitch?.querySelectorAll('.floating-dock-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const next = btn.dataset.xhairTab || 'editor';
    activeXhairTab = next;
    setXhairSwitchSelection(next);
    const tEditor = document.getElementById('xhair-tab-editor');
    const tPresets = document.getElementById('xhair-tab-presets');
    const tSlots = document.getElementById('xhair-tab-slots');
    const pCross = document.getElementById('xhair-presets-crosshairs-pane');
    const pProf = document.getElementById('xhair-presets-profiles-pane');
    if (tEditor) tEditor.hidden = next !== 'editor';
    if (tPresets) tPresets.hidden = next !== 'crosshairs' && next !== 'profiles';
    if (tSlots) tSlots.hidden = true;
    if (pCross) pCross.hidden = next !== 'crosshairs';
    if (pProf) pProf.hidden = next !== 'profiles';
    if (next === 'crosshairs' && typeof renderCrosshairPresets === 'function') renderCrosshairPresets();
    if (next === 'profiles' && typeof renderCrosshairProfiles === 'function') renderCrosshairProfiles();
    if (next !== 'editor' && typeof setXhairCenterGuide === 'function') setXhairCenterGuide(false);
  });
});

function applySidebarOpen(open) {
  sidebar?.classList.toggle('is-open', open);
  sidebarBackdrop?.classList.toggle('is-open', open);
  btnSidebarToggle?.classList.toggle('is-active', open);
}

btnSidebarToggle?.addEventListener('click', () => {
  applySidebarOpen(!sidebar?.classList.contains('is-open'));
});

btnSidebarClose?.addEventListener('click', () => {
  applySidebarOpen(false);
});

sidebarBackdrop?.addEventListener('click', () => {
  applySidebarOpen(false);
});

function hideAllSectionPages() {
  sidebarSectionPages.forEach((el) => {
    el.hidden = true;
  });
}

function setSidebarActive(section) {
  sidebarItems.forEach((item) => {
    item.classList.toggle('is-active', section ? item.dataset.section === section : false);
  });
}

sidebarItems.forEach((item) => {
  item.addEventListener('click', () => {
    const nextSection = item.dataset.section || 'main';
    activeSection = nextSection;
    if (nextSection !== 'crosshair' && typeof setXhairCenterGuide === 'function') {
      setXhairCenterGuide(false);
    }
    applySidebarOpen(false);
    closePresetDetail(true);
    hideAllSectionPages();
    setSidebarActive(nextSection);

    if (nextSection === 'settings') {
      pageMain.hidden = true;
      pageSettings.hidden = false;
      updateTopSwitchVisibility('none');
      setModeSwitchSelection(null);
      pageSettings.classList.remove('page-entering');
      void pageSettings.offsetWidth;
      pageSettings.classList.add('page-entering');
    } else if (nextSection === 'main') {
      pageSettings.hidden = true;
      pageMain.hidden = false;
      updateTopSwitchVisibility('main');
      setModeSwitchSelection(activeTab);
      pageMain.classList.remove('page-entering');
      void pageMain.offsetWidth;
      pageMain.classList.add('page-entering');
    } else if (nextSection === 'crosshair') {
      pageSettings.hidden = true;
      pageMain.hidden = true;
      updateTopSwitchVisibility('crosshair');
      setModeSwitchSelection(null);
      const target = document.querySelector(`.sidebar-section-page[data-section-page="${nextSection}"]`);
      if (target) {
        target.hidden = false;
        target.classList.remove('page-entering');
        void target.offsetWidth;
        target.classList.add('page-entering');
      }
      requestAnimationFrame(() => setXhairSwitchSelection(activeXhairTab));
    } else if (nextSection === 'fconfig') {
      pageSettings.hidden = true;
      pageMain.hidden = true;
      updateTopSwitchVisibility('fconfig');
      setModeSwitchSelection(null);
      const target = document.querySelector(`.sidebar-section-page[data-section-page="${nextSection}"]`);
      if (target) {
        target.hidden = false;
        target.classList.remove('page-entering');
        void target.offsetWidth;
        target.classList.add('page-entering');
      }
      requestAnimationFrame(() => setFconfigSwitchSelection(activeFconfigTab));
      window.__fconfigOnOpen?.();
    } else if (nextSection === 'zapret') {
      pageSettings.hidden = true;
      pageMain.hidden = true;
      updateTopSwitchVisibility('zapret');
      setModeSwitchSelection(null);
      const target = document.querySelector(`.sidebar-section-page[data-section-page="${nextSection}"]`);
      if (target) {
        target.hidden = false;
        target.classList.remove('page-entering');
        void target.offsetWidth;
        target.classList.add('page-entering');
      }
      requestAnimationFrame(() => setZapretSwitchSelection(activeZapretTab));
      window.__zapretOnOpen?.();
    } else {
      pageSettings.hidden = true;
      pageMain.hidden = true;
      updateTopSwitchVisibility('none');
      setModeSwitchSelection(null);
      const target = document.querySelector(`.sidebar-section-page[data-section-page="${nextSection}"]`);
      if (target) {
        target.hidden = false;
        target.classList.remove('page-entering');
        void target.offsetWidth;
        target.classList.add('page-entering');
      }
    }
  });
});

function setModeSwitchSelection(tabName) {
  const pill = modeSwitch?.querySelector('.floating-dock-pill');
  let activeBtn = null;
  modeSwitch?.querySelectorAll('.floating-dock-btn').forEach((btn) => {
    const isMatch = tabName ? btn.dataset.tab === tabName : false;
    btn.classList.toggle('is-active', isMatch);
    if (isMatch) activeBtn = btn;
  });
  if (pill) {
    if (activeBtn) {
      pill.style.opacity = '1';
      pill.style.width = `${activeBtn.offsetWidth}px`;
      pill.style.transform = `translateX(${activeBtn.offsetLeft - 4}px)`;
    } else {
      pill.style.opacity = '0';
    }
  }
}

modeSwitch?.querySelectorAll('.floating-dock-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const prevTab = activeTab;
    const nextTabName = btn.dataset.tab || 'presets';
    if (prevTab === nextTabName && pageSettings.hidden && activeSection === 'main') return;
    activeTab = nextTabName;
    activeSection = 'main';
    pageSettings.hidden = true;
    hideAllSectionPages();
    pageMain.hidden = false;
    btnSettings?.classList.remove('is-active');
    setSidebarActive('main');
    setModeSwitchSelection(activeTab);
    closePresetDetail(true);
    const isPresets = activeTab === 'presets';
    const nextTab = isPresets ? tabPresets : tabMacros;
    if (tabPresets) tabPresets.hidden = !isPresets;
    if (tabMacros) tabMacros.hidden = isPresets;
    if (nextTab) {
      nextTab.classList.remove('tab-entering', 'tab-slide-left', 'tab-slide-right');
      void nextTab.offsetWidth;
      if (prevTab !== activeTab) {
        nextTab.classList.add(isPresets ? 'tab-slide-left' : 'tab-slide-right');
      } else {
        nextTab.classList.add('tab-entering');
      }
    }
  });
});

requestAnimationFrame(() => setModeSwitchSelection(activeTab));

if (modeSwitch) {
  const pill = modeSwitch.querySelector('.floating-dock-pill');
  const btns = Array.from(modeSwitch.querySelectorAll('.floating-dock-btn'));
  modeSwitch.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || !pill || btns.length < 2) return;
    const startX = e.clientX;
    let moved = false;
    const dockRect = modeSwitch.getBoundingClientRect();
    const minLeft = btns[0].offsetLeft - 4;
    const maxLeft = btns[1].offsetLeft - 4;
    const curLeft = activeTab === 'macros' ? maxLeft : minLeft;

    const onMove = (ev) => {
      const dx = ev.clientX - startX;
      if (Math.abs(dx) > 5) moved = true;
      if (!moved) return;
      pill.style.transition = 'none';
      const nextX = Math.max(minLeft, Math.min(maxLeft, curLeft + dx));
      const ratio = (nextX - minLeft) / Math.max(1, maxLeft - minLeft);
      const w = btns[0].offsetWidth + (btns[1].offsetWidth - btns[0].offsetWidth) * ratio;
      pill.style.width = `${w}px`;
      pill.style.transform = `translateX(${nextX}px)`;
      pill.style.opacity = '1';
    };

    const onUp = (ev) => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      pill.style.transition = '';
      if (!moved) return;
      const dx = ev.clientX - startX;
      const nextX = Math.max(minLeft, Math.min(maxLeft, curLeft + dx));
      const targetBtn = nextX - minLeft > (maxLeft - minLeft) / 2 ? btns[1] : btns[0];
      targetBtn.click();
    };

    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  });
}

document.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;
  const sw = e.target instanceof Element ? e.target.closest('md-switch') : null;
  if (!sw || sw.disabled) return;
  const startX = e.clientX;
  let swiped = false;

  const onMove = (ev) => {
    const dx = ev.clientX - startX;
    if (Math.abs(dx) > 10) {
      swiped = true;
      const wantSelected = dx > 0;
      if (sw.selected !== wantSelected) {
        sw.selected = wantSelected;
        sw.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
  };

  const onUp = () => {
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
    if (swiped) {
      const blockClick = (ce) => {
        ce.preventDefault();
        ce.stopPropagation();
      };
      sw.addEventListener('click', blockClick, { capture: true, once: true });
      setTimeout(() => sw.removeEventListener('click', blockClick, { capture: true }), 50);
    }
  };

  document.addEventListener('mousemove', onMove);
  document.addEventListener('mouseup', onUp);
});

document.getElementById('btn-minimize')?.addEventListener('click', () => {
  appWindow.minimize();
});

document.getElementById('btn-close')?.addEventListener('click', () => {
  appWindow.close();
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (document.querySelector('.confirm-overlay')) return;
  if (sidebar?.classList.contains('is-open')) {
    applySidebarOpen(false);
  } else if (expandedCard) {
    closePresetDetail();
  } else if (pageSettings && !pageSettings.hidden) {
    activeSection = 'main';
    pageSettings.hidden = true;
    hideAllSectionPages();
    pageMain.hidden = false;
    setSidebarActive('main');
    updateTopSwitchVisibility(true);
    setModeSwitchSelection(activeTab);
  }
});

const themeSwitch = document.getElementById('theme-switch');
const accentSwatches = document.querySelectorAll('#accent-swatches button.swatch');
const accentPicker = document.getElementById('accent-picker');
const accentCustomSwatch = document.getElementById('accent-custom-swatch');

let currentTheme = localStorage.getItem('stormhub-theme') || 'light';
let currentAccent = localStorage.getItem('stormhub-accent') || '#6750a4';
let isInitialized = false;

function hexToHsl(hex) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
  };
}

function applyMd3Tokens(theme, hex) {
  const { h, s } = hexToHsl(hex);
  const isMono = s < 6;
  const sat = isMono ? 0 : s;
  const neutralSat = isMono ? 0 : Math.min(Math.round(sat * 0.16), 16);
  const root = document.documentElement.style;

  if (theme === 'dark') {
    const darkSat = isMono ? 0 : Math.min(Math.round(sat * 0.75), 58);
    const secSat = isMono ? 0 : Math.min(Math.round(sat * 0.5), 42);
    root.setProperty('--md-sys-color-primary', `hsl(${h}, ${darkSat}%, ${isMono ? 86 : 72}%)`);
    root.setProperty('--md-sys-color-on-primary', `hsl(${h}, ${darkSat}%, 20%)`);
    root.setProperty('--md-sys-color-primary-container', `hsl(${h}, ${secSat}%, 32%)`);
    root.setProperty('--md-sys-color-on-primary-container', `hsl(${h}, ${darkSat}%, 88%)`);
    root.setProperty('--md-sys-color-secondary', `hsl(${h}, ${secSat}%, 70%)`);
    root.setProperty('--md-focus-ring-color', `hsl(${h}, ${darkSat}%, ${isMono ? 86 : 72}%)`);
    root.setProperty('--md-sys-color-secondary-container', `hsl(${h}, ${secSat}%, 28%)`);
    root.setProperty('--md-sys-color-on-secondary-container', `hsl(${h}, ${darkSat}%, 90%)`);
    root.setProperty('--md-sys-color-surface', `hsl(${h}, ${neutralSat}%, 8%)`);
    root.setProperty('--md-sys-color-surface-container', `hsl(${h}, ${neutralSat}%, 13%)`);
    root.setProperty('--md-sys-color-surface-container-high', `hsl(${h}, ${neutralSat}%, 17%)`);
    root.setProperty('--md-sys-color-surface-container-highest', `hsl(${h}, ${neutralSat}%, 22%)`);
    root.setProperty('--md-sys-color-on-surface-variant', `hsl(${h}, ${neutralSat}%, 72%)`);
    root.setProperty('--md-sys-color-outline', `hsl(${h}, ${neutralSat}%, 58%)`);
    root.setProperty('--md-sys-color-outline-variant', `hsl(${h}, ${neutralSat}%, 30%)`);
  } else {
    const lightSat = isMono ? 0 : Math.min(Math.round(sat * 0.72), 62);
    const secSat = isMono ? 0 : Math.min(Math.round(sat * 0.55), 48);
    root.setProperty('--md-sys-color-primary', `hsl(${h}, ${lightSat}%, ${isMono ? 18 : 40}%)`);
    root.setProperty('--md-sys-color-on-primary', '#ffffff');
    root.setProperty('--md-sys-color-primary-container', `hsl(${h}, ${secSat}%, 90%)`);
    root.setProperty('--md-sys-color-on-primary-container', `hsl(${h}, ${lightSat}%, 15%)`);
    root.setProperty('--md-sys-color-secondary', `hsl(${h}, ${secSat}%, 40%)`);
    root.setProperty('--md-focus-ring-color', `hsl(${h}, ${lightSat}%, ${isMono ? 18 : 40}%)`);
    root.setProperty('--md-sys-color-secondary-container', `hsl(${h}, ${secSat}%, 90%)`);
    root.setProperty('--md-sys-color-on-secondary-container', `hsl(${h}, ${lightSat}%, 18%)`);
    root.setProperty('--md-sys-color-surface', `hsl(${h}, ${neutralSat}%, 98%)`);
    root.setProperty('--md-sys-color-surface-container', `hsl(${h}, ${neutralSat}%, 94%)`);
    root.setProperty('--md-sys-color-surface-container-high', `hsl(${h}, ${neutralSat}%, 90%)`);
    root.setProperty('--md-sys-color-surface-container-highest', `hsl(${h}, ${neutralSat}%, 86%)`);
    root.setProperty('--md-sys-color-on-surface-variant', `hsl(${h}, ${neutralSat}%, 34%)`);
    root.setProperty('--md-sys-color-outline', `hsl(${h}, ${neutralSat}%, 46%)`);
    root.setProperty('--md-sys-color-outline-variant', `hsl(${h}, ${neutralSat}%, 78%)`);
  }
}

function applyTheme(theme) {
  currentTheme = theme;
  document.documentElement.dataset.theme = theme;
  localStorage.setItem('stormhub-theme', theme);
  themeSwitch?.querySelectorAll('md-outlined-segmented-button').forEach((btn) => {
    btn.selected = btn.dataset.theme === theme;
  });
  applyMd3Tokens(currentTheme, currentAccent);
  if (isInitialized) syncEditMacro();
}

function applyAccent(color) {
  currentAccent = color;
  localStorage.setItem('stormhub-accent', color);
  if (accentPicker) accentPicker.value = color;
  let matchedPreset = false;
  accentSwatches.forEach((btn) => {
    const isMatch = btn.dataset.color?.toLowerCase() === color.toLowerCase();
    if (isMatch) matchedPreset = true;
    btn.classList.toggle('active', isMatch);
  });
  if (accentCustomSwatch) {
    accentCustomSwatch.classList.toggle('active', !matchedPreset);
    if (!matchedPreset) {
      accentCustomSwatch.style.setProperty('--swatch', color);
    }
  }
  applyMd3Tokens(currentTheme, currentAccent);
  if (isInitialized) syncEditMacro();
}

applyTheme(currentTheme);

themeSwitch?.querySelectorAll('md-outlined-segmented-button').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (btn.dataset.theme) {
      applyTheme(btn.dataset.theme);
    }
  });
});

accentSwatches.forEach((btn) => {
  btn.addEventListener('click', () => {
    if (btn.dataset.color) applyAccent(btn.dataset.color);
  });
});

let activeColorPicker = null;

function hsvToHex(h, s, v) {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  const toHex = (n) => Math.round((n + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hexToHsv(hex) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

function openCustomColorPicker(anchor, initialColor = null, onColor = null) {
  if (activeColorPicker) {
    activeColorPicker.remove();
    activeColorPicker = null;
    return;
  }
  const startHex =
    initialColor && initialColor.startsWith('#') && initialColor.length === 7
      ? initialColor
      : currentAccent.startsWith('#') && currentAccent.length === 7
        ? currentAccent
        : '#6750a4';
  let { h, s, v } = hexToHsv(startHex);

  const pop = document.createElement('div');
  pop.className = 'color-picker-popover';
  pop.innerHTML = `
    <div class="cp-sv-box">
      <div class="cp-sv-thumb"></div>
    </div>
    <div class="cp-hue-bar">
      <div class="cp-hue-thumb"></div>
    </div>
    <div class="cp-footer">
      <div class="cp-preview"></div>
      <input class="cp-hex-input" type="text" maxlength="7" />
    </div>
  `;

  const rect = anchor.getBoundingClientRect();
  pop.style.top = `${Math.min(window.innerHeight - 260, rect.bottom + 10)}px`;
  pop.style.left = `${Math.max(12, Math.min(window.innerWidth - 260, rect.right - 248))}px`;

  const svBox = pop.querySelector('.cp-sv-box');
  const svThumb = pop.querySelector('.cp-sv-thumb');
  const hueBar = pop.querySelector('.cp-hue-bar');
  const hueThumb = pop.querySelector('.cp-hue-thumb');
  const preview = pop.querySelector('.cp-preview');
  const hexInput = pop.querySelector('.cp-hex-input');

  const syncUI = (updateHex = true) => {
    const hex = hsvToHex(h, s, v);
    svBox.style.background = `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent), hsl(${Math.round(h)}, 100%, 50%)`;
    svThumb.style.left = `${s * 100}%`;
    svThumb.style.top = `${(1 - v) * 100}%`;
    hueThumb.style.left = `${(h / 360) * 100}%`;
    preview.style.backgroundColor = hex;
    if (updateHex) hexInput.value = hex;
    if (accentPicker) accentPicker.value = hex;
    localStorage.setItem('stormhub-custom-accent', hex);
    if (typeof onColor === 'function') {
      onColor(hex);
    } else {
      if (accentCustomSwatch) accentCustomSwatch.style.setProperty('--swatch', hex);
      applyAccent(hex);
    }
  };

  const bindDrag = (el, onDrag) => {
    el.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const move = (ev) => {
        const r = el.getBoundingClientRect();
        const x = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width));
        const y = Math.max(0, Math.min(1, (ev.clientY - r.top) / r.height));
        onDrag(x, y);
      };
      move(e);
      const up = () => {
        document.removeEventListener('mousemove', move);
        document.removeEventListener('mouseup', up);
      };
      document.addEventListener('mousemove', move);
      document.addEventListener('mouseup', up);
    });
  };

  bindDrag(svBox, (x, y) => {
    s = x;
    v = 1 - y;
    syncUI();
  });

  bindDrag(hueBar, (x) => {
    h = x * 360;
    syncUI();
  });

  hexInput.addEventListener('input', () => {
    const val = hexInput.value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(val)) {
      ({ h, s, v } = hexToHsv(val));
      syncUI(false);
    }
  });

  const onDocClick = (e) => {
    if (!pop.contains(e.target) && !anchor.contains(e.target)) {
      pop.remove();
      activeColorPicker = null;
      document.removeEventListener('mousedown', onDocClick);
    }
  };
  setTimeout(() => document.addEventListener('mousedown', onDocClick), 0);

  document.body.appendChild(pop);
  activeColorPicker = pop;
  syncUI();
}

const savedCustomAccent = localStorage.getItem('stormhub-custom-accent') || '#6750a4';
if (accentCustomSwatch) accentCustomSwatch.style.setProperty('--swatch', savedCustomAccent);
if (accentPicker) accentPicker.value = savedCustomAccent;

accentCustomSwatch?.addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();
  if (!accentCustomSwatch.classList.contains('active')) {
    const saved = localStorage.getItem('stormhub-custom-accent') || accentPicker?.value || '#6750a4';
    applyAccent(saved);
    accentCustomSwatch.classList.add('active');
  } else {
    openCustomColorPicker(accentCustomSwatch);
  }
});

const editCard = document.querySelector('.preset-card');
const editSwitch = editCard?.querySelector('md-switch');
const editSelectBtn = document.querySelector('.bind-btn[data-bind="edit-select"]');
const editKeyBtn = document.querySelector('.bind-btn[data-bind="edit-key"]');
const fastLootSwitch = document.getElementById('fast-loot-switch');
const fastLootTriggerBtn = document.querySelector('.bind-btn[data-bind="fast-loot-trigger"]');
const fastLootKeyBtn = document.querySelector('.bind-btn[data-bind="fast-loot-key"]');
const toggleHotkeyBtn = document.querySelector('.bind-btn[data-bind="toggle-hotkey"]');
const macroStatusPill = document.getElementById('macro-status-pill');
const macroStatusKey = document.getElementById('macro-status-key');
const macroToast = document.getElementById('macro-toast');
const macroToastText = document.getElementById('macro-toast-text');
const notificationsSwitch = document.getElementById('notifications-switch');
const overlayPosSwitch = document.getElementById('overlay-pos-switch');

let notificationsEnabled = localStorage.getItem('stormhub-notifications') !== '0';
let overlayPosition = localStorage.getItem('stormhub-overlay-pos') || 'bottom';
let toastTimer = null;

function applyOverlayPosUI(pos) {
  overlayPosition = pos;
  localStorage.setItem('stormhub-overlay-pos', pos);
  overlayPosSwitch?.querySelectorAll('md-outlined-segmented-button').forEach((btn) => {
    btn.selected = btn.dataset.pos === pos;
  });
}

applyOverlayPosUI(overlayPosition);

overlayPosSwitch?.querySelectorAll('md-outlined-segmented-button').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (btn.dataset.pos) {
      applyOverlayPosUI(btn.dataset.pos);
      syncEditMacro();
    }
  });
});

if (notificationsSwitch) {
  notificationsSwitch.selected = notificationsEnabled;
  notificationsSwitch.addEventListener('change', () => {
    notificationsEnabled = notificationsSwitch.selected;
    localStorage.setItem('stormhub-notifications', notificationsEnabled ? '1' : '0');
    syncEditMacro();
  });
}

function showMacroToast(active) {
  if (!notificationsEnabled) return;
  invoke('trigger_overlay_toast', { active }).catch(() => {
    if (!macroToast) return;
    macroToast.classList.toggle('is-active', active);
    if (macroToastText) {
      macroToastText.textContent = active ? 'Макросы включены' : 'Макросы выключены';
    }
    macroToast.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      macroToast.classList.remove('is-visible');
    }, 1800);
  });
}

function showNoticeToast(message, isOk = true) {
  if (!macroToast) return;
  macroToast.classList.toggle('is-active', isOk);
  if (macroToastText) macroToastText.textContent = message;
  macroToast.classList.add('is-visible');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    macroToast.classList.remove('is-visible');
  }, 1900);
}

let masterEnabled = localStorage.getItem('stormhub-master-enabled') !== '0';

const langSwitch = document.getElementById('lang-switch');
const sysLang = (navigator.language || 'en').toLowerCase().startsWith('ru') ? 'ru' : 'en';
let currentLang = localStorage.getItem('stormhub-lang') || sysLang;

const I18N = {
  ru: {
    'settings-appearance': 'Внешний вид',
    'settings-lang': 'Язык',
    'settings-default-section': 'Раздел при запуске',
    'settings-default-section-desc': 'Какой экран открывать при старте',
    'settings-xhair-bg': 'Фон прицелов',
    'settings-xhair-bg-desc': 'Фон превью в редакторе, прицелах и наборах',
    'settings-lang-desc': 'Язык интерфейса приложения',
    'settings-theme': 'Тема',
    'settings-theme-desc': 'Светлая или тёмная тема оформления',
    'settings-accent': 'Акцентный цвет',
    'settings-accent-desc': 'Основной цвет кнопок и активных элементов',
    'settings-controls': 'Управление',
    'settings-toggle': 'Активация / деактивация',
    'settings-toggle-desc': 'Глобальная кнопка переключения макроса',
    'settings-notify': 'Уведомления',
    'settings-notify-desc': 'Показывать оверлей при вкл/выкл макросов',
    'settings-pos': 'Позиция оверлея',
    'settings-pos-desc': 'Расположение уведомления на экране',
    soon: 'Скоро',
    'soon-desc': 'В разработке',
    'preset-2-title': 'Пресет 2',
    'preset-3-title': 'Пресет 3',
    'preset-4-title': 'Пресет 4',
    'preset-5-title': 'Пресет 5',
    'preset-6-title': 'Пресет 6',
    'macros-empty-title': 'Пока нет макросов',
    'macros-empty-desc': 'Нажмите «Создать макрос», чтобы добавить первый',
    'tab-presets': 'Пресеты',
    'tab-macros': 'Мои макросы',
    'sidebar-title': 'Разделы',
    'sidebar-main': 'Макросы',
    'sidebar-crosshair': 'Прицел',
    'sidebar-fconfig': 'Конфиги',
    'sidebar-zapret': 'Zapret',
    'zp-tab-overview': 'Главная',
    'zp-tab-strategies': 'Стратегии',
    'zp-tab-checks': 'Тесты',
    'zp-tab-settings': 'Настройки',
    'zp-install-service': 'Установить службу',
    'zp-test-selected-title': 'Тест выбранной стратегии',
    'zp-test-full-title': 'Полный тест стратегий',
    'zp-test-full-desc': 'Рейтинг всех .bat внутри · Shift+клик — в консоли',
    'zp-kpi-targets': 'Доступность',
    'zp-kpi-latency': 'Средний пинг',
    'zp-kpi-diag': 'Диагностика',
    'zp-subtab-targets': 'Доступность',
    'zp-subtab-bench': 'Рейтинг',
    'zp-subtab-diag': 'Диагностика',
    'zp-bench-title': 'Рейтинг стратегий',
    'zp-bench-empty': 'Запустите полный тест, чтобы увидеть рейтинг стратегий',
    'zp-stop': 'Остановить',
    'zp-targets-title': 'Результаты проверки доступности',
    'zp-targets-empty': 'Нажмите «Тест выбранной стратегии», чтобы проверить скорость и доступность узлов',
    'zp-diag-title': 'Диагностика системы',
    'zp-diag-run': 'Проверить систему',
    'zp-diag-empty': 'Нажмите «Проверить систему», чтобы выполнить 12 проверок',
    'zp-tools-title': 'Обслуживание',
    'zp-tools-desc': 'Устранение конфликтующих служб и очистка кэша Discord',
    'zp-fix-conflicts': 'Удалить конфликты',
    'zp-clear-discord': 'Кэш Discord',
    'zp-browse': 'Обзор',
    'zp-gf-desc': 'Фильтрация игрового трафика по выбранным диапазонам портов',
    'zp-gf-off': 'Отключён',
    'zp-gf-tcp-only': 'Только TCP',
    'zp-gf-udp-only': 'Только UDP',
    'zp-tcp-ports': 'TCP порты',
    'zp-udp-ports': 'UDP порты',
    'zp-save': 'Сохранить',
    'zp-update-gh': 'Обновить с GitHub',
    'zp-ipset-loaded': 'Loaded (список)',
    'zp-ipset-none': 'None (выкл)',
    'zp-ipset-any': 'Any (все IP)',
    'zp-ytws-desc': 'Режим обработки ClientHello для googlevideo.com',
    'zp-fakes-title': 'Активные Fake-пакеты',
    'zp-fakes-desc': 'Замена ACTIVE_DISCORD_UDP.bin и ACTIVE_GAME_UDP.bin из папки bin\\',
    'zp-updates-title': 'Автопроверка обновлений',
    'zp-check': 'Проверить',
    'zp-hosts-title': 'Файл hosts',
    'zp-check-update': 'Проверить / обновить',
    'zp-lists-title': 'Редактор списков',
    'zp-reset': 'Сбросить',
    'zp-term-pick': 'Выбрать стратегию',
    'zp-close': 'Закрыть',
    'fconfig-tab-configs': 'Конфиги',
    'fconfig-tab-res': 'Разрешение',
    'settings-cfg-title': 'Конфиг Fortnite',
    'settings-cfg-ro': 'Только чтение (Read-only)',
    'settings-cfg-file-desc': 'Открыть файл или папку конфига',
    'settings-cfg-open': 'Открыть конфиг',
    'settings-cfg-folder': 'Открыть папку',
    'sidebar-settings': 'Настройки',
    'xhair-enable': 'Включить прицел',
    'xhair-enable-desc': 'Оверлей поверх игр и рабочего стола',
    'xhair-slot-switch': 'Переключение по слотам',
    'xhair-slot-switch-desc': 'Выключите, чтобы закрепить один прицел',
    'xhair-fixed-slot': 'Фиксированный прицел',
    'xhair-fixed-slot-desc': 'Выбранный слот используется всегда',
    'xhair-slot-name': 'Название',
    'xhair-slot-name-desc': 'Подпись для этого слота',
    'xhair-slot-key': 'Клавиша слота',
    'xhair-slot-key-desc': 'Нажатие включает прицел этого слота',
    'xhair-slot-active': 'Слот активен',
    'xhair-slot-active-desc': 'Выключите, чтобы игнорировать слот',
    'xhair-slot-show': 'Показывать прицел',
    'xhair-slot-show-desc': 'Выключите, чтобы скрывать прицел на этом слоте',
    'xhair-slot-hold-enabled': 'Прицеливание (Aim)',
    'xhair-slot-hold-key': 'Клавиша Aim',
    'xhair-slot-hold-mode': 'Режим',
    'xhair-copy-all': 'Скопировать на все слоты',
    'xhair-copy-all-desc': 'Применить стиль текущего прицела ко всем 7 слотам',
    'xhair-copy-btn': 'На все слоты',
    'xhair-save-preset': 'Сохранить',
    'xhair-group-import': 'Импорт',
    'xhair-group-export': 'Экспорт',
    'xhair-paste-short': 'Код',
    'xhair-code-short': 'Код',
    'xhair-editor-title': 'Настройка прицела',
    'xhair-dot': 'Центральная точка',
    'xhair-dot-desc': 'Добавить точку в центре прицела',
    'xhair-dot-size': 'Размер точки',
    'xhair-dot-size-desc': 'Диаметр центральной точки',
    'xhair-outline-thick': 'Толщина обводки',
    'xhair-outline-thick-desc': 'Ширина чёрного контура',
    'xhair-image': 'Изображение',
    'xhair-image-desc': 'SVG, PNG, JPG, GIF или WebP',
    'xhair-image-import': 'Импорт',
    'xhair-aspect': 'Соотношение сторон',
    'xhair-img-radius': 'Закругление',
    'xhair-aspect-desc': 'Пропорции импортированной картинки',
    'xhair-spin': 'Вращение',
    'xhair-spin-desc': 'Непрерывное вращение прицела',
    'xhair-spin-dir': 'Сторона вращения',
    'xhair-spin-pivot': 'Точка вращения',
    'xhair-spin-dir-desc': 'Направление вращения',
    'xhair-spin-speed': 'Скорость вращения',
    'xhair-spin-speed-desc': 'Градусов в секунду',
    'xhair-geometry': 'Размеры',
    'xhair-tab-editor': 'Редактор',
    'xhair-tab-presets': 'Пресеты',
    'xhair-tab-slots': 'Слоты',
    'xhair-ptype-crosshairs': 'Прицелы',
    'xhair-ptype-profiles': 'Наборы',
    'xhair-profile-save': 'Сохранить',
    'xhair-profile-import': 'Импорт JSON',
    'xhair-profile-export': 'Экспорт JSON',
    'xhair-layers-title': 'Слои',
    'xhair-add-layer': 'Добавить',
    'xhair-layer-props': 'Свойства слоя',
    'xhair-layer-rotation': 'Поворот слоя',
    'xhair-pack-label': 'Папка (ассеты + код)',
    'xhair-pack-import': 'Импорт',
    'xhair-pack-export': 'Экспорт',
    'xhair-itab-look': 'Вид',
    'xhair-itab-size': 'Размер',
    'xhair-itab-outline': 'Обводка',
    'xhair-itab-motion': 'Сдвиг',
    'xhair-itab-global': 'Общие',
    'xhair-toggle-key': 'Клавиша вкл/выкл',
    'xhair-toggle-key-desc': 'Быстрое скрытие и показ прицела',
    'xhair-pos-anim': 'Позиция и анимация',
    'xhair-lines-title': 'Линии и форма',
    'xhair-dot-outline': 'Точка и обводка',
    'xhair-tshape': 'Убрать верхнюю линию (T)',
    'xhair-offset-x': 'Сдвиг X',
    'xhair-offset-y': 'Сдвиг Y',
    'xhair-global-offset-x': 'Сдвиг X',
    'xhair-global-offset-y': 'Сдвиг Y',
    'xhair-rotation': 'Поворот',
    'xhair-bloom': 'Расширение при стрельбе',
    'xhair-bloom-amount': 'Сила расширения',
    'xhair-dot-color': 'Цвет точки',
    'xhair-dot-opacity': 'Прозрачность точки',
    'xhair-outline-color': 'Цвет обводки',
    'xhair-outline-opacity': 'Прозрачность обводки',
    'xhair-export-btn': 'Копировать код',
    'xhair-import-btn': 'Вставить',
    'xhair-file-import-btn': 'Импорт файла',
    'xhair-reset-btn': 'Сбросить',
    'xhair-style': 'Форма',
    'xhair-style-desc': 'Вид прицела на экране',
    'xhair-color': 'Цвет',
    'xhair-color-desc': 'Цвет линий прицела',
    'xhair-outline': 'Обводка',
    'xhair-outline-desc': 'Чёрный контур для видимости на светлом фоне',
    'xhair-size': 'Размер',
    'xhair-size-desc': 'Длина линий или радиус круга',
    'xhair-thickness': 'Толщина',
    'xhair-thickness-desc': 'Толщина линий прицела',
    'xhair-gap': 'Зазор',
    'xhair-gap-desc': 'Отступ от центра экрана',
    'xhair-opacity': 'Прозрачность',
    'xhair-opacity-desc': 'Непрозрачность прицела',
    'preset-edit-desc': 'Редактирование построек одной кнопкой с автоподтверждением.',
    'settings-about': 'О приложении',
    'settings-repo': 'Репозиторий GitHub',
    'settings-open': 'Открыть',
    'settings-bug': 'Сообщить об ошибке / предложить идею',
    'settings-bug-desc': 'Открыть страницу Issues на GitHub',
    'settings-game-filter': 'Только в игре',
    'settings-game-filter-desc': 'Автоотключение макросов вне Fortnite',
    'settings-discord-rpc': 'Discord Rich Presence',
    'settings-discord-rpc-desc': 'Показывать активность StormHub в профиле Discord',
    'rpc-opt-macros': 'Макросы',
    'rpc-opt-crosshair': 'Прицел',
    'rpc-opt-fconfig': 'Конфиги',
    'rpc-opt-button': 'Кнопка GitHub',
    'settings-autostart': 'Автозапуск с Windows',
    'settings-autostart-desc': 'Запускать StormHub при входе в систему',
    'settings-start-minimized': 'Запускать свёрнутым в трей',
    'settings-start-minimized-desc': 'При автозапуске открывать сразу в трее без окна',
    'settings-game-app': 'Приложение',
    'settings-game-app-desc': 'Игры, в которых активны макросы',
    'edit-select-title': 'Выделение',
    'edit-select-desc': 'Кнопка выделения постройки',
    'edit-key-title': 'Редактирование',
    'edit-key-desc': 'Клавиша входа в редактирование',
    'edit-delay-title': 'Задержка',
    'edit-delay-desc': 'Пауза перед подтверждением',
    'preset-fast-loot-desc': 'Мгновенный подбор лута при удержании клавиши.',
    'fast-loot-trigger-title': 'Активация',
    'fast-loot-trigger-desc': 'Кнопка, которую нужно зажать',
    'fast-loot-key-title': 'Клавиша лута',
    'fast-loot-key-desc': 'Клавиша взаимодействия в игре',
    'fast-loot-delay-title': 'Задержка',
    'fast-loot-delay-desc': 'Пауза между нажатиями (реком. 15–30 мс)',
    ms: 'мс',
  },
  en: {
    'settings-appearance': 'Appearance',
    'settings-lang': 'Language',
    'settings-xhair-bg': 'Crosshair background',
    'settings-xhair-bg-desc': 'Preview background in editor, presets and profiles',
    'settings-lang-desc': 'Application interface language',
    'settings-theme': 'Theme',
    'settings-theme-desc': 'Light or dark color scheme',
    'settings-accent': 'Accent color',
    'settings-accent-desc': 'Primary color for buttons and active controls',
    'settings-controls': 'Controls',
    'settings-toggle': 'Toggle hotkey',
    'settings-toggle-desc': 'Global key to pause or resume macros',
    'settings-notify': 'Notifications',
    'settings-notify-desc': 'Show overlay when toggling macros',
    'settings-pos': 'Overlay position',
    'settings-pos-desc': 'Screen position for the notification',
    'settings-about': 'About',
    'settings-repo': 'GitHub Repository',
    'settings-open': 'Open',
    'settings-bug': 'Report a bug / suggest an idea',
    'settings-bug-desc': 'Open GitHub Issues page',
    'settings-game-filter': 'Only in game',
    'settings-game-filter-desc': 'Auto-disable macros outside Fortnite',
    'settings-discord-rpc': 'Discord Rich Presence',
    'settings-discord-rpc-desc': 'Show StormHub activity in your Discord profile',
    'rpc-opt-macros': 'Macros',
    'rpc-opt-crosshair': 'Crosshair',
    'rpc-opt-fconfig': 'Configs',
    'rpc-opt-button': 'GitHub button',
    'settings-autostart': 'Launch on startup',
    'settings-autostart-desc': 'Start StormHub automatically with Windows',
    'settings-start-minimized': 'Start minimized to tray',
    'settings-start-minimized-desc': 'Open silently in the system tray on startup',
    'settings-game-app': 'Application',
    'settings-game-app-desc': 'Games where macros stay active',
    soon: 'Soon',
    'soon-desc': 'In development',
    'preset-2-title': 'Preset 2',
    'preset-3-title': 'Preset 3',
    'preset-4-title': 'Preset 4',
    'preset-5-title': 'Preset 5',
    'preset-6-title': 'Preset 6',
    'macros-empty-title': 'No macros yet',
    'macros-empty-desc': 'Click "New macro" to add your first one',
    'tab-presets': 'Presets',
    'tab-macros': 'My macros',
    'sidebar-title': 'Sections',
    'sidebar-main': 'Macros',
    'sidebar-crosshair': 'Crosshair',
    'sidebar-fconfig': 'Configs',
    'sidebar-zapret': 'Zapret',
    'zp-tab-overview': 'Home',
    'zp-tab-strategies': 'Strategies',
    'zp-tab-checks': 'Tests',
    'zp-tab-settings': 'Settings',
    'zp-install-service': 'Install service',
    'zp-test-selected-title': 'Test selected strategy',
    'zp-test-full-title': 'Full strategy test',
    'zp-test-full-desc': 'In-app ranking of all .bat files · Shift+click — console',
    'zp-kpi-targets': 'Reachability',
    'zp-kpi-latency': 'Avg latency',
    'zp-kpi-diag': 'Diagnostics',
    'zp-subtab-targets': 'Reachability',
    'zp-subtab-bench': 'Ranking',
    'zp-subtab-diag': 'Diagnostics',
    'zp-bench-title': 'Strategy ranking',
    'zp-bench-empty': 'Run the full test to see the strategy ranking',
    'zp-stop': 'Stop',
    'zp-targets-title': 'Reachability results',
    'zp-targets-empty': 'Click "Test selected strategy" to check speed and reachability',
    'zp-diag-title': 'System diagnostics',
    'zp-diag-run': 'Check system',
    'zp-diag-empty': 'Click "Check system" to run 12 checks',
    'zp-tools-title': 'Maintenance',
    'zp-tools-desc': 'Remove conflicting services and clear Discord cache',
    'zp-fix-conflicts': 'Fix conflicts',
    'zp-clear-discord': 'Discord cache',
    'zp-browse': 'Browse',
    'zp-gf-desc': 'Filter game traffic by custom port ranges',
    'zp-gf-off': 'Disabled',
    'zp-gf-tcp-only': 'TCP only',
    'zp-gf-udp-only': 'UDP only',
    'zp-tcp-ports': 'TCP ports',
    'zp-udp-ports': 'UDP ports',
    'zp-save': 'Save',
    'zp-update-gh': 'Update from GitHub',
    'zp-ipset-loaded': 'Loaded (list)',
    'zp-ipset-none': 'None (off)',
    'zp-ipset-any': 'Any (all IPs)',
    'zp-ytws-desc': 'ClientHello desync mode for googlevideo.com',
    'zp-fakes-title': 'Active fake packets',
    'zp-fakes-desc': 'Replace ACTIVE_DISCORD_UDP.bin and ACTIVE_GAME_UDP.bin in bin\\',
    'zp-updates-title': 'Auto-check updates',
    'zp-check': 'Check',
    'zp-hosts-title': 'Hosts file',
    'zp-check-update': 'Check / update',
    'zp-lists-title': 'List editor',
    'zp-reset': 'Reload',
    'zp-term-pick': 'Select strategy',
    'zp-close': 'Close',
    'fconfig-tab-configs': 'Configs',
    'fconfig-tab-res': 'Resolution',
    'settings-cfg-title': 'Fortnite Config',
    'settings-cfg-ro': 'Read-only',
    'settings-cfg-file-desc': 'Open config file or folder',
    'settings-cfg-open': 'Open config',
    'settings-cfg-folder': 'Open folder',
    'sidebar-settings': 'Settings',
    'xhair-enable': 'Enable crosshair',
    'xhair-enable-desc': 'Overlay on top of games and desktop',
    'xhair-slot-switch': 'Switch by slot',
    'xhair-slot-switch-desc': 'Turn off to lock a single crosshair',
    'xhair-fixed-slot': 'Fixed crosshair',
    'xhair-fixed-slot-desc': 'Selected slot is always used',
    'xhair-slot-name': 'Name',
    'xhair-slot-name-desc': 'Label for this slot',
    'xhair-slot-key': 'Slot key',
    'xhair-slot-key-desc': 'Pressing this key activates the slot crosshair',
    'xhair-slot-active': 'Slot active',
    'xhair-slot-active-desc': 'Turn off to ignore this slot',
    'xhair-slot-show': 'Show crosshair',
    'xhair-slot-show-desc': 'Turn off to hide crosshair on this slot',
    'xhair-slot-hold-enabled': 'Aim',
    'xhair-slot-hold-key': 'Aim key',
    'xhair-slot-hold-mode': 'Mode',
    'xhair-copy-all': 'Copy to all slots',
    'xhair-copy-all-desc': 'Apply current crosshair style to all 7 slots',
    'xhair-copy-btn': 'To all slots',
    'xhair-save-preset': 'Save',
    'xhair-group-import': 'Import',
    'xhair-group-export': 'Export',
    'xhair-paste-short': 'Code',
    'xhair-code-short': 'Code',
    'xhair-editor-title': 'Crosshair editor',
    'xhair-dot': 'Center dot',
    'xhair-dot-desc': 'Add a dot at the crosshair center',
    'xhair-dot-size': 'Dot size',
    'xhair-dot-size-desc': 'Center dot diameter',
    'xhair-outline-thick': 'Outline thickness',
    'xhair-outline-thick-desc': 'Dark outline width',
    'xhair-image': 'Image',
    'xhair-image-desc': 'SVG, PNG, JPG, GIF or WebP',
    'xhair-image-import': 'Import',
    'xhair-aspect': 'Aspect ratio',
    'xhair-img-radius': 'Corner radius',
    'xhair-aspect-desc': 'Proportions of the imported image',
    'xhair-spin': 'Spin',
    'xhair-spin-desc': 'Continuous crosshair rotation',
    'xhair-spin-dir': 'Spin direction',
    'xhair-spin-pivot': 'Rotation pivot',
    'xhair-spin-dir-desc': 'Direction of rotation',
    'xhair-spin-speed': 'Spin speed',
    'xhair-spin-speed-desc': 'Degrees per second',
    'xhair-geometry': 'Dimensions',
    'xhair-tab-editor': 'Editor',
    'xhair-tab-presets': 'Presets',
    'xhair-tab-slots': 'Slots',
    'xhair-ptype-crosshairs': 'Crosshairs',
    'xhair-ptype-profiles': 'Profiles',
    'xhair-profile-save': 'Save',
    'xhair-profile-import': 'Import JSON',
    'xhair-profile-export': 'Export JSON',
    'xhair-layers-title': 'Layers',
    'xhair-add-layer': 'Add',
    'xhair-layer-props': 'Layer properties',
    'xhair-layer-rotation': 'Layer rotation',
    'xhair-pack-label': 'Folder (assets + code)',
    'xhair-pack-import': 'Import',
    'xhair-pack-export': 'Export',
    'xhair-itab-look': 'Look',
    'xhair-itab-size': 'Size',
    'xhair-itab-outline': 'Outline',
    'xhair-itab-motion': 'Offset',
    'xhair-itab-global': 'General',
    'xhair-toggle-key': 'Toggle hotkey',
    'xhair-toggle-key-desc': 'Quickly show or hide the crosshair',
    'xhair-pos-anim': 'Position & animation',
    'xhair-lines-title': 'Lines & shape',
    'xhair-dot-outline': 'Dot & outline',
    'xhair-tshape': 'Remove top line (T)',
    'xhair-offset-x': 'Offset X',
    'xhair-offset-y': 'Offset Y',
    'xhair-global-offset-x': 'Offset X',
    'xhair-global-offset-y': 'Offset Y',
    'xhair-rotation': 'Rotation',
    'xhair-bloom': 'Expand when firing',
    'xhair-bloom-amount': 'Expansion amount',
    'xhair-dot-color': 'Dot color',
    'xhair-dot-opacity': 'Dot opacity',
    'xhair-outline-color': 'Outline color',
    'xhair-outline-opacity': 'Outline opacity',
    'xhair-export-btn': 'Copy code',
    'xhair-import-btn': 'Paste',
    'xhair-file-import-btn': 'Import file',
    'xhair-reset-btn': 'Reset',
    'xhair-style': 'Shape',
    'xhair-style-desc': 'Crosshair style on screen',
    'xhair-color': 'Color',
    'xhair-color-desc': 'Crosshair line color',
    'xhair-outline': 'Outline',
    'xhair-outline-desc': 'Dark outline for visibility on bright backgrounds',
    'xhair-size': 'Size',
    'xhair-size-desc': 'Line length or circle radius',
    'xhair-thickness': 'Thickness',
    'xhair-thickness-desc': 'Crosshair line thickness',
    'xhair-gap': 'Gap',
    'xhair-gap-desc': 'Offset from screen center',
    'xhair-opacity': 'Opacity',
    'xhair-opacity-desc': 'Crosshair opacity',
    'preset-edit-desc': 'One-key building edit with auto-confirm on release.',
    'edit-select-title': 'Select',
    'edit-select-desc': 'Building select key',
    'edit-key-title': 'Edit',
    'edit-key-desc': 'Key to enter edit mode',
    'edit-delay-title': 'Delay',
    'edit-delay-desc': 'Pause before confirm',
    'preset-fast-loot-desc': 'Instant loot pickup while holding the trigger key.',
    'fast-loot-trigger-title': 'Trigger',
    'fast-loot-trigger-desc': 'Key to hold for fast looting',
    'fast-loot-key-title': 'Loot key',
    'fast-loot-key-desc': 'In-game interact key',
    'fast-loot-delay-title': 'Delay',
    'fast-loot-delay-desc': 'Pause between presses (rec. 15–30 ms)',
    ms: 'ms',
  },
};

function applyLanguage(lang) {
  currentLang = lang;
  localStorage.setItem('stormhub-lang', lang);
  document.documentElement.lang = lang;
  langSwitch?.querySelectorAll('md-outlined-segmented-button').forEach((btn) => {
    btn.selected = btn.dataset.lang === lang;
  });

  const dict = I18N[lang] || I18N.ru;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key && dict[key]) el.textContent = dict[key];
  });

  const isEn = lang === 'en';
  document.querySelectorAll('.bind-btn:not(.custom-mode-btn):not(.custom-scroll-dir)').forEach((btn) => {
    const val = btn.textContent?.trim();
    if (val) btn.textContent = formatKeyLabel(val, isEn);
  });
  if (typeof setModeSwitchSelection === 'function') {
    setModeSwitchSelection(pageSettings?.hidden ? activeTab : null);
  }
  if (typeof renderCustomMacros === 'function') {
    try {
      renderCustomMacros();
    } catch {}
  }
  if (typeof window.__fconfigRefreshLang === 'function') {
    try {
      window.__fconfigRefreshLang();
    } catch {}
  }
  if (typeof window.__zapretRefreshLang === 'function') {
    try {
      window.__zapretRefreshLang();
    } catch {}
  }
  if (typeof applyDefaultSectionSwitchUI === 'function') {
    try {
      const curDef = localStorage.getItem('stormhub-default-section') || 'main';
      applyDefaultSectionSwitchUI(curDef);
    } catch {}
  }
  const themeBtns = themeSwitch?.querySelectorAll('md-outlined-segmented-button');
  if (themeBtns && themeBtns.length >= 2) {
    themeBtns[0].label = isEn ? 'Light' : 'Светлая';
    themeBtns[1].label = isEn ? 'Dark' : 'Тёмная';
  }
  const posBtns = overlayPosSwitch?.querySelectorAll('md-outlined-segmented-button');
  if (posBtns && posBtns.length >= 2) {
    posBtns[0].label = isEn ? 'Top' : 'Сверху';
    posBtns[1].label = isEn ? 'Bottom' : 'Снизу';
  }
  const aspectBtns = document.querySelectorAll('#xhair-aspect-switch md-outlined-segmented-button');
  if (aspectBtns.length >= 2) {
    aspectBtns[0].label = isEn ? 'Orig.' : 'Ориг.';
    aspectBtns[1].label = '1:1';
  }
  const spinDirBtns = document.querySelectorAll('#xhair-spin-dir-switch md-outlined-segmented-button');
  if (spinDirBtns.length >= 2) {
    spinDirBtns[0].label = isEn ? 'CW' : 'По час.';
    spinDirBtns[1].label = isEn ? 'CCW' : 'Против';
  }
  const holdModeBtns = document.querySelectorAll('#xhair-slot-hold-mode-switch md-outlined-segmented-button');
  if (holdModeBtns.length >= 2) {
    holdModeBtns[0].label = isEn ? 'Hide' : 'Скрывать';
    holdModeBtns[1].label = isEn ? 'Show' : 'Показывать';
  }
  const pivotBtns = document.querySelectorAll('#xhair-layer-spin-pivot-switch md-outlined-segmented-button, #xhair-spin-pivot-switch md-outlined-segmented-button');
  pivotBtns.forEach((btn) => {
    btn.label = btn.dataset.pivot === 'center'
      ? (isEn ? 'Screen center' : 'Центр экрана')
      : (isEn ? 'Image center' : 'Центр картинки');
  });
  const layerSpinDirBtns = document.querySelectorAll('#xhair-layer-spin-dir-switch md-outlined-segmented-button');
  if (layerSpinDirBtns.length >= 2) {
    layerSpinDirBtns[0].label = isEn ? 'CW' : 'По час.';
    layerSpinDirBtns[1].label = isEn ? 'CCW' : 'Против';
  }

  document.querySelectorAll('.preset-card md-switch').forEach((sw) => {
    const status = sw.closest('.preset-card-footer')?.querySelector('.preset-card-status');
    if (status) {
      status.textContent = sw.selected ? (isEn ? 'Enabled' : 'Включено') : isEn ? 'Disabled' : 'Выключено';
    }
  });
  if (isInitialized) syncEditMacro();
}

langSwitch?.querySelectorAll('md-outlined-segmented-button').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (btn.dataset.lang) applyLanguage(btn.dataset.lang);
  });
});

function applyMasterEnabledUI(active) {
  masterEnabled = active;
  localStorage.setItem('stormhub-master-enabled', active ? '1' : '0');
  tabPresets?.classList.toggle('is-master-paused', !active);
  document.body.classList.toggle('macros-paused', !active);
  macroStatusPill?.classList.toggle('is-active', active);
  if (typeof syncDiscordRpc === 'function') syncDiscordRpc();
}

function toggleMasterMacros() {
  const next = !masterEnabled;
  applyMasterEnabledUI(next);
  syncEditMacro();
  showMacroToast(next);
}

function applyEditEnabledUI(enabled) {
  if (!editSwitch) return;
  editSwitch.selected = enabled;
  localStorage.setItem('stormhub-edit-enabled', enabled ? '1' : '0');
  const status = editSwitch.closest('.preset-card-footer')?.querySelector('.preset-card-status');
  if (status) {
    status.textContent = enabled
      ? currentLang === 'en'
        ? 'Enabled'
        : 'Включено'
      : currentLang === 'en'
        ? 'Disabled'
        : 'Выключено';
  }
}

function applyFastLootEnabledUI(enabled) {
  if (!fastLootSwitch) return;
  fastLootSwitch.selected = enabled;
  localStorage.setItem('stormhub-fast-loot-enabled', enabled ? '1' : '0');
  const status = fastLootSwitch.closest('.preset-card-footer')?.querySelector('.preset-card-status');
  if (status) {
    status.textContent = enabled
      ? currentLang === 'en'
        ? 'Enabled'
        : 'Включено'
      : currentLang === 'en'
        ? 'Disabled'
        : 'Выключено';
  }
}

applyMasterEnabledUI(masterEnabled);
if (editSwitch && localStorage.getItem('stormhub-edit-enabled') === '1') {
  applyEditEnabledUI(true);
}
if (fastLootSwitch && localStorage.getItem('stormhub-fast-loot-enabled') === '1') {
  applyFastLootEnabledUI(true);
}

listen('master-macro-toggled', (event) => {
  const active = Boolean(event.payload);
  applyMasterEnabledUI(active);
});

macroStatusPill?.addEventListener('click', toggleMasterMacros);

function syncEditMacro() {
  const enabled = Boolean(editSwitch?.selected);
  localStorage.setItem('stormhub-edit-enabled', enabled ? '1' : '0');
  if (typeof syncDiscordRpc === 'function') syncDiscordRpc();
  const selectKey = editSelectBtn?.textContent?.trim() || 'ЛКМ';
  const editKey = editKeyBtn?.textContent?.trim() || 'G';
  const toggleKey = toggleHotkeyBtn?.textContent?.trim() || 'F8';
  const delayMs = Number(delayInput?.value || 10);
  if (macroStatusKey) macroStatusKey.textContent = toggleKey;
  invoke('update_edit_config', {
    masterEnabled,
    enabled,
    selectKey,
    editKey,
    toggleKey,
    delayMs,
    notificationsEnabled,
    overlayPosition,
    lang: currentLang,
    theme: currentTheme,
    accent: currentAccent,
  }).catch((err) => {
    console.error('Failed to sync edit macro config:', err);
  });
}

function syncFastLootMacro() {
  const enabled = Boolean(fastLootSwitch?.selected);
  localStorage.setItem('stormhub-fast-loot-enabled', enabled ? '1' : '0');
  if (typeof syncDiscordRpc === 'function') syncDiscordRpc();
  const triggerKey = fastLootTriggerBtn?.textContent?.trim() || 'E';
  const lootKey = fastLootKeyBtn?.textContent?.trim() || 'E';
  const delayMs = Number(fastLootDelayInput?.value || 20);
  invoke('update_fast_loot_config', {
    enabled,
    triggerKey,
    lootKey,
    delayMs,
  }).catch((err) => {
    console.error('Failed to sync fast loot macro config:', err);
  });
}

document.querySelectorAll('.preset-card md-switch').forEach((sw) => {
  sw.addEventListener('change', () => {
    const status = sw.closest('.preset-card-footer')?.querySelector('.preset-card-status');
    if (status) {
      const en = currentLang === 'en';
      status.textContent = sw.selected ? (en ? 'Enabled' : 'Включено') : en ? 'Disabled' : 'Выключено';
    }
    if (sw === editSwitch) {
      syncEditMacro();
    } else if (sw === fastLootSwitch) {
      syncFastLootMacro();
    }
  });
});

let expandedCard = null;
let expandedGrid = null;
let cardPlaceholder = null;

function closePresetDetail(instant = false) {
  if (!expandedCard) return;
  const card = expandedCard;
  const grid = expandedGrid;
  const placeholder = cardPlaceholder;
  expandedCard = null;
  expandedGrid = null;
  cardPlaceholder = null;

  if (instant || !placeholder) {
    card.classList.remove('is-expanded', 'is-content-open');
    grid?.classList.remove('has-expanded');
    tabMacros?.classList.remove('macros-tab--expanded');
    card.style.cssText = '';
    placeholder?.remove();
    return;
  }

  card.classList.remove('is-content-open');
  const toRect = placeholder.getBoundingClientRect();
  card.style.transition =
    'left 0.28s cubic-bezier(0.2, 0, 0, 1), top 0.28s cubic-bezier(0.2, 0, 0, 1), width 0.28s cubic-bezier(0.2, 0, 0, 1), height 0.28s cubic-bezier(0.2, 0, 0, 1)';
  card.style.left = `${toRect.left}px`;
  card.style.top = `${toRect.top}px`;
  card.style.width = `${toRect.width}px`;
  card.style.height = `${toRect.height}px`;
  grid?.classList.remove('has-expanded');
  tabMacros?.classList.remove('macros-tab--expanded');

  const onEnd = (e) => {
    if (e.target !== card || e.propertyName !== 'width') return;
    card.removeEventListener('transitionend', onEnd);
    card.classList.remove('is-expanded');
    card.style.cssText = '';
    placeholder.remove();
  };
  card.addEventListener('transitionend', onEnd);
}

function openPresetDetail(card, grid = tabPresets) {
  if (expandedCard || !pageMain || !grid) return;
  expandedCard = card;
  expandedGrid = grid;
  if (grid === macrosList) tabMacros?.classList.add('macros-tab--expanded');

  card.style.transition = 'none';
  card.style.transform = '';
  const fromRect = card.getBoundingClientRect();
  const targetRect = (grid === macrosList && tabMacros ? tabMacros : grid).getBoundingClientRect();

  cardPlaceholder = document.createElement('div');
  cardPlaceholder.className = 'preset-card-placeholder';
  card.parentNode?.insertBefore(cardPlaceholder, card);

  card.classList.add('is-expanded');
  card.style.left = `${fromRect.left}px`;
  card.style.top = `${fromRect.top}px`;
  card.style.width = `${fromRect.width}px`;
  card.style.height = `${fromRect.height}px`;

  // Force layout before starting transition
  card.getBoundingClientRect();

  grid.classList.add('has-expanded');
  card.classList.add('is-content-open');
  card.style.transition =
    'left 0.3s cubic-bezier(0.2, 0, 0, 1), top 0.3s cubic-bezier(0.2, 0, 0, 1), width 0.3s cubic-bezier(0.2, 0, 0, 1), height 0.3s cubic-bezier(0.2, 0, 0, 1)';
  card.style.left = `${targetRect.left}px`;
  card.style.top = `${targetRect.top}px`;
  card.style.width = `${targetRect.width}px`;
  card.style.height = `${targetRect.height}px`;
}

function attachCardInteractions(card, grid) {
  card.querySelector('.btn-preset-back')?.addEventListener('click', (e) => {
    e.stopPropagation();
    closePresetDetail(false);
  });

  card.addEventListener('click', (e) => {
    if (card.classList.contains('is-expanded') || card.classList.contains('preset-card--soon')) return;
    if (e.target instanceof Element && e.target.closest('.preset-card-footer, .btn-del-macro')) {
      return;
    }
    openPresetDetail(card, grid);
  });

  card.addEventListener('mousemove', (e) => {
    if (card.classList.contains('is-expanded') || card.classList.contains('preset-card--soon')) return;
    const rect = card.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    const rotateX = (-y * 3).toFixed(2);
    const rotateY = (x * 3).toFixed(2);
    card.style.transition = 'transform 0.08s ease-out';
    card.style.transform = `perspective(1200px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale(1.015)`;
  });

  card.addEventListener('mouseleave', () => {
    if (card.classList.contains('is-expanded') || card.classList.contains('preset-card--soon')) return;
    card.style.transition = 'transform 0.28s cubic-bezier(0.2, 0, 0, 1)';
    card.style.transform = '';
  });
}

document.querySelectorAll('.preset-card').forEach((card) => {
  attachCardInteractions(card, tabPresets);
});

const delaySlider = document.getElementById('edit-delay-slider');
const delayInput = document.getElementById('edit-delay-input');

function setDelay(val, fromInput = false) {
  const num = Math.max(0, Math.min(9999, Math.round(Number(val) || 0)));
  if (delaySlider) delaySlider.value = Math.min(100, num);
  if (delayInput && !fromInput) delayInput.value = String(num);
  localStorage.setItem('stormhub-edit-delay', String(num));
  syncEditMacro();
}

const savedDelay = localStorage.getItem('stormhub-edit-delay');
setDelay(savedDelay !== null ? savedDelay : 10);

delaySlider?.addEventListener('input', () => {
  setDelay(delaySlider.value);
});

delayInput?.addEventListener('input', () => {
  if (delayInput.value === '') return;
  setDelay(delayInput.value, true);
});

delayInput?.addEventListener('blur', () => {
  setDelay(delayInput.value);
});

const fastLootDelaySlider = document.getElementById('fast-loot-delay-slider');
const fastLootDelayInput = document.getElementById('fast-loot-delay-input');

function setFastLootDelay(val, fromInput = false) {
  const num = Math.max(0, Math.min(9999, Math.round(Number(val) || 0)));
  if (fastLootDelaySlider) fastLootDelaySlider.value = Math.min(100, num);
  if (fastLootDelayInput && !fromInput) fastLootDelayInput.value = String(num);
  localStorage.setItem('stormhub-fast-loot-delay', String(num));
  syncFastLootMacro();
}

const savedFastLootDelay = localStorage.getItem('stormhub-fast-loot-delay');
setFastLootDelay(savedFastLootDelay !== null ? savedFastLootDelay : 20);

fastLootDelaySlider?.addEventListener('input', () => {
  setFastLootDelay(fastLootDelaySlider.value);
});

fastLootDelayInput?.addEventListener('input', () => {
  if (fastLootDelayInput.value === '') return;
  setFastLootDelay(fastLootDelayInput.value, true);
});

fastLootDelayInput?.addEventListener('blur', () => {
  setFastLootDelay(fastLootDelayInput.value);
});

const MOUSE_LABELS = {
  0: 'ЛКМ',
  1: 'СКМ',
  2: 'ПКМ',
  3: 'Mouse4',
  4: 'Mouse5',
};

let listeningBtn = null;

function stopListening() {
  if (!listeningBtn) return;
  const key = listeningBtn.dataset.bind;
  listeningBtn.textContent = localStorage.getItem(`stormhub-bind-${key}`) || listeningBtn.dataset.prevLabel || 'Не задано';
  listeningBtn.classList.remove('is-listening');
  listeningBtn = null;
}

function saveBind(btn, label) {
  const key = btn.dataset.bind;
  if (key === 'xhair-slot-active' && typeof setActiveCrosshairSlotKey === 'function') {
    btn.textContent = label;
    btn.classList.remove('is-listening');
    listeningBtn = null;
    setActiveCrosshairSlotKey(label);
    return;
  }
  if (key === 'xhair-slot-hold' && typeof setActiveCrosshairSlotHoldKey === 'function') {
    btn.textContent = label;
    btn.classList.remove('is-listening');
    listeningBtn = null;
    setActiveCrosshairSlotHoldKey(label);
    return;
  }
  if (key === 'xhair-toggle' && typeof setCrosshairToggleKey === 'function') {
    btn.textContent = label;
    btn.classList.remove('is-listening');
    listeningBtn = null;
    setCrosshairToggleKey(label);
    return;
  }
  localStorage.setItem(`stormhub-bind-${key}`, label);
  btn.textContent = label;
  btn.classList.remove('is-listening');
  listeningBtn = null;
  syncEditMacro();
  syncFastLootMacro();
}

function clearBind(btn) {
  const key = btn.dataset.bind;
  if (!key) return;
  if (listeningBtn === btn) {
    btn.classList.remove('is-listening');
    listeningBtn = null;
  }
  btn.textContent = '—';
  if (key === 'xhair-slot-active' && typeof setActiveCrosshairSlotKey === 'function') {
    setActiveCrosshairSlotKey('');
    return;
  }
  if (key === 'xhair-slot-hold' && typeof setActiveCrosshairSlotHoldKey === 'function') {
    setActiveCrosshairSlotHoldKey('');
    return;
  }
  if (key === 'xhair-toggle' && typeof setCrosshairToggleKey === 'function') {
    setCrosshairToggleKey('');
    return;
  }
  localStorage.removeItem(`stormhub-bind-${key}`);
  syncEditMacro();
  syncFastLootMacro();
}

function setupBindButton(btn) {
  const key = btn.dataset.bind;
  const saved = localStorage.getItem(`stormhub-bind-${key}`);
  if (saved) btn.textContent = saved;

  btn.addEventListener('mousedown', (e) => {
    if (e.button === 1 && !listeningBtn) {
      e.preventDefault();
      e.stopPropagation();
      clearBind(btn);
    }
  });

  btn.addEventListener('auxclick', (e) => {
    if (e.button === 1) {
      e.preventDefault();
      e.stopPropagation();
    }
  });

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (listeningBtn === btn) {
      stopListening();
      return;
    }
    stopListening();
    listeningBtn = btn;
    btn.dataset.prevLabel = btn.textContent;
    btn.textContent = '...';
    btn.classList.add('is-listening');
  });
}

document.querySelectorAll('.bind-btn').forEach(setupBindButton);

function formatKeyCode(e) {
  if (e.code.startsWith('Key')) return e.code.slice(3);
  if (e.code.startsWith('Digit')) return e.code.slice(5);
  if (e.code === 'Space') return 'Space';
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') return 'Shift';
  if (e.code === 'ControlLeft' || e.code === 'ControlRight') return 'Ctrl';
  if (e.code === 'AltLeft' || e.code === 'AltRight') return 'Alt';
  if (/^F\d{1,2}$/.test(e.code)) return e.code;
  const map = {
    Tab: 'Tab',
    Enter: 'Enter',
    CapsLock: 'CapsLock',
    Backspace: 'Backspace',
    Backquote: '`',
    Minus: '-',
    Equal: '=',
    BracketLeft: '[',
    BracketRight: ']',
    Backslash: '\\',
    Semicolon: ';',
    Quote: "'",
    Comma: ',',
    Period: '.',
    Slash: '/',
  };
  return map[e.code] || e.code;
}

let comboKeys = [];
let comboPressed = new Set();

function resetComboCapture() {
  comboKeys = [];
  comboPressed.clear();
}

function addComboKey(label) {
  if (!listeningBtn || !label) return;
  if (!comboKeys.includes(label) && comboKeys.length < 3) {
    comboKeys.push(label);
    listeningBtn.textContent = comboKeys.join(' + ');
  }
  comboPressed.add(label);
}

function commitComboCapture() {
  if (!listeningBtn || comboKeys.length === 0) return;
  const result = comboKeys.join(' + ');
  resetComboCapture();
  saveBind(listeningBtn, result);
}

window.addEventListener(
  'keydown',
  (e) => {
    if (e.code === 'F10') {
      e.preventDefault();
    }
    if (!listeningBtn) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape' || e.code === 'Escape') {
      resetComboCapture();
      stopListening();
      return;
    }
    if (e.repeat) return;
    addComboKey(formatKeyCode(e));
  },
  true,
);

window.addEventListener(
  'keyup',
  (e) => {
    if (!listeningBtn) return;
    e.preventDefault();
    e.stopPropagation();
    if (comboKeys.length > 0) {
      commitComboCapture();
    }
  },
  true,
);

window.addEventListener(
  'mousedown',
  (e) => {
    if (!listeningBtn) return;
    if (e.target instanceof Element && e.target.closest('.bind-btn') === listeningBtn) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    const label = MOUSE_LABELS[e.button] || `Mouse${e.button + 1}`;
    addComboKey(label);
  },
  true,
);

window.addEventListener(
  'mouseup',
  (e) => {
    if (!listeningBtn) return;
    if (e.target instanceof Element && e.target.closest('.bind-btn') === listeningBtn && comboKeys.length === 0) {
      return;
    }
    if (comboKeys.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      commitComboCapture();
    }
  },
  true,
);

applyLanguage(currentLang);
isInitialized = true;
syncEditMacro();
syncFastLootMacro();

const btnAddMacro = document.getElementById('btn-add-macro');
const macrosList = document.getElementById('macros-list');
const macrosEmptyState = document.getElementById('macros-empty-state');
let customMacros = JSON.parse(localStorage.getItem('stormhub-custom-macros') || '[]');

function attachHorizontalMomentumScroll(el) {
  if (!el) return;
  let targetScrollLeft = el.scrollLeft;
  let scrollRafId = 0;
  let momentumRafId = 0;
  let velocity = 0;

  const stopAnimations = () => {
    if (scrollRafId) {
      cancelAnimationFrame(scrollRafId);
      scrollRafId = 0;
    }
    if (momentumRafId) {
      cancelAnimationFrame(momentumRafId);
      momentumRafId = 0;
    }
  };

  const stepSmoothScroll = () => {
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    targetScrollLeft = Math.max(0, Math.min(maxScroll, targetScrollLeft));
    const current = el.scrollLeft;
    const diff = targetScrollLeft - current;
    if (Math.abs(diff) < 0.5) {
      el.scrollLeft = targetScrollLeft;
      scrollRafId = 0;
      return;
    }
    el.scrollLeft = current + diff * 0.18;
    scrollRafId = requestAnimationFrame(stepSmoothScroll);
  };

  const startMomentum = (initialVelocity) => {
    let lastTs = performance.now();
    velocity = initialVelocity;
    const tick = (now) => {
      const dt = Math.min(32, Math.max(1, now - lastTs));
      lastTs = now;
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      const next = el.scrollLeft + velocity * dt;
      if (next <= 0 || next >= maxScroll) {
        el.scrollLeft = Math.max(0, Math.min(maxScroll, next));
        velocity = 0;
        momentumRafId = 0;
        return;
      }
      el.scrollLeft = next;
      velocity *= Math.pow(0.935, dt / 16.667);
      if (Math.abs(velocity) < 0.02) {
        momentumRafId = 0;
        return;
      }
      momentumRafId = requestAnimationFrame(tick);
    };
    momentumRafId = requestAnimationFrame(tick);
  };

  el.addEventListener('wheel', (e) => {
    if (el.classList.contains('has-expanded')) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    if (maxScroll <= 0) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.preventDefault();
      if (momentumRafId) {
        cancelAnimationFrame(momentumRafId);
        momentumRafId = 0;
      }
      if (!scrollRafId) targetScrollLeft = el.scrollLeft;
      targetScrollLeft = Math.max(0, Math.min(maxScroll, targetScrollLeft + e.deltaY * 1.15));
      if (!scrollRafId) scrollRafId = requestAnimationFrame(stepSmoothScroll);
    }
  }, { passive: false });

  let dragActive = false;
  let dragMoved = false;
  let dragStartX = 0;
  let dragStartScroll = 0;
  let lastMoveX = 0;
  let lastMoveTs = 0;
  let dragVelocity = 0;

  const finishDrag = (applyMomentum) => {
    if (!dragActive) return;
    dragActive = false;
    el.classList.remove('is-dragging');
    if (dragMoved) {
      if (applyMomentum) {
        const idleMs = performance.now() - lastMoveTs;
        const launchV = idleMs > 90 ? 0 : Math.max(-3.2, Math.min(3.2, dragVelocity));
        if (Math.abs(launchV) > 0.04) {
          startMomentum(launchV);
        }
      }
      const blockClick = (ev) => {
        ev.stopPropagation();
        ev.preventDefault();
      };
      el.addEventListener('click', blockClick, { capture: true, once: true });
      setTimeout(() => el.removeEventListener('click', blockClick, { capture: true }), 0);
    }
    dragMoved = false;
  };

  el.addEventListener('dragstart', (e) => {
    if (dragActive) e.preventDefault();
  });

  document.addEventListener('selectstart', (e) => {
    if (dragActive) e.preventDefault();
  });

  el.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    if (el.classList.contains('has-expanded')) return;
    if (el.scrollWidth <= el.clientWidth) return;
    if (e.target instanceof Element && e.target.closest('button, input, textarea, select, a, label, md-switch, md-outlined-button, md-icon-button, .custom-mode-dropdown, .custom-macro-top-actions, [draggable="true"]')) return;
    stopAnimations();
    dragActive = true;
    dragMoved = false;
    dragStartX = e.clientX;
    dragStartScroll = el.scrollLeft;
    lastMoveX = e.clientX;
    lastMoveTs = performance.now();
    dragVelocity = 0;
  });

  window.addEventListener('mousemove', (e) => {
    if (!dragActive) return;
    if ((e.buttons & 1) === 0) {
      finishDrag(false);
      return;
    }
    const now = performance.now();
    const dx = e.clientX - dragStartX;
    if (!dragMoved && Math.abs(dx) > 5) {
      dragMoved = true;
      el.classList.add('is-dragging');
      window.getSelection()?.removeAllRanges();
    }
    if (!dragMoved) return;
    const dt = Math.max(1, now - lastMoveTs);
    const instantV = -(e.clientX - lastMoveX) / dt;
    dragVelocity = dragVelocity * 0.35 + instantV * 0.65;
    lastMoveX = e.clientX;
    lastMoveTs = now;
    el.scrollLeft = dragStartScroll - dx;
  });

  window.addEventListener('mouseup', () => finishDrag(true));
  window.addEventListener('blur', () => finishDrag(false));
}

attachHorizontalMomentumScroll(macrosList);
attachHorizontalMomentumScroll(document.getElementById('fconfig-tab-configs'));
attachHorizontalMomentumScroll(document.getElementById('fconfig-tab-res'));

// Global vertical phone-like drag scrolling on empty space for any scrollable tab/panel
(function initGlobalVerticalMomentumScroll() {
  let activeEl = null;
  let momentumRafId = 0;
  let momentumEl = null;
  let velocity = 0;

  const stopMomentum = () => {
    if (momentumRafId) {
      cancelAnimationFrame(momentumRafId);
      momentumRafId = 0;
    }
    momentumEl = null;
  };

  const startMomentum = (el, initialVelocity) => {
    let lastTs = performance.now();
    momentumEl = el;
    velocity = initialVelocity;
    const tick = (now) => {
      if (!momentumEl) {
        momentumRafId = 0;
        return;
      }
      const dt = Math.min(32, Math.max(1, now - lastTs));
      lastTs = now;
      const maxScroll = Math.max(0, momentumEl.scrollHeight - momentumEl.clientHeight);
      const next = momentumEl.scrollTop + velocity * dt;
      if (next <= 0 || next >= maxScroll) {
        momentumEl.scrollTop = Math.max(0, Math.min(maxScroll, next));
        velocity = 0;
        momentumEl = null;
        momentumRafId = 0;
        return;
      }
      momentumEl.scrollTop = next;
      velocity *= Math.pow(0.935, dt / 16.667);
      if (Math.abs(velocity) < 0.02) {
        momentumEl = null;
        momentumRafId = 0;
        return;
      }
      momentumRafId = requestAnimationFrame(tick);
    };
    momentumRafId = requestAnimationFrame(tick);
  };

  const findScrollableY = (start) => {
    let el = start instanceof Element ? start : null;
    while (el && el !== document.documentElement) {
      // Skip containers handled by horizontal drag scrolling
      if (el.id === 'macros-list' || el.id === 'fconfig-tab-configs' || el.id === 'fconfig-tab-res') {
        return null;
      }
      const style = window.getComputedStyle(el);
      const overflowY = style.overflowY;
      if ((overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 2) {
        return el;
      }
      el = el.parentElement || (el.getRootNode && el.getRootNode().host) || null;
    }
    return null;
  };

  window.addEventListener('wheel', stopMomentum, { passive: true });

  let dragActive = false;
  let dragMoved = false;
  let dragStartY = 0;
  let dragStartScroll = 0;
  let lastMoveY = 0;
  let lastMoveTs = 0;
  let dragVelocity = 0;

  const finishDrag = (applyMomentum) => {
    if (!dragActive || !activeEl) return;
    const scroller = activeEl;
    activeEl = null;
    dragActive = false;
    scroller.classList.remove('is-dragging');
    if (dragMoved) {
      if (applyMomentum) {
        const idleMs = performance.now() - lastMoveTs;
        const launchV = idleMs > 90 ? 0 : Math.max(-3.2, Math.min(3.2, dragVelocity));
        if (Math.abs(launchV) > 0.04) {
          startMomentum(scroller, launchV);
        }
      }
      const blockClick = (ev) => {
        ev.stopPropagation();
        ev.preventDefault();
      };
      scroller.addEventListener('click', blockClick, { capture: true, once: true });
      setTimeout(() => scroller.removeEventListener('click', blockClick, { capture: true }), 0);
    }
    dragMoved = false;
  };

  document.addEventListener('dragstart', (e) => {
    if (dragActive) e.preventDefault();
  });

  document.addEventListener('selectstart', (e) => {
    if (dragActive) e.preventDefault();
  });

  document.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    if (e.target instanceof Element && e.target.closest('button, input, textarea, select, a, md-switch, md-outlined-button, md-filled-button, md-icon-button, md-slider, md-outlined-segmented-button-set, .custom-mode-dropdown, .custom-mode-menu, .titlebar, .sidebar, #xhair-layers-list, .xhair-layer-row, [draggable="true"]')) return;
    const scroller = findScrollableY(e.target);
    if (!scroller) return;
    stopMomentum();
    activeEl = scroller;
    dragActive = true;
    dragMoved = false;
    dragStartY = e.clientY;
    dragStartScroll = scroller.scrollTop;
    lastMoveY = e.clientY;
    lastMoveTs = performance.now();
    dragVelocity = 0;
  });

  window.addEventListener('mousemove', (e) => {
    if (!dragActive || !activeEl) return;
    if ((e.buttons & 1) === 0) {
      finishDrag(false);
      return;
    }
    const now = performance.now();
    const dy = e.clientY - dragStartY;
    if (!dragMoved && Math.abs(dy) > 5) {
      dragMoved = true;
      activeEl.classList.add('is-dragging');
      window.getSelection()?.removeAllRanges();
    }
    if (!dragMoved) return;
    const dt = Math.max(1, now - lastMoveTs);
    const instantV = -(e.clientY - lastMoveY) / dt;
    dragVelocity = dragVelocity * 0.35 + instantV * 0.65;
    lastMoveY = e.clientY;
    lastMoveTs = now;
    activeEl.scrollTop = dragStartScroll - dy;
  });

  window.addEventListener('mouseup', () => finishDrag(true));
  window.addEventListener('blur', () => finishDrag(false));
})();

function formatKeyLabel(key, isEn = currentLang === 'en') {
  if (!key) return isEn ? 'LMB' : 'ЛКМ';
  if (isEn) {
    if (key === 'ЛКМ') return 'LMB';
    if (key === 'ПКМ') return 'RMB';
    if (key === 'СКМ') return 'MMB';
  } else {
    if (key === 'LMB') return 'ЛКМ';
    if (key === 'RMB') return 'ПКМ';
    if (key === 'MMB') return 'СКМ';
  }
  return key;
}

let appStore = null;

function syncCustomMacrosToBackend() {
  localStorage.setItem('stormhub-custom-macros', JSON.stringify(customMacros));
  appStore?.set('customMacros', customMacros).catch(() => {});
  invoke('update_custom_macros', { macros: customMacros }).catch((e) => console.error('update_custom_macros:', e));
  if (typeof syncDiscordRpc === 'function') syncDiscordRpc();
}

let isShiftHeld = false;
window.addEventListener('keydown', (e) => {
  if (e.key === 'Shift') isShiftHeld = true;
}, true);
window.addEventListener('keyup', (e) => {
  if (e.key === 'Shift') isShiftHeld = false;
}, true);
window.addEventListener('blur', () => {
  isShiftHeld = false;
});

function showDeleteConfirm(itemName, kind = 'macro') {
  if (isShiftHeld) return Promise.resolve(true);
  return new Promise((resolve) => {
    const isEn = currentLang === 'en';
    const titleText =
      kind === 'preset'
        ? (isEn ? 'Delete preset?' : 'Удалить пресет?')
        : kind === 'profile'
          ? (isEn ? 'Delete profile?' : 'Удалить набор?')
          : kind === 'config'
            ? (isEn ? 'Delete config?' : 'Удалить конфиг?')
            : kind === 'resolution'
              ? (isEn ? 'Delete resolution?' : 'Удалить разрешение?')
              : (isEn ? 'Delete macro?' : 'Удалить макрос?');
    const overlay = document.createElement('div');
    overlay.className = 'confirm-overlay';
    overlay.innerHTML = `
      <div class="confirm-dialog" role="dialog" aria-modal="true">
        <div class="confirm-title">${titleText}</div>
        <div class="confirm-desc">${
          isEn
            ? `Are you sure you want to delete "${String(itemName).replace(/</g, '&lt;')}"?`
            : `Вы уверены, что хотите удалить «${String(itemName).replace(/</g, '&lt;')}»?`
        }</div>
        <div class="confirm-hint">${
          isEn
            ? 'Tip: hold Shift to delete without confirmation'
            : 'Совет: удерживайте Shift, чтобы удалять без подтверждения'
        }</div>
        <div class="confirm-actions">
          <button type="button" class="confirm-btn confirm-btn-cancel">${isEn ? 'Cancel' : 'Отмена'}</button>
          <button type="button" class="confirm-btn confirm-btn-delete">${isEn ? 'Delete' : 'Удалить'}</button>
        </div>
      </div>
    `;

    const close = (result) => {
      overlay.classList.remove('is-open');
      setTimeout(() => overlay.remove(), 160);
      document.removeEventListener('keydown', onKey);
      resolve(result);
    };

    const onKey = (e) => {
      if (e.key === 'Escape') close(false);
      if (e.key === 'Enter') {
        e.preventDefault();
        close(true);
      }
    };
    document.addEventListener('keydown', onKey);

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) close(false);
    });
    overlay.querySelector('.confirm-btn-cancel')?.addEventListener('click', () => close(false));
    overlay.querySelector('.confirm-btn-delete')?.addEventListener('click', () => close(true));

    document.body.appendChild(overlay);
    void overlay.offsetWidth;
    requestAnimationFrame(() => overlay.classList.add('is-open'));
  });
}

function encodeMacroCode(macro) {
  const payload = {
    name: macro.name,
    desc: macro.desc || '',
    trigger: macro.trigger || 'F',
    mode: macro.mode || 'once',
    repeatCount: macro.repeatCount ?? 3,
    cyclePause: macro.cyclePause ?? 0,
    actions: Array.isArray(macro.actions) ? macro.actions : [],
  };
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return 'STORMHUB1:' + btoa(bin);
}

function decodeMacroCode(raw) {
  const trimmed = (raw || '').trim();
  const base64 = trimmed.startsWith('STORMHUB1:') ? trimmed.slice(10) : trimmed;
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const obj = JSON.parse(new TextDecoder().decode(bytes));
  if (!obj || typeof obj !== 'object' || !Array.isArray(obj.actions)) {
    throw new Error('Invalid macro');
  }
  return {
    name: String(obj.name || 'Macro'),
    desc: obj.desc ? String(obj.desc) : '',
    enabled: false,
    trigger: String(obj.trigger || 'F'),
    mode: ['once', 'hold', 'toggle', 'repeat'].includes(obj.mode) ? obj.mode : 'once',
    repeatCount: Math.max(1, Math.min(999, Number(obj.repeatCount) || 3)),
    cyclePause: Math.max(0, Math.min(9999, Number(obj.cyclePause) || 0)),
    actions: obj.actions,
  };
}

function showPasteMacroDialog() {
  return new Promise((resolve) => {
    const isEn = currentLang === 'en';
    const overlay = document.createElement('div');
    overlay.className = 'confirm-overlay';
    overlay.innerHTML = `
      <div class="confirm-dialog" role="dialog" aria-modal="true">
        <div class="confirm-title">${isEn ? 'Paste macro' : 'Вставить макрос'}</div>
        <div class="confirm-desc">${isEn ? 'Paste the exported macro code below' : 'Вставьте скопированный код макроса'}</div>
        <input type="text" class="paste-code-input" placeholder="STORMHUB1:..." />
        <div class="paste-code-error" hidden>${isEn ? 'Invalid macro code' : 'Неверный код макроса'}</div>
        <div class="confirm-actions">
          <button type="button" class="confirm-btn confirm-btn-cancel">${isEn ? 'Cancel' : 'Отмена'}</button>
          <button type="button" class="confirm-btn confirm-btn-primary">${isEn ? 'Import' : 'Вставить'}</button>
        </div>
      </div>
    `;

    const input = overlay.querySelector('.paste-code-input');
    const errEl = overlay.querySelector('.paste-code-error');

    const close = (result) => {
      overlay.classList.remove('is-open');
      setTimeout(() => overlay.remove(), 160);
      document.removeEventListener('keydown', onKey);
      resolve(result);
    };

    const submit = () => {
      try {
        const parsed = decodeMacroCode(input?.value || '');
        close(parsed);
      } catch {
        if (errEl) errEl.hidden = false;
      }
    };

    const onKey = (e) => {
      if (e.key === 'Escape') close(null);
      if (e.key === 'Enter') submit();
    };
    document.addEventListener('keydown', onKey);

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) close(null);
    });
    overlay.querySelector('.confirm-btn-cancel')?.addEventListener('click', () => close(null));
    overlay.querySelector('.confirm-btn-primary')?.addEventListener('click', submit);

    document.body.appendChild(overlay);
    requestAnimationFrame(() => {
      overlay.classList.add('is-open');
      input?.focus();
    });
  });
}

function renderCustomMacros() {
  if (!macrosList || !macrosEmptyState) return;
  macrosList.querySelectorAll('.custom-macro-card, .add-macro-card').forEach((el) => el.remove());
  macrosEmptyState.hidden = true;
  const isEn = currentLang === 'en';

  customMacros.forEach((m, idx) => {
    const bindTrigger = m.trigger || '';
    const mode = m.mode || 'once';
    const repeatCount = m.repeatCount ?? 3;
    const cyclePause = m.cyclePause ?? 0;
    const descText = m.desc?.trim() || (isEn ? 'Custom macro' : 'Пользовательский макрос');
    const card = document.createElement('article');
    card.className = 'custom-macro-card';
    card.innerHTML = `
      <div class="preset-card-top">
        <div class="preset-back-wrap">
          <md-icon-button class="btn-preset-back" aria-label="Back">
            <span class="material-symbols-rounded">arrow_back</span>
          </md-icon-button>
        </div>
        <div class="preset-card-head">
          <div class="preset-card-title-row">
            <input class="preset-card-title custom-title-inline" type="text" value="${m.name.replace(/"/g, '&quot;')}" />
            <div class="custom-macro-top-actions">
              <md-icon-button class="btn-copy-macro" aria-label="Copy">
                <span class="material-symbols-rounded">content_copy</span>
              </md-icon-button>
              <md-icon-button class="btn-del-macro" aria-label="Delete">
                <span class="material-symbols-rounded">delete</span>
              </md-icon-button>
            </div>
          </div>
          <input class="preset-card-desc custom-desc-inline" type="text" placeholder="${isEn ? 'Custom macro' : 'Пользовательский макрос'}" value="${(m.desc ?? '').replace(/"/g, '&quot;')}" />
        </div>
      </div>
      <div class="preset-card-body">
        <div class="preset-settings">
          <div class="preset-setting-row custom-macro-main-row">
            <div class="custom-macro-controls">
              <div class="custom-control-group">
                <div class="custom-control-label">${isEn ? 'Trigger key' : 'Клавиша запуска'}</div>
                <md-outlined-button class="bind-btn custom-bind-trigger" data-bind="custom-${idx}-trigger">${bindTrigger ? formatKeyLabel(bindTrigger) : '—'}</md-outlined-button>
              </div>
              <div class="custom-control-group">
                <div class="custom-control-label">${isEn ? 'Mode' : 'Режим'}</div>
                <div class="custom-mode-wrap">
                  <div class="custom-mode-dropdown">
                    <md-outlined-button class="bind-btn custom-mode-btn" type="button">
                      <span class="custom-mode-btn-label">${
                        mode === 'hold'
                          ? isEn ? 'Hold' : 'Пока держишь'
                          : mode === 'toggle'
                          ? isEn ? 'Toggle' : 'Вкл/выкл по нажатию'
                          : mode === 'repeat'
                          ? isEn ? 'Repeat N times' : 'Повторить N раз'
                          : isEn ? 'Once' : 'Один раз'
                      }</span>
                    </md-outlined-button>
                    <div class="custom-mode-menu" hidden>
                      <button type="button" class="custom-mode-option ${mode === 'once' ? 'active' : ''}" data-value="once">${isEn ? 'Once' : 'Один раз'}</button>
                      <button type="button" class="custom-mode-option ${mode === 'hold' ? 'active' : ''}" data-value="hold">${isEn ? 'Hold' : 'Пока держишь'}</button>
                      <button type="button" class="custom-mode-option ${mode === 'toggle' ? 'active' : ''}" data-value="toggle">${isEn ? 'Toggle' : 'Вкл/выкл по нажатию'}</button>
                      <button type="button" class="custom-mode-option ${mode === 'repeat' ? 'active' : ''}" data-value="repeat">${isEn ? 'Repeat N times' : 'Повторить N раз'}</button>
                    </div>
                  </div>
                  <input class="custom-repeat-input ${mode === 'repeat' ? 'is-visible' : ''}" type="number" min="1" max="999" value="${repeatCount}" />
                </div>
              </div>
            </div>
          </div>
          <div class="custom-cycle-pause-wrap ${mode === 'toggle' || mode === 'repeat' ? 'is-visible' : ''}">
            <div class="preset-setting-divider"></div>
            <div class="preset-setting-row">
              <div class="settings-label">
                <div class="settings-label-title">${isEn ? 'Cycle pause' : 'Пауза между циклами'}</div>
                <div class="settings-label-desc">${isEn ? 'Delay between macro cycles' : 'Задержка между повторениями цикла'}</div>
              </div>
              <div class="delay-control">
                <md-slider class="custom-cycle-slider" min="0" max="1000" step="10" value="${Math.min(1000, cyclePause)}" labeled></md-slider>
                <label class="delay-input-box">
                  <input class="delay-input custom-cycle-input" type="number" min="0" max="9999" value="${cyclePause}" />
                  <span>${isEn ? 'ms' : 'мс'}</span>
                </label>
              </div>
            </div>
          </div>
        </div>
        <div class="custom-actions-section">
          <div class="custom-actions-header">
            <div class="settings-label-title">${isEn ? 'Actions' : 'Действия'}</div>
            <div class="custom-add-action-dropdown">
              <md-filled-button class="btn-add-action" type="button">
                <span class="material-symbols-rounded" slot="icon">add</span>
                ${isEn ? 'Add action' : 'Добавить действие'}
              </md-filled-button>
              <div class="custom-mode-menu custom-action-menu" hidden>
                <button type="button" class="custom-mode-option" data-action-type="click">${isEn ? 'Press' : 'Нажать'}</button>
                <button type="button" class="custom-mode-option" data-action-type="hold">${isEn ? 'Hold' : 'Зажать'}</button>
                <button type="button" class="custom-mode-option" data-action-type="release">${isEn ? 'Release' : 'Отпустить'}</button>
                <button type="button" class="custom-mode-option" data-action-type="wait">${isEn ? 'Wait' : 'Подождать'}</button>
                <button type="button" class="custom-mode-option" data-action-type="random_wait">${isEn ? 'Random wait' : 'Случайная пауза'}</button>
                <button type="button" class="custom-mode-option" data-action-type="scroll">${isEn ? 'Scroll' : 'Колесо мыши'}</button>
                <button type="button" class="custom-mode-option" data-action-type="move_mouse">${isEn ? 'Move mouse' : 'Сдвиг мыши'}</button>
                <button type="button" class="custom-mode-option" data-action-type="type_text">${isEn ? 'Type text' : 'Ввод текста'}</button>
              </div>
            </div>
          </div>
          <div class="custom-actions-field"></div>
        </div>
      </div>
      <div class="preset-card-footer">
        <span class="preset-card-status">${m.enabled ? (isEn ? 'Enabled' : 'Включено') : isEn ? 'Disabled' : 'Выключено'}</span>
        <md-switch ${m.enabled ? 'selected' : ''}></md-switch>
      </div>
    `;

    attachCardInteractions(card, macrosList);

    card.querySelector('.btn-copy-macro')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      const btn = e.currentTarget;
      const icon = btn.querySelector('.material-symbols-rounded');
      try {
        await navigator.clipboard.writeText(encodeMacroCode(m));
        if (icon) {
          icon.textContent = 'check';
          setTimeout(() => {
            icon.textContent = 'content_copy';
          }, 1500);
        }
      } catch (err) {
        console.error('Copy failed:', err);
      }
    });

    card.querySelector('.btn-del-macro')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      e.currentTarget.blur();
      if (!(await showDeleteConfirm(m.name))) return;
      if (expandedCard === card) closePresetDetail(true);
      customMacros.splice(idx, 1);
      syncCustomMacrosToBackend();
      renderCustomMacros();
    });

    card.querySelector('md-switch')?.addEventListener('change', (e) => {
      customMacros[idx].enabled = e.target.selected;
      syncCustomMacrosToBackend();
      const st = card.querySelector('.preset-card-status');
      if (st) st.textContent = e.target.selected ? (isEn ? 'Enabled' : 'Включено') : isEn ? 'Disabled' : 'Выключено';
    });

    const titleInput = card.querySelector('.custom-title-inline');
    titleInput?.addEventListener('click', (e) => e.stopPropagation());
    titleInput?.addEventListener('input', () => {
      customMacros[idx].name = titleInput.value || (isEn ? `Macro ${idx + 1}` : `Макрос ${idx + 1}`);
      syncCustomMacrosToBackend();
    });

    const descInput = card.querySelector('.custom-desc-inline');
    descInput?.addEventListener('click', (e) => e.stopPropagation());
    descInput?.addEventListener('input', () => {
      const def = isEn ? 'Custom macro' : 'Пользовательский макрос';
      customMacros[idx].desc = descInput.value === def ? '' : descInput.value;
      syncCustomMacrosToBackend();
    });

    card.querySelectorAll('.custom-bind-trigger').forEach((btn) => {
      setupBindButton(btn);
      const curTrigger = bindTrigger ? formatKeyLabel(bindTrigger, isEn) : '—';
      btn.textContent = curTrigger;
      localStorage.setItem(`stormhub-bind-${btn.dataset.bind}`, curTrigger);
      new MutationObserver(() => {
        const val = btn.textContent?.trim();
        if (!val || val === '...' || val.includes('...')) return;
        if (val === '—') {
          customMacros[idx].trigger = '';
          syncCustomMacrosToBackend();
          return;
        }
        const formatted = formatKeyLabel(val, currentLang === 'en');
        if (formatted !== val) {
          btn.textContent = formatted;
          return;
        }
        customMacros[idx].trigger = val;
        syncCustomMacrosToBackend();
      }).observe(btn, { childList: true, characterData: true, subtree: true });
    });

    const modeDropdown = card.querySelector('.custom-mode-dropdown');
    const modeBtn = card.querySelector('.custom-mode-btn');
    const modeBtnLabel = card.querySelector('.custom-mode-btn-label');
    const modeMenu = card.querySelector('.custom-mode-menu');
    const repeatInput = card.querySelector('.custom-repeat-input');
    const cyclePauseWrap = card.querySelector('.custom-cycle-pause-wrap');
    const cycleSlider = card.querySelector('.custom-cycle-slider');
    const cycleInput = card.querySelector('.custom-cycle-input');

    modeBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = modeMenu?.hidden;
      document.querySelectorAll('.custom-mode-menu').forEach((m) => {
        m.hidden = true;
      });
      if (modeMenu) modeMenu.hidden = !willOpen;
    });

    modeMenu?.querySelectorAll('.custom-mode-option').forEach((opt) => {
      opt.addEventListener('click', (e) => {
        e.stopPropagation();
        const val = opt.dataset.value;
        customMacros[idx].mode = val;
        syncCustomMacrosToBackend();

        if (modeBtn && modeBtnLabel) {
          const prevWidth = modeBtn.getBoundingClientRect().width;
          modeBtn.style.width = `${prevWidth}px`;
          modeBtnLabel.textContent = opt.textContent;
          modeBtn.style.width = 'auto';
          const targetWidth = modeBtn.getBoundingClientRect().width;
          modeBtn.style.width = `${prevWidth}px`;
          void modeBtn.offsetWidth;
          requestAnimationFrame(() => {
            modeBtn.style.width = `${targetWidth}px`;
          });
        }

        modeMenu.querySelectorAll('.custom-mode-option').forEach((o) => o.classList.toggle('active', o === opt));
        modeMenu.hidden = true;
        if (repeatInput) repeatInput.classList.toggle('is-visible', val === 'repeat');
        if (cyclePauseWrap) cyclePauseWrap.classList.toggle('is-visible', val === 'toggle' || val === 'repeat');
      });
    });

    const updateCyclePause = (val, fromInput = false) => {
      const num = Math.max(0, Math.min(9999, Math.round(Number(val) || 0)));
      customMacros[idx].cyclePause = num;
      syncCustomMacrosToBackend();
      if (cycleSlider) cycleSlider.value = Math.min(1000, num);
      if (cycleInput && !fromInput) cycleInput.value = String(num);
    };
    cycleSlider?.addEventListener('input', () => updateCyclePause(cycleSlider.value));
    cycleInput?.addEventListener('input', () => {
      if (cycleInput.value !== '') updateCyclePause(cycleInput.value, true);
    });
    cycleInput?.addEventListener('blur', () => updateCyclePause(cycleInput.value));

    const addActionDropdown = card.querySelector('.custom-add-action-dropdown');
    const addActionBtn = card.querySelector('.btn-add-action');
    const actionMenu = card.querySelector('.custom-action-menu');
    const actionsField = card.querySelector('.custom-actions-field');

    const actionTypeLabels = {
      click: isEn ? 'Press' : 'Нажать',
      hold: isEn ? 'Hold' : 'Зажать',
      release: isEn ? 'Release' : 'Отпустить',
      wait: isEn ? 'Wait' : 'Подождать',
      random_wait: isEn ? 'Random wait' : 'Случайная пауза',
      scroll: isEn ? 'Scroll' : 'Колесо мыши',
      move_mouse: isEn ? 'Move mouse' : 'Сдвиг мыши',
      type_text: isEn ? 'Type text' : 'Ввод текста',
    };

    const renderMacroActions = () => {
      if (!actionsField) return;
      const actions = m.actions || [];
      actionsField.innerHTML = '';
      if (actions.length === 0) {
        actionsField.innerHTML = `<div class="custom-actions-empty">${isEn ? 'No actions yet' : 'Пока нет действий'}</div>`;
        return;
      }

      actions.forEach((act, aIdx) => {
        const row = document.createElement('div');
        row.className = 'custom-action-item';
        const controlHtml =
          act.type === 'wait'
            ? `<label class="delay-input-box">
                <input class="delay-input custom-action-wait" type="number" min="0" max="99999" value="${act.ms ?? 50}" />
                <span>${isEn ? 'ms' : 'мс'}</span>
              </label>`
            : act.type === 'random_wait'
            ? `<label class="delay-input-box">
                <input class="delay-input custom-action-min" type="number" min="0" max="99999" value="${act.minMs ?? 20}" />
                <span>–</span>
                <input class="delay-input custom-action-max" type="number" min="0" max="99999" value="${act.maxMs ?? 60}" />
                <span>${isEn ? 'ms' : 'мс'}</span>
              </label>`
            : act.type === 'scroll'
            ? `<md-outlined-button class="bind-btn custom-scroll-dir" type="button">${
                act.dir === 'down' ? (isEn ? 'Down' : 'Вниз') : isEn ? 'Up' : 'Вверх'
              }</md-outlined-button>
              <label class="delay-input-box">
                <input class="delay-input custom-action-steps" type="number" min="1" max="99" value="${act.steps ?? 1}" />
              </label>`
            : act.type === 'move_mouse'
            ? `<md-outlined-button class="bind-btn custom-curve-btn" type="button">${isEn ? 'Settings' : 'Настройки'}</md-outlined-button>
              <label class="delay-input-box">
                <span>X</span>
                <input class="delay-input custom-action-dx" type="number" min="-5000" max="5000" value="${act.dx ?? 0}" />
              </label>
              <label class="delay-input-box">
                <span>Y</span>
                <input class="delay-input custom-action-dy" type="number" min="-5000" max="5000" value="${act.dy ?? 0}" />
              </label>`
            : act.type === 'type_text'
            ? `<input class="custom-action-text" type="text" placeholder="${isEn ? 'Text...' : 'Текст...'}" value="${(act.text || '').replace(/"/g, '&quot;')}" />`
            : act.type === 'hold'
            ? `<md-outlined-button class="bind-btn custom-action-bind" data-bind="custom-${idx}-act-${aIdx}">${formatKeyLabel(act.key || 'ЛКМ', isEn)}</md-outlined-button>
              <label class="delay-input-box">
                <input class="delay-input custom-action-hold-ms" type="number" min="0" max="99999" value="${act.delay ?? 0}" />
                <span>${isEn ? 'ms' : 'мс'}</span>
              </label>`
            : `<md-outlined-button class="bind-btn custom-action-bind" data-bind="custom-${idx}-act-${aIdx}">${formatKeyLabel(act.key || 'ЛКМ', isEn)}</md-outlined-button>`;

        row.innerHTML = `
          <span class="custom-action-type">${actionTypeLabels[act.type] || act.type}</span>
          <div class="custom-action-right">
            ${controlHtml}
            <md-icon-button class="btn-del-action" aria-label="Delete action">
              <span class="material-symbols-rounded">close</span>
            </md-icon-button>
          </div>
        `;

        row.addEventListener('mousedown', (e) => {
          if (e.button !== 0) return;
          if (e.target instanceof Element && e.target.closest('button, input, label, md-outlined-button, md-icon-button')) {
            return;
          }
          e.preventDefault();
          e.stopPropagation();

          const items = Array.from(actionsField.querySelectorAll('.custom-action-item'));
          const rowHeight = row.getBoundingClientRect().height;
          const startY = e.clientY;
          let hoverIdx = aIdx;

          row.classList.add('is-dragging');
          document.body.style.cursor = 'grabbing';

          const onMove = (ev) => {
            const dy = ev.clientY - startY;
            row.style.transition = 'box-shadow 0.18s ease';
            row.style.transform = `translateY(${dy}px)`;
            hoverIdx = Math.max(0, Math.min(items.length - 1, aIdx + Math.round(dy / rowHeight)));

            items.forEach((el, i) => {
              if (i === aIdx) return;
              if (aIdx < hoverIdx && i > aIdx && i <= hoverIdx) {
                el.style.transform = `translateY(-${rowHeight}px)`;
              } else if (aIdx > hoverIdx && i < aIdx && i >= hoverIdx) {
                el.style.transform = `translateY(${rowHeight}px)`;
              } else {
                el.style.transform = '';
              }
            });
          };

          const onUp = () => {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            document.body.style.cursor = '';

            const targetOffset = (hoverIdx - aIdx) * rowHeight;
            row.style.transition =
              'transform 0.2s cubic-bezier(0.2, 0, 0, 1), border-radius 0.2s ease, background-color 0.2s ease, box-shadow 0.2s ease';
            row.style.transform = `translateY(${targetOffset}px)`;
            row.classList.remove('is-dragging');

            setTimeout(() => {
              items.forEach((el) => {
                el.style.transition = '';
                el.style.transform = '';
              });
              if (hoverIdx !== aIdx) {
                const [moved] = actions.splice(aIdx, 1);
                actions.splice(hoverIdx, 0, moved);
                syncCustomMacrosToBackend();
                renderMacroActions();
              }
            }, 200);
          };

          document.addEventListener('mousemove', onMove);
          document.addEventListener('mouseup', onUp);
        });

        if (act.type === 'wait') {
          const waitInput = row.querySelector('.custom-action-wait');
          waitInput?.addEventListener('input', () => {
            act.ms = Math.max(0, Math.min(99999, Math.round(Number(waitInput.value) || 0)));
            syncCustomMacrosToBackend();
          });
        } else if (act.type === 'random_wait') {
          const minInput = row.querySelector('.custom-action-min');
          const maxInput = row.querySelector('.custom-action-max');
          minInput?.addEventListener('input', () => {
            act.minMs = Math.max(0, Math.min(99999, Math.round(Number(minInput.value) || 0)));
            syncCustomMacrosToBackend();
          });
          maxInput?.addEventListener('input', () => {
            act.maxMs = Math.max(0, Math.min(99999, Math.round(Number(maxInput.value) || 0)));
            syncCustomMacrosToBackend();
          });
        } else if (act.type === 'scroll') {
          const dirBtn = row.querySelector('.custom-scroll-dir');
          const stepsInput = row.querySelector('.custom-action-steps');
          dirBtn?.addEventListener('click', (e) => {
            e.stopPropagation();
            act.dir = act.dir === 'down' ? 'up' : 'down';
            dirBtn.textContent = act.dir === 'down' ? (isEn ? 'Down' : 'Вниз') : isEn ? 'Up' : 'Вверх';
            syncCustomMacrosToBackend();
          });
          stepsInput?.addEventListener('input', () => {
            act.steps = Math.max(1, Math.min(99, Math.round(Number(stepsInput.value) || 1)));
            syncCustomMacrosToBackend();
          });
        } else if (act.type === 'move_mouse') {
          const curveBtn = row.querySelector('.custom-curve-btn');
          curveBtn?.addEventListener('click', (e) => {
            e.stopPropagation();
            openCurveEditor(curveBtn, act);
          });
          const dxInput = row.querySelector('.custom-action-dx');
          const dyInput = row.querySelector('.custom-action-dy');
          dxInput?.addEventListener('input', () => {
            if (dxInput.value === '' || dxInput.value === '-') return;
            act.dx = Math.max(-5000, Math.min(5000, Math.round(Number(dxInput.value) || 0)));
            syncCustomMacrosToBackend();
          });
          dyInput?.addEventListener('input', () => {
            if (dyInput.value === '' || dyInput.value === '-') return;
            act.dy = Math.max(-5000, Math.min(5000, Math.round(Number(dyInput.value) || 0)));
            syncCustomMacrosToBackend();
          });
        } else if (act.type === 'type_text') {
          const textInput = row.querySelector('.custom-action-text');
          textInput?.addEventListener('input', () => {
            act.text = textInput.value;
            syncCustomMacrosToBackend();
          });
        } else {
          const holdMsInput = row.querySelector('.custom-action-hold-ms');
          if (holdMsInput) {
            holdMsInput.addEventListener('input', () => {
              act.delay = Math.max(0, Math.min(99999, Math.round(Number(holdMsInput.value) || 0)));
              syncCustomMacrosToBackend();
            });
          }
          const bindBtn = row.querySelector('.custom-action-bind');
          if (bindBtn) {
            setupBindButton(bindBtn);
            const curKey = formatKeyLabel(act.key || 'LMB', isEn);
            bindBtn.textContent = curKey;
            localStorage.setItem(`stormhub-bind-${bindBtn.dataset.bind}`, curKey);
            new MutationObserver(() => {
              const val = bindBtn.textContent?.trim();
              if (!val || val === '...' || val.includes('...')) return;
              const formatted = formatKeyLabel(val, currentLang === 'en');
              if (formatted !== val) {
                bindBtn.textContent = formatted;
                return;
              }
              act.key = val;
              syncCustomMacrosToBackend();
            }).observe(bindBtn, { childList: true, characterData: true, subtree: true });
          }
        }

        row.querySelector('.btn-del-action')?.addEventListener('click', (e) => {
          e.stopPropagation();
          actions.splice(aIdx, 1);
          syncCustomMacrosToBackend();
          renderMacroActions();
        });

        actionsField.appendChild(row);
      });
    };

    renderMacroActions();

    addActionBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = actionMenu?.hidden;
      document.querySelectorAll('.custom-mode-menu').forEach((menu) => {
        menu.hidden = true;
      });
      if (actionMenu) actionMenu.hidden = !willOpen;
    });

    actionMenu?.querySelectorAll('.custom-mode-option').forEach((opt) => {
      opt.addEventListener('click', (e) => {
        e.stopPropagation();
        const type = opt.dataset.actionType;
        if (!Array.isArray(m.actions)) m.actions = [];
        if (type === 'wait') {
          m.actions.push({ type: 'wait', ms: 50 });
        } else if (type === 'random_wait') {
          m.actions.push({ type: 'random_wait', minMs: 20, maxMs: 60 });
        } else if (type === 'scroll') {
          m.actions.push({ type: 'scroll', dir: 'down', steps: 1 });
        } else if (type === 'move_mouse') {
          m.actions.push({ type: 'move_mouse', dx: 0, dy: 0 });
        } else if (type === 'type_text') {
          m.actions.push({ type: 'type_text', text: '' });
        } else {
          m.actions.push({ type, key: 'LMB' });
        }
        syncCustomMacrosToBackend();
        actionMenu.hidden = true;
        renderMacroActions();
      });
    });

    const updateRepeat = () => {
      const num = Math.max(1, Math.min(999, Math.round(Number(repeatInput?.value) || 1)));
      customMacros[idx].repeatCount = num;
      if (repeatInput) repeatInput.value = String(num);
      syncCustomMacrosToBackend();
    };
    repeatInput?.addEventListener('input', () => {
      if (repeatInput.value !== '') {
        customMacros[idx].repeatCount = Math.max(1, Math.min(999, Math.round(Number(repeatInput.value) || 1)));
        syncCustomMacrosToBackend();
      }
    });
    repeatInput?.addEventListener('blur', updateRepeat);
    repeatInput?.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const cur = Math.max(1, Math.min(999, Math.round(Number(repeatInput.value) || 1)));
        const next = Math.max(1, Math.min(999, cur + (e.deltaY < 0 ? 1 : -1)));
        repeatInput.value = String(next);
        customMacros[idx].repeatCount = next;
        syncCustomMacrosToBackend();
      },
      { passive: false },
    );

    macrosList.appendChild(card);
  });

  const addCard = document.createElement('div');
  addCard.className = 'add-macro-card add-macro-split';
  addCard.innerHTML = `
    <button type="button" class="add-macro-half add-macro-new">
      <span class="material-symbols-rounded add-macro-card-icon">add</span>
      <span class="add-macro-card-label">${isEn ? 'New macro' : 'Новый макрос'}</span>
    </button>
    <div class="add-macro-divider"></div>
    <button type="button" class="add-macro-half add-macro-paste">
      <span class="material-symbols-rounded add-macro-card-icon">content_paste</span>
      <span class="add-macro-card-label">${isEn ? 'Paste macro' : 'Вставить'}</span>
    </button>
  `;
  addCard.querySelector('.add-macro-new')?.addEventListener('click', () => {
    const num = customMacros.length + 1;
    customMacros.push({
      name: currentLang === 'en' ? `Macro ${num}` : `Макрос ${num}`,
      enabled: false,
      trigger: '',
      mode: 'once',
      repeatCount: 3,
      cyclePause: 0,
      actions: [],
    });
    syncCustomMacrosToBackend();
    renderCustomMacros();
  });
  addCard.querySelector('.add-macro-paste')?.addEventListener('click', async () => {
    const imported = await showPasteMacroDialog();
    if (!imported) return;
    customMacros.push(imported);
    syncCustomMacrosToBackend();
    renderCustomMacros();
  });
  macrosList.appendChild(addCard);
}

document.addEventListener('click', (e) => {
  const target = e.target instanceof Element ? e.target : null;
  if (target && target.closest('.custom-mode-dropdown, .custom-add-action-dropdown')) {
    return;
  }
  document.querySelectorAll('.custom-mode-menu').forEach((m) => {
    m.hidden = true;
  });
});

renderCustomMacros();
syncCustomMacrosToBackend();

load('stormhub-store.json', { autoSave: true })
  .then(async (store) => {
    appStore = store;
    const saved = await store.get('customMacros');
    if (Array.isArray(saved) && saved.length > 0) {
      customMacros = saved;
      renderCustomMacros();
      syncCustomMacrosToBackend();
    } else if (customMacros.length > 0) {
      await store.set('customMacros', customMacros);
    }
    const savedPresets = await store.get('customXhairPresets');
    if (Array.isArray(savedPresets) && savedPresets.length > 0) {
      customXhairPresets = savedPresets;
      if (typeof renderCrosshairPresets === 'function') renderCrosshairPresets();
    }
    const savedProfiles = await store.get('customXhairProfiles');
    if (Array.isArray(savedProfiles) && savedProfiles.length > 0) {
      customXhairProfiles = savedProfiles;
      if (typeof renderCrosshairProfiles === 'function') renderCrosshairProfiles();
    }

    // Mirror all app settings/resolutions/crosshair keys into stormhub-store.json
    const isManagedKey = (k) => k && (k.startsWith('stormhub-') || k.startsWith('fconfig_'));
    const collectLocalData = () => {
      const data = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (isManagedKey(k)) data[k] = localStorage.getItem(k);
      }
      return data;
    };

    const storedData = await store.get('appData');
    if (storedData && typeof storedData === 'object') {
      for (const [k, v] of Object.entries(storedData)) {
        if (isManagedKey(k) && typeof v === 'string' && localStorage.getItem(k) === null) {
          localStorage.setItem(k, v);
        }
      }
    }
    await store.set('appData', collectLocalData());

    let flushTimer = null;
    const scheduleFlush = () => {
      if (flushTimer) clearTimeout(flushTimer);
      flushTimer = setTimeout(() => {
        store.set('appData', collectLocalData()).catch(() => {});
      }, 250);
    };

    const origSetItem = localStorage.setItem.bind(localStorage);
    const origRemoveItem = localStorage.removeItem.bind(localStorage);
    localStorage.setItem = (k, v) => {
      origSetItem(k, v);
      if (isManagedKey(k)) scheduleFlush();
    };
    localStorage.removeItem = (k) => {
      origRemoveItem(k);
      if (isManagedKey(k)) scheduleFlush();
    };
  })
  .catch(() => {});

document.querySelectorAll('.settings-link-btn').forEach((link) => {
  link.addEventListener('click', (e) => {
    e.preventDefault();
    const url = link.getAttribute('href');
    if (url) invoke('open_external_url', { url }).catch((err) => console.error('open_external_url:', err));
  });
});

const discordRpcSwitch = document.getElementById('discord-rpc-switch');
const discordRpcOptionsWrap = document.getElementById('discord-rpc-options');
const discordRpcOptBtns = document.querySelectorAll('#discord-rpc-options .rpc-chip');
var discordRpcEnabled = localStorage.getItem('stormhub-discord-rpc') !== '0';

const DEFAULT_RPC_OPTS = {
  macros: true,
  crosshair: true,
  fconfig: true,
  zapret: true,
  button: true,
};

let discordRpcOpts = { ...DEFAULT_RPC_OPTS };
try {
  const saved = JSON.parse(localStorage.getItem('stormhub-discord-rpc-opts') || '{}');
  if (saved && typeof saved === 'object') {
    Object.keys(DEFAULT_RPC_OPTS).forEach((k) => {
      if (typeof saved[k] === 'boolean') discordRpcOpts[k] = saved[k];
    });
  }
} catch {}

function applyDiscordRpcOptionsUI() {
  if (discordRpcOptionsWrap) discordRpcOptionsWrap.hidden = !discordRpcEnabled;
  discordRpcOptBtns.forEach((btn) => {
    const key = btn.dataset.rpcOpt;
    if (key) btn.classList.toggle('is-active', Boolean(discordRpcOpts[key]));
  });
}

function getDiscordRpcDetails() {
  const isEn = currentLang === 'en';
  if (typeof pageSettings !== 'undefined' && pageSettings && !pageSettings.hidden) {
    return isEn ? 'In settings' : 'В настройках';
  }
  const active = document.querySelector('.sidebar-item.is-active')?.dataset.section || 'main';
  if (active === 'crosshair') {
    if (!discordRpcOpts.crosshair) return isEn ? 'In StormHub' : 'В StormHub';
    return isEn ? 'Editing crosshair' : 'Настраивает прицел';
  }
  if (active === 'fconfig') {
    if (!discordRpcOpts.fconfig) return isEn ? 'In StormHub' : 'В StormHub';
    return isEn ? 'Editing config' : 'Меняет конфиг';
  }
  if (active === 'zapret') {
    if (!discordRpcOpts.zapret) return isEn ? 'In StormHub' : 'В StormHub';
    return isEn ? 'Managing Zapret' : 'Настраивает Zapret';
  }
  if (!discordRpcOpts.macros) return isEn ? 'In StormHub' : 'В StormHub';
  return isEn ? 'Configuring macros' : 'Настраивает макросы';
}

function syncDiscordRpc() {
  if (!window.__stormhubRpcReady) return;
  const enabled = localStorage.getItem('stormhub-discord-rpc') !== '0';
  invoke('update_discord_rpc', {
    enabled,
    details: getDiscordRpcDetails(),
    isEn: currentLang === 'en',
    showMacros: Boolean(discordRpcOpts.macros),
    showCrosshair: Boolean(discordRpcOpts.crosshair),
    showZapret: Boolean(discordRpcOpts.zapret),
    showButton: Boolean(discordRpcOpts.button),
  }).catch(() => {});
}

applyDiscordRpcOptionsUI();

discordRpcOptBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const key = btn.dataset.rpcOpt;
    if (!key) return;
    discordRpcOpts[key] = !discordRpcOpts[key];
    try {
      localStorage.setItem('stormhub-discord-rpc-opts', JSON.stringify(discordRpcOpts));
    } catch {}
    applyDiscordRpcOptionsUI();
    syncDiscordRpc();
  });
});

if (discordRpcSwitch) {
  discordRpcSwitch.selected = discordRpcEnabled;
  discordRpcSwitch.addEventListener('change', () => {
    discordRpcEnabled = discordRpcSwitch.selected;
    localStorage.setItem('stormhub-discord-rpc', discordRpcEnabled ? '1' : '0');
    applyDiscordRpcOptionsUI();
    syncDiscordRpc();
  });
}

document.querySelectorAll('.sidebar-item').forEach((item) => {
  item.addEventListener('click', () => {
    setTimeout(syncDiscordRpc, 0);
  });
});

setTimeout(() => {
  window.__stormhubRpcReady = true;
  syncDiscordRpc();
}, 0);

const autostartSwitch = document.getElementById('autostart-switch');
const startMinimizedSwitch = document.getElementById('start-minimized-switch');
let autostartEnabled = false;
let startMinimized = localStorage.getItem('stormhub-start-minimized') === '1';

async function initAutostartUI() {
  if (!autostartSwitch && !startMinimizedSwitch) return;
  try {
    const st = await invoke('get_autostart_state');
    autostartEnabled = Boolean(st?.enabled);
    if (autostartEnabled) {
      startMinimized = Boolean(st?.startMinimized);
      localStorage.setItem('stormhub-start-minimized', startMinimized ? '1' : '0');
    }
  } catch (err) {
    console.error('get_autostart_state:', err);
  }
  if (autostartSwitch) autostartSwitch.selected = autostartEnabled;
  if (startMinimizedSwitch) startMinimizedSwitch.selected = startMinimized;
}

initAutostartUI();

autostartSwitch?.addEventListener('change', async () => {
  const next = Boolean(autostartSwitch.selected);
  try {
    const res = await invoke('set_autostart', {
      enabled: next,
      startMinimized,
    });
    autostartEnabled = Boolean(res?.enabled);
    autostartSwitch.selected = autostartEnabled;
  } catch (err) {
    autostartSwitch.selected = autostartEnabled;
    showNoticeToast(String(err), false);
  }
});

startMinimizedSwitch?.addEventListener('change', async () => {
  const next = Boolean(startMinimizedSwitch.selected);
  startMinimized = next;
  localStorage.setItem('stormhub-start-minimized', next ? '1' : '0');
  if (autostartEnabled) {
    try {
      await invoke('set_autostart', {
        enabled: true,
        startMinimized: next,
      });
    } catch (err) {
      showNoticeToast(String(err), false);
    }
  }
});

const gameFilterSwitch = document.getElementById('game-filter-switch');
const gameFilterDropdown = document.getElementById('game-filter-dropdown');
const gameFilterBtn = document.getElementById('game-filter-btn');
const gameFilterMenu = document.getElementById('game-filter-menu');

let gameFilterEnabled = localStorage.getItem('stormhub-game-filter') === '1';

function syncGameFilterToBackend() {
  localStorage.setItem('stormhub-game-filter', gameFilterEnabled ? '1' : '0');
  invoke('update_game_filter', {
    enabled: gameFilterEnabled,
    processes: ['FortniteClient-Win64-Shipping.exe'],
  }).catch(() => {});
}

if (gameFilterSwitch) {
  gameFilterSwitch.selected = gameFilterEnabled;
  gameFilterSwitch.addEventListener('change', () => {
    gameFilterEnabled = gameFilterSwitch.selected;
    syncGameFilterToBackend();
  });
}

gameFilterBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  const willOpen = gameFilterMenu?.hidden;
  document.querySelectorAll('.custom-mode-menu').forEach((m) => {
    m.hidden = true;
  });
  if (gameFilterMenu) gameFilterMenu.hidden = !willOpen;
});

gameFilterMenu?.addEventListener('click', (e) => {
  e.stopPropagation();
  gameFilterMenu.hidden = true;
});

document.addEventListener('mousedown', (e) => {
  if (gameFilterMenu && !gameFilterMenu.hidden && gameFilterDropdown && !gameFilterDropdown.contains(e.target)) {
    gameFilterMenu.hidden = true;
  }
});

syncGameFilterToBackend();

let activeCurveEditor = null;

function openCurveEditor(anchor, act) {
  if (activeCurveEditor) {
    activeCurveEditor.remove();
    activeCurveEditor = null;
    return;
  }
  const isEn = currentLang === 'en';
  if (!Array.isArray(act.curve) || act.curve.length !== 4) {
    act.curve = [0.2, 0.0, 0.0, 1.0];
  }
  if (typeof act.durationMs !== 'number') act.durationMs = 120;

  const pop = document.createElement('div');
  pop.className = 'color-picker-popover curve-editor-popover';
  pop.innerHTML = `
    <div class="curve-title">${isEn ? 'Mouse curve' : 'Кривая сдвига'}</div>
    <div class="curve-canvas-wrap">
      <svg class="curve-svg" viewBox="0 0 180 140">
        <line x1="15" y1="125" x2="165" y2="15" stroke="currentColor" stroke-opacity="0.15" stroke-dasharray="4 4" />
        <line class="curve-handle-line-1" x1="15" y1="125" x2="45" y2="125" stroke="currentColor" stroke-opacity="0.4" />
        <line class="curve-handle-line-2" x1="165" y1="15" x2="135" y2="15" stroke="currentColor" stroke-opacity="0.4" />
        <path class="curve-path" d="" fill="none" stroke="var(--md-sys-color-primary)" stroke-width="3" stroke-linecap="round" />
        <circle class="curve-pt curve-pt-1" r="7" fill="var(--md-sys-color-primary)" stroke="#fff" stroke-width="2" />
        <circle class="curve-pt curve-pt-2" r="7" fill="var(--md-sys-color-primary)" stroke="#fff" stroke-width="2" />
      </svg>
    </div>
    <div class="curve-presets">
      <button type="button" class="curve-preset-btn" data-c="0,0,1,1">Linear</button>
      <button type="button" class="curve-preset-btn" data-c="0.2,0,0,1">Ease</button>
      <button type="button" class="curve-preset-btn" data-c="0.42,0,1,1">In</button>
      <button type="button" class="curve-preset-btn" data-c="0,0,0.58,1">Out</button>
    </div>
    <div class="cp-footer">
      <span class="curve-dur-label">${isEn ? 'Time' : 'Время'}</span>
      <label class="delay-input-box curve-dur-box">
        <input class="delay-input curve-dur-input" type="number" min="0" max="5000" value="${act.durationMs}" />
        <span>${isEn ? 'ms' : 'мс'}</span>
      </label>
    </div>
  `;

  const rect = anchor.getBoundingClientRect();
  pop.style.top = `${Math.max(12, Math.min(window.innerHeight - 290, rect.bottom + 8))}px`;
  pop.style.left = `${Math.max(12, Math.min(window.innerWidth - 260, rect.left - 80))}px`;

  const svg = pop.querySelector('.curve-svg');
  const pathEl = pop.querySelector('.curve-path');
  const l1 = pop.querySelector('.curve-handle-line-1');
  const l2 = pop.querySelector('.curve-handle-line-2');
  const pt1 = pop.querySelector('.curve-pt-1');
  const pt2 = pop.querySelector('.curve-pt-2');
  const durIn = pop.querySelector('.curve-dur-input');

  const toSvg = (nx, ny) => [15 + nx * 150, 125 - ny * 110];
  const syncCurveUI = () => {
    const [x1, y1, x2, y2] = act.curve;
    const [sx1, sy1] = toSvg(x1, y1);
    const [sx2, sy2] = toSvg(x2, y2);
    pathEl.setAttribute('d', `M 15 125 C ${sx1} ${sy1}, ${sx2} ${sy2}, 165 15`);
    l1.setAttribute('x2', sx1);
    l1.setAttribute('y2', sy1);
    l2.setAttribute('x2', sx2);
    l2.setAttribute('y2', sy2);
    pt1.setAttribute('cx', sx1);
    pt1.setAttribute('cy', sy1);
    pt2.setAttribute('cx', sx2);
    pt2.setAttribute('cy', sy2);
    syncCustomMacrosToBackend();
  };

  const bindPt = (el, isFirst) => {
    el.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const move = (ev) => {
        const r = svg.getBoundingClientRect();
        const nx = Math.max(0, Math.min(1, ((ev.clientX - r.left) / r.width * 180 - 15) / 150));
        const ny = Math.max(0, Math.min(1, (125 - (ev.clientY - r.top) / r.height * 140) / 110));
        if (isFirst) {
          act.curve[0] = Number(nx.toFixed(2));
          act.curve[1] = Number(ny.toFixed(2));
        } else {
          act.curve[2] = Number(nx.toFixed(2));
          act.curve[3] = Number(ny.toFixed(2));
        }
        syncCurveUI();
      };
      const up = () => {
        document.removeEventListener('mousemove', move);
        document.removeEventListener('mouseup', up);
      };
      document.addEventListener('mousemove', move);
      document.addEventListener('mouseup', up);
    });
  };

  bindPt(pt1, true);
  bindPt(pt2, false);

  pop.querySelectorAll('.curve-preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      act.curve = btn.dataset.c.split(',').map(Number);
      syncCurveUI();
    });
  });

  durIn?.addEventListener('input', () => {
    act.durationMs = Math.max(0, Math.min(5000, Math.round(Number(durIn.value) || 0)));
    syncCustomMacrosToBackend();
  });

  const onDocClick = (e) => {
    if (!pop.contains(e.target) && !anchor.contains(e.target)) {
      pop.remove();
      activeCurveEditor = null;
      document.removeEventListener('mousedown', onDocClick);
    }
  };
  setTimeout(() => document.addEventListener('mousedown', onDocClick), 0);

  document.body.appendChild(pop);
  activeCurveEditor = pop;
  syncCurveUI();
}

const crosshairPreviewCard = document.getElementById('crosshair-preview-card');
const crosshairPreviewSvg = document.getElementById('crosshair-preview-svg');
const xhairCenterGuideBtn = document.getElementById('xhair-center-guide-btn');
let showXhairCenterGuide = false;
const xhairSlotStrip = document.getElementById('xhair-slot-strip');
const xhairEnabledSwitch = document.getElementById('xhair-enabled-switch');
const xhairSlotSwitchToggle = document.getElementById('xhair-slot-switch-toggle');
const xhairToggleKeyBtn = document.getElementById('xhair-toggle-key-btn');
const xhairLayersList = document.getElementById('xhair-layers-list');
const xhairAddLayerBtn = document.getElementById('xhair-add-layer-btn');
const xhairFileImportInput = document.getElementById('xhair-file-import-input');
const xhairFileImportBtn = document.getElementById('xhair-file-import-btn');
const xhairJsonImportInput = document.getElementById('xhair-json-import-input');
const xhairJsonImportBtn = document.getElementById('xhair-json-import-btn');
const xhairExportJsonBtn = document.getElementById('xhair-export-json-btn');
const xhairPackImportBtn = document.getElementById('xhair-pack-import-btn');
const xhairPackExportBtn = document.getElementById('xhair-pack-export-btn');
const xhairLayerPropsTitle = document.getElementById('xhair-layer-props-title');
const xhairLayerPropsCard = document.getElementById('xhair-layer-props-card');
const xhairSlotEditorTitle = document.getElementById('xhair-slot-editor-title');
const xhairSlotNameInput = document.getElementById('xhair-slot-name-input');
const xhairSlotKeyBtn = document.getElementById('xhair-slot-key-btn');
const xhairSlotEnabledSwitch = document.getElementById('xhair-slot-enabled-switch');
const xhairSlotShowSwitch = document.getElementById('xhair-slot-show-switch');
const xhairSlotHoldEnabledSwitch = document.getElementById('xhair-slot-hold-enabled-switch');
const xhairSlotHoldDetails = document.getElementById('xhair-slot-hold-details');
const xhairSlotHoldModeSwitch = document.getElementById('xhair-slot-hold-mode-switch');
const xhairSlotHoldKeyBtn = document.getElementById('xhair-slot-hold-key-btn');
const xhairCopyAllBtn = document.getElementById('xhair-copy-all-btn');
const xhairSavePresetBtn = document.getElementById('xhair-save-preset-btn');
const xhairExportSvgBtn = document.getElementById('xhair-export-svg-btn');
const xhairExportPngBtn = document.getElementById('xhair-export-png-btn');
const xhairExportBtn = document.getElementById('xhair-export-btn');
const xhairImportBtn = document.getElementById('xhair-import-btn');
const xhairResetBtn = document.getElementById('xhair-reset-btn');
const xhairPresetsGrid = document.getElementById('xhair-presets-grid');
const xhairPresetTypeTabs = document.getElementById('xhair-preset-type-tabs');
const xhairPresetsCrosshairsPane = document.getElementById('xhair-presets-crosshairs-pane');
const xhairPresetsProfilesPane = document.getElementById('xhair-presets-profiles-pane');
const xhairProfileNameInput = document.getElementById('xhair-profile-name-input');
const xhairProfileSaveBtn = document.getElementById('xhair-profile-save-btn');
const xhairProfileImportBtn = document.getElementById('xhair-profile-import-btn');
const xhairProfileImportInput = document.getElementById('xhair-profile-import-input');
const xhairProfileExportBtn = document.getElementById('xhair-profile-export-btn');
const xhairProfilesGrid = document.getElementById('xhair-profiles-grid');
const xhairSlotsOverview = document.getElementById('xhair-slots-overview');
const xhairStyleSwitch = document.getElementById('xhair-style-switch');
const xhairTShapeSwitch = document.getElementById('xhair-tshape-switch');
const xhairColorSwatches = document.querySelectorAll('#xhair-color-swatches button.swatch');
const xhairCustomColorLabel = document.querySelector('.xhair-custom-color');
const xhairCustomColorInput = document.getElementById('xhair-custom-color-input');
const xhairOutlineSwitch = document.getElementById('xhair-outline-switch');
const xhairOutlineColorLabel = document.getElementById('xhair-outline-color-label');
const xhairOutlineColorInput = document.getElementById('xhair-outline-color-input');
const xhairOutlineThickSlider = document.getElementById('xhair-outline-thick-slider');
const xhairOutlineThickInput = document.getElementById('xhair-outline-thick-input');
const xhairOutlineOpacitySlider = document.getElementById('xhair-outline-opacity-slider');
const xhairOutlineOpacityInput = document.getElementById('xhair-outline-opacity-input');
const xhairOffsetXSlider = document.getElementById('xhair-offset-x-slider');
const xhairOffsetXInput = document.getElementById('xhair-offset-x-input');
const xhairOffsetYSlider = document.getElementById('xhair-offset-y-slider');
const xhairOffsetYInput = document.getElementById('xhair-offset-y-input');
const xhairGlobalOffsetXSlider = document.getElementById('xhair-global-offset-x-slider');
const xhairGlobalOffsetXInput = document.getElementById('xhair-global-offset-x-input');
const xhairGlobalOffsetYSlider = document.getElementById('xhair-global-offset-y-slider');
const xhairGlobalOffsetYInput = document.getElementById('xhair-global-offset-y-input');
const xhairRotationSlider = document.getElementById('xhair-rotation-slider');
const xhairRotationInput = document.getElementById('xhair-rotation-input');
const xhairLayerRotationSlider = document.getElementById('xhair-layer-rotation-slider');
const xhairLayerRotationInput = document.getElementById('xhair-layer-rotation-input');
const xhairImageInput = document.getElementById('xhair-image-input');
const xhairImageBtn = document.getElementById('xhair-image-btn');
const xhairImageClearBtn = document.getElementById('xhair-image-clear-btn');
const xhairAspectSwitch = document.getElementById('xhair-aspect-switch');
const xhairSpinSwitch = document.getElementById('xhair-spin-switch');
const xhairSpinDirSwitch = document.getElementById('xhair-spin-dir-switch');
const xhairSpinPivotSwitch = document.getElementById('xhair-spin-pivot-switch');
const xhairSpinSpeedSlider = document.getElementById('xhair-spin-speed-slider');
const xhairSpinSpeedInput = document.getElementById('xhair-spin-speed-input');
const xhairSizeSlider = document.getElementById('xhair-size-slider');
const xhairSizeInput = document.getElementById('xhair-size-input');
const xhairThicknessSlider = document.getElementById('xhair-thickness-slider');
const xhairThicknessInput = document.getElementById('xhair-thickness-input');
const xhairGapSlider = document.getElementById('xhair-gap-slider');
const xhairGapInput = document.getElementById('xhair-gap-input');
const xhairOpacitySlider = document.getElementById('xhair-opacity-slider');
const xhairOpacityInput = document.getElementById('xhair-opacity-input');

const LAYER_KIND_LABELS = {
  cross: ['+ Крест', '+ Cross'],
  dot: ['• Точка', '• Dot'],
  circle: ['○ Круг', '○ Circle'],
  x_cross: ['× Косой крест', '× X-Cross'],
  chevron: ['∧ Шеврон', '∧ Chevron'],
  diamond: ['◇ Ромб', '◇ Diamond'],
  brackets: ['[] Скобки', '[] Brackets'],
  image: ['IMG Картинка', 'IMG Image'],
};

function makeLayer(overrides = {}) {
  return {
    visible: true,
    kind: 'cross',
    color: '#00ff88',
    size: 10,
    thickness: 2,
    gap: 4,
    opacity: 1,
    rotation: 0,
    offset_x: 0,
    offset_y: 0,
    arms: [],
    t_shape: false,
    outline: true,
    outline_thickness: 1,
    outline_color: '#000000',
    outline_opacity: 0.85,
    image_data: '',
    image_aspect: 'original',
    image_radius: 0,
    frames: [],
    frame_delay_ms: 33,
    spin_enabled: false,
    spin_dir: 'cw',
    spin_speed: 90,
    spin_pivot: 'self',
    ...overrides,
  };
}

function makeSlotConfig(layers = [makeLayer()], extra = {}) {
  return {
    enabled: true,
    rotation: 0,
    offset_x: 0,
    offset_y: 0,
    spin_enabled: false,
    spin_dir: 'cw',
    spin_speed: 90,
    spin_pivot: 'center',
    layers,
    ...extra,
  };
}

const XHAIR_PRESETS = [
  {
    name: 'CS Tactical',
    cfg: () => makeSlotConfig([makeLayer({ kind: 'cross', color: '#00ff88', size: 8, thickness: 2, gap: 4 })]),
  },
  {
    name: 'Pro Dot',
    cfg: () => makeSlotConfig([makeLayer({ kind: 'dot', color: '#00e5ff', size: 5, outline: true, outline_thickness: 1 })]),
  },
  {
    name: 'Cross + Circle',
    cfg: () =>
      makeSlotConfig([
        makeLayer({ kind: 'circle', color: '#ffffff', size: 12, thickness: 1.5, opacity: 0.85 }),
        makeLayer({ kind: 'cross', color: '#00ff88', size: 8, thickness: 2, gap: 3 }),
      ]),
  },
  {
    name: 'Cross + Dot',
    cfg: () =>
      makeSlotConfig([
        makeLayer({ kind: 'cross', color: '#ffffff', size: 9, thickness: 2, gap: 4 }),
        makeLayer({ kind: 'dot', color: '#ff3b30', size: 3.5, outline: false }),
      ]),
  },
  {
    name: 'T-Style',
    cfg: () => makeSlotConfig([makeLayer({ kind: 'cross', color: '#ffd60a', size: 10, thickness: 2, gap: 3, t_shape: true })]),
  },
  {
    name: 'Sniper Chevron',
    cfg: () =>
      makeSlotConfig([
        makeLayer({ kind: 'chevron', color: '#ff3b30', size: 10, thickness: 2, gap: 2 }),
        makeLayer({ kind: 'dot', color: '#ffffff', size: 3 }),
      ]),
  },
  {
    name: 'Bracket + Cross',
    cfg: () =>
      makeSlotConfig([
        makeLayer({ kind: 'brackets', color: '#00e5ff', size: 14, thickness: 2, gap: 8, opacity: 0.85 }),
        makeLayer({ kind: 'dot', color: '#ff3b30', size: 4 }),
      ]),
  },
  {
    name: 'Star Spin',
    cfg: () =>
      makeSlotConfig(
        [
          makeLayer({ kind: 'cross', color: '#00ff88', size: 12, thickness: 2, gap: 4 }),
          makeLayer({ kind: 'x_cross', color: '#00e5ff', size: 10, thickness: 1.5, gap: 5 }),
        ],
        { spin_enabled: false, spin_speed: 60 },
      ),
  },
];

function createDefaultCrosshairState() {
  const names = ['Кирка', 'Слот 2', 'Слот 3', 'Слот 4', 'Слот 5', 'Слот 6', 'Слот 7'];
  return {
    enabled: false,
    slot_switch_enabled: true,
    toggle_key: '',
    active_slot: 0,
    slots: names.map((name, i) => ({
      name,
      enabled: i !== 6,
      show_crosshair: true,
      key: String(i + 1),
      hold_enabled: false,
      hold_key: '',
      hold_mode: 'hide',
      config: XHAIR_PRESETS[i % XHAIR_PRESETS.length].cfg(),
    })),
  };
}

function migrateFromV2(raw) {
  const base = createDefaultCrosshairState();
  return {
    enabled: Boolean(raw.enabled),
    slot_switch_enabled: raw.slot_switch_enabled !== false,
    toggle_key: String(raw.toggle_key || ''),
    active_slot: Math.max(0, Math.min(6, Number(raw.active_slot) || 0)),
    slots: raw.slots.map((s, i) => {
      const c = s.config || {};
      const layers = [
        makeLayer({
          kind: c.style === 'cross_dot' || c.style === 't_cross' ? 'cross' : c.style || 'cross',
          color: c.color || '#00ff88',
          size: c.size ?? 10,
          thickness: c.thickness ?? 2,
          gap: c.gap ?? 4,
          opacity: c.opacity ?? 1,
          t_shape: Boolean(c.t_shape || c.style === 't_cross'),
          outline: c.outline !== false,
          outline_thickness: c.outline_thickness ?? 1,
          outline_color: c.outline_color || '#000000',
          outline_opacity: c.outline_opacity ?? 0.85,
          image_data: c.image_data || '',
          image_aspect: c.image_aspect || 'original',
        }),
      ];
      if (c.dot || c.style === 'cross_dot') {
        layers.push(
          makeLayer({
            kind: 'dot',
            color: c.dot_color || c.color || '#00ff88',
            size: c.dot_size ?? 3,
            opacity: c.dot_opacity ?? 1,
            outline: c.outline !== false,
            outline_thickness: c.outline_thickness ?? 1,
            outline_color: c.outline_color || '#000000',
            outline_opacity: c.outline_opacity ?? 0.85,
          }),
        );
      }
      return {
        name: String(s.name || base.slots[i].name),
        enabled: s.enabled !== false,
        show_crosshair: s.show_crosshair !== false,
        key: String(s.key ?? String(i + 1)),
        hold_enabled: typeof s.hold_enabled === 'boolean' ? s.hold_enabled : Boolean(s.hold_key),
        hold_key: String(s.hold_key || ''),
        hold_mode: s.hold_mode === 'show' ? 'show' : 'hide',
        config: makeSlotConfig(layers, {
          rotation: c.rotation || 0,
          offset_x: c.offset_x || 0,
          offset_y: c.offset_y || 0,
          spin_enabled: Boolean(c.spin_enabled),
          spin_dir: c.spin_dir || 'cw',
          spin_speed: c.spin_speed ?? 90,
        }),
      };
    }),
  };
}

function loadCrosshairState() {
  const base = createDefaultCrosshairState();
  try {
    const v3 = JSON.parse(localStorage.getItem('stormhub-crosshair-v3') || 'null');
    if (v3 && Array.isArray(v3.slots) && v3.slots.length === 7) {
      return {
        enabled: Boolean(v3.enabled),
        slot_switch_enabled: v3.slot_switch_enabled !== false,
        toggle_key: String(v3.toggle_key || ''),
        active_slot: Math.max(0, Math.min(6, Number(v3.active_slot) || 0)),
        slots: v3.slots.map((s, i) => ({
          name: String(s.name || base.slots[i].name),
          enabled: s.enabled !== false,
          show_crosshair: s.show_crosshair !== false,
          key: String(s.key ?? ''),
          hold_enabled: typeof s.hold_enabled === 'boolean' ? s.hold_enabled : Boolean(s.hold_key),
          hold_key: String(s.hold_key || ''),
          hold_mode: s.hold_mode === 'show' ? 'show' : 'hide',
          config: makeSlotConfig(
            Array.isArray(s.config?.layers) ? s.config.layers.map((l) => makeLayer(l)) : [makeLayer()],
            {
              enabled: s.config?.enabled !== false,
              rotation: Number(s.config?.rotation) || 0,
              offset_x: Number(s.config?.offset_x) || 0,
              offset_y: Number(s.config?.offset_y) || 0,
              spin_enabled: Boolean(s.config?.spin_enabled),
              spin_dir: s.config?.spin_dir || 'cw',
              spin_speed: Number(s.config?.spin_speed ?? 90),
              spin_pivot: s.config?.spin_pivot === 'self' ? 'self' : 'center',
            },
          ),
        })),
      };
    }
    const v2 = JSON.parse(localStorage.getItem('stormhub-crosshair-v2') || 'null');
    if (v2 && Array.isArray(v2.slots) && v2.slots.length === 7) {
      return migrateFromV2(v2);
    }
  } catch {}
  return base;
}

let crosshairState = loadCrosshairState();
let activeLayerIdx = 0;

function getActiveSlot() {
  return crosshairState.slots[crosshairState.active_slot] || crosshairState.slots[0];
}

function getActiveLayer() {
  const slot = getActiveSlot();
  if (!slot || !Array.isArray(slot.config.layers) || slot.config.layers.length === 0) return null;
  if (activeLayerIdx >= slot.config.layers.length) activeLayerIdx = slot.config.layers.length - 1;
  if (activeLayerIdx < 0) activeLayerIdx = 0;
  return slot.config.layers[activeLayerIdx];
}

function setActiveCrosshairSlotKey(label) {
  const slot = getActiveSlot();
  if (!slot) return;
  slot.key = label;
  renderCrosshairSlots();
  syncCrosshair();
}

function setActiveCrosshairSlotHoldKey(label) {
  const slot = getActiveSlot();
  if (!slot) return;
  slot.hold_key = label;
  syncCrosshair();
}

function setCrosshairToggleKey(label) {
  crosshairState.toggle_key = label;
  syncCrosshair();
}

const _previewBlobUrlCache = new Map();
function getPreviewImageUrl(src) {
  if (!src || typeof src !== 'string') return '';
  if (!src.startsWith('data:')) return src;
  if (_previewBlobUrlCache.has(src)) return _previewBlobUrlCache.get(src);
  if (src.length < 4096) return src;
  try {
    const commaIdx = src.indexOf('base64,');
    if (commaIdx === -1) return src;
    const header = src.slice(0, commaIdx);
    const mimeMatch = header.match(/data:([^;]+)/i);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const bin = atob(src.slice(commaIdx + 7));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
    if (_previewBlobUrlCache.size > 64) {
      const oldestKey = _previewBlobUrlCache.keys().next().value;
      const oldestUrl = _previewBlobUrlCache.get(oldestKey);
      if (oldestUrl) URL.revokeObjectURL(oldestUrl);
      _previewBlobUrlCache.delete(oldestKey);
    }
    _previewBlobUrlCache.set(src, url);
    return url;
  } catch {
    return src;
  }
}

function buildLayerSvg(layer, cx, cy) {
  if (!layer || !layer.visible) return '';
  const baseCx = cx;
  const baseCy = cy;
  const {
    kind,
    color,
    size,
    thickness,
    gap,
    opacity,
    rotation,
    offset_x,
    offset_y,
    arms,
    t_shape,
    outline,
    outline_thickness,
    outline_color,
    outline_opacity,
    image_data,
    image_aspect,
  } = layer;
  const lcx = cx + (Number(offset_x) || 0);
  const lcy = cy + (Number(offset_y) || 0);
  cx = lcx;
  cy = lcy;
  const ol = outline ? Math.max(0, Number(outline_thickness) || 0) : 0;
  const olHex = outline_color || '#000000';
  const olOp = Math.max(0, Math.min(1, Number(outline_opacity ?? 0.85)));
  const op = Math.max(0, Math.min(1, Number(opacity ?? 1)));
  const parts = [];

  const drawRect = (x, y, w, h) => {
    if (outline && ol > 0) {
      parts.push(`<rect x="${x - ol}" y="${y - ol}" width="${w + ol * 2}" height="${h + ol * 2}" fill="${olHex}" fill-opacity="${olOp}" />`);
    }
    parts.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}" fill-opacity="${op}" />`);
  };

  const drawPolyline = (pts, closed) => {
    const attr = pts.map(([x, y]) => `${x},${y}`).join(' ');
    const tag = closed ? 'polygon' : 'polyline';
    const cap = closed ? '' : ' stroke-linecap="square"';
    if (outline && ol > 0) {
      parts.push(`<${tag} points="${attr}" fill="none" stroke="${olHex}" stroke-opacity="${olOp}" stroke-width="${thickness + ol * 2}" stroke-linejoin="miter"${cap} />`);
    }
    parts.push(`<${tag} points="${attr}" fill="none" stroke="${color}" stroke-opacity="${op}" stroke-width="${thickness}" stroke-linejoin="miter"${cap} />`);
  };

  if (kind === 'image') {
    const rawSrc = image_data || (Array.isArray(layer.frames) && layer.frames.length > 0 ? layer.frames[0] : '');
    const src = getPreviewImageUrl(rawSrc);
    if (src) {
      const maxD = Math.max(4, size * 3.2);
      const par = image_aspect === 'square' ? 'none' : 'xMidYMid meet';
      const x = cx - maxD / 2;
      const y = cy - maxD / 2;
      const pct = Math.max(0, Math.min(50, Number(layer.image_radius) || 0));
      if (pct > 0) {
        const rx = (maxD * pct) / 100;
        const cid = `xh-clip-${Math.round(cx)}-${Math.round(cy)}-${Math.round(maxD)}-${Math.round(pct)}`;
        parts.push(`<defs><clipPath id="${cid}"><rect x="${x}" y="${y}" width="${maxD}" height="${maxD}" rx="${rx}" ry="${rx}" /></clipPath></defs>`);
        parts.push(`<image href="${src}" x="${x}" y="${y}" width="${maxD}" height="${maxD}" preserveAspectRatio="${par}" opacity="${op}" clip-path="url(#${cid})" />`);
      } else {
        parts.push(`<image href="${src}" x="${x}" y="${y}" width="${maxD}" height="${maxD}" preserveAspectRatio="${par}" opacity="${op}" />`);
      }
    }
  } else if (kind === 'dot') {
    const d = Math.max(1, size);
    if (outline && ol > 0) {
      parts.push(`<circle cx="${cx}" cy="${cy}" r="${d / 2 + ol}" fill="${olHex}" fill-opacity="${olOp}" />`);
    }
    parts.push(`<circle cx="${cx}" cy="${cy}" r="${d / 2}" fill="${color}" fill-opacity="${op}" />`);
  } else if (kind === 'circle') {
    const r = Math.max(1, size);
    if (outline && ol > 0) {
      parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${olHex}" stroke-opacity="${olOp}" stroke-width="${thickness + ol * 2}" />`);
    }
    parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-opacity="${op}" stroke-width="${thickness}" />`);
  } else if (kind === 'x_cross') {
    const d1 = gap;
    const d2 = gap + size;
    const c = 0.7071;
    const segs = [
      [cx + d1 * c, cy + d1 * c, cx + d2 * c, cy + d2 * c],
      [cx - d1 * c, cy + d1 * c, cx - d2 * c, cy + d2 * c],
      [cx + d1 * c, cy - d1 * c, cx + d2 * c, cy - d2 * c],
      [cx - d1 * c, cy - d1 * c, cx - d2 * c, cy - d2 * c],
    ];
    if (outline && ol > 0) {
      segs.forEach(([x1, y1, x2, y2]) => {
        parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${olHex}" stroke-opacity="${olOp}" stroke-width="${thickness + ol * 2}" />`);
      });
    }
    segs.forEach(([x1, y1, x2, y2]) => {
      parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-opacity="${op}" stroke-width="${thickness}" />`);
    });
  } else if (kind === 'chevron') {
    const apexY = cy + gap;
    drawPolyline(
      [
        [cx - size, apexY + size],
        [cx, apexY],
        [cx + size, apexY + size],
      ],
      false,
    );
  } else if (kind === 'diamond') {
    const r = gap + size;
    drawPolyline(
      [
        [cx, cy - r],
        [cx + r, cy],
        [cx, cy + r],
        [cx - r, cy],
      ],
      true,
    );
  } else if (kind === 'brackets') {
    const xL = cx - gap - size * 0.4;
    const xR = cx + gap + size * 0.4;
    const halfH = size;
    const tick = Math.max(3, size * 0.45);
    drawPolyline(
      [
        [xL + tick, cy - halfH],
        [xL, cy - halfH],
        [xL, cy + halfH],
        [xL + tick, cy + halfH],
      ],
      false,
    );
    drawPolyline(
      [
        [xR - tick, cy - halfH],
        [xR, cy - halfH],
        [xR, cy + halfH],
        [xR - tick, cy + halfH],
      ],
      false,
    );
  } else {
    const showArm = (name) => {
      if (Array.isArray(arms) && arms.length > 0) return arms.includes(name);
      return name !== 'top' || !t_shape;
    };
    if (showArm('bottom')) drawRect(cx - thickness / 2, cy + gap, thickness, size);
    if (showArm('left')) drawRect(cx - gap - size, cy - thickness / 2, size, thickness);
    if (showArm('right')) drawRect(cx + gap, cy - thickness / 2, size, thickness);
    if (showArm('top')) drawRect(cx - thickness / 2, cy - gap - size, thickness, size);
  }

  const inner = parts.join('');
  if (!inner) return '';
  const px = layer.spin_pivot === 'center' ? baseCx : cx;
  const py = layer.spin_pivot === 'center' ? baseCy : cy;
  if (rotation) {
    return `<g transform="rotate(${rotation} ${px} ${py})">${inner}</g>`;
  }
  return inner;
}

function buildCrosshairSvgInner(cfg, cx = 110, cy = 110) {
  if (!cfg || !Array.isArray(cfg.layers)) return '';
  const globalPivotSelf = cfg.spin_pivot === 'self';
  const gRot = Number(cfg.rotation) || 0;
  const ox = Number(cfg.offset_x) || 0;
  const oy = Number(cfg.offset_y) || 0;
  let body = cfg.layers
    .map((l, idx) => {
      const s = buildLayerSvg(l, cx + ox, cy + oy);
      if (!s) return '';
      const lcx = cx + ox + (Number(l.offset_x) || 0);
      const lcy = cy + oy + (Number(l.offset_y) || 0);
      const px = l.spin_pivot === 'center' ? cx : lcx;
      const py = l.spin_pivot === 'center' ? cy : lcy;
      const wrapped = globalPivotSelf && gRot ? `<g transform="rotate(${gRot} ${lcx} ${lcy})">${s}</g>` : s;
      return `<g class="xhair-layer-spin-group" data-layer-idx="${idx}" data-pivot-x="${px}" data-pivot-y="${py}" data-self-x="${lcx}" data-self-y="${lcy}">${wrapped}</g>`;
    })
    .join('');
  if (!globalPivotSelf && gRot) {
    body = `<g transform="rotate(${gRot} ${cx} ${cy})">${body}</g>`;
  }
  return body;
}

function buildCenterGuideSvg(cx = 110, cy = 110) {
  const arm = 104;
  const gap = 6;
  const ticks = [20, 40, 60, 80]
    .map(
      (d) =>
        `<line x1="${cx - d}" y1="${cy - 3}" x2="${cx - d}" y2="${cy + 3}"/>` +
        `<line x1="${cx + d}" y1="${cy - 3}" x2="${cx + d}" y2="${cy + 3}"/>` +
        `<line x1="${cx - 3}" y1="${cy - d}" x2="${cx + 3}" y2="${cy - d}"/>` +
        `<line x1="${cx - 3}" y1="${cy + d}" x2="${cx + 3}" y2="${cy + d}"/>`
    )
    .join('');
  return (
    `<g pointer-events="none" stroke-linecap="round">` +
    `<g stroke="rgba(0,0,0,0.73)" stroke-width="3">` +
    `<circle cx="${cx}" cy="${cy}" r="12" fill="none"/>` +
    `<line x1="${cx - 24}" y1="${cy}" x2="${cx - 12}" y2="${cy}"/>` +
    `<line x1="${cx + 12}" y1="${cy}" x2="${cx + 24}" y2="${cy}"/>` +
    `<line x1="${cx}" y1="${cy - 24}" x2="${cx}" y2="${cy - 12}"/>` +
    `<line x1="${cx}" y1="${cy + 12}" x2="${cx}" y2="${cy + 24}"/>` +
    `<line x1="${cx - 5}" y1="${cy}" x2="${cx + 5}" y2="${cy}"/>` +
    `<line x1="${cx}" y1="${cy - 5}" x2="${cx}" y2="${cy + 5}"/>` +
    `</g>` +
    `<g stroke="#ff2e88" stroke-width="1.3">` +
    `<circle cx="${cx}" cy="${cy}" r="12" fill="none"/>` +
    `<line x1="${cx - 24}" y1="${cy}" x2="${cx - 12}" y2="${cy}"/>` +
    `<line x1="${cx + 12}" y1="${cy}" x2="${cx + 24}" y2="${cy}"/>` +
    `<line x1="${cx}" y1="${cy - 24}" x2="${cx}" y2="${cy - 12}"/>` +
    `<line x1="${cx}" y1="${cy + 12}" x2="${cx}" y2="${cy + 24}"/>` +
    `<line x1="${cx - 5}" y1="${cy}" x2="${cx + 5}" y2="${cy}"/>` +
    `<line x1="${cx}" y1="${cy - 5}" x2="${cx}" y2="${cy + 5}"/>` +
    `</g>` +
    `</g>`
  );
}

function setXhairCenterGuide(next) {
  const flag = Boolean(next);
  if (showXhairCenterGuide === flag && xhairCenterGuideBtn?.classList.contains('is-active') === flag) {
    return;
  }
  showXhairCenterGuide = flag;
  if (xhairCenterGuideBtn) {
    xhairCenterGuideBtn.classList.toggle('is-active', flag);
    xhairCenterGuideBtn.setAttribute('aria-pressed', flag ? 'true' : 'false');
    const label = currentLang === 'en' ? 'Show screen center' : 'Показать центр экрана';
    xhairCenterGuideBtn.title = label;
    xhairCenterGuideBtn.setAttribute('aria-label', label);
  }
  renderCrosshairPreview();
  invoke('set_crosshair_center_guide', { show: flag }).catch((err) => {
    console.error('Failed to toggle center guide:', err);
  });
}

xhairCenterGuideBtn?.addEventListener('click', () => {
  setXhairCenterGuide(!showXhairCenterGuide);
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && showXhairCenterGuide) {
    setXhairCenterGuide(false);
  }
});

window.addEventListener('beforeunload', () => {
  if (showXhairCenterGuide) {
    invoke('set_crosshair_center_guide', { show: false }).catch(() => {});
  }
});

function renderCrosshairPreview() {
  if (!crosshairPreviewSvg) return;
  const guideSvg = showXhairCenterGuide ? buildCenterGuideSvg(110, 110) : '';
  const slot = getActiveSlot();
  if (!slot || !slot.show_crosshair) {
    crosshairPreviewSvg.style.opacity = showXhairCenterGuide ? '1' : '0.25';
    crosshairPreviewSvg.style.transform = '';
    crosshairPreviewSvg.innerHTML =
      guideSvg +
      `<text x="110" y="115" text-anchor="middle" fill="#fff" font-size="13" opacity="0.7">${
        currentLang === 'en' ? 'Hidden' : 'Скрыт'
      }</text>`;
    return;
  }
  crosshairPreviewSvg.style.opacity = '1';
  crosshairPreviewSvg.style.transform = '';
  crosshairPreviewSvg.innerHTML =
    guideSvg + `<g id="xhair-spin-group">${buildCrosshairSvgInner(slot.config, 110, 110)}</g>`;
}

function renderCrosshairLayers() {
  if (!xhairLayersList) return;
  const slot = getActiveSlot();
  const layers = slot?.config.layers || [];
  const isEn = currentLang === 'en';
  xhairLayersList.innerHTML = '';

  if (layers.length === 0) {
    xhairLayersList.innerHTML = `<div class="xhair-layers-empty">${isEn ? 'No layers yet' : 'Нет слоёв'}</div>`;
    return;
  }

  let justDraggedLayer = false;
  layers.forEach((layer, i) => {
    const row = document.createElement('div');
    row.className = `xhair-layer-row${i === activeLayerIdx ? ' is-active' : ''}${layer.visible ? '' : ' is-hidden-layer'}`;
    row.dataset.layerIdx = String(i);
    row.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      if (e.target instanceof Element && e.target.closest('button, input, label, md-outlined-button, md-icon-button')) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();

      const items = Array.from(xhairLayersList.querySelectorAll('.xhair-layer-row'));
      const rowHeight = row.getBoundingClientRect().height;
      const startY = e.clientY;
      let hoverIdx = i;
      let movedAny = false;
      justDraggedLayer = false;

      const onMove = (ev) => {
        const dy = ev.clientY - startY;
        if (!movedAny && Math.abs(dy) < 4) return;
        movedAny = true;
        justDraggedLayer = true;
        row.classList.add('is-dragging');
        document.body.style.cursor = 'grabbing';
        row.style.transition = 'box-shadow 0.18s ease';
        row.style.transform = `translateY(${dy}px)`;
        hoverIdx = Math.max(0, Math.min(items.length - 1, i + Math.round(dy / rowHeight)));

        items.forEach((el, idx) => {
          if (idx === i) return;
          if (i < hoverIdx && idx > i && idx <= hoverIdx) {
            el.style.transform = `translateY(-${rowHeight}px)`;
          } else if (i > hoverIdx && idx < i && idx >= hoverIdx) {
            el.style.transform = `translateY(${rowHeight}px)`;
          } else {
            el.style.transform = '';
          }
        });
      };

      const onUp = () => {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        document.body.style.cursor = '';
        if (!movedAny) return;

        const targetOffset = (hoverIdx - i) * rowHeight;
        row.style.position = 'relative';
        row.style.zIndex = '10';
        row.style.transition =
          'transform 0.2s cubic-bezier(0.2, 0, 0, 1), border-radius 0.2s ease, background-color 0.2s ease, box-shadow 0.2s ease';
        row.style.transform = `translateY(${targetOffset}px)`;
        row.classList.remove('is-dragging');

        setTimeout(() => {
          items.forEach((el) => {
            el.style.transition = '';
            el.style.transform = '';
            el.style.position = '';
            el.style.zIndex = '';
          });
          setTimeout(() => {
            justDraggedLayer = false;
          }, 80);
          if (hoverIdx !== i) {
            const [moved] = layers.splice(i, 1);
            layers.splice(hoverIdx, 0, moved);
            if (activeLayerIdx === i) {
              activeLayerIdx = hoverIdx;
            } else if (i < activeLayerIdx && hoverIdx >= activeLayerIdx) {
              activeLayerIdx -= 1;
            } else if (i > activeLayerIdx && hoverIdx <= activeLayerIdx) {
              activeLayerIdx += 1;
            }
            renderCrosshairLayers();
            loadActiveLayerIntoControls();
            renderCrosshairSlots();
            syncCrosshair();
          }
        }, 200);
      };

      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });
    const labelPair = LAYER_KIND_LABELS[layer.kind] || [layer.kind, layer.kind];
    row.innerHTML = `
      <div class="xhair-layer-info">
        <div class="xhair-layer-thumb">
          <svg viewBox="0 0 80 80" shape-rendering="geometricPrecision">${buildLayerSvg(
            { ...layer, visible: true, rotation: 0 },
            40,
            40,
          )}</svg>
        </div>
        <span class="xhair-layer-name">${isEn ? labelPair[1] : labelPair[0]}</span>
      </div>
      <div class="xhair-layer-actions">
        <button type="button" class="xhair-layer-icon-btn btn-layer-eye" aria-label="Visibility" title="${isEn ? 'Visibility' : 'Видимость'}">
          <span class="material-symbols-rounded">${layer.visible ? 'visibility' : 'visibility_off'}</span>
        </button>
        <button type="button" class="xhair-layer-icon-btn btn-layer-dup" aria-label="Duplicate" title="${isEn ? 'Duplicate' : 'Дублировать'}">
          <span class="material-symbols-rounded">content_copy</span>
        </button>
        <button type="button" class="xhair-layer-icon-btn btn-layer-del" aria-label="Delete" title="${isEn ? 'Delete' : 'Удалить'}">
          <span class="material-symbols-rounded">delete</span>
        </button>
      </div>
    `;
    row.addEventListener('click', (e) => {
      if (justDraggedLayer) {
        justDraggedLayer = false;
        return;
      }
      if (e.target instanceof Element && e.target.closest('.xhair-layer-actions')) return;
      activeLayerIdx = i;
      renderCrosshairLayers();
      loadActiveLayerIntoControls();
    });
    row.querySelector('.btn-layer-eye')?.addEventListener('click', (e) => {
      e.stopPropagation();
      layer.visible = !layer.visible;
      renderCrosshairLayers();
      syncCrosshair();
    });
    row.querySelector('.btn-layer-up')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (i === 0) return;
      [layers[i - 1], layers[i]] = [layers[i], layers[i - 1]];
      activeLayerIdx = i - 1;
      renderCrosshairLayers();
      syncCrosshair();
    });
    row.querySelector('.btn-layer-down')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (i >= layers.length - 1) return;
      [layers[i + 1], layers[i]] = [layers[i], layers[i + 1]];
      activeLayerIdx = i + 1;
      renderCrosshairLayers();
      syncCrosshair();
    });
    row.querySelector('.btn-layer-dup')?.addEventListener('click', (e) => {
      e.stopPropagation();
      layers.splice(i + 1, 0, makeLayer({ ...layer }));
      activeLayerIdx = i + 1;
      renderCrosshairLayers();
      loadActiveLayerIntoControls();
      syncCrosshair();
    });
    row.querySelector('.btn-layer-del')?.addEventListener('click', (e) => {
      e.stopPropagation();
      layers.splice(i, 1);
      if (activeLayerIdx >= layers.length) activeLayerIdx = Math.max(0, layers.length - 1);
      renderCrosshairLayers();
      loadActiveLayerIntoControls();
      renderCrosshairSlots();
      syncCrosshair();
    });
    xhairLayersList.appendChild(row);
  });
}

function renderCrosshairSlots() {
  if (!xhairSlotStrip) return;
  const isEn = currentLang === 'en';
  xhairSlotStrip.innerHTML = '';
  crosshairState.slots.forEach((slot, idx) => {
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = `xhair-slot-pill${idx === crosshairState.active_slot ? ' is-active' : ''}${
      slot.enabled ? '' : ' is-disabled'
    }`;
    pill.innerHTML = `
      <span class="xhair-slot-pill-top">
        <span>${isEn ? 'Slot' : 'Слот'} ${idx + 1}</span>
      </span>
      <span class="xhair-slot-pill-name">${slot.key || '—'}</span>
    `;
    pill.addEventListener('click', () => {
      crosshairState.active_slot = idx;
      activeLayerIdx = 0;
      loadActiveSlotIntoControls();
      renderCrosshairSlots();
      syncCrosshair();
    });
    xhairSlotStrip.appendChild(pill);
  });
}

let customXhairPresets = [];
try {
  const savedP = JSON.parse(localStorage.getItem('stormhub-xhair-presets') || '[]');
  if (Array.isArray(savedP)) customXhairPresets = savedP;
} catch {}

let customXhairProfiles = [];
try {
  const savedProf = JSON.parse(localStorage.getItem('stormhub-xhair-profiles') || '[]');
  if (Array.isArray(savedProf)) customXhairProfiles = savedProf;
} catch {}

function persistCustomXhairPresets() {
  try {
    localStorage.setItem('stormhub-xhair-presets', JSON.stringify(customXhairPresets));
  } catch {}
  appStore?.set('customXhairPresets', customXhairPresets).catch(() => {});
}

function persistCustomXhairProfiles() {
  try {
    localStorage.setItem('stormhub-xhair-profiles', JSON.stringify(customXhairProfiles));
  } catch {}
  appStore?.set('customXhairProfiles', customXhairProfiles).catch(() => {});
}

function normalizeCrosshairProfileState(raw) {
  const base = createDefaultCrosshairState();
  const src = raw && typeof raw === 'object' ? raw : {};
  const srcSlots = Array.isArray(src.slots) ? src.slots : [];
  return {
    enabled: src.enabled !== undefined ? Boolean(src.enabled) : crosshairState.enabled,
    slot_switch_enabled: src.slot_switch_enabled !== false,
    toggle_key: String(src.toggle_key || ''),
    active_slot: Math.max(0, Math.min(6, Number(src.active_slot) || 0)),
    slots: base.slots.map((defSlot, i) => {
      const s = srcSlots[i] || defSlot;
      const layers =
        Array.isArray(s.config?.layers) && s.config.layers.length > 0
          ? s.config.layers.map((l) => makeLayer(l))
          : [makeLayer()];
      return {
        name: String(s.name || defSlot.name),
        enabled: s.enabled !== false,
        show_crosshair: s.show_crosshair !== false,
        key: String(s.key ?? ''),
        config: makeSlotConfig(layers, {
          enabled: s.config?.enabled !== false,
          rotation: Number(s.config?.rotation) || 0,
          offset_x: Number(s.config?.offset_x) || 0,
          offset_y: Number(s.config?.offset_y) || 0,
          spin_enabled: Boolean(s.config?.spin_enabled),
          spin_dir: s.config?.spin_dir || 'cw',
          spin_speed: Number(s.config?.spin_speed ?? 90),
        }),
      };
    }),
  };
}

function downloadProfileJson(name, stateObj) {
  const payload = {
    format: 'stormhub-xhair-profile',
    version: 1,
    name: String(name || 'StormHub Profile'),
    state: normalizeCrosshairProfileState(stateObj),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = String(name || 'profile').replace(/[^a-zA-Z0-9а-яА-ЯёЁ_-]+/g, '_');
  a.href = url;
  a.download = `stormhub-profile-${safeName || 'setup'}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function applyCrosshairProfileState(stateObj) {
  const normalized = normalizeCrosshairProfileState(stateObj);
  // Keep global toggle hotkey, fixed-slot mode, and active editor slot independent from profiles
  normalized.enabled = crosshairState.enabled;
  normalized.slot_switch_enabled = crosshairState.slot_switch_enabled;
  normalized.toggle_key = crosshairState.toggle_key;
  normalized.active_slot = crosshairState.active_slot;
  crosshairState = normalized;
  activeLayerIdx = 0;
  if (xhairEnabledSwitch) xhairEnabledSwitch.selected = Boolean(crosshairState.enabled);
  syncFixedSlotUI();
  loadActiveSlotIntoControls();
  renderCrosshairSlots();
  syncCrosshair();
  activeXhairTab = 'editor';
  setXhairSwitchSelection('editor');
  const tEditor = document.getElementById('xhair-tab-editor');
  const tPresets = document.getElementById('xhair-tab-presets');
  if (tEditor) tEditor.hidden = false;
  if (tPresets) tPresets.hidden = true;
}

xhairPresetTypeTabs?.querySelectorAll('.xhair-itab').forEach((btn) => {
  btn.addEventListener('click', () => {
    const ptype = btn.dataset.ptype || 'crosshairs';
    xhairPresetTypeTabs.querySelectorAll('.xhair-itab').forEach((b) => {
      b.classList.toggle('is-active', b === btn);
    });
    if (xhairPresetsCrosshairsPane) xhairPresetsCrosshairsPane.hidden = ptype !== 'crosshairs';
    if (xhairPresetsProfilesPane) xhairPresetsProfilesPane.hidden = ptype !== 'profiles';
    if (ptype === 'profiles') renderCrosshairProfiles();
  });
});

function renderCrosshairProfiles() {
  if (!xhairProfilesGrid) return;
  const isEn = currentLang === 'en';
  xhairProfilesGrid.innerHTML = '';

  customXhairProfiles.forEach((profile, idx) => {
    const st = normalizeCrosshairProfileState(profile.state);
    const card = document.createElement('div');
    card.className = 'xhair-profile-card';
    card.dataset.profileIdx = String(idx);
    card.dataset.profileName = String(profile.name);
    const toggleLbl = st.toggle_key ? formatKeyLabel(st.toggle_key, isEn) : '—';
    const switchLbl = st.slot_switch_enabled
      ? (isEn ? 'Slots: ON' : 'Слоты: ВКЛ')
      : (isEn ? 'Fixed' : 'Фикс.');

    const slotsHtml = st.slots
      .map((s) => {
        const keyLbl = s.key ? formatKeyLabel(s.key, isEn) : '—';
        return `
          <div class="xhair-profile-slot-mini ${s.enabled && s.show_crosshair ? '' : 'is-off'}" title="${String(s.name).replace(/"/g, '&quot;')}">
            <svg viewBox="0 0 110 110" shape-rendering="geometricPrecision">${buildCrosshairSvgInner(s.config, 55, 55)}</svg>
            <span class="xhair-profile-slot-key">${String(keyLbl).replace(/</g, '&lt;')}</span>
          </div>
        `;
      })
      .join('');

    card.innerHTML = `
      <div class="xhair-profile-slots">${slotsHtml}</div>
      <div class="xhair-profile-actions">
        <div class="xhair-profile-name">${String(profile.name).replace(/</g, '&lt;')}</div>
        <div class="xhair-btn-group">
          <md-outlined-button type="button" data-act="export">${isEn ? 'Export' : 'Экспорт'}</md-outlined-button>
          <md-filled-button type="button" data-act="apply">${isEn ? 'Apply' : 'Применить'}</md-filled-button>
        </div>
      </div>
    `;

    card.querySelector('[data-act="apply"]')?.addEventListener('click', () => {
      applyCrosshairProfileState(profile.state);
      showNoticeToast(isEn ? `Profile applied: ${profile.name}` : `Применён набор: ${profile.name}`, true);
    });
    card.querySelector('[data-act="export"]')?.addEventListener('click', async () => {
      const safeName = String(profile.name || 'profile').replace(/[^a-zA-Z0-9а-яА-ЯёЁ_-]+/g, '_');
      const payload = {
        format: 'stormhub-xhair-profile',
        version: 1,
        name: String(profile.name || 'StormHub Profile'),
        state: normalizeCrosshairProfileState(profile.state),
      };
      const chosenFolder = await openCustomPathPicker({
        mode: 'folder',
        title: isEn ? 'Choose folder to save profile' : 'Выберите папку для сохранения набора',
      });
      if (!chosenFolder) return;
      const sep = chosenFolder.endsWith('\\') || chosenFolder.endsWith('/') ? '' : '\\';
      try {
        await invoke('write_fs_file_text', {
          path: `${chosenFolder}${sep}stormhub-profile-${safeName}.json`,
          content: JSON.stringify(payload, null, 2),
        });
        showNoticeToast(isEn ? `Exported: ${profile.name}` : `Экспортировано: ${profile.name}`, true);
      } catch (err) {
        console.error('Export profile failed:', err);
        showNoticeToast(isEn ? 'Failed to export profile' : 'Ошибка экспорта набора', false);
      }
    });
    xhairProfilesGrid.appendChild(card);
  });

  // Split dashed card matching custom macros (New profile | Import)
  const splitCard = document.createElement('div');
  splitCard.className = 'add-macro-card add-macro-split';
  splitCard.innerHTML = `
    <button type="button" class="add-macro-half add-macro-new" data-act="new-profile">
      <span class="material-symbols-rounded add-macro-card-icon">add</span>
      <span class="add-macro-card-label">${isEn ? 'New profile' : 'Новый набор'}</span>
    </button>
    <button type="button" class="add-macro-half add-macro-paste" data-act="import-profile">
      <span class="material-symbols-rounded add-macro-card-icon">file_upload</span>
      <span class="add-macro-card-label">${isEn ? 'Import' : 'Импорт'}</span>
    </button>
  `;

  splitCard.querySelector('[data-act="new-profile"]')?.addEventListener('click', () => {
    const overlay = document.createElement('div');
    overlay.className = 'confirm-overlay';
    overlay.innerHTML = `
      <div class="confirm-dialog" role="dialog" aria-modal="true">
        <div class="confirm-title">${isEn ? 'New profile' : 'Новый набор'}</div>
        <div class="confirm-desc">${isEn ? 'Saves all 7 slots, keys, and settings.' : 'Сохранит все 7 слотов, клавиши и настройки.'}</div>
        <input type="text" class="paste-code-input profile-name-modal-input" placeholder="${isEn ? 'Profile name...' : 'Название набора...'}" />
        <div class="confirm-actions">
          <button type="button" class="confirm-btn confirm-btn-cancel">${isEn ? 'Cancel' : 'Отмена'}</button>
          <button type="button" class="confirm-btn confirm-btn-primary">${isEn ? 'Save' : 'Сохранить'}</button>
        </div>
      </div>
    `;
    const input = overlay.querySelector('.profile-name-modal-input');
    const close = () => {
      overlay.classList.remove('is-open');
      setTimeout(() => overlay.remove(), 160);
      document.removeEventListener('keydown', onKey);
    };
    const submit = () => {
      const rawName = (input?.value || '').trim();
      const name = rawName || (isEn ? `Profile ${customXhairProfiles.length + 1}` : `Набор ${customXhairProfiles.length + 1}`);
      customXhairProfiles.unshift({
        name,
        state: normalizeCrosshairProfileState(crosshairState),
      });
      persistCustomXhairProfiles();
      close();
      renderCrosshairProfiles();
      showNoticeToast(isEn ? `Saved profile: ${name}` : `Сохранён набор: ${name}`, true);
    };
    const onKey = (ev) => {
      if (ev.key === 'Escape') close();
      if (ev.key === 'Enter') {
        ev.preventDefault();
        submit();
      }
    };
    document.addEventListener('keydown', onKey);
    overlay.addEventListener('click', (ev) => {
      if (ev.target === overlay) close();
    });
    overlay.querySelector('.confirm-btn-cancel')?.addEventListener('click', close);
    overlay.querySelector('.confirm-btn-primary')?.addEventListener('click', submit);
    document.body.appendChild(overlay);
    requestAnimationFrame(() => {
      overlay.classList.add('is-open');
      input?.focus();
    });
  });

  splitCard.querySelector('[data-act="import-profile"]')?.addEventListener('click', async () => {
    const chosen = await openCustomPathPicker({
      mode: 'file',
      title: isEn ? 'Import profile JSON' : 'Импорт JSON набора',
      extensions: ['json'],
    });
    if (!chosen) return;
    try {
      const text = await invoke('read_fs_file_text', { path: chosen });
      const parsed = JSON.parse(text);
      const rawState = parsed?.format === 'stormhub-xhair-profile' && parsed.state ? parsed.state : parsed;
      if (!rawState || !Array.isArray(rawState.slots) || rawState.slots.length === 0) {
        showNoticeToast(isEn ? 'Invalid profile JSON' : 'Неверный формат JSON набора', false);
        return;
      }
      const baseName = chosen.split(/[\\/]/).pop()?.replace(/\.json$/i, '').replace(/^stormhub-profile-/i, '') || '';
      const name = String(parsed?.name || baseName || (isEn ? 'Imported profile' : 'Импортированный набор')).trim();
      customXhairProfiles.unshift({ name, state: normalizeCrosshairProfileState(rawState) });
      persistCustomXhairProfiles();
      renderCrosshairProfiles();
      showNoticeToast(isEn ? `Imported profile: ${name}` : `Импортирован набор: ${name}`, true);
    } catch (err) {
      console.error('Profile import error:', err);
      showNoticeToast(isEn ? 'Failed to read profile JSON' : 'Ошибка чтения JSON набора', false);
    }
  });

  xhairProfilesGrid.appendChild(splitCard);
}

xhairProfileSaveBtn?.addEventListener('click', () => {
  const isEn = currentLang === 'en';
  const rawName = xhairProfileNameInput?.value?.trim() || '';
  const name = rawName || (isEn ? `Profile ${customXhairProfiles.length + 1}` : `Набор ${customXhairProfiles.length + 1}`);
  customXhairProfiles.unshift({
    name,
    state: normalizeCrosshairProfileState(crosshairState),
  });
  persistCustomXhairProfiles();
  if (xhairProfileNameInput) xhairProfileNameInput.value = '';
  renderCrosshairProfiles();
  showNoticeToast(isEn ? `Saved profile: ${name}` : `Сохранён набор: ${name}`, true);
});

xhairProfileExportBtn?.addEventListener('click', () => {
  const isEn = currentLang === 'en';
  const name = xhairProfileNameInput?.value?.trim() || (isEn ? 'Current setup' : 'Текущий набор');
  downloadProfileJson(name, crosshairState);
});

xhairProfileImportBtn?.addEventListener('click', async () => {
  const isEn = currentLang === 'en';
  const chosen = await openCustomPathPicker({
    mode: 'file',
    title: isEn ? 'Import profile JSON' : 'Импорт JSON набора',
    extensions: ['json'],
  });
  if (!chosen) return;
  try {
    const text = await invoke('read_fs_file_text', { path: chosen });
    const parsed = JSON.parse(text);
    const rawState = parsed?.format === 'stormhub-xhair-profile' && parsed.state ? parsed.state : parsed;
    if (!rawState || !Array.isArray(rawState.slots) || rawState.slots.length === 0) {
      showNoticeToast(isEn ? 'Invalid profile JSON' : 'Неверный формат JSON набора', false);
      return;
    }
    const baseName = chosen.split(/[\\/]/).pop()?.replace(/\.json$/i, '').replace(/^stormhub-profile-/i, '') || '';
    const name = String(parsed?.name || baseName || (isEn ? 'Imported profile' : 'Импортированный набор')).trim();
    const normalized = normalizeCrosshairProfileState(rawState);
    customXhairProfiles.unshift({ name, state: normalized });
    persistCustomXhairProfiles();
    renderCrosshairProfiles();
    showNoticeToast(isEn ? `Imported profile: ${name}` : `Импортирован набор: ${name}`, true);
  } catch (err) {
    console.error('Profile import error:', err);
    showNoticeToast(isEn ? 'Failed to read profile JSON' : 'Ошибка чтения JSON набора', false);
  }
});

xhairProfileImportInput?.addEventListener('change', async () => {
  const file = xhairProfileImportInput.files?.[0];
  if (!file) return;
  const isEn = currentLang === 'en';
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const rawState = parsed?.format === 'stormhub-xhair-profile' && parsed.state ? parsed.state : parsed;
    if (!rawState || !Array.isArray(rawState.slots) || rawState.slots.length === 0) {
      showNoticeToast(isEn ? 'Invalid profile JSON' : 'Неверный формат JSON набора', false);
      return;
    }
    const baseName = file.name.replace(/\.json$/i, '').replace(/^stormhub-profile-/i, '');
    const name = String(parsed?.name || baseName || (isEn ? 'Imported profile' : 'Импортированный набор')).trim();
    const normalized = normalizeCrosshairProfileState(rawState);
    customXhairProfiles.unshift({ name, state: normalized });
    persistCustomXhairProfiles();
    renderCrosshairProfiles();
    showNoticeToast(isEn ? `Imported profile: ${name}` : `Импортирован набор: ${name}`, true);
  } catch (err) {
    console.error('Profile import error:', err);
    showNoticeToast(isEn ? 'Failed to read profile JSON' : 'Ошибка чтения JSON набора', false);
  } finally {
    xhairProfileImportInput.value = '';
  }
});

function showSlotPickDialog(presetName) {
  return new Promise((resolve) => {
    const isEn = currentLang === 'en';
    const overlay = document.createElement('div');
    overlay.className = 'confirm-overlay';
    const btnsHtml = crosshairState.slots
      .map((s, i) => {
        const keyLbl = s.key ? formatKeyLabel(s.key, isEn) : '—';
        return `
          <button type="button" class="slot-pick-btn" data-slot-idx="${i}">
            <svg viewBox="0 0 110 110" shape-rendering="geometricPrecision">${buildCrosshairSvgInner(s.config, 55, 55)}</svg>
            <span class="slot-pick-name">${String(s.name || `${isEn ? 'Slot' : 'Слот'} ${i + 1}`).replace(/</g, '&lt;')}</span>
            <span class="slot-pick-key">${String(keyLbl).replace(/</g, '&lt;')}</span>
          </button>
        `;
      })
      .join('');
    overlay.innerHTML = `
      <div class="confirm-dialog" role="dialog" aria-modal="true" style="max-width: 420px; width: 92vw;">
        <div class="confirm-title">${isEn ? 'Apply preset to slot' : 'Применить пресет на слот'}</div>
        <div class="confirm-desc">${
          isEn
            ? `Choose which slot should receive "${String(presetName).replace(/</g, '&lt;')}".`
            : `Выберите слот, куда применить «${String(presetName).replace(/</g, '&lt;')}».`
        }</div>
        <div class="slot-pick-grid">${btnsHtml}</div>
        <div class="confirm-actions">
          <button type="button" class="confirm-btn confirm-btn-cancel">${isEn ? 'Cancel' : 'Отмена'}</button>
        </div>
      </div>
    `;
    const close = (val) => {
      overlay.classList.remove('is-open');
      setTimeout(() => overlay.remove(), 160);
      document.removeEventListener('keydown', onKey);
      resolve(val);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') close(null);
    };
    document.addEventListener('keydown', onKey);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) close(null);
    });
    overlay.querySelector('.confirm-btn-cancel')?.addEventListener('click', () => close(null));
    overlay.querySelectorAll('.slot-pick-btn').forEach((btn) => {
      btn.addEventListener('click', () => close(Number(btn.dataset.slotIdx)));
    });
    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('is-open'));
  });
}

function renderCrosshairPresets() {
  if (!xhairPresetsGrid) return;
  const isEn = currentLang === 'en';
  xhairPresetsGrid.innerHTML = '';

  if (customXhairPresets.length === 0) {
    xhairPresetsGrid.innerHTML = `<div class="xhair-profile-empty">${
      isEn
        ? 'No saved crosshair presets yet. Click "Save preset" in the editor to add one.'
        : 'Пока нет сохранённых пресетов прицелов. Нажмите «В пресеты» в редакторе, чтобы добавить.'
    }</div>`;
    renderCrosshairProfiles();
    return;
  }

  const appendTile = (name, cfgObj, userIdx = -1) => {
    const layerCount = Array.isArray(cfgObj?.layers) ? cfgObj.layers.length : 1;
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'xhair-preset-tile';
    if (userIdx >= 0) {
      tile.dataset.presetIdx = String(userIdx);
      tile.dataset.presetName = String(name);
    }
    tile.innerHTML = `
      <div class="xhair-preset-tile-preview">
        <svg viewBox="0 0 110 110" shape-rendering="geometricPrecision">${buildCrosshairSvgInner(cfgObj, 55, 55)}</svg>
      </div>
      <div class="xhair-preset-tile-footer">
        <div class="xhair-preset-tile-name">${String(name).replace(/</g, '&lt;')}</div>
        <span class="xhair-preset-tile-meta">${layerCount} ${isEn ? 'lyr' : 'сл.'}</span>
      </div>
    `;
    tile.addEventListener('click', async () => {
      const targetIdx = await showSlotPickDialog(name);
      if (targetIdx === null || !crosshairState.slots[targetIdx]) return;
      crosshairState.active_slot = targetIdx;
      const slot = crosshairState.slots[targetIdx];
      slot.config = JSON.parse(JSON.stringify(cfgObj));
      slot.show_crosshair = true;
      activeLayerIdx = 0;
      loadActiveSlotIntoControls();
      renderCrosshairSlots();
      syncCrosshair();
      activeXhairTab = 'editor';
      setXhairSwitchSelection('editor');
      const tEditor = document.getElementById('xhair-tab-editor');
      const tPresets = document.getElementById('xhair-tab-presets');
      if (tEditor) tEditor.hidden = false;
      if (tPresets) tPresets.hidden = true;
      showNoticeToast(
        isEn ? `Applied to ${slot.name}` : `Применено на «${slot.name}»`,
        true,
      );
    });
    xhairPresetsGrid.appendChild(tile);
  };

  customXhairPresets.forEach((p, idx) => appendTile(p.name, p.config, idx));
  renderCrosshairProfiles();
}

xhairSavePresetBtn?.addEventListener('click', () => {
  const slot = getActiveSlot();
  if (!slot) return;
  const presetName = (slot.name || `Preset ${customXhairPresets.length + 1}`).trim();
  customXhairPresets.unshift({
    name: presetName,
    config: JSON.parse(JSON.stringify(slot.config)),
  });
  persistCustomXhairPresets();
  showNoticeToast(currentLang === 'en' ? 'Saved to presets' : 'Сохранено в пресеты', true);
  renderCrosshairPresets();
});

function renderCrosshairSlotsOverview() {
  if (!xhairSlotsOverview) return;
  const isEn = currentLang === 'en';
  xhairSlotsOverview.innerHTML = '';
  crosshairState.slots.forEach((slot, idx) => {
    const card = document.createElement('div');
    card.className = `xhair-slot-card${idx === crosshairState.active_slot ? ' is-active' : ''}${
      slot.enabled ? '' : ' is-disabled'
    }`;
    const layersCount = slot.config.layers.length;
    card.innerHTML = `
      <div class="xhair-slot-card-preview">
        <svg viewBox="0 0 110 110" shape-rendering="geometricPrecision">${
          slot.show_crosshair ? buildCrosshairSvgInner(slot.config, 55, 55) : ''
        }</svg>
      </div>
      <div class="xhair-slot-card-body">
        <div class="xhair-slot-card-title">${isEn ? 'Slot' : 'Слот'} ${idx + 1}</div>
        <div class="xhair-slot-card-meta">${isEn ? 'Key' : 'Клавиша'}: ${slot.key || '—'} · ${layersCount} ${
          isEn ? 'layers' : 'сл.'
        }</div>
      </div>
      <div class="xhair-slot-card-actions">
        <md-switch class="slot-ov-switch" ${slot.enabled ? 'selected' : ''}></md-switch>
      </div>
    `;
    card.querySelector('.slot-ov-switch')?.addEventListener('change', (e) => {
      e.stopPropagation();
      slot.enabled = e.target.selected;
      card.classList.toggle('is-disabled', !slot.enabled);
      renderCrosshairSlots();
      if (idx === crosshairState.active_slot && xhairSlotEnabledSwitch) {
        xhairSlotEnabledSwitch.selected = slot.enabled;
      }
      syncCrosshair();
    });
    card.addEventListener('click', (e) => {
      if (e.target instanceof Element && e.target.closest('md-switch')) return;
      crosshairState.active_slot = idx;
      activeLayerIdx = 0;
      loadActiveSlotIntoControls();
      renderCrosshairSlots();
      syncCrosshair();
      activeXhairTab = 'editor';
      setXhairSwitchSelection('editor');
      const tEditor = document.getElementById('xhair-tab-editor');
      const tSlots = document.getElementById('xhair-tab-slots');
      if (tEditor) tEditor.hidden = false;
      if (tSlots) tSlots.hidden = true;
    });
    xhairSlotsOverview.appendChild(card);
  });
}

function applyCrosshairColorUI(color) {
  let matched = false;
  xhairColorSwatches.forEach((btn) => {
    const isMatch = btn.dataset.color?.toLowerCase() === color.toLowerCase();
    if (isMatch) matched = true;
    btn.classList.toggle('active', isMatch);
  });
  if (xhairCustomColorInput) xhairCustomColorInput.value = color;
  if (xhairCustomColorLabel) {
    xhairCustomColorLabel.classList.toggle('active', !matched);
    if (!matched) xhairCustomColorLabel.style.setProperty('--swatch', color);
  }
}

function setRangeUI(slider, input, val) {
  if (slider) slider.value = val;
  if (input) input.value = String(val);
}

function loadActiveLayerIntoControls() {
  const layer = getActiveLayer();
    const isMotionTab = document.querySelector('.xhair-itab.is-active')?.dataset.itab === 'motion';
    if (xhairLayerPropsCard && !isMotionTab) {
      xhairLayerPropsCard.style.opacity = layer ? '1' : '0.45';
      xhairLayerPropsCard.style.pointerEvents = layer ? 'auto' : 'none';
    }
  if (!layer) return;
  const isEn = currentLang === 'en';
  const pair = LAYER_KIND_LABELS[layer.kind] || [layer.kind, layer.kind];
  if (xhairLayerPropsTitle) {
    xhairLayerPropsTitle.textContent = `${isEn ? 'Layer' : 'Слой'}: ${isEn ? pair[1] : pair[0]}`;
  }
  xhairStyleSwitch?.querySelectorAll('md-outlined-segmented-button').forEach((b) => {
    b.selected = b.dataset.style === layer.kind;
  });
  const k = layer.kind;
  document.querySelectorAll('.xhair-prop-group').forEach((grp) => {
    const f = grp.dataset.for;
    if (f === 'cross') grp.hidden = k !== 'cross';
    else if (f === 'image') grp.hidden = k !== 'image';
    else if (f === 'shape') grp.hidden = k === 'image';
    else if (f === 'thick') grp.hidden = k === 'dot' || k === 'image';
    else if (f === 'gap') grp.hidden = k === 'dot' || k === 'circle' || k === 'image';
  });
  if (xhairTShapeSwitch) xhairTShapeSwitch.selected = Boolean(layer.t_shape);
  if (xhairImageClearBtn) xhairImageClearBtn.hidden = !layer.image_data;
  xhairAspectSwitch?.querySelectorAll('md-outlined-segmented-button').forEach((b) => {
    b.selected = b.dataset.aspect === (layer.image_aspect || 'original');
  });
  applyCrosshairColorUI(layer.color);
  if (xhairOutlineSwitch) xhairOutlineSwitch.selected = Boolean(layer.outline);
  const olHex = layer.outline_color || '#000000';
  if (xhairOutlineColorInput) xhairOutlineColorInput.value = olHex;
  if (xhairOutlineColorLabel) xhairOutlineColorLabel.style.setProperty('--swatch', olHex);
  setRangeUI(xhairSizeSlider, xhairSizeInput, layer.size);
  setRangeUI(xhairThicknessSlider, xhairThicknessInput, layer.thickness);
  setRangeUI(xhairGapSlider, xhairGapInput, layer.gap);
  setRangeUI(xhairOffsetXSlider, xhairOffsetXInput, layer.offset_x || 0);
  setRangeUI(xhairOffsetYSlider, xhairOffsetYInput, layer.offset_y || 0);
  setRangeUI(xhairLayerRotationSlider, xhairLayerRotationInput, layer.rotation || 0);
  setRangeUI(xhairOpacitySlider, xhairOpacityInput, Math.round((layer.opacity ?? 1) * 100));
  setRangeUI(xhairOutlineThickSlider, xhairOutlineThickInput, layer.outline_thickness);
  setRangeUI(xhairOutlineOpacitySlider, xhairOutlineOpacityInput, Math.round((layer.outline_opacity ?? 0.85) * 100));
}

function loadActiveSlotIntoControls() {
  const slot = getActiveSlot();
  if (!slot) return;
  const idx = crosshairState.active_slot;
  if (xhairSlotEditorTitle) {
    xhairSlotEditorTitle.textContent = currentLang === 'en' ? `Slot ${idx + 1}` : `Слот ${idx + 1}`;
  }
  if (xhairSlotNameInput) {
    const isDefaultSlotName = /^(Слот|Slot)\s*[1-7]$/i.test((slot.name || '').trim());
    xhairSlotNameInput.placeholder = currentLang === 'en' ? 'Enter name...' : 'Введите название...';
    xhairSlotNameInput.value = isDefaultSlotName ? '' : (slot.name || '');
  }
  if (xhairSlotKeyBtn) {
    xhairSlotKeyBtn.textContent = slot.key ? formatKeyLabel(slot.key, currentLang === 'en') : '—';
  }
  if (xhairSlotEnabledSwitch) xhairSlotEnabledSwitch.selected = Boolean(slot.enabled);
  if (xhairSlotShowSwitch) xhairSlotShowSwitch.selected = Boolean(slot.show_crosshair);
  const holdEnabled = Boolean(slot.hold_enabled);
  if (xhairSlotHoldEnabledSwitch) xhairSlotHoldEnabledSwitch.selected = holdEnabled;
  if (xhairSlotHoldDetails) xhairSlotHoldDetails.hidden = !holdEnabled;
  if (xhairSlotHoldKeyBtn) {
    xhairSlotHoldKeyBtn.textContent = slot.hold_key ? formatKeyLabel(slot.hold_key, currentLang === 'en') : '—';
  }
  const holdMode = slot.hold_mode === 'show' ? 'show' : 'hide';
  xhairSlotHoldModeSwitch?.querySelectorAll('md-outlined-segmented-button').forEach((b) => {
    b.selected = b.dataset.holdMode === holdMode;
  });
  if (xhairToggleKeyBtn) {
    xhairToggleKeyBtn.textContent = crosshairState.toggle_key
      ? formatKeyLabel(crosshairState.toggle_key, currentLang === 'en')
      : '—';
  }
  const cfg = slot.config;
  if (xhairSpinSwitch) xhairSpinSwitch.selected = Boolean(cfg.spin_enabled);
  xhairSpinDirSwitch?.querySelectorAll('md-outlined-segmented-button').forEach((b) => {
    b.selected = b.dataset.dir === (cfg.spin_dir || 'cw');
  });
  xhairSpinPivotSwitch?.querySelectorAll('md-outlined-segmented-button').forEach((b) => {
    b.selected = b.dataset.pivot === (cfg.spin_pivot === 'self' ? 'self' : 'center');
  });
  setRangeUI(xhairGlobalOffsetXSlider, xhairGlobalOffsetXInput, cfg.offset_x || 0);
  setRangeUI(xhairGlobalOffsetYSlider, xhairGlobalOffsetYInput, cfg.offset_y || 0);
  setRangeUI(xhairRotationSlider, xhairRotationInput, cfg.rotation || 0);
  setRangeUI(xhairSpinSpeedSlider, xhairSpinSpeedInput, cfg.spin_speed ?? 90);
  renderCrosshairLayers();
  loadActiveLayerIntoControls();
  renderCrosshairPreview();
}

let _xhairSaveTimer = null;
let _xhairIpcTimer = null;
let _xhairIpcLastMs = 0;

function _flushCrosshairIpc() {
  _xhairIpcLastMs = performance.now();
  invoke('update_crosshair_config', { state: crosshairState }).catch((err) => {
    console.error('Failed to sync crosshair state:', err);
  });
}

function syncCrosshair() {
  renderCrosshairPreview();
  if (typeof syncDiscordRpc === 'function') syncDiscordRpc();

  const now = performance.now();
  if (now - _xhairIpcLastMs >= 40) {
    if (_xhairIpcTimer) {
      clearTimeout(_xhairIpcTimer);
      _xhairIpcTimer = null;
    }
    _flushCrosshairIpc();
  } else if (!_xhairIpcTimer) {
    _xhairIpcTimer = setTimeout(() => {
      _xhairIpcTimer = null;
      _flushCrosshairIpc();
    }, 40 - (now - _xhairIpcLastMs));
  }

  if (_xhairSaveTimer) clearTimeout(_xhairSaveTimer);
  _xhairSaveTimer = setTimeout(() => {
    _xhairSaveTimer = null;
    try {
      localStorage.setItem('stormhub-crosshair-v3', JSON.stringify(crosshairState));
    } catch (err) {
      console.warn('localStorage quota exceeded for crosshair state (still syncing natively):', err);
    }
  }, 300);
}

function bindLayerRange(slider, input, key, sliderMin, sliderMax, toConfig = (v) => v) {
  const update = (raw, fromIn = false) => {
    const layer = getActiveLayer();
    if (!layer) return;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    layer[key] = toConfig(parsed);
    if (slider) slider.value = Math.max(sliderMin, Math.min(sliderMax, parsed));
    if (input && !fromIn) input.value = String(parsed);
    syncCrosshair();
  };
  slider?.addEventListener('input', () => update(slider.value));
  input?.addEventListener('input', () => {
    if (input.value !== '' && input.value !== '-') update(input.value, true);
  });
  input?.addEventListener('blur', () => {
    if (input.value === '' || input.value === '-') update(0);
  });
}

function bindConfigRange(slider, input, key, sliderMin, sliderMax, toConfig = (v) => v) {
  const update = (raw, fromIn = false) => {
    const slot = getActiveSlot();
    if (!slot) return;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    slot.config[key] = toConfig(parsed);
    if (slider) slider.value = Math.max(sliderMin, Math.min(sliderMax, parsed));
    if (input && !fromIn) input.value = String(parsed);
    syncCrosshair();
  };
  slider?.addEventListener('input', () => update(slider.value));
  input?.addEventListener('input', () => {
    if (input.value !== '' && input.value !== '-') update(input.value, true);
  });
  input?.addEventListener('blur', () => {
    if (input.value === '' || input.value === '-') update(0);
  });
}

// Directly add a new layer on click, select it, and open its controls
xhairAddLayerBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  const slot = getActiveSlot();
  if (!slot) return;
  if (!Array.isArray(slot.config.layers)) slot.config.layers = [];
  slot.config.layers.push(makeLayer({ kind: 'cross' }));
  activeLayerIdx = slot.config.layers.length - 1;
  renderCrosshairLayers();
  loadActiveLayerIntoControls();
  renderCrosshairSlots();
  syncCrosshair();
});

async function rasterizeSvgText(svgText) {
  let clean = String(svgText || '').trim();
  if (clean.includes('\\"')) {
    clean = clean.replace(/\\"/g, '"').replace(/\\n/g, ' ').replace(/\\t/g, ' ');
  }
  const start = clean.search(/<svg[\s>]/i);
  if (start !== -1) clean = clean.slice(start);
  const end = clean.search(/<\/svg>/i);
  if (end !== -1) clean = clean.slice(0, end + 6);
  if (!/xmlns=/i.test(clean)) {
    clean = clean.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  const openTag = clean.match(/<svg[^>]*>/i)?.[0] || '';
  if (openTag && !/\bwidth=/i.test(openTag) && !/\bheight=/i.test(openTag)) {
    clean = clean.replace(/<svg\b/i, '<svg width="256" height="256"');
  }
  try {
    const img = new Image();
    const url = URL.createObjectURL(new Blob([clean], { type: 'image/svg+xml;charset=utf-8' }));
    const dataUrl = await new Promise((resolve, reject) => {
      img.onload = () => {
        const w = Math.max(1, img.naturalWidth || 256);
        const h = Math.max(1, img.naturalHeight || 256);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = (e) => {
        URL.revokeObjectURL(url);
        reject(e);
      };
      img.src = url;
    });
    if (dataUrl) return dataUrl;
  } catch (e) {
    console.error('rasterizeSvgText failed:', e);
  }
  return null;
}

function isLottieJson(obj) {
  return (
    obj &&
    typeof obj === 'object' &&
    Array.isArray(obj.layers) &&
    typeof obj.fr === 'number' &&
    typeof obj.ip === 'number' &&
    typeof obj.op === 'number' &&
    typeof obj.w === 'number' &&
    typeof obj.h === 'number'
  );
}

function splitHexColorAlpha(raw, fallback = '#ffffff') {
  if (typeof raw !== 'string') return { hex: fallback, alpha: 1 };
  const clean = raw.trim();
  if (/^#[0-9a-fA-F]{8}$/.test(clean)) {
    const alpha = parseInt(clean.slice(7, 9), 16) / 255;
    return { hex: clean.slice(0, 7), alpha };
  }
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) {
    return { hex: clean, alpha: 1 };
  }
  return { hex: fallback, alpha: 1 };
}

function mapCrosshairXModel(obj, slot) {
  const layers = [];
  for (const item of obj.model) {
    if (!item || typeof item !== 'object') continue;
    const itemOp = Number(item.opacity ?? 1);
    const posX = Number(item.position?.x) || 0;
    const posY = Number(item.position?.y) || 0;
    const layerScale = Number(item.layer?.size ?? 1) || 1;
    const ol = item.outline || {};
    const olCol = splitHexColorAlpha(ol.color, '#000000');
    const olThick = Number(ol.thickness) || 0;
    const olOp = (Number(ol.opacity ?? 1) || 0) * olCol.alpha;
    const hasOl = olThick > 0 && olOp > 0;

    if (item.type === 'image' && typeof item.image === 'string' && item.image.length > 0) {
      const refDim = Math.max(Number(item.width) || 128, Number(item.height) || 128);
      const drawPx = Math.max(8, refDim * layerScale);
      layers.push(
        makeLayer({
          kind: 'image',
          image_data: item.image,
          image_aspect: 'original',
          size: Number((drawPx / 3.2).toFixed(2)),
          opacity: Math.max(0, Math.min(1, itemOp)),
          offset_x: posX,
          offset_y: posY,
          outline: false,
        }),
      );
      continue;
    }

    // Vector "model" item (line + optional dot)
    if (item.line && typeof item.line === 'object') {
      const ln = item.line;
      const lnCol = splitHexColorAlpha(ln.color, '#ffffff');
      const lnOp = (Number(ln.opacity ?? 1) || 0) * lnCol.alpha * itemOp;
      const visArms = Array.isArray(ln.visible) ? ln.visible.map((v) => String(v).toLowerCase()) : [];
      if (lnOp > 0 && (Number(ln.length) || 0) > 0 && (visArms.length > 0 || !Array.isArray(ln.visible))) {
        layers.push(
          makeLayer({
            kind: 'cross',
            color: lnCol.hex,
            opacity: Math.max(0, Math.min(1, lnOp)),
            size: (Number(ln.length) || 4) * layerScale,
            thickness: (Number(ln.thickness) || 2) * layerScale,
            gap: (Number(ln.offset) || 0) * layerScale,
            rotation: Number(ln.rotation) || 0,
            offset_x: posX,
            offset_y: posY,
            arms: visArms,
            outline: hasOl,
            outline_thickness: olThick * layerScale,
            outline_color: olCol.hex,
            outline_opacity: Math.max(0, Math.min(1, olOp)),
          }),
        );
      }
    }

    if (item.dot && typeof item.dot === 'object') {
      const dt = item.dot;
      const dtCol = splitHexColorAlpha(dt.color, '#ffffff');
      const dtOp = (Number(dt.opacity ?? 1) || 0) * dtCol.alpha * itemOp;
      const diam = Number(dt.diameter) || 0;
      if (dtOp > 0 && diam > 0) {
        layers.push(
          makeLayer({
            kind: 'dot',
            color: dtCol.hex,
            opacity: Math.max(0, Math.min(1, dtOp)),
            size: diam * layerScale,
            offset_x: posX,
            offset_y: posY,
            outline: hasOl,
            outline_thickness: olThick * layerScale,
            outline_color: olCol.hex,
            outline_opacity: Math.max(0, Math.min(1, olOp)),
          }),
        );
      }
    }
  }

  if (layers.length === 0) return false;
  if (typeof obj.name === 'string' && obj.name.trim()) {
    slot.name = obj.name.trim().slice(0, 24);
  }
  slot.config = makeSlotConfig(layers, {
    offset_x: Number(obj.offset?.x ?? obj.pos?.x) || 0,
    offset_y: Number(obj.offset?.y ?? obj.pos?.y) || 0,
    rotation: Number(obj.rotation) || 0,
    spin_enabled: Boolean(obj.spin?.enabled),
    spin_dir: obj.spin?.dir === 'ccw' ? 'ccw' : 'cw',
    spin_speed: Number(obj.spin?.speed) || 90,
  });
  return true;
}

function mapExternalCrosshairJson(obj, slot) {
  if (!obj || typeof obj !== 'object') return false;
  if (isLottieJson(obj)) {
    return 'lottie';
  }
  // Crosshair X exported model format (e.g. Steam Workshop / mod.io)
  if (Array.isArray(obj.model)) {
    return mapCrosshairXModel(obj, slot);
  }
  // Native StormHub format (layers must actually have a `kind` string)
  if (Array.isArray(obj.layers) && obj.layers.some((l) => l && typeof l.kind === 'string')) {
    slot.config = makeSlotConfig(obj.layers.map((l) => makeLayer(l)), obj);
    return true;
  }
  // Embedded SVG string (Crosshair X / mod.io export)
  if (typeof obj.svg === 'string' && obj.svg.includes('<svg')) {
    return 'svg:' + obj.svg;
  }
  // Generic Crosshair X / FPS JSON fields
  const layers = [];
  const src = obj.crosshair && typeof obj.crosshair === 'object' ? obj.crosshair : obj;
  const color = typeof src.color === 'string' && src.color.startsWith('#') ? src.color : '#00ff88';
  const outline = src.outline !== false && src.outlineEnabled !== false;
  const outlineThickness = Number(src.outlineThickness ?? src.outline_thickness ?? src.outlineWidth ?? 1) || 1;
  const outlineColor = typeof (src.outlineColor || src.outline_color) === 'string' ? src.outlineColor || src.outline_color : '#000000';
  const opacity = Number(src.opacity ?? 1);
  const normOp = opacity > 1 ? Math.min(1, opacity / 100) : Math.max(0, opacity);

  const len = Number(src.length ?? src.size ?? src.lineLength ?? 0);
  const thick = Number(src.thickness ?? src.width ?? src.lineThickness ?? 2) || 2;
  const gap = Number(src.gap ?? src.offset ?? src.lineOffset ?? 4);
  if (len > 0 || src.lines || src.lineLength) {
    layers.push(
      makeLayer({
        kind: 'cross',
        color,
        size: len > 0 ? len : 10,
        thickness: thick,
        gap,
        opacity: normOp,
        t_shape: Boolean(src.tShape || src.t_shape || src.hideTop),
        outline,
        outline_thickness: outlineThickness,
        outline_color: outlineColor,
      }),
    );
  }
  if (src.dot || src.dotEnabled || src.dotSize || src.centerDot) {
    layers.push(
      makeLayer({
        kind: 'dot',
        color: typeof (src.dotColor || src.dot_color) === 'string' ? src.dotColor || src.dot_color : color,
        size: Number(src.dotSize ?? src.dot_size ?? 4) || 4,
        opacity: normOp,
        outline,
        outline_thickness: outlineThickness,
        outline_color: outlineColor,
      }),
    );
  }
  if (layers.length > 0) {
    slot.config = makeSlotConfig(layers, {
      rotation: Number(src.rotation) || 0,
      offset_x: Number(src.offsetX ?? src.offset_x ?? 0) || 0,
      offset_y: Number(src.offsetY ?? src.offset_y ?? 0) || 0,
    });
    return true;
  }
  return false;
}

async function ensureGdipSafeDataUrl(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return '';
  if (dataUrl.startsWith('data:image/gif') || dataUrl.startsWith('data:image/png') || dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) {
    return dataUrl;
  }
  try {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = dataUrl;
    });
    const maxDim = 256;
    const nw = img.naturalWidth || 128;
    const nh = img.naturalHeight || 128;
    const ratio = Math.min(maxDim / nw, maxDim / nh, 1);
    const w = Math.max(1, Math.round(nw * ratio));
    const h = Math.max(1, Math.round(nh * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, w, h);
      return canvas.toDataURL('image/png');
    }
  } catch (err) {
    console.warn('ensureGdipSafeDataUrl fallback:', err);
  }
  return dataUrl;
}

xhairFileImportBtn?.addEventListener('click', async () => {
  const isEn = currentLang === 'en';
  const chosen = await openCustomPathPicker({
    mode: 'file',
    title: isEn ? 'Import image / GIF' : 'Импорт изображения / GIF',
    extensions: ['svg', 'png', 'jpg', 'jpeg', 'gif', 'webp'],
  });
  if (!chosen) return;
  try {
    const rawUrl = await invoke('read_fs_file_data_url', { path: chosen });
    const dataUrl = await ensureGdipSafeDataUrl(rawUrl);
    const slot = getActiveSlot();
    if (!slot) return;
    const layer = getActiveLayer() || (() => {
      const nl = makeLayer({ kind: 'image' });
      slot.config.layers.push(nl);
      activeLayerIdx = slot.config.layers.length - 1;
      return nl;
    })();
    layer.kind = 'image';
    layer.visible = true;
    layer.image_data = dataUrl;
    layer.frames = [];
    if (!layer.size || layer.size < 8) layer.size = 16;
    if (layer.opacity === 0) layer.opacity = 1;
    slot.show_crosshair = true;
    loadActiveSlotIntoControls();
    syncCrosshair();
    showNoticeToast(isEn ? 'Image loaded' : 'Изображение загружено', true);
  } catch (err) {
    console.error('Image import failed:', err);
    showNoticeToast(isEn ? 'Failed to read image' : 'Не удалось прочитать файл', false);
  }
});

async function importCrosshairJsonText(text) {
  const slot = getActiveSlot();
  if (!slot) return;
  const isEn = currentLang === 'en';
  try {
    const obj = JSON.parse(text);
    const res = mapExternalCrosshairJson(obj, slot);
    if (res === 'lottie') {
      const ok = await applyLottieToSlot(obj, slot);
      if (!ok) {
        showNoticeToast(isEn ? 'Failed to render Lottie animation' : 'Не удалось отрендерить Lottie анимацию', false);
        return;
      }
    } else if (typeof res === 'string' && res.startsWith('svg:')) {
      const dataUrl = await rasterizeSvgText(res.slice(4));
      if (dataUrl) {
        slot.config = makeSlotConfig([makeLayer({ kind: 'image', image_data: dataUrl, size: 16 })]);
      }
    } else if (!res) {
      showNoticeToast(isEn ? 'Unknown JSON format' : 'Неизвестный формат JSON', false);
      return;
    }
    slot.show_crosshair = true;
    const firstImgIdx = (slot.config.layers || []).findIndex((l) => l.kind === 'image' && l.image_data);
    activeLayerIdx = firstImgIdx >= 0 ? firstImgIdx : 0;
    loadActiveSlotIntoControls();
    renderCrosshairSlots();
    syncCrosshair();
    showNoticeToast(isEn ? 'JSON imported' : 'JSON импортирован', true);
  } catch (err) {
    console.error('Failed to import crosshair JSON:', err);
    showNoticeToast(isEn ? 'Invalid JSON file' : 'Ошибка чтения JSON файла', false);
  }
}

xhairJsonImportBtn?.addEventListener('click', async () => {
  const isEn = currentLang === 'en';
  const chosen = await openCustomPathPicker({
    mode: 'file',
    title: isEn ? 'Import crosshair JSON' : 'Импорт JSON прицела',
    extensions: ['json'],
  });
  if (!chosen) return;
  try {
    const text = await invoke('read_fs_file_text', { path: chosen });
    await importCrosshairJsonText(text);
  } catch (err) {
    console.error('JSON import failed:', err);
    showNoticeToast(isEn ? 'Failed to read JSON' : 'Ошибка чтения JSON', false);
  }
});

document.querySelectorAll('.xhair-itab').forEach((tabBtn) => {
  tabBtn.addEventListener('click', () => {
    const target = tabBtn.dataset.itab || 'look';
    document.querySelectorAll('.xhair-itab').forEach((b) => b.classList.toggle('is-active', b === tabBtn));
    document.querySelectorAll('.xhair-ipane').forEach((pane) => {
      pane.hidden = pane.dataset.ipane !== target;
    });
    if (xhairLayerPropsCard) {
      const layer = getActiveLayer();
      const locked = target !== 'motion' && !layer;
      xhairLayerPropsCard.style.opacity = locked ? '0.45' : '1';
      xhairLayerPropsCard.style.pointerEvents = locked ? 'none' : 'auto';
    }
  });
});

async function bakeLottieJson(lottieData) {
  const container = document.createElement('div');
  container.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:192px;height:192px;pointer-events:none;';
  document.body.appendChild(container);
  let anim = null;
  try {
    anim = lottie.loadAnimation({
      container,
      renderer: 'canvas',
      loop: true,
      autoplay: false,
      animationData: JSON.parse(JSON.stringify(lottieData)),
    });
    await new Promise((resolve) => {
      if (anim.isLoaded) resolve();
      else anim.addEventListener('DOMLoaded', resolve);
      setTimeout(resolve, 600);
    });
    const canvas = container.querySelector('canvas');
    if (!canvas) return null;
    const totalFrames = Math.max(1, Math.round(anim.totalFrames || (lottieData.op - lottieData.ip) || 1));
    const fps = Math.max(1, Number(lottieData.fr) || 30);
    const maxBaked = 40;
    const step = Math.max(1, totalFrames / maxBaked);
    const count = Math.max(1, Math.min(maxBaked, Math.round(totalFrames / step)));
    const frames = [];
    for (let i = 0; i < count; i++) {
      const frameIdx = Math.min(totalFrames - 1, Math.round(i * step));
      anim.goToAndStop(frameIdx, true);
      frames.push(canvas.toDataURL('image/png'));
    }
    const durationMs = (totalFrames / fps) * 1000;
    const frame_delay_ms = Math.max(16, Math.round(durationMs / frames.length));
    return { frames, frame_delay_ms };
  } finally {
    try {
      anim?.destroy();
    } catch {}
    container.remove();
  }
}

async function applyLottieToSlot(lottieData, slot) {
  const baked = await bakeLottieJson(lottieData);
  if (!baked || baked.frames.length === 0) return false;
  slot.config = makeSlotConfig([
    makeLayer({
      kind: 'image',
      image_data: baked.frames[0],
      frames: baked.frames,
      frame_delay_ms: baked.frame_delay_ms,
      size: 20,
    }),
  ]);
  return true;
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result || ''));
    fr.onerror = reject;
    fr.readAsDataURL(file);
  });
}

xhairJsonImportInput?.addEventListener('change', async () => {
  const file = xhairJsonImportInput.files?.[0];
  xhairJsonImportInput.value = '';
  if (!file) return;
  await importCrosshairJsonText(await file.text());
});

xhairPackExportBtn?.addEventListener('click', async () => {
  const slot = getActiveSlot();
  if (!slot) return;
  const assets = [];
  const cfgCopy = JSON.parse(JSON.stringify(slot.config));
  cfgCopy.layers.forEach((layer, i) => {
    if (layer.kind === 'image' && layer.image_data && layer.image_data.startsWith('data:')) {
      const ext = layer.image_data.includes('image/gif')
        ? 'gif'
        : layer.image_data.includes('image/jpeg')
          ? 'jpg'
          : layer.image_data.includes('image/svg')
            ? 'svg'
            : 'png';
      const name = `layer_${i}.${ext}`;
      assets.push({ name, data_url: layer.image_data });
      layer.image_data = `assets/${name}`;
      layer.frames = [];
    }
  });
  const json = JSON.stringify(cfgCopy, null, 2);
  const svg = buildStandaloneSvg(slot);
  const rawJson = JSON.stringify(slot.config);
  const bytes = new TextEncoder().encode(rawJson);
  let bin = '';
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  const code = 'FXHAIR2:' + btoa(bin);
  try {
    const chosenFolder = await openCustomPathPicker({
      mode: 'folder',
      title: currentLang === 'en' ? 'Choose export folder' : 'Выберите папку для экспорта',
    });
    if (!chosenFolder) return;
    await invoke('export_crosshair_pack', {
      name: slot.name || 'crosshair',
      json,
      svg,
      code,
      assets,
      folder: chosenFolder,
    });
  } catch (err) {
    console.error('export_crosshair_pack failed:', err);
  }
});

xhairPackImportBtn?.addEventListener('click', async () => {
  const slot = getActiveSlot();
  if (!slot) return;
  try {
    const chosenFolder = await openCustomPathPicker({
      mode: 'folder',
      title: currentLang === 'en' ? 'Choose crosshair pack folder' : 'Выберите папку с паком прицела',
    });
    if (!chosenFolder) return;
    const pack = await invoke('import_crosshair_pack', { folder: chosenFolder });
    if (!pack) return;
    const rawAssets = await Promise.all(
      (pack.assets || []).map(async (a) => ({
        name: a.name,
        data_url: await ensureGdipSafeDataUrl(a.data_url),
      })),
    );
    const assetMap = new Map();
    rawAssets.forEach((a) => {
      assetMap.set(a.name.toLowerCase(), a.data_url);
      const base = a.name.split(/[\\/]/).pop();
      if (base) assetMap.set(base.toLowerCase(), a.data_url);
    });

    if (pack.json) {
      const obj = JSON.parse(pack.json);
      if (isLottieJson(obj)) {
        await applyLottieToSlot(obj, slot);
      } else if (Array.isArray(obj.layers)) {
        const layers = obj.layers.map((l, idx) => {
          const copy = makeLayer(l);
          if (!copy.image_data || !copy.image_data.startsWith('data:')) {
            const rawRef = (copy.image_data || '').toLowerCase();
            const baseRef = rawRef.split(/[\\/]/).pop() || '';
            let resolved = (rawRef && assetMap.get(rawRef)) || (baseRef && assetMap.get(baseRef));
            if (!resolved && copy.kind === 'image' && rawAssets.length > 0) {
              const byIdx = rawAssets.find((a) => new RegExp(`layer_${idx}\\.`, 'i').test(a.name));
              resolved = byIdx?.data_url || rawAssets[idx]?.data_url || rawAssets[0]?.data_url;
            }
            if (resolved) {
              copy.kind = 'image';
              copy.visible = true;
              copy.image_data = resolved;
              if (!copy.size || copy.size < 4) copy.size = 16;
              if (!copy.opacity || copy.opacity <= 0) copy.opacity = 1;
            }
          }
          return copy;
        });
        slot.config = makeSlotConfig(layers, obj);
      } else {
        const res = mapExternalCrosshairJson(obj, slot);
        if (typeof res === 'string' && res.startsWith('svg:')) {
          const dataUrl = await rasterizeSvgText(res.slice(4));
          if (dataUrl) slot.config = makeSlotConfig([makeLayer({ kind: 'image', image_data: dataUrl, size: 16 })]);
        } else if (rawAssets.length > 0) {
          const layers = rawAssets.map((a) => makeLayer({ kind: 'image', image_data: a.data_url, size: 16 }));
          slot.config = makeSlotConfig(layers);
        }
      }
    } else if (rawAssets.length > 0) {
      const layers = rawAssets.map((a) => makeLayer({ kind: 'image', image_data: a.data_url, size: 16 }));
      slot.config = makeSlotConfig(layers);
    } else if (pack.code) {
      const text = pack.code.trim();
      const b64 = text.startsWith('FXHAIR2:') ? text.slice(8) : text.startsWith('FXHAIR1:') ? text.slice(8) : text;
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const obj = JSON.parse(new TextDecoder().decode(bytes));
      if (obj && Array.isArray(obj.layers)) {
        slot.config = makeSlotConfig(obj.layers.map((l) => makeLayer(l)), obj);
      }
    } else {
      showNoticeToast(currentLang === 'en' ? 'No crosshair files found in folder' : 'В папке не найдены файлы прицела', false);
      return;
    }

    slot.show_crosshair = true;
    const firstImgIdx = (slot.config.layers || []).findIndex((l) => l.kind === 'image' && l.image_data);
    activeLayerIdx = firstImgIdx >= 0 ? firstImgIdx : 0;
    loadActiveSlotIntoControls();
    renderCrosshairSlots();
    syncCrosshair();
    showNoticeToast(currentLang === 'en' ? 'Crosshair pack imported' : 'Пак прицела импортирован', true);
  } catch (err) {
    console.error('import_crosshair_pack failed:', err);
    showNoticeToast(currentLang === 'en' ? 'Failed to import folder' : 'Ошибка импорта папки', false);
  }
});

function exportLayerMedia(layer, idx = 0) {
  if (!layer || !layer.image_data) return;
  const src = layer.image_data;
  const ext = src.includes('image/gif')
    ? 'gif'
    : src.includes('image/jpeg') || src.includes('image/jpg')
      ? 'jpg'
      : src.includes('image/svg')
        ? 'svg'
        : src.includes('image/webp')
          ? 'webp'
          : 'png';
  const safeBase = (getActiveSlot()?.name || 'layer').replace(/[^\wа-яё-]+/gi, '_');
  const fileName = `${safeBase}_layer_${idx + 1}.${ext}`;
  const a = document.createElement('a');
  a.href = src;
  a.download = fileName;
  a.click();
  showNoticeToast(currentLang === 'en' ? `Exported ${fileName}` : `Экспортировано: ${fileName}`, true);
}

function toCrosshairXJson(slot) {
  const cfg = slot?.config || { layers: [] };
  const model = (cfg.layers || [])
    .filter((l) => l && l.visible !== false)
    .map((l) => {
      const base = {
        opacity: Number(l.opacity ?? 1),
        position: { x: Number(l.offset_x) || 0, y: Number(l.offset_y) || 0 },
        rotation: Number(l.rotation) || 0,
        outline: {
          color: l.outline_color || '#000000',
          thickness: l.outline ? Number(l.outline_thickness) || 0 : 0,
          opacity: l.outline ? Number(l.outline_opacity ?? 0.85) : 0,
        },
      };
      if (l.kind === 'image' && l.image_data) {
        const drawPx = Math.max(8, (Number(l.size) || 16) * 3.2);
        return {
          ...base,
          type: 'image',
          image: l.image_data,
          width: Math.round(drawPx),
          height: Math.round(drawPx),
          layer: { size: 1 },
        };
      }
      if (l.kind === 'dot') {
        return {
          ...base,
          type: 'dot',
          color: l.color || '#00ff88',
          size: Number(l.size) || 3,
        };
      }
      if (l.kind === 'circle') {
        return {
          ...base,
          type: 'circle',
          color: l.color || '#00ff88',
          radius: Number(l.size) || 10,
          thickness: Number(l.thickness) || 2,
        };
      }
      return {
        ...base,
        type: 'line',
        color: l.color || '#00ff88',
        length: Number(l.size) || 10,
        thickness: Number(l.thickness) || 2,
        gap: Number(l.gap) || 4,
        arms: Array.isArray(l.arms) && l.arms.length > 0 ? l.arms : l.t_shape ? ['left', 'right', 'bottom'] : ['top', 'bottom', 'left', 'right'],
      };
    });
  return {
    name: slot?.name || 'Crosshair',
    version: 2,
    offset: { x: Number(cfg.offset_x) || 0, y: Number(cfg.offset_y) || 0 },
    rotation: Number(cfg.rotation) || 0,
    spin: {
      enabled: Boolean(cfg.spin_enabled),
      dir: cfg.spin_dir === 'ccw' ? 'ccw' : 'cw',
      speed: Number(cfg.spin_speed) || 90,
    },
    model,
  };
}

xhairExportJsonBtn?.addEventListener('click', async () => {
  const slot = getActiveSlot();
  if (!slot) return;
  const isEn = currentLang === 'en';
  const safeName = (slot.name || 'crosshair').replace(/[^\wа-яё-]+/gi, '_');
  const cxJson = toCrosshairXJson(slot);
  const content = JSON.stringify(cxJson, null, 2);
  const chosenFolder = await openCustomPathPicker({
    mode: 'folder',
    title: isEn ? 'Choose folder to save JSON' : 'Выберите папку для сохранения JSON',
  });
  if (!chosenFolder) return;
  const sep = chosenFolder.endsWith('\\') || chosenFolder.endsWith('/') ? '' : '\\';
  const fullPath = `${chosenFolder}${sep}${safeName}.json`;
  try {
    await invoke('write_fs_file_text', { path: fullPath, content });
    showNoticeToast(isEn ? `Saved: ${safeName}.json` : `Сохранено: ${safeName}.json`, true);
  } catch (err) {
    console.error('Export JSON failed:', err);
    showNoticeToast(isEn ? 'Failed to save JSON' : 'Не удалось сохранить JSON', false);
  }
});

xhairFileImportInput?.addEventListener('change', async () => {
  const file = xhairFileImportInput.files?.[0];
  xhairFileImportInput.value = '';
  if (!file) return;
  const slot = getActiveSlot();
  if (!slot) return;
  try {
    if (file.name.toLowerCase().endsWith('.json') || file.type === 'application/json') {
      const text = await file.text();
      const obj = JSON.parse(text);
      const res = mapExternalCrosshairJson(obj, slot);
      if (typeof res === 'string' && res.startsWith('svg:')) {
        const dataUrl = await rasterizeSvgText(res.slice(4));
        if (dataUrl) {
          slot.config = makeSlotConfig([makeLayer({ kind: 'image', image_data: dataUrl, size: 16 })]);
        }
      } else if (!res) {
        return;
      }
    } else {
      const dataUrl = await rasterizeImageFile(file);
      if (!dataUrl) return;
      slot.config = makeSlotConfig([makeLayer({ kind: 'image', image_data: dataUrl, size: 16 })]);
    }
    slot.show_crosshair = true;
    activeLayerIdx = 0;
    loadActiveSlotIntoControls();
    renderCrosshairSlots();
    syncCrosshair();
  } catch (err) {
    console.error('Failed to import crosshair file:', err);
  }
});

document.querySelectorAll('.xhair-bg-dot:not(#xhair-bg-custom-btn)').forEach((btn) => {
  btn.addEventListener('click', () => {
    const bg = btn.dataset.bg || 'dark';
    crosshairPreviewCard?.setAttribute('data-bg', bg);
    document.querySelectorAll('.xhair-bg-dot').forEach((b) => b.classList.toggle('is-active', b === btn));
  });
});

if (xhairEnabledSwitch) {
  xhairEnabledSwitch.selected = Boolean(crosshairState.enabled);
  xhairEnabledSwitch.addEventListener('change', () => {
    crosshairState.enabled = xhairEnabledSwitch.selected;
    syncCrosshair();
  });
}

if (xhairSlotSwitchToggle) {
  xhairSlotSwitchToggle.selected = !crosshairState.slot_switch_enabled;
  xhairSlotSwitchToggle.addEventListener('change', () => {
    crosshairState.slot_switch_enabled = !xhairSlotSwitchToggle.selected;
    syncFixedSlotUI();
    syncCrosshair();
  });
}

xhairSlotNameInput?.addEventListener('input', () => {
  const slot = getActiveSlot();
  if (!slot) return;
  slot.name = xhairSlotNameInput.value;
  renderCrosshairSlots();
  syncCrosshair();
});

if (xhairSlotEnabledSwitch) {
  xhairSlotEnabledSwitch.addEventListener('change', () => {
    const slot = getActiveSlot();
    if (!slot) return;
    slot.enabled = xhairSlotEnabledSwitch.selected;
    renderCrosshairSlots();
    syncCrosshair();
  });
}

if (xhairSlotShowSwitch) {
  xhairSlotShowSwitch.addEventListener('change', () => {
    const slot = getActiveSlot();
    if (!slot) return;
    slot.show_crosshair = xhairSlotShowSwitch.selected;
    renderCrosshairSlots();
    syncCrosshair();
  });
}

if (xhairSlotHoldEnabledSwitch) {
  xhairSlotHoldEnabledSwitch.addEventListener('change', () => {
    const slot = getActiveSlot();
    if (!slot) return;
    slot.hold_enabled = xhairSlotHoldEnabledSwitch.selected;
    if (xhairSlotHoldDetails) xhairSlotHoldDetails.hidden = !slot.hold_enabled;
    syncCrosshair();
  });
}

xhairSlotHoldModeSwitch?.querySelectorAll('md-outlined-segmented-button').forEach((btn) => {
  btn.addEventListener('click', () => {
    const slot = getActiveSlot();
    if (!slot || !btn.dataset.holdMode) return;
    slot.hold_mode = btn.dataset.holdMode === 'show' ? 'show' : 'hide';
    xhairSlotHoldModeSwitch.querySelectorAll('md-outlined-segmented-button').forEach((b) => {
      b.selected = b === btn;
    });
    syncCrosshair();
  });
});

function showActionConfirm({ title, desc, okText, danger = false }) {
  return new Promise((resolve) => {
    const isEn = currentLang === 'en';
    const overlay = document.createElement('div');
    overlay.className = 'confirm-overlay';
    overlay.innerHTML = `
      <div class="confirm-dialog" role="dialog" aria-modal="true">
        <div class="confirm-title">${String(title).replace(/</g, '&lt;')}</div>
        <div class="confirm-desc">${String(desc).replace(/</g, '&lt;')}</div>
        <div class="confirm-actions">
          <button type="button" class="confirm-btn confirm-btn-cancel">${isEn ? 'Cancel' : 'Отмена'}</button>
          <button type="button" class="confirm-btn ${danger ? 'confirm-btn-delete' : 'confirm-btn-primary'}">${String(okText).replace(/</g, '&lt;')}</button>
        </div>
      </div>
    `;
    const close = (val) => {
      overlay.classList.remove('is-open');
      setTimeout(() => overlay.remove(), 160);
      document.removeEventListener('keydown', onKey);
      resolve(val);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') close(false);
      if (e.key === 'Enter') {
        e.preventDefault();
        close(true);
      }
    };
    document.addEventListener('keydown', onKey);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) close(false);
    });
    overlay.querySelector('.confirm-btn-cancel')?.addEventListener('click', () => close(false));
    overlay.querySelector(danger ? '.confirm-btn-delete' : '.confirm-btn-primary')?.addEventListener('click', () => close(true));
    document.body.appendChild(overlay);
    void overlay.offsetWidth;
    requestAnimationFrame(() => overlay.classList.add('is-open'));
  });
}

xhairCopyAllBtn?.addEventListener('click', async () => {
  const src = getActiveSlot();
  if (!src) return;
  const isEn = currentLang === 'en';
  const ok = await showActionConfirm({
    title: isEn ? 'Copy to all slots?' : 'Скопировать на все слоты?',
    desc: isEn
      ? `Current crosshair "${src.name}" will replace the style in all 7 slots.`
      : `Текущий прицел «${src.name}» заменит стиль во всех 7 слотах. Назначенные клавиши слотов сохранятся.`,
    okText: isEn ? 'Copy' : 'Скопировать',
    danger: false,
  });
  if (!ok) return;
  crosshairState.slots.forEach((slot) => {
    slot.config = JSON.parse(JSON.stringify(src.config));
    slot.show_crosshair = src.show_crosshair;
  });
  renderCrosshairSlots();
  syncCrosshair();
  showNoticeToast(isEn ? 'Copied to all slots' : 'Скопировано на все слоты', true);
});

function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

function buildStandaloneSvg(slot) {
  const inner = buildCrosshairSvgInner(slot.config, 110, 110);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220" shape-rendering="geometricPrecision">${inner}</svg>`;
}

xhairExportSvgBtn?.addEventListener('click', () => {
  const slot = getActiveSlot();
  if (!slot) return;
  const safeName = (slot.name || 'crosshair').replace(/[^\wа-яё-]+/gi, '_');
  const blob = new Blob([buildStandaloneSvg(slot)], { type: 'image/svg+xml;charset=utf-8' });
  downloadBlob(`${safeName}.svg`, blob);
});

xhairExportPngBtn?.addEventListener('click', async () => {
  const slot = getActiveSlot();
  if (!slot) return;
  const safeName = (slot.name || 'crosshair').replace(/[^\wа-яё-]+/gi, '_');
  const svgBlob = new Blob([buildStandaloneSvg(slot)], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, 256, 256);
    canvas.toBlob((pngBlob) => {
      if (pngBlob) downloadBlob(`${safeName}.png`, pngBlob);
    }, 'image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
});

xhairExportBtn?.addEventListener('click', async () => {
  const slot = getActiveSlot();
  if (!slot) return;
  try {
    const json = JSON.stringify(slot.config);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    bytes.forEach((b) => {
      bin += String.fromCharCode(b);
    });
    await navigator.clipboard.writeText('FXHAIR2:' + btoa(bin));
    const span = xhairExportBtn.querySelector('span');
    if (span) {
      const prev = span.textContent;
      span.textContent = currentLang === 'en' ? 'Copied!' : 'Скопировано!';
      setTimeout(() => {
        span.textContent = prev;
      }, 1200);
    }
  } catch (err) {
    console.error('Export crosshair failed:', err);
  }
});

xhairImportBtn?.addEventListener('click', async () => {
  const slot = getActiveSlot();
  if (!slot) return;
  try {
    const text = (await navigator.clipboard.readText()).trim();
    if (!text) return;
    await applyCrosshairCodeText(text, slot);
  } catch (err) {
    console.error('Import crosshair failed:', err);
  }
});

document.getElementById('xhair-paste-code-btn')?.addEventListener('click', async () => {
  const slot = getActiveSlot();
  if (!slot) return;
  const isEn = currentLang === 'en';
  const code = await new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'confirm-overlay';
    overlay.innerHTML = `
      <div class="confirm-dialog" role="dialog" aria-modal="true">
        <div class="confirm-title">${isEn ? 'Import crosshair code' : 'Импорт кода прицела'}</div>
        <div class="confirm-desc">${isEn ? 'Paste a Valorant (0;P;...), CS2 (CSGO-...), SVG or JSON code' : 'Вставьте код Valorant (0;P;...), CS2 (CSGO-...), SVG или JSON'}</div>
        <input type="text" class="paste-code-input" placeholder="0;P;... / CSGO-..." />
        <div class="confirm-actions">
          <button type="button" class="confirm-btn confirm-btn-cancel">${isEn ? 'Cancel' : 'Отмена'}</button>
          <button type="button" class="confirm-btn confirm-btn-primary">${isEn ? 'Import' : 'Импортировать'}</button>
        </div>
      </div>
    `;
    const input = overlay.querySelector('.paste-code-input');
    const close = (val) => {
      overlay.classList.remove('is-open');
      setTimeout(() => overlay.remove(), 160);
      document.removeEventListener('keydown', onKey);
      resolve(val);
    };
    const submit = () => {
      const val = (input?.value || '').trim();
      if (!val) return;
      close(val);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') close(null);
      if (e.key === 'Enter') {
        e.preventDefault();
        submit();
      }
    };
    document.addEventListener('keydown', onKey);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(null); });
    overlay.querySelector('.confirm-btn-cancel')?.addEventListener('click', () => close(null));
    overlay.querySelector('.confirm-btn-primary')?.addEventListener('click', submit);
    document.body.appendChild(overlay);
    void overlay.offsetWidth;
    requestAnimationFrame(() => {
      overlay.classList.add('is-open');
      input?.focus();
    });
  });
  if (!code) return;
  try {
    await applyCrosshairCodeText(code, slot);
  } catch (err) {
    console.error('Import crosshair code failed:', err);
    showNoticeToast(isEn ? 'Invalid crosshair code' : 'Неверный код прицела', false);
  }
});

async function applyCrosshairCodeText(text, slot) {
    // Raw SVG pasted directly (e.g. from Crosshair X / mod.io / browser)
    if (/<svg[\s>]/i.test(text)) {
      const dataUrl = await rasterizeSvgText(text);
      if (dataUrl) {
        if (!Array.isArray(slot.config?.layers)) slot.config = makeSlotConfig([]);
        const newLayer = makeLayer({ kind: 'image', image_data: dataUrl, size: 16 });
        slot.config.layers.push(newLayer);
        slot.show_crosshair = true;
        activeLayerIdx = slot.config.layers.length - 1;
        loadActiveSlotIntoControls();
        renderCrosshairSlots();
        syncCrosshair();
        showNoticeToast(currentLang === 'en' ? 'SVG layer added' : 'SVG добавлен новым слоем', true);
      }
      return;
    }
    // Valorant crosshair code (e.g. 0;P;c;5;h;0;0l;4;0o;0;0a;1;...), also extracts from mixed text
    const valMatch = text.match(/\b\d+;(?:[A-Za-z0-9.-]*;)*[Ps];[A-Za-z0-9;.-]+/);
    if (valMatch) {
      const valColors = ['#ffffff', '#00ff00', '#7fff00', '#dfff00', '#00ffff', '#ff00ff', '#ff0000', '#ffff00', '#ffffff'];
      const parts = valMatch[0].split(';');
      const map = {};
      let inPrimary = true;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        if (p === 'P') { inPrimary = true; continue; }
        if (p === 'A' || p === 'S') { inPrimary = false; continue; }
        if (!inPrimary) continue;
        const next = parts[i + 1];
        if (next !== undefined && /^[a-z0-9]+$/i.test(p)) {
          map[p] = next;
          i++;
        }
      }
      const cIdx = Number(map.c ?? 0);
      const color = cIdx === 8 && map.u
        ? `#${String(map.u).replace(/[^0-9a-f]/gi, '').slice(0, 6).padEnd(6, 'f')}`
        : (valColors[cIdx] || '#00ff88');
      const outlineOn = map.h !== '0';
      const outlineOp = Math.max(0, Math.min(1, Number(map.o ?? 0.5)));
      const outlineThick = Math.max(0.5, Number(map.t ?? 1));
      const layers = [];

      if (map['0b'] !== '0') {
        const len = Number(map['0l'] ?? 6);
        const thick = Number(map['0t'] ?? 2);
        const gap = Number(map['0o'] ?? 2);
        const op = Math.max(0, Math.min(1, Number(map['0a'] ?? 1)));
        if (len > 0 && thick > 0 && op > 0) {
          layers.push(makeLayer({
            kind: 'cross',
            color,
            size: len,
            thickness: thick,
            gap,
            opacity: op,
            outline: outlineOn,
            outline_thickness: outlineThick,
            outline_opacity: outlineOp,
          }));
        }
      }
      if (map['1b'] !== '0' && map['1l'] !== undefined) {
        const len = Number(map['1l'] ?? 0);
        const thick = Number(map['1t'] ?? 2);
        const gap = Number(map['1o'] ?? 10);
        const op = Math.max(0, Math.min(1, Number(map['1a'] ?? 0.35)));
        if (len > 0 && thick > 0 && op > 0) {
          layers.push(makeLayer({
            kind: 'cross',
            color,
            size: len,
            thickness: thick,
            gap,
            opacity: op,
            outline: outlineOn,
            outline_thickness: outlineThick,
            outline_opacity: outlineOp,
          }));
        }
      }
      if (map.d === '1') {
        layers.push(makeLayer({
          kind: 'dot',
          color,
          size: Math.max(1, Number(map.z ?? 2)),
          opacity: Math.max(0, Math.min(1, Number(map.a ?? 1))),
          outline: outlineOn,
          outline_thickness: outlineThick,
          outline_opacity: outlineOp,
        }));
      }
      if (layers.length > 0) {
        slot.config = makeSlotConfig(layers);
        loadActiveSlotIntoControls();
        renderCrosshairSlots();
        syncCrosshair();
        showNoticeToast(currentLang === 'en' ? 'Valorant crosshair imported' : 'Прицел Valorant импортирован', true);
        return;
      }
    }

    // New CS2 pixel crosshair share code (CS + 44 base-57 chars, 32-byte payload)
    const csNewMatch = text.match(/\bCS[A-Za-z0-9]{44}\b/);
    if (csNewMatch) {
      const dict = 'ABCDEFGHJKLMNOPQRSTUVWXYZabcdefhijkmnopqrstuvwxyz23456789';
      const raw = csNewMatch[0].slice(2);
      let num = 0n;
      let valid = true;
      for (let i = raw.length - 1; i >= 0; i--) {
        const idx = dict.indexOf(raw[i]);
        if (idx === -1) { valid = false; break; }
        num = num * 57n + BigInt(idx);
      }
      if (valid) {
        const b = [];
        for (let i = 0; i < 32; i++) {
          b.push(Number((num >> BigInt((31 - i) * 8)) & 0xffn));
        }
        const sum = b.slice(1).reduce((a, c) => (a + c) & 0xff, 0);
        if (b[0] === sum) {
          const flags = b[2];
          const hasDot = (flags & 0x01) !== 0 || (flags & 0x80) !== 0;
          const hasOutline = (flags & 0x02) !== 0 || (flags & 0x40) !== 0;
          const tShape = (flags & 0x04) !== 0;
          const r = b[5], g = b[6], bl = b[7], a = b[8] / 255;
          const olR = b[9], olG = b[10], olB = b[11], olA = b[12] / 255;
          const gap = Math.max(0, b[13]);
          const thickness = Math.max(1, b[14]);
          const length = Math.max(2, b[16] * 3);
          const color = `#${[r, g, bl].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
          const outlineColor = `#${[olR, olG, olB].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
          const layers = [
            makeLayer({
              kind: 'cross',
              color,
              size: length,
              thickness,
              gap,
              opacity: Math.max(0.1, Math.min(1, a)),
              outline: hasOutline && olA > 0,
              outline_thickness: 1,
              outline_color: outlineColor,
              outline_opacity: Math.max(0, Math.min(1, olA)),
              t_shape: tShape,
            }),
          ];
          if (hasDot) {
            layers.push(makeLayer({
              kind: 'dot',
              color,
              size: Math.max(1.5, thickness),
              opacity: Math.max(0.1, Math.min(1, a)),
              outline: hasOutline && olA > 0,
              outline_thickness: 1,
              outline_color: outlineColor,
              outline_opacity: Math.max(0, Math.min(1, olA)),
            }));
          }
          slot.config = makeSlotConfig(layers);
          slot.show_crosshair = true;
          activeLayerIdx = 0;
          loadActiveSlotIntoControls();
          renderCrosshairSlots();
          syncCrosshair();
          showNoticeToast(currentLang === 'en' ? 'CS2 crosshair imported' : 'Прицел CS2 импортирован', true);
          return;
        }
      }
    }

    // CS2 / CS:GO share code (e.g. CSGO-xxxxx-xxxxx-xxxxx-xxxxx-xxxxx), also extracts from mixed text
    const csMatch = text.match(/CSGO(?:-[A-Za-z0-9]{5}){5}/);
    if (csMatch) {
      const csCode = csMatch[0];
      const dict = 'ABCDEFGHJKLMNOPQRSTUVWXYZabcdefhijkmnopqrstuvwxyz23456789';
      const raw = csCode.slice(5).replace(/-/g, '');
      let num = 0n;
      for (let i = raw.length - 1; i >= 0; i--) {
        const idx = dict.indexOf(raw[i]);
        if (idx === -1) throw new Error('Invalid CS2 share code');
        num = num * 57n + BigInt(idx);
      }
      const bytes = [];
      for (let i = 0; i < 18; i++) {
        bytes.push(Number((num >> BigInt((17 - i) * 8)) & 0xffn));
      }
      const toI8 = (v) => (v > 127 ? v - 256 : v);
      const gap = Math.max(-5, Math.min(30, toI8(bytes[2]) / 10));
      const outlineThick = bytes[3] / 2;
      const r = bytes[4];
      const g = bytes[5];
      const b = bytes[6];
      const alpha = bytes[7] / 255;
      const flags = bytes[11];
      const hasOutline = (flags & 0x08) !== 0;
      const hasDot = ((bytes[13] >> 4) & 0x01) !== 0;
      const tShape = ((bytes[13] >> 6) & 0x01) !== 0;
      const thickness = Math.max(0.5, (bytes[12] & 0x3f) / 10);
      const size = Math.max(1, (bytes[14] & 0x7f) / 10);
      const color = `#${[r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
      const layers = [
        makeLayer({
          kind: 'cross',
          color,
          size: Number(size.toFixed(1)) * 2,
          thickness: Math.max(1, Number(thickness.toFixed(1))),
          gap: Math.max(0, Math.round(gap + 4)),
          opacity: Math.max(0.1, Math.min(1, alpha)),
          outline: hasOutline,
          outline_thickness: Math.max(0.5, outlineThick),
          t_shape: tShape,
        }),
      ];
      if (hasDot) {
        layers.push(makeLayer({
          kind: 'dot',
          color,
          size: Math.max(1.5, thickness),
          opacity: Math.max(0.1, Math.min(1, alpha)),
          outline: hasOutline,
          outline_thickness: Math.max(0.5, outlineThick),
        }));
      }
      slot.config = makeSlotConfig(layers);
      loadActiveSlotIntoControls();
      renderCrosshairSlots();
      syncCrosshair();
      showNoticeToast(currentLang === 'en' ? 'CS2 crosshair imported' : 'Прицел CS2 импортирован', true);
      return;
    }

    // Raw JSON or FXHAIR2/FXHAIR1 base64 code
    let obj = null;
    if (text.startsWith('{')) {
      obj = JSON.parse(text);
    } else {
      const b64 = text.startsWith('FXHAIR2:') ? text.slice(8) : text.startsWith('FXHAIR1:') ? text.slice(8) : text;
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      obj = JSON.parse(new TextDecoder().decode(bytes));
    }
    const res = mapExternalCrosshairJson(obj, slot);
    if (res === 'lottie') {
      alert(
        currentLang === 'en'
          ? 'This is an animated Lottie JSON (Crosshair X / mod.io). Lottie playback is not added yet.'
          : 'Это анимированный Lottie JSON (Crosshair X / mod.io). Его проигрыватель пока не подключён.',
      );
      return;
    }
    if (typeof res === 'string' && res.startsWith('svg:')) {
      const dataUrl = await rasterizeSvgText(res.slice(4));
      if (dataUrl) {
        slot.config = makeSlotConfig([makeLayer({ kind: 'image', image_data: dataUrl, size: 16 })]);
      }
    } else if (!res) {
      alert(
        currentLang === 'en'
          ? 'Unknown JSON format.'
          : 'Неизвестный формат JSON.',
      );
      return;
    }
    slot.show_crosshair = true;
    activeLayerIdx = 0;
    loadActiveSlotIntoControls();
    renderCrosshairSlots();
    syncCrosshair();
}

xhairResetBtn?.addEventListener('click', async () => {
  const slot = getActiveSlot();
  if (!slot) return;
  const isEn = currentLang === 'en';
  const ok = await showActionConfirm({
    title: isEn ? 'Reset crosshair?' : 'Сбросить прицел?',
    desc: isEn
      ? `All layers and settings in "${slot.name}" will be reset to default.`
      : `Все слои и настройки в слоте «${slot.name}» будут сброшены к стандартным.`,
    okText: isEn ? 'Reset' : 'Сбросить',
    danger: true,
  });
  if (!ok) return;
  slot.config = makeSlotConfig([makeLayer()]);
  slot.show_crosshair = true;
  activeLayerIdx = 0;
  loadActiveSlotIntoControls();
  renderCrosshairSlots();
  syncCrosshair();
  showNoticeToast(isEn ? 'Crosshair reset' : 'Прицел сброшен', true);
});

xhairStyleSwitch?.querySelectorAll('md-outlined-segmented-button').forEach((btn) => {
  btn.addEventListener('click', () => {
    const layer = getActiveLayer();
    if (!layer || !btn.dataset.style) return;
    layer.kind = btn.dataset.style;
    xhairStyleSwitch.querySelectorAll('md-outlined-segmented-button').forEach((b) => {
      b.selected = b === btn;
    });
    renderCrosshairLayers();
    loadActiveLayerIntoControls();
    syncCrosshair();
  });
});

if (xhairTShapeSwitch) {
  xhairTShapeSwitch.addEventListener('change', () => {
    const layer = getActiveLayer();
    if (!layer) return;
    layer.t_shape = xhairTShapeSwitch.selected;
    syncCrosshair();
  });
}

xhairColorSwatches.forEach((btn) => {
  btn.addEventListener('click', () => {
    const layer = getActiveLayer();
    if (!layer || !btn.dataset.color) return;
    layer.color = btn.dataset.color;
    applyCrosshairColorUI(btn.dataset.color);
    renderCrosshairLayers();
    renderCrosshairSlots();
    syncCrosshair();
  });
});

xhairCustomColorInput?.addEventListener('input', () => {
  const layer = getActiveLayer();
  if (!layer) return;
  layer.color = xhairCustomColorInput.value;
  applyCrosshairColorUI(xhairCustomColorInput.value);
  renderCrosshairLayers();
  renderCrosshairSlots();
  syncCrosshair();
});

if (xhairOutlineSwitch) {
  xhairOutlineSwitch.addEventListener('change', () => {
    const layer = getActiveLayer();
    if (!layer) return;
    layer.outline = xhairOutlineSwitch.selected;
    syncCrosshair();
  });
}

xhairOutlineColorInput?.addEventListener('input', () => {
  const layer = getActiveLayer();
  if (!layer) return;
  layer.outline_color = xhairOutlineColorInput.value;
  if (xhairOutlineColorLabel) xhairOutlineColorLabel.style.setProperty('--swatch', xhairOutlineColorInput.value);
  syncCrosshair();
});

bindLayerRange(xhairSizeSlider, xhairSizeInput, 'size', 2, 40);
bindLayerRange(xhairThicknessSlider, xhairThicknessInput, 'thickness', 1, 10);
bindLayerRange(xhairGapSlider, xhairGapInput, 'gap', 0, 20);
bindLayerRange(xhairLayerRotationSlider, xhairLayerRotationInput, 'rotation', 0, 360);
bindLayerRange(xhairOpacitySlider, xhairOpacityInput, 'opacity', 10, 100, (v) => v / 100);
bindLayerRange(xhairOutlineThickSlider, xhairOutlineThickInput, 'outline_thickness', 1, 4);
bindLayerRange(xhairOutlineOpacitySlider, xhairOutlineOpacityInput, 'outline_opacity', 10, 100, (v) => v / 100);

bindLayerRange(xhairOffsetXSlider, xhairOffsetXInput, 'offset_x', -50, 50);
bindLayerRange(xhairOffsetYSlider, xhairOffsetYInput, 'offset_y', -50, 50);
bindConfigRange(xhairGlobalOffsetXSlider, xhairGlobalOffsetXInput, 'offset_x', -50, 50);
bindConfigRange(xhairGlobalOffsetYSlider, xhairGlobalOffsetYInput, 'offset_y', -50, 50);
bindConfigRange(xhairRotationSlider, xhairRotationInput, 'rotation', 0, 360);
bindConfigRange(xhairSpinSpeedSlider, xhairSpinSpeedInput, 'spin_speed', 10, 720);

async function rasterizeImageFile(file) {
  // Preserve animated GIFs verbatim so GDI+ plays all frames natively
  if (file.type === 'image/gif' || file.name?.toLowerCase().endsWith('.gif')) {
    return readFileAsDataUrl(file);
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = url;
    });
    const maxSide = 256;
    const natW = img.naturalWidth || 128;
    const natH = img.naturalHeight || 128;
    const scale = Math.min(maxSide / natW, maxSide / natH, 1);
    const w = Math.max(1, Math.round(natW * scale));
    const h = Math.max(1, Math.round(natH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

xhairImageBtn?.addEventListener('click', async () => {
  const isEn = currentLang === 'en';
  const chosen = await openCustomPathPicker({
    mode: 'file',
    title: isEn ? 'Choose layer image' : 'Выберите изображение слоя',
    extensions: ['svg', 'png', 'jpg', 'jpeg', 'gif', 'webp'],
  });
  if (!chosen) return;
  try {
    const rawUrl = await invoke('read_fs_file_data_url', { path: chosen });
    const dataUrl = await ensureGdipSafeDataUrl(rawUrl);
    const slot = getActiveSlot();
    const layer = getActiveLayer();
    if (!layer) return;
    layer.kind = 'image';
    layer.visible = true;
    layer.image_data = dataUrl;
    layer.frames = [];
    if (!layer.size || layer.size < 8) layer.size = 16;
    if (layer.opacity === 0) layer.opacity = 1;
    if (slot) slot.show_crosshair = true;
    loadActiveSlotIntoControls();
    syncCrosshair();
    showNoticeToast(isEn ? 'Image loaded' : 'Изображение загружено', true);
  } catch (err) {
    console.error('Layer image import failed:', err);
    showNoticeToast(isEn ? 'Failed to read image' : 'Не удалось прочитать файл', false);
  }
});

xhairImageInput?.addEventListener('change', async () => {
  const file = xhairImageInput.files?.[0];
  xhairImageInput.value = '';
  if (!file) return;
  const layer = getActiveLayer();
  if (!layer) return;
  try {
    const dataUrl = await rasterizeImageFile(file);
    if (!dataUrl) return;
    layer.image_data = dataUrl;
    layer.frames = [];
    layer.kind = 'image';
    renderCrosshairLayers();
    loadActiveLayerIntoControls();
    renderCrosshairSlots();
    syncCrosshair();
  } catch (err) {
    console.error('Failed to import crosshair image:', err);
  }
});

xhairImageClearBtn?.addEventListener('click', () => {
  const layer = getActiveLayer();
  if (!layer) return;
  layer.image_data = '';
  layer.frames = [];
  if (layer.kind === 'image') layer.kind = 'cross';
  renderCrosshairLayers();
  loadActiveLayerIntoControls();
  renderCrosshairSlots();
  syncCrosshair();
});

xhairAspectSwitch?.querySelectorAll('md-outlined-segmented-button').forEach((btn) => {
  btn.addEventListener('click', () => {
    const layer = getActiveLayer();
    if (!layer || !btn.dataset.aspect) return;
    layer.image_aspect = btn.dataset.aspect;
    xhairAspectSwitch.querySelectorAll('md-outlined-segmented-button').forEach((b) => {
      b.selected = b === btn;
    });
    syncCrosshair();
  });
});

if (xhairSpinSwitch) {
  xhairSpinSwitch.addEventListener('change', () => {
    const slot = getActiveSlot();
    if (!slot) return;
    slot.config.spin_enabled = xhairSpinSwitch.selected;
    syncCrosshair();
  });
}

xhairSpinDirSwitch?.querySelectorAll('md-outlined-segmented-button').forEach((btn) => {
  btn.addEventListener('click', () => {
    const slot = getActiveSlot();
    if (!slot || !btn.dataset.dir) return;
    slot.config.spin_dir = btn.dataset.dir;
    xhairSpinDirSwitch.querySelectorAll('md-outlined-segmented-button').forEach((b) => {
      b.selected = b === btn;
    });
    syncCrosshair();
  });
});

xhairSpinPivotSwitch?.querySelectorAll('md-outlined-segmented-button').forEach((btn) => {
  btn.addEventListener('click', () => {
    const slot = getActiveSlot();
    if (!slot || !btn.dataset.pivot) return;
    slot.config.spin_pivot = btn.dataset.pivot === 'self' ? 'self' : 'center';
    xhairSpinPivotSwitch.querySelectorAll('md-outlined-segmented-button').forEach((b) => {
      b.selected = b === btn;
    });
    renderCrosshairPreview();
    syncCrosshair();
  });
});

// Live preview spin animation (only spins the crosshair group, never the center guide!)
let previewAngle = 0;
const previewLayerAngles = [];
let previewLastTs = performance.now();
function animateCrosshairPreview(now) {
  const dt = Math.min(0.1, (now - previewLastTs) / 1000);
  previewLastTs = now;
  const spinGroup = document.getElementById('xhair-spin-group');
  if (spinGroup) {
    const slot = getActiveSlot();
    if (slot && slot.show_crosshair && slot.config.spin_enabled && slot.config.spin_speed !== 0) {
      const dir = slot.config.spin_dir === 'ccw' ? -1 : 1;
      previewAngle = (previewAngle + dir * slot.config.spin_speed * dt) % 360;
      if (slot.config.spin_pivot === 'self') {
        spinGroup.removeAttribute('transform');
        spinGroup.querySelectorAll('.xhair-layer-spin-group').forEach((g) => {
          const sx = Number(g.dataset.selfX) || 110;
          const sy = Number(g.dataset.selfY) || 110;
          g.setAttribute('transform', `rotate(${previewAngle} ${sx} ${sy})`);
        });
      } else {
        spinGroup.setAttribute('transform', `rotate(${previewAngle} 110 110)`);
        spinGroup.querySelectorAll('.xhair-layer-spin-group').forEach((g) => {
          g.removeAttribute('transform');
        });
      }
    } else if (previewAngle !== 0) {
      previewAngle = 0;
      spinGroup.removeAttribute('transform');
      spinGroup.querySelectorAll('.xhair-layer-spin-group').forEach((g) => {
        g.removeAttribute('transform');
      });
    }
    if (slot && slot.show_crosshair && !slot.config.spin_enabled && Array.isArray(slot.config.layers)) {
      spinGroup.querySelectorAll('.xhair-layer-spin-group').forEach((g) => {
        const idx = Number(g.dataset.layerIdx);
        const layer = slot.config.layers[idx];
        if (layer && layer.visible && layer.spin_enabled && layer.spin_speed) {
          const dir = layer.spin_dir === 'ccw' ? -1 : 1;
          const prev = previewLayerAngles[idx] || 0;
          const next = (prev + dir * layer.spin_speed * dt) % 360;
          previewLayerAngles[idx] = next;
          const px = Number(g.dataset.pivotX) || 110;
          const py = Number(g.dataset.pivotY) || 110;
          g.setAttribute('transform', `rotate(${next} ${px} ${py})`);
        } else if (previewLayerAngles[idx]) {
          previewLayerAngles[idx] = 0;
          g.removeAttribute('transform');
        }
      });
    }
  }
  requestAnimationFrame(animateCrosshairPreview);
}
requestAnimationFrame(animateCrosshairPreview);

listen('crosshair-toggled', (event) => {
  const en = Boolean(event.payload);
  crosshairState.enabled = en;
  if (xhairEnabledSwitch) xhairEnabledSwitch.selected = en;
  localStorage.setItem('stormhub-crosshair-v3', JSON.stringify(crosshairState));
  if (typeof syncDiscordRpc === 'function') syncDiscordRpc();
});

listen('crosshair-slot-changed', (event) => {
  const idx = Number(event.payload);
  if (!Number.isInteger(idx) || idx < 0 || idx >= crosshairState.slots.length) return;
  if (crosshairState.active_slot === idx) return;
  crosshairState.active_slot = idx;
  activeLayerIdx = 0;
  loadActiveSlotIntoControls();
  renderCrosshairSlots();
});

renderCrosshairSlots();
loadActiveSlotIntoControls();
syncCrosshair();

requestAnimationFrame(async () => {
  await appWindow.unminimize().catch(() => {});
  await appWindow.show().catch(() => {});
  await appWindow.setFocus().catch(() => {});
  document.body.classList.add('app-ready');
});

// Custom Context Menu
const customCtxMenu = document.getElementById('custom-ctx-menu');

function closeCustomCtxMenu() {
  if (!customCtxMenu || customCtxMenu.hidden) return;
  customCtxMenu.classList.remove('is-open');
  customCtxMenu.setAttribute('aria-hidden', 'true');
  setTimeout(() => {
    if (!customCtxMenu.classList.contains('is-open')) {
      customCtxMenu.hidden = true;
    }
  }, 120);
}

function goToSection(sectionName) {
  const btn = document.querySelector(`.sidebar-item[data-section="${sectionName}"]`);
  if (btn) btn.click();
}

function goToXhairSubTab(tabName) {
  goToSection('crosshair');
  requestAnimationFrame(() => {
    const tabBtn = document.querySelector(`#xhair-mode-switch .floating-dock-btn[data-xhair-tab="${tabName}"]`);
    if (tabBtn) tabBtn.click();
  });
}

function openCustomCtxMenu(x, y, target) {
  if (!customCtxMenu) return;
  const isEn = currentLang === 'en';
  const isInput =
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target?.isContentEditable;

  const items = [];

  const customMacroCard = target instanceof Element ? target.closest('.custom-macro-card') : null;
  if (customMacroCard) {
    const copyBtn = customMacroCard.querySelector('.btn-copy-macro');
    const delBtn = customMacroCard.querySelector('.btn-del-macro');
    if (copyBtn || delBtn) {
      items.push({ type: 'label', text: isEn ? 'Macro' : 'Макрос' });
      if (copyBtn) {
        items.push({
          icon: 'content_copy',
          label: isEn ? 'Copy macro' : 'Копировать макрос',
          action: () => copyBtn.click(),
        });
      }
      if (delBtn) {
        items.push({
          icon: 'delete',
          label: isEn ? 'Delete macro' : 'Удалить макрос',
          action: () => delBtn.click(),
        });
      }
      items.push({ type: 'divider' });
    }
  }

  const selectedText = !isInput ? (window.getSelection?.()?.toString() || '').trim() : '';
  if (selectedText) {
    items.push({
      icon: 'content_copy',
      label: isEn ? 'Copy' : 'Копировать',
      badge: 'Ctrl+C',
      action: () => navigator.clipboard.writeText(selectedText).catch(() => {}),
    });
    items.push({ type: 'divider' });
  }

  const zpCard = target instanceof Element ? target.closest('.zp-strategy-card[data-strategy]') : null;
  if (zpCard && zpCard.dataset.strategy && window.__zapretCtx) {
    const file = zpCard.dataset.strategy;
    const zc = window.__zapretCtx;
    const pinned = zc.isPinned(file);
    const isSel = zc.getSelectedStrategy() === file;
    const isSvc = zc.isServiceOnStrategy(file);
    items.push({ type: 'label', text: zc.formatName(file) });
    items.push({
      icon: pinned ? 'keep_off' : 'keep',
      label: pinned
        ? (isEn ? 'Unpin' : 'Открепить')
        : (isEn ? 'Pin strategy' : 'Закрепить'),
      on: pinned,
      action: () => zc.togglePin(file),
    });
    if (!isSel) {
      items.push({
        icon: 'check_circle',
        label: isEn ? 'Select' : 'Выбрать',
        action: () => zc.selectStrategy(file),
      });
    }
    items.push({
      icon: 'play_arrow',
      label: isEn ? 'Start now' : 'Запустить сейчас',
      action: () => zc.startStrategy(file),
    });
    items.push({
      icon: isSvc ? 'delete' : 'deployed_code',
      label: isSvc
        ? (isEn ? 'Remove from service' : 'Удалить из службы')
        : (isEn ? 'Install as service' : 'Установить в службу'),
      action: () => (isSvc ? zc.removeService() : zc.installService(file)),
    });
    items.push({ type: 'divider' });
  }

  const fconfigCard = target instanceof Element ? target.closest('#page-fconfig .preset-card') : null;
  if (fconfigCard) {
    const delCfgBtn = fconfigCard.querySelector('[data-del-cfg]');
    const delResBtn = fconfigCard.querySelector('[data-del-res]');
    if (delCfgBtn) {
      items.push({ type: 'label', text: isEn ? 'Config' : 'Конфиг' });
      items.push({
        icon: 'delete',
        label: isEn ? 'Delete config' : 'Удалить конфиг',
        action: () => delCfgBtn.click(),
      });
      items.push({ type: 'divider' });
    } else if (delResBtn) {
      items.push({ type: 'label', text: isEn ? 'Resolution' : 'Разрешение' });
      items.push({
        icon: 'delete',
        label: isEn ? 'Delete resolution' : 'Удалить разрешение',
        action: () => delResBtn.click(),
      });
      items.push({ type: 'divider' });
    }
  }

  const profileCard = target instanceof Element ? target.closest('.xhair-profile-card') : null;
  if (profileCard && profileCard.dataset.profileIdx !== undefined) {
    const profIdx = Number(profileCard.dataset.profileIdx);
    const profName = profileCard.dataset.profileName || '';
    items.push({ type: 'label', text: isEn ? 'Profile' : 'Набор' });
    items.push({
      icon: 'delete',
      label: isEn ? 'Delete profile' : 'Удалить набор',
      action: async () => {
        if (!(await showDeleteConfirm(profName, 'profile'))) return;
        customXhairProfiles.splice(profIdx, 1);
        persistCustomXhairProfiles();
        renderCrosshairProfiles();
      },
    });
    items.push({ type: 'divider' });
  }

  const presetTile = target instanceof Element ? target.closest('.xhair-preset-tile') : null;
  if (presetTile && presetTile.dataset.presetIdx !== undefined) {
    const pIdx = Number(presetTile.dataset.presetIdx);
    const pName = presetTile.dataset.presetName || '';
    items.push({ type: 'label', text: isEn ? 'Preset' : 'Пресет' });
    items.push({
      icon: 'delete',
      label: isEn ? 'Delete preset' : 'Удалить пресет',
      action: async () => {
        if (!(await showDeleteConfirm(pName, 'preset'))) return;
        customXhairPresets.splice(pIdx, 1);
        persistCustomXhairPresets();
        renderCrosshairPresets();
      },
    });
    items.push({ type: 'divider' });
  }

  const layerRow = target instanceof Element ? target.closest('.xhair-layer-row') : null;
  if (layerRow && layerRow.dataset.layerIdx !== undefined) {
    const lIdx = Number(layerRow.dataset.layerIdx);
    const layer = getActiveSlot()?.config?.layers?.[lIdx];
    if (layer && layer.kind === 'image' && layer.image_data) {
      const isGif = layer.image_data.includes('image/gif');
      items.push({ type: 'label', text: isEn ? 'Image Layer' : 'Слой картинки' });
      items.push({
        icon: 'download',
        label: isGif
          ? (isEn ? 'Export GIF' : 'Экспортировать GIF')
          : (isEn ? 'Export image' : 'Экспортировать картинку'),
        badge: isGif ? 'GIF' : 'IMG',
        on: true,
        action: () => exportLayerMedia(layer, lIdx),
      });
      items.push({ type: 'divider' });
    }
  }

  if (isInput) {
    items.push({ type: 'label', text: isEn ? 'Text' : 'Текст' });
    items.push({
      icon: 'content_cut',
      label: isEn ? 'Cut' : 'Вырезать',
      badge: 'Ctrl+X',
      action: () => document.execCommand('cut'),
    });
    items.push({
      icon: 'content_copy',
      label: isEn ? 'Copy' : 'Копировать',
      badge: 'Ctrl+C',
      action: () => document.execCommand('copy'),
    });
    items.push({
      icon: 'content_paste',
      label: isEn ? 'Paste' : 'Вставить',
      badge: 'Ctrl+V',
      action: async () => {
        try {
          const text = await navigator.clipboard.readText();
          if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
            const start = target.selectionStart ?? target.value.length;
            const end = target.selectionEnd ?? target.value.length;
            target.setRangeText(text, start, end, 'end');
            target.dispatchEvent(new Event('input', { bubbles: true }));
          }
        } catch {}
      },
    });
    items.push({ type: 'divider' });
  }

  items.push({ type: 'label', text: isEn ? 'Navigation' : 'Разделы' });
  items.push({
    icon: 'grid_view',
    label: isEn ? 'Macros' : 'Макросы',
    badge: activeSection === 'main' ? (isEn ? 'OPEN' : 'ТУТ') : '',
    on: activeSection === 'main',
    action: () => goToSection('main'),
  });
  items.push({
    icon: 'my_location',
    label: isEn ? 'Crosshair' : 'Прицел',
    badge: activeSection === 'crosshair' ? (isEn ? 'OPEN' : 'ТУТ') : '',
    on: activeSection === 'crosshair',
    action: () => goToSection('crosshair'),
  });
  items.push({
    icon: 'display_settings',
    label: isEn ? 'Configs' : 'Конфиги',
    badge: activeSection === 'fconfig' ? (isEn ? 'OPEN' : 'ТУТ') : '',
    on: activeSection === 'fconfig',
    action: () => goToSection('fconfig'),
  });
  items.push({
    icon: 'lock',
    label: 'Zapret',
    badge: activeSection === 'zapret' ? (isEn ? 'OPEN' : 'ТУТ') : '',
    on: activeSection === 'zapret',
    action: () => goToSection('zapret'),
  });
  items.push({
    icon: 'tune',
    label: isEn ? 'Settings' : 'Настройки',
    badge: activeSection === 'settings' ? (isEn ? 'OPEN' : 'ТУТ') : '',
    on: activeSection === 'settings',
    action: () => goToSection('settings'),
  });

  items.push({ type: 'divider' });
  items.push({ type: 'label', text: isEn ? 'Quick Actions' : 'Быстрые действия' });
  items.push({
    icon: 'power_settings_new',
    label: isEn ? 'Toggle Macros' : 'Переключить макросы',
    badge: masterEnabled ? (isEn ? 'ON' : 'ВКЛ') : (isEn ? 'OFF' : 'ВЫКЛ'),
    on: masterEnabled,
    action: () => {
      toggleMasterMacros();
    },
  });
  items.push({
    icon: 'visibility',
    label: isEn ? 'Crosshair Overlay' : 'Оверлей прицела',
    badge: crosshairState.enabled ? (isEn ? 'ON' : 'ВКЛ') : (isEn ? 'OFF' : 'ВЫКЛ'),
    on: crosshairState.enabled,
    action: () => {
      crosshairState.enabled = !crosshairState.enabled;
      if (xhairEnabledSwitch) xhairEnabledSwitch.selected = crosshairState.enabled;
      syncCrosshair();
    },
  });
  items.push({
    icon: 'my_location',
    label: isEn ? 'Screen Center Guide' : 'Сетка центра экрана',
    badge: showXhairCenterGuide ? (isEn ? 'ON' : 'ВКЛ') : '',
    on: showXhairCenterGuide,
    action: () => setXhairCenterGuide(!showXhairCenterGuide),
  });

  customCtxMenu.innerHTML = '';
  items.forEach((it) => {
    if (it.type === 'divider') {
      const div = document.createElement('div');
      div.className = 'ctx-divider';
      customCtxMenu.appendChild(div);
      return;
    }
    if (it.type === 'label') {
      const lbl = document.createElement('div');
      lbl.className = 'ctx-group-label';
      lbl.textContent = it.text;
      customCtxMenu.appendChild(lbl);
      return;
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ctx-item';
    btn.setAttribute('role', 'menuitem');
    const badgeHtml = it.badge
      ? `<span class="ctx-item-badge${it.on ? ' is-on' : ''}">${String(it.badge).replace(/</g, '&lt;')}</span>`
      : '';
    btn.innerHTML = `
      <span class="material-symbols-rounded" aria-hidden="true">${it.icon}</span>
      <span class="ctx-item-label">${String(it.label).replace(/</g, '&lt;')}</span>
      ${badgeHtml}
    `;
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      closeCustomCtxMenu();
      it.action?.();
    });
    customCtxMenu.appendChild(btn);
  });

  customCtxMenu.hidden = false;
  customCtxMenu.setAttribute('aria-hidden', 'false');
  customCtxMenu.style.left = `${x}px`;
  customCtxMenu.style.top = `${y}px`;

  // Clamp inside viewport
  const rect = customCtxMenu.getBoundingClientRect();
  const pad = 8;
  const maxX = window.innerWidth - rect.width - pad;
  const maxY = window.innerHeight - rect.height - pad;
  customCtxMenu.style.left = `${Math.max(pad, Math.min(x, maxX))}px`;
  customCtxMenu.style.top = `${Math.max(pad, Math.min(y, maxY))}px`;

  requestAnimationFrame(() => customCtxMenu.classList.add('is-open'));
}

document.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  openCustomCtxMenu(e.clientX, e.clientY, e.target);
});

document.addEventListener('mousedown', (e) => {
  if (!customCtxMenu || customCtxMenu.hidden) return;
  if (e.target instanceof Element && e.target.closest('#custom-ctx-menu')) return;
  closeCustomCtxMenu();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeCustomCtxMenu();
});

window.addEventListener('blur', closeCustomCtxMenu);
window.addEventListener('resize', closeCustomCtxMenu);

// Custom Path Picker Modal (folders & files)
const pathPickerBackdrop = document.getElementById('path-picker-backdrop');
const pathPickerTitle = document.getElementById('path-picker-title');
const pathPickerClose = document.getElementById('path-picker-close');
const pathPickerUp = document.getElementById('path-picker-up');
const pathPickerMkdir = document.getElementById('path-picker-mkdir');
const pathPickerRefresh = document.getElementById('path-picker-refresh');
const pathPickerPathInput = document.getElementById('path-picker-path-input');
const pathPickerSidebar = document.getElementById('path-picker-sidebar');
const pathPickerSearch = document.getElementById('path-picker-search');
const pathPickerList = document.getElementById('path-picker-list');
const pathPickerSelected = document.getElementById('path-picker-selected');
const pathPickerCancel = document.getElementById('path-picker-cancel');
const pathPickerConfirm = document.getElementById('path-picker-confirm');

let pickerState = {
  mode: 'folder', // 'folder' | 'file'
  extensions: null,
  currentDir: '',
  parentDir: null,
  entries: [],
  selectedPath: '',
  resolve: null,
};

function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function iconForEntry(entry) {
  if (entry.is_dir) return 'folder';
  if (['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp'].includes(entry.ext)) return 'image';
  if (['json'].includes(entry.ext)) return 'data_object';
  if (['exe', 'bat', 'cmd'].includes(entry.ext)) return 'terminal';
  return 'description';
}

function updatePickerFooter() {
  if (pathPickerSelected) {
    pathPickerSelected.textContent = pickerState.selectedPath || pickerState.currentDir || '—';
    pathPickerSelected.title = pathPickerSelected.textContent;
  }
}

function renderPickerEntries() {
  if (!pathPickerList) return;
  const isEn = currentLang === 'en';
  const query = (pathPickerSearch?.value || '').trim().toLowerCase();
  const exts = Array.isArray(pickerState.extensions) && pickerState.extensions.length > 0
    ? pickerState.extensions.map((e) => e.toLowerCase().replace(/^\./, ''))
    : null;

  const filtered = pickerState.entries.filter((e) => {
    if (query && !e.name.toLowerCase().includes(query)) return false;
    if (pickerState.mode === 'folder' && !e.is_dir) return true; // show files dimmed/informative or filter
    if (!e.is_dir && exts && !exts.includes(e.ext)) return false;
    return true;
  });

  pathPickerList.innerHTML = '';
  if (filtered.length === 0) {
    pathPickerList.innerHTML = `<div class="path-picker-empty">${isEn ? 'Empty folder' : 'Папка пуста'}</div>`;
    return;
  }

  const thumbCache = renderPickerEntries._thumbCache || (renderPickerEntries._thumbCache = new Map());
  const renderToken = (renderPickerEntries._token = (renderPickerEntries._token || 0) + 1);
  const imgExts = ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp'];

  filtered.forEach((entry) => {
    const isImg = !entry.is_dir && imgExts.includes(entry.ext);
    const row = document.createElement('button');
    row.type = 'button';
    row.className = `path-picker-row${entry.is_dir ? ' is-dir' : ''}${pickerState.selectedPath === entry.path ? ' is-selected' : ''}`;
    const iconHtml = isImg
      ? `<span class="path-picker-thumb"><span class="material-symbols-rounded" aria-hidden="true">image</span></span>`
      : `<span class="material-symbols-rounded" aria-hidden="true">${iconForEntry(entry)}</span>`;
    row.innerHTML = `
      ${iconHtml}
      <span class="path-picker-row-name">${String(entry.name).replace(/</g, '&lt;')}</span>
      <span class="path-picker-row-meta">${entry.is_dir ? '' : formatFileSize(entry.size)}</span>
    `;
    if (isImg) {
      const thumbEl = row.querySelector('.path-picker-thumb');
      const applyThumb = (url) => {
        if (!thumbEl || renderPickerEntries._token !== renderToken) return;
        const img = document.createElement('img');
        img.src = url;
        img.alt = '';
        img.onload = () => {
          if (thumbEl && renderPickerEntries._token === renderToken) {
            thumbEl.innerHTML = '';
            thumbEl.appendChild(img);
          }
        };
      };
      if (thumbCache.has(entry.path)) {
        applyThumb(thumbCache.get(entry.path));
      } else {
        invoke('read_fs_file_data_url', { path: entry.path })
          .then((dataUrl) => {
            if (!dataUrl) return;
            const url = getPreviewImageUrl(dataUrl);
            if (thumbCache.size > 200) thumbCache.clear();
            thumbCache.set(entry.path, url);
            applyThumb(url);
          })
          .catch(() => {});
      }
    }
    row.addEventListener('click', () => {
      if (pickerState.mode === 'folder' && !entry.is_dir) {
        pickerState.selectedPath = pickerState.currentDir;
        pathPickerList.querySelectorAll('.path-picker-row.is-selected').forEach((el) => el.classList.remove('is-selected'));
        updatePickerFooter();
        return;
      }
      pickerState.selectedPath = entry.path;
      pathPickerList.querySelectorAll('.path-picker-row.is-selected').forEach((el) => el.classList.remove('is-selected'));
      row.classList.add('is-selected');
      updatePickerFooter();
    });
    row.addEventListener('dblclick', () => {
      if (entry.is_dir) {
        loadPickerDir(entry.path);
      } else if (pickerState.mode === 'file') {
        pickerState.selectedPath = entry.path;
        closeCustomPathPicker(entry.path);
      }
    });
    pathPickerList.appendChild(row);
  });
}

async function loadPickerDir(dir) {
  try {
    const res = await invoke('list_fs_entries', { dir: dir || '' });
    pickerState.currentDir = res.current;
    pickerState.parentDir = res.parent || null;
    pickerState.entries = Array.isArray(res.entries) ? res.entries : [];
    pickerState.selectedPath = pickerState.mode === 'folder' ? res.current : '';
    if (pathPickerPathInput) pathPickerPathInput.value = res.current;
    if (pathPickerUp) pathPickerUp.disabled = !res.parent;
    renderPickerEntries();
    updatePickerFooter();
  } catch (err) {
    console.error('list_fs_entries failed:', err);
    showNoticeToast(currentLang === 'en' ? 'Cannot open folder' : 'Не удалось открыть папку', false);
  }
}

async function populatePickerSidebar() {
  if (!pathPickerSidebar) return;
  const isEn = currentLang === 'en';
  try {
    const qp = await invoke('get_quick_paths');
    pathPickerSidebar.innerHTML = '';
    const addLabel = (text) => {
      const lbl = document.createElement('div');
      lbl.className = 'path-picker-side-label';
      lbl.textContent = text;
      pathPickerSidebar.appendChild(lbl);
    };
    const addItem = (icon, label, path) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'path-picker-side-item';
      btn.innerHTML = `<span class="material-symbols-rounded" aria-hidden="true">${icon}</span><span>${label}</span>`;
      btn.addEventListener('click', () => loadPickerDir(path));
      pathPickerSidebar.appendChild(btn);
    };
    addLabel(isEn ? 'Quick access' : 'Быстрый доступ');
    addItem('desktop_windows', isEn ? 'Desktop' : 'Рабочий стол', qp.desktop);
    addItem('download', isEn ? 'Downloads' : 'Загрузки', qp.downloads);
    addItem('description', isEn ? 'Documents' : 'Документы', qp.documents);
    addItem('home', isEn ? 'Home' : 'Домашняя', qp.home);
    if (Array.isArray(qp.drives) && qp.drives.length > 0) {
      addLabel(isEn ? 'Drives' : 'Диски');
      qp.drives.forEach((d) => addItem('hard_drive', d, d));
    }
  } catch (err) {
    console.error('get_quick_paths failed:', err);
  }
}

function closeCustomPathPicker(result = null) {
  if (!pathPickerBackdrop) return;
  pathPickerBackdrop.classList.remove('is-open');
  setTimeout(() => {
    if (!pathPickerBackdrop.classList.contains('is-open')) {
      pathPickerBackdrop.hidden = true;
    }
  }, 160);
  if (typeof pickerState.resolve === 'function') {
    const r = pickerState.resolve;
    pickerState.resolve = null;
    r(result);
  }
}

function openCustomPathPicker({ mode = 'folder', title, extensions = null, startDir = '' } = {}) {
  if (!pathPickerBackdrop) return Promise.resolve(null);
  const isEn = currentLang === 'en';
  pickerState.mode = mode;
  pickerState.extensions = extensions;
  pickerState.selectedPath = '';
  if (pathPickerTitle) {
    pathPickerTitle.textContent =
      title || (mode === 'folder' ? (isEn ? 'Select folder' : 'Выбор папки') : (isEn ? 'Select file' : 'Выбор файла'));
  }
  if (pathPickerSearch) {
    pathPickerSearch.value = '';
    pathPickerSearch.placeholder = isEn ? 'Filter by name...' : 'Фильтр по имени...';
  }
  if (pathPickerCancel) pathPickerCancel.textContent = isEn ? 'Cancel' : 'Отмена';
  if (pathPickerConfirm) pathPickerConfirm.textContent = isEn ? 'Select' : 'Выбрать';

  pathPickerBackdrop.hidden = false;
  requestAnimationFrame(() => pathPickerBackdrop.classList.add('is-open'));
  populatePickerSidebar();
  loadPickerDir(startDir);

  return new Promise((resolve) => {
    pickerState.resolve = resolve;
  });
}

pathPickerClose?.addEventListener('click', () => closeCustomPathPicker(null));
pathPickerCancel?.addEventListener('click', () => closeCustomPathPicker(null));
pathPickerBackdrop?.addEventListener('mousedown', (e) => {
  if (e.target === pathPickerBackdrop) closeCustomPathPicker(null);
});
pathPickerUp?.addEventListener('click', () => {
  if (pickerState.parentDir) loadPickerDir(pickerState.parentDir);
});
pathPickerRefresh?.addEventListener('click', () => {
  loadPickerDir(pickerState.currentDir);
});
pathPickerPathInput?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    loadPickerDir(pathPickerPathInput.value.trim());
  }
});
pathPickerSearch?.addEventListener('input', renderPickerEntries);
pathPickerConfirm?.addEventListener('click', () => {
  const chosen = pickerState.selectedPath || (pickerState.mode === 'folder' ? pickerState.currentDir : '');
  closeCustomPathPicker(chosen || null);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && pathPickerBackdrop && !pathPickerBackdrop.hidden) {
    closeCustomPathPicker(null);
  }
});

// Default Startup Section setting (dropdown menu)
const defaultSectionDropdown = document.getElementById('default-section-dropdown');
const defaultSectionBtn = document.getElementById('default-section-btn');
const defaultSectionLabel = document.getElementById('default-section-label');
const defaultSectionMenu = document.getElementById('default-section-menu');
const ALLOWED_DEFAULT_SECTIONS = new Set(['main', 'crosshair', 'fconfig']);
const rawDefaultSection = localStorage.getItem('stormhub-default-section') || 'main';
const savedDefaultSection = ALLOWED_DEFAULT_SECTIONS.has(rawDefaultSection) ? rawDefaultSection : 'main';

const DEFAULT_SECTION_NAMES = {
  ru: { main: 'Макросы', crosshair: 'Прицел', fconfig: 'Конфиги' },
  en: { main: 'Macros', crosshair: 'Crosshair', fconfig: 'Configs' },
};

function applyDefaultSectionSwitchUI(section) {
  const names = DEFAULT_SECTION_NAMES[currentLang === 'en' ? 'en' : 'ru'];
  if (defaultSectionLabel) {
    defaultSectionLabel.textContent = names[section] || names.main;
  }
  defaultSectionMenu?.querySelectorAll('.custom-mode-option').forEach((opt) => {
    const key = opt.dataset.defaultSection || 'main';
    opt.textContent = names[key] || key;
    opt.classList.toggle('active', key === section);
  });
}

function closeDefaultSectionMenu() {
  if (!defaultSectionMenu || !defaultSectionBtn) return;
  defaultSectionMenu.hidden = true;
  defaultSectionBtn.setAttribute('aria-expanded', 'false');
}

applyDefaultSectionSwitchUI(savedDefaultSection);

defaultSectionBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!defaultSectionMenu) return;
  const open = defaultSectionMenu.hidden;
  defaultSectionMenu.hidden = !open;
  defaultSectionBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
});

defaultSectionMenu?.querySelectorAll('.custom-mode-option').forEach((opt) => {
  opt.addEventListener('click', (e) => {
    e.stopPropagation();
    const sec = opt.dataset.defaultSection || 'main';
    localStorage.setItem('stormhub-default-section', sec);
    applyDefaultSectionSwitchUI(sec);
    closeDefaultSectionMenu();
  });
});

document.addEventListener('click', (e) => {
  if (!defaultSectionDropdown || !defaultSectionMenu || defaultSectionMenu.hidden) return;
  if (e.target instanceof Element && e.target.closest('#default-section-dropdown')) return;
  closeDefaultSectionMenu();
});

if (savedDefaultSection !== 'main') {
  requestAnimationFrame(() => goToSection(savedDefaultSection));
}

// Window Size setting (dropdown menu)
const windowSizeDropdown = document.getElementById('window-size-dropdown');
const windowSizeBtn = document.getElementById('window-size-btn');
const windowSizeLabel = document.getElementById('window-size-label');
const windowSizeMenu = document.getElementById('window-size-menu');
const savedWindowSize = localStorage.getItem('stormhub-window-size') || '';

function applyWindowSizeUI(sizeKey) {
  const key = sizeKey || '1120x720';
  const [w, h] = key.split('x');
  if (windowSizeLabel && w && h) {
    windowSizeLabel.textContent = `${w} × ${h}`;
  }
  windowSizeMenu?.querySelectorAll('.custom-mode-option').forEach((opt) => {
    opt.classList.toggle('active', opt.dataset.size === key);
  });
}

function invokeWindowSize(sizeKey) {
  const [w, h] = String(sizeKey || '').split('x').map(Number);
  if (w > 0 && h > 0) {
    invoke('set_window_size', { width: w, height: h }).catch(() => {});
  }
}

function closeWindowSizeMenu() {
  if (!windowSizeMenu || !windowSizeBtn) return;
  windowSizeMenu.hidden = true;
  windowSizeBtn.setAttribute('aria-expanded', 'false');
}

applyWindowSizeUI(savedWindowSize);
if (savedWindowSize) {
  invokeWindowSize(savedWindowSize);
}

windowSizeBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!windowSizeMenu) return;
  const open = windowSizeMenu.hidden;
  windowSizeMenu.hidden = !open;
  windowSizeBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
});

windowSizeMenu?.querySelectorAll('.custom-mode-option').forEach((opt) => {
  opt.addEventListener('click', (e) => {
    e.stopPropagation();
    const key = opt.dataset.size || '1120x720';
    localStorage.setItem('stormhub-window-size', key);
    applyWindowSizeUI(key);
    invokeWindowSize(key);
    closeWindowSizeMenu();
  });
});

document.addEventListener('click', (e) => {
  if (!windowSizeDropdown || !windowSizeMenu || windowSizeMenu.hidden) return;
  if (e.target instanceof Element && e.target.closest('#window-size-dropdown')) return;
  closeWindowSizeMenu();
});

// Fixed single-crosshair toggle (locks the currently selected slot)
const xhairFixedSlotRow = document.getElementById('xhair-fixed-slot-row');
const xhairFixedSlotDivider = document.getElementById('xhair-fixed-slot-divider');

function syncFixedSlotUI() {
  const isFixed = !crosshairState.slot_switch_enabled;
  if (xhairSlotSwitchToggle) xhairSlotSwitchToggle.selected = isFixed;
  if (xhairFixedSlotRow) xhairFixedSlotRow.hidden = false;
  if (xhairFixedSlotDivider) xhairFixedSlotDivider.hidden = false;
}

syncFixedSlotUI();

// Create new folder inside custom path picker
pathPickerMkdir?.addEventListener('click', () => {
  if (!pickerState.currentDir) return;
  const isEn = currentLang === 'en';
  const overlay = document.createElement('div');
  overlay.className = 'confirm-overlay';
  overlay.style.zIndex = '10010';
  overlay.innerHTML = `
    <div class="confirm-dialog" role="dialog" aria-modal="true">
      <div class="confirm-title">${isEn ? 'New folder' : 'Новая папка'}</div>
      <div class="confirm-desc">${isEn ? 'Enter folder name' : 'Введите название папки'}</div>
      <input type="text" class="paste-code-input mkdir-name-input" placeholder="${isEn ? 'Folder name' : 'Название папки'}" />
      <div class="confirm-actions">
        <button type="button" class="confirm-btn confirm-btn-cancel">${isEn ? 'Cancel' : 'Отмена'}</button>
        <button type="button" class="confirm-btn confirm-btn-primary">${isEn ? 'Create' : 'Создать'}</button>
      </div>
    </div>
  `;
  const input = overlay.querySelector('.mkdir-name-input');
  const close = () => {
    overlay.classList.remove('is-open');
    setTimeout(() => overlay.remove(), 160);
    document.removeEventListener('keydown', onKey);
  };
  const submit = async () => {
    const rawName = (input?.value || '').trim().replace(/[<>:"/\\|?*]/g, '_');
    if (!rawName) return;
    const sep = pickerState.currentDir.endsWith('\\') || pickerState.currentDir.endsWith('/') ? '' : '\\';
    const newPath = `${pickerState.currentDir}${sep}${rawName}`;
    try {
      await invoke('create_fs_dir', { path: newPath });
      close();
      await loadPickerDir(newPath);
      showNoticeToast(isEn ? `Created: ${rawName}` : `Создана папка: ${rawName}`, true);
    } catch (err) {
      console.error('create_fs_dir failed:', err);
      showNoticeToast(isEn ? 'Failed to create folder' : 'Не удалось создать папку', false);
    }
  };
  const onKey = (e) => {
    if (e.key === 'Escape') close();
    if (e.key === 'Enter') {
      e.preventDefault();
      submit();
    }
  };
  document.addEventListener('keydown', onKey);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
  overlay.querySelector('.confirm-btn-cancel')?.addEventListener('click', close);
  overlay.querySelector('.confirm-btn-primary')?.addEventListener('click', submit);
  document.body.appendChild(overlay);
  requestAnimationFrame(() => {
    overlay.classList.add('is-open');
    input?.focus();
  });
});

// Custom Preview Background (Ctrl+V clipboard paste or file picker)
const xhairBgCustomBtn = document.getElementById('xhair-bg-custom-btn');
const CUSTOM_BG_STORAGE_KEY = 'stormhub-xhair-preview-bg';

function applyCustomPreviewBg(dataUrl) {
  if (!crosshairPreviewCard) return;
  if (dataUrl) {
    crosshairPreviewCard.dataset.bg = 'custom';
    crosshairPreviewCard.style.backgroundImage = `url("${dataUrl}")`;
    xhairBgCustomBtn?.style.setProperty('background-image', `url("${dataUrl}")`);
    if (xhairBgCustomBtn) xhairBgCustomBtn.textContent = '';
    document.querySelectorAll('.xhair-bg-dot').forEach((d) => {
      d.classList.toggle('is-active', d.dataset.bg === 'custom');
    });
    try {
      localStorage.setItem(CUSTOM_BG_STORAGE_KEY, dataUrl);
    } catch {}
  } else {
    crosshairPreviewCard.style.backgroundImage = '';
    crosshairPreviewCard.dataset.bg = 'dark';
    xhairBgCustomBtn?.style.removeProperty('background-image');
    if (xhairBgCustomBtn) xhairBgCustomBtn.textContent = '+';
    document.querySelectorAll('.xhair-bg-dot').forEach((d) => {
      d.classList.toggle('is-active', d.dataset.bg === 'dark');
    });
    localStorage.removeItem(CUSTOM_BG_STORAGE_KEY);
  }
}

document.querySelectorAll('.xhair-bg-dot:not(#xhair-bg-custom-btn)').forEach((dot) => {
  dot.addEventListener('click', () => {
    if (crosshairPreviewCard) {
      crosshairPreviewCard.style.backgroundImage = '';
    }
  });
});

try {
  const savedBg = localStorage.getItem(CUSTOM_BG_STORAGE_KEY);
  if (savedBg) applyCustomPreviewBg(savedBg);
} catch {}

xhairBgCustomBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  const savedBg = localStorage.getItem(CUSTOM_BG_STORAGE_KEY);
  const isCustomActive = crosshairPreviewCard?.dataset.bg === 'custom';
  if (savedBg && !isCustomActive) {
    applyCustomPreviewBg(savedBg);
    return;
  }
  const isEn = currentLang === 'en';
  const hasBg = Boolean(savedBg);
  const overlay = document.createElement('div');
  overlay.className = 'confirm-overlay';
  overlay.innerHTML = `
    <div class="confirm-dialog" role="dialog" aria-modal="true" style="max-width: 380px;">
      <div class="confirm-title">${isEn ? 'Custom preview background' : 'Свой фон превью'}</div>
      <div class="confirm-desc">${
        isEn
          ? 'Press Ctrl+V to paste an image from clipboard, or pick a file.'
          : 'Нажмите Ctrl+V, чтобы вставить картинку из буфера обмена, или выберите файл.'
      }</div>
      <div class="confirm-actions">
        ${hasBg ? `<button type="button" class="confirm-btn confirm-btn-delete" data-act="clear">${isEn ? 'Reset' : 'Сбросить'}</button>` : ''}
        <button type="button" class="confirm-btn confirm-btn-cancel">${isEn ? 'Cancel' : 'Отмена'}</button>
        <button type="button" class="confirm-btn confirm-btn-primary" data-act="pick">${isEn ? 'Choose file' : 'Выбрать файл'}</button>
      </div>
    </div>
  `;

  const close = () => {
    overlay.classList.remove('is-open');
    setTimeout(() => overlay.remove(), 160);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('paste', onPaste);
  };

  const onKey = (ev) => {
    if (ev.key === 'Escape') close();
  };

  const onPaste = (ev) => {
    const items = Array.from(ev.clipboardData?.items || []);
    const imgItem = items.find((it) => it.type.startsWith('image/'));
    if (!imgItem) return;
    const blob = imgItem.getAsFile();
    if (!blob) return;
    ev.preventDefault();
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        applyCustomPreviewBg(reader.result);
        showNoticeToast(isEn ? 'Background updated' : 'Фон превью обновлён', true);
        close();
      }
    };
    reader.readAsDataURL(blob);
  };

  document.addEventListener('keydown', onKey);
  document.addEventListener('paste', onPaste);
  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) close();
  });
  overlay.querySelector('.confirm-btn-cancel')?.addEventListener('click', close);
  overlay.querySelector('[data-act="clear"]')?.addEventListener('click', () => {
    applyCustomPreviewBg('');
    close();
  });
  overlay.querySelector('[data-act="pick"]')?.addEventListener('click', async () => {
    const chosen = await openCustomPathPicker({
      mode: 'file',
      title: isEn ? 'Choose background image' : 'Выберите изображение фона',
      extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'],
    });
    if (!chosen) return;
    try {
      const dataUrl = await invoke('read_fs_file_data_url', { path: chosen });
      if (dataUrl) {
        applyCustomPreviewBg(dataUrl);
        showNoticeToast(isEn ? 'Background updated' : 'Фон превью обновлён', true);
        close();
      }
    } catch (err) {
      console.error('Failed to read background image:', err);
      showNoticeToast(isEn ? 'Failed to load image' : 'Не удалось загрузить картинку', false);
    }
  });

  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('is-open'));
});

// Crisp silky-smooth per-row wheel scroll on #xhair-layers-list (140ms cubic-out)
(() => {
  const list = document.getElementById('xhair-layers-list');
  if (!list) return;
  const rowH = 44;
  const DURATION = 140;
  let startTop = 0;
  let targetTop = 0;
  let startTime = 0;
  let rafId = null;

  const tick = (now) => {
    const t = Math.min(1, (now - startTime) / DURATION);
    const eased = 1 - Math.pow(1 - t, 3);
    list.scrollTop = startTop + (targetTop - startTop) * eased;
    if (t < 1) {
      rafId = requestAnimationFrame(tick);
    } else {
      list.scrollTop = targetTop;
      rafId = null;
    }
  };

  list.addEventListener(
    'wheel',
    (e) => {
      if (list.scrollHeight <= list.clientHeight) return;
      e.preventDefault();
      const dir = e.deltaY > 0 ? 1 : -1;
      const maxTop = list.scrollHeight - list.clientHeight;
      const base = rafId ? targetTop : list.scrollTop;
      const curRow = Math.round(base / rowH);
      startTop = list.scrollTop;
      targetTop = Math.max(0, Math.min(maxTop, (curRow + dir) * rowH));
      startTime = performance.now();
      if (!rafId) rafId = requestAnimationFrame(tick);
    },
    { passive: false },
  );
})();

// Per-layer Spin controls
const xhairLayerSpinSwitch = document.getElementById('xhair-layer-spin-switch');
const xhairLayerSpinDirSwitch = document.getElementById('xhair-layer-spin-dir-switch');
const xhairLayerSpinPivotSwitch = document.getElementById('xhair-layer-spin-pivot-switch');
const xhairLayerSpinSpeedSlider = document.getElementById('xhair-layer-spin-speed-slider');
const xhairLayerSpinSpeedInput = document.getElementById('xhair-layer-spin-speed-input');

const _origLoadActiveLayerIntoControls = loadActiveLayerIntoControls;
loadActiveLayerIntoControls = function () {
  _origLoadActiveLayerIntoControls();
  const layer = getActiveLayer();
  if (!layer) return;
  if (xhairLayerSpinSwitch) xhairLayerSpinSwitch.selected = Boolean(layer.spin_enabled);
  xhairLayerSpinDirSwitch?.querySelectorAll('md-outlined-segmented-button').forEach((b) => {
    b.selected = b.dataset.dir === (layer.spin_dir || 'cw');
  });
  xhairLayerSpinPivotSwitch?.querySelectorAll('md-outlined-segmented-button').forEach((b) => {
    b.selected = b.dataset.pivot === (layer.spin_pivot === 'center' ? 'center' : 'self');
  });
  setRangeUI(xhairLayerSpinSpeedSlider, xhairLayerSpinSpeedInput, layer.spin_speed ?? 90);
};

xhairLayerSpinSwitch?.addEventListener('change', () => {
  const layer = getActiveLayer();
  if (!layer) return;
  layer.spin_enabled = xhairLayerSpinSwitch.selected;
  syncCrosshair();
});

xhairLayerSpinDirSwitch?.querySelectorAll('md-outlined-segmented-button').forEach((btn) => {
  btn.addEventListener('click', () => {
    const layer = getActiveLayer();
    if (!layer || !btn.dataset.dir) return;
    layer.spin_dir = btn.dataset.dir;
    xhairLayerSpinDirSwitch.querySelectorAll('md-outlined-segmented-button').forEach((b) => {
      b.selected = b === btn;
    });
    syncCrosshair();
  });
});

xhairLayerSpinPivotSwitch?.querySelectorAll('md-outlined-segmented-button').forEach((btn) => {
  btn.addEventListener('click', () => {
    const layer = getActiveLayer();
    if (!layer || !btn.dataset.pivot) return;
    layer.spin_pivot = btn.dataset.pivot === 'center' ? 'center' : 'self';
    xhairLayerSpinPivotSwitch.querySelectorAll('md-outlined-segmented-button').forEach((b) => {
      b.selected = b === btn;
    });
    renderCrosshairPreview();
    syncCrosshair();
  });
});

bindLayerRange(xhairLayerSpinSpeedSlider, xhairLayerSpinSpeedInput, 'spin_speed', 10, 720);

// Reuse the Settings custom color picker 1-in-1 for crosshair color & outline color
document.querySelector('.xhair-custom-color')?.addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();
  const layer = getActiveLayer();
  if (!layer) return;
  openCustomColorPicker(e.currentTarget, layer.color || '#00ff88', (hex) => {
    layer.color = hex;
    applyCrosshairColorUI(hex);
    renderCrosshairLayers();
    syncCrosshair();
  });
});

document.getElementById('xhair-outline-color-label')?.addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();
  const layer = getActiveLayer();
  if (!layer) return;
  const labelEl = e.currentTarget;
  openCustomColorPicker(labelEl, layer.outline_color || '#000000', (hex) => {
    layer.outline_color = hex;
    labelEl.style.setProperty('--swatch', hex);
    if (xhairOutlineColorInput) xhairOutlineColorInput.value = hex;
    syncCrosshair();
  });
});

// Image corner radius control
const xhairImgRadiusSlider = document.getElementById('xhair-img-radius-slider');
const xhairImgRadiusInput = document.getElementById('xhair-img-radius-input');

const _prevLoadLayerForRadius = loadActiveLayerIntoControls;
loadActiveLayerIntoControls = function () {
  _prevLoadLayerForRadius();
  const layer = getActiveLayer();
  if (!layer) return;
  setRangeUI(xhairImgRadiusSlider, xhairImgRadiusInput, layer.image_radius || 0);
};

bindLayerRange(xhairImgRadiusSlider, xhairImgRadiusInput, 'image_radius', 0, 50);

// Hide per-layer spin section whenever global spin is enabled in General tab
function syncLayerSpinVisibility() {
  const sec = document.getElementById('xhair-layer-spin-section');
  const slot = getActiveSlot();
  if (sec) sec.hidden = Boolean(slot?.config?.spin_enabled);
}

xhairSpinSwitch?.addEventListener('change', syncLayerSpinVisibility);

const _prevLoadSlotForSpinVis = loadActiveSlotIntoControls;
loadActiveSlotIntoControls = function () {
  _prevLoadSlotForSpinVis();
  syncLayerSpinVisibility();
};
syncLayerSpinVisibility();

// === FConfig Integration ===
(async function initFConfig() {
  const tabConfigsGrid = document.getElementById('fconfig-tab-configs');
  const tabResGrid = document.getElementById('fconfig-tab-res');
  const RES_STORAGE_KEY = 'fconfig_resolutions';
  const MODE_LABELS = { 0: 'Fullscreen', 1: 'Windowed FS', 2: 'Windowed' };

  let currentConfigPath = '';
  let lastConfigInfo = null;

  function showFConfigToast(message, isError = false) {
    showNoticeToast(message, !isError);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function setupSegmentedMode(container, initialMode) {
    const buttons = Array.from(container.querySelectorAll('md-outlined-segmented-button'));
    buttons.forEach((btn) => {
      const isSelected = Number(btn.dataset.mode) === Number(initialMode);
      btn.selected = isSelected;
      if (isSelected) btn.setAttribute('selected', '');
      else btn.removeAttribute('selected');

      btn.addEventListener('click', () => {
        buttons.forEach((b) => {
          const match = b === btn;
          b.selected = match;
          if (match) b.setAttribute('selected', '');
          else b.removeAttribute('selected');
        });
      });
    });
  }

  function getSelectedMode(container) {
    const btn = Array.from(container.querySelectorAll('md-outlined-segmented-button')).find(
      (b) => b.selected || b.hasAttribute('selected')
    );
    return parseInt(btn?.dataset.mode ?? '0', 10) || 0;
  }

  async function refreshFConfigStatus() {
    try {
      const info = await invoke('read_config_info', { path: currentConfigPath || null });
      lastConfigInfo = info;
      currentConfigPath = info.path || '';

      const roSettingsEl = document.getElementById('settings-cfg-ro');
      if (roSettingsEl) roSettingsEl.selected = Boolean(info.exists && info.readOnly);

      const isEn = currentLang === 'en';
      const statusEl = document.getElementById('settings-cfg-status');
      if (statusEl) {
        if (info.exists) {
          const res = info.resolutionX && info.resolutionY ? `${info.resolutionX}×${info.resolutionY}` : '—';
          const mode = MODE_LABELS[info.fullscreenMode] ?? '—';
          const fps = info.frameRateLimit === 0 ? (isEn ? 'Unlimited' : 'Без лимита') : info.frameRateLimit ? `${Math.round(info.frameRateLimit)} FPS` : '—';
          const ro = info.readOnly ? (isEn ? 'Read-only: On' : 'Read-only: Вкл') : (isEn ? 'Read-only: Off' : 'Read-only: Выкл');
          statusEl.textContent = `${isEn ? 'File found' : 'Файл найден'} • ${res} • ${mode} • ${fps} • ${ro}`;
        } else {
          statusEl.textContent = isEn ? 'GameUserSettings.ini not found' : 'Файл GameUserSettings.ini не найден по указанному пути';
        }
      }
    } catch (err) {
      const statusEl = document.getElementById('settings-cfg-status');
      if (statusEl) statusEl.textContent = `${currentLang === 'en' ? 'Error' : 'Ошибка'}: ${err}`;
    }
  }

  function getSavedResolutions() {
    try {
      return JSON.parse(localStorage.getItem(RES_STORAGE_KEY) || '[]');
    } catch (_) {
      return [];
    }
  }

  function saveResolutions(list) {
    localStorage.setItem(RES_STORAGE_KEY, JSON.stringify(list));
  }

  function openResolutionDialog(existingRes = null) {
    const existing = document.getElementById('fconfig-add-res-dialog');
    if (existing) existing.remove();

    const isEdit = Boolean(existingRes);
    const defW = existingRes?.width ?? lastConfigInfo?.resolutionX ?? 1720;
    const defH = existingRes?.height ?? lastConfigInfo?.resolutionY ?? 1080;
    const defFps = existingRes?.fps ?? (lastConfigInfo?.frameRateLimit != null ? Math.round(lastConfigInfo.frameRateLimit) : 240);
    const defMode = existingRes?.mode ?? lastConfigInfo?.fullscreenMode ?? 0;

    const isEn = currentLang === 'en';
    const overlay = document.createElement('div');
    overlay.id = 'fconfig-add-res-dialog';
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.55);display:flex;align-items:center;justify-content:center;z-index:2000;backdrop-filter:blur(4px);';
    overlay.innerHTML = `
      <div style="width:410px;max-width:92vw;background:var(--md-sys-color-surface-container,#211f26);color:var(--md-sys-color-on-surface,#e6e0e9);border-radius:24px;padding:22px;display:flex;flex-direction:column;gap:14px;box-shadow:0 12px 32px rgba(0,0,0,0.45);">
        <div style="font-size:18px;font-weight:600;">${isEdit ? (isEn ? 'Edit resolution' : 'Редактировать разрешение') : (isEn ? 'New resolution' : 'Новое разрешение')}</div>
        <div style="display:flex;gap:10px;">
          <label style="flex:1;display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--md-sys-color-on-surface-variant);">
            <span>${isEn ? 'Width (X)' : 'Ширина (X)'}</span>
            <input id="add-res-w" type="number" value="${defW}" style="width:100%;padding:10px 12px;border-radius:12px;border:1px solid var(--md-sys-color-outline-variant,#49454f);background:transparent;color:inherit;font-size:14px;outline:none;" />
          </label>
          <label style="flex:1;display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--md-sys-color-on-surface-variant);">
            <span>${isEn ? 'Height (Y)' : 'Высота (Y)'}</span>
            <input id="add-res-h" type="number" value="${defH}" style="width:100%;padding:10px 12px;border-radius:12px;border:1px solid var(--md-sys-color-outline-variant,#49454f);background:transparent;color:inherit;font-size:14px;outline:none;" />
          </label>
          <label style="flex:1;display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--md-sys-color-on-surface-variant);">
            <span>FPS (0 = ∞)</span>
            <input id="add-res-fps" type="number" value="${defFps}" style="width:100%;padding:10px 12px;border-radius:12px;border:1px solid var(--md-sys-color-outline-variant,#49454f);background:transparent;color:inherit;font-size:14px;outline:none;" />
          </label>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;">
          <span style="font-size:12px;color:var(--md-sys-color-on-surface-variant);">${isEn ? 'Window mode' : 'Режим экрана'}</span>
          <md-outlined-segmented-button-set id="add-res-mode" class="compact-segmented">
            <md-outlined-segmented-button label="Fullscreen" no-checkmark data-mode="0"></md-outlined-segmented-button>
            <md-outlined-segmented-button label="Windowed FS" no-checkmark data-mode="1"></md-outlined-segmented-button>
            <md-outlined-segmented-button label="Windowed" no-checkmark data-mode="2"></md-outlined-segmented-button>
          </md-outlined-segmented-button-set>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:4px;">
          <md-outlined-button id="add-res-cancel">${isEn ? 'Cancel' : 'Отмена'}</md-outlined-button>
          <md-filled-button id="add-res-save">${isEdit ? (isEn ? 'Save' : 'Сохранить') : (isEn ? 'Add' : 'Добавить')}</md-filled-button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    setupSegmentedMode(overlay.querySelector('#add-res-mode'), defMode);

    overlay.querySelector('#add-res-cancel').addEventListener('click', () => overlay.remove());
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.remove();
    });
    overlay.querySelector('#add-res-save').addEventListener('click', () => {
      const width = parseInt(overlay.querySelector('#add-res-w').value, 10) || 1920;
      const height = parseInt(overlay.querySelector('#add-res-h').value, 10) || 1080;
      const fps = parseFloat(overlay.querySelector('#add-res-fps').value) || 0;
      const mode = getSelectedMode(overlay.querySelector('#add-res-mode'));
      const ro = Boolean(document.getElementById('settings-cfg-ro')?.selected);

      const list = getSavedResolutions();
      if (isEdit) {
        const idx = list.findIndex((x) => x.id === existingRes.id);
        if (idx !== -1) list[idx] = { ...list[idx], width, height, fps, mode, ro };
      } else {
        list.push({ id: `res_${Date.now()}`, width, height, fps, mode, ro });
      }
      saveResolutions(list);
      overlay.remove();
      loadResolutions();
      showFConfigToast(isEdit ? (isEn ? 'Resolution updated' : 'Разрешение обновлено') : (isEn ? 'Resolution added' : 'Разрешение добавлено'));
    });
  }

  function loadResolutions() {
    if (!tabResGrid) return;
    const list = getSavedResolutions();
    tabResGrid.innerHTML = '';
    const isEn = currentLang === 'en';

    for (const r of list) {
      const card = document.createElement('article');
      card.className = 'preset-card';
      card.innerHTML = `
        <div class="preset-card-top">
          <div class="preset-back-wrap">
            <md-icon-button class="btn-preset-back" aria-label="${isEn ? 'Back' : 'Назад'}">
              <span class="material-symbols-rounded">arrow_back</span>
            </md-icon-button>
          </div>
          <div>
            <div class="preset-card-title">${r.width} × ${r.height}</div>
            <div class="preset-card-desc">${MODE_LABELS[r.mode] ?? r.mode} • ${r.fps === 0 ? (isEn ? 'Unlimited' : 'Без лимита') : Math.round(r.fps) + ' FPS'}</div>
          </div>
        </div>
        <div class="preset-card-body">
          <div class="preset-settings">
            <div class="preset-setting-row">
              <div class="settings-label">
                <div class="settings-label-title">${isEn ? 'Width × Height' : 'Ширина × Высота'}</div>
                <div class="settings-label-desc">${isEn ? 'Screen resolution in GameUserSettings.ini' : 'Разрешение экрана в GameUserSettings.ini'}</div>
              </div>
              <div style="display:flex;gap:8px;align-items:center;">
                <input class="delay-input res-edit-w" type="number" value="${r.width}" style="width:74px;text-align:center;padding:6px 8px;border-radius:10px;border:1px solid var(--md-sys-color-outline-variant);" />
                <span>×</span>
                <input class="delay-input res-edit-h" type="number" value="${r.height}" style="width:74px;text-align:center;padding:6px 8px;border-radius:10px;border:1px solid var(--md-sys-color-outline-variant);" />
              </div>
            </div>
            <div class="preset-setting-divider"></div>
            <div class="preset-setting-row">
              <div class="settings-label">
                <div class="settings-label-title">${isEn ? 'Window mode' : 'Режим экрана'}</div>
                <div class="settings-label-desc">Fullscreen / Windowed FS / Windowed</div>
              </div>
              <md-outlined-segmented-button-set class="compact-segmented res-edit-mode">
                <md-outlined-segmented-button label="FS" no-checkmark data-mode="0"></md-outlined-segmented-button>
                <md-outlined-segmented-button label="WFS" no-checkmark data-mode="1"></md-outlined-segmented-button>
                <md-outlined-segmented-button label="Win" no-checkmark data-mode="2"></md-outlined-segmented-button>
              </md-outlined-segmented-button-set>
            </div>
            <div class="preset-setting-divider"></div>
            <div class="preset-setting-row preset-setting-row--slider">
              <div class="settings-label">
                <div class="settings-label-title">${isEn ? 'FPS Limit' : 'Лимит FPS'}</div>
                <div class="settings-label-desc">${isEn ? '0 = unlimited' : '0 = без ограничения'}</div>
              </div>
              <div class="delay-control">
                <md-slider class="res-edit-fps-slider" min="0" max="360" step="10" value="${Math.min(360, Math.round(r.fps))}" labeled></md-slider>
                <label class="delay-input-box">
                  <input class="delay-input res-edit-fps" type="number" min="0" max="999" value="${Math.round(r.fps)}" />
                  <span>FPS</span>
                </label>
              </div>
            </div>
          </div>
        </div>
        <div class="preset-card-footer">
          <md-icon-button data-del-res="${r.id}" aria-label="${isEn ? 'Delete' : 'Удалить'}">
            <span class="material-symbols-rounded">delete</span>
          </md-icon-button>
          <md-filled-button data-apply-res="${r.id}">${isEn ? 'Apply' : 'Применить'}</md-filled-button>
        </div>
      `;
      tabResGrid.appendChild(card);

      const modeSet = card.querySelector('.res-edit-mode');
      setupSegmentedMode(modeSet, r.mode);

      const fpsSlider = card.querySelector('.res-edit-fps-slider');
      const fpsInput = card.querySelector('.res-edit-fps');
      const wInput = card.querySelector('.res-edit-w');
      const hInput = card.querySelector('.res-edit-h');

      const syncResChange = () => {
        const listNow = getSavedResolutions();
        const idx = listNow.findIndex((x) => x.id === r.id);
        if (idx !== -1) {
          listNow[idx] = {
            ...listNow[idx],
            width: parseInt(wInput.value, 10) || 1920,
            height: parseInt(hInput.value, 10) || 1080,
            fps: parseFloat(fpsInput.value) || 0,
            mode: getSelectedMode(modeSet),
          };
          saveResolutions(listNow);
          card.querySelector('.preset-card-title').textContent = `${listNow[idx].width} × ${listNow[idx].height}`;
          card.querySelector('.preset-card-desc').textContent = `${MODE_LABELS[listNow[idx].mode] ?? listNow[idx].mode} • ${listNow[idx].fps === 0 ? (currentLang === 'en' ? 'Unlimited' : 'Без лимита') : Math.round(listNow[idx].fps) + ' FPS'}`;
        }
      };

      fpsSlider.addEventListener('input', () => {
        fpsInput.value = fpsSlider.value;
        syncResChange();
      });
      fpsInput.addEventListener('input', syncResChange);
      fpsInput.addEventListener('change', () => {
        fpsSlider.value = Math.min(360, parseInt(fpsInput.value, 10) || 0);
        syncResChange();
      });
      wInput.addEventListener('input', syncResChange);
      hInput.addEventListener('input', syncResChange);
      wInput.addEventListener('change', syncResChange);
      hInput.addEventListener('change', syncResChange);
      modeSet.addEventListener('click', () => setTimeout(syncResChange, 0));

      attachCardInteractions(card, tabResGrid);
    }

    tabResGrid.querySelectorAll('[data-apply-res]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const card = btn.closest('.preset-card');
        const listNow = getSavedResolutions();
        const idx = listNow.findIndex((x) => x.id === btn.dataset.applyRes);
        const item = idx !== -1 ? listNow[idx] : null;
        if (!item) return;
        const w = card ? (parseInt(card.querySelector('.res-edit-w')?.value, 10) || item.width) : item.width;
        const h = card ? (parseInt(card.querySelector('.res-edit-h')?.value, 10) || item.height) : item.height;
        const fpsRaw = card ? card.querySelector('.res-edit-fps')?.value : item.fps;
        const fps = Number.isFinite(parseFloat(fpsRaw)) ? parseFloat(fpsRaw) : item.fps;
        const modeSetEl = card?.querySelector('.res-edit-mode');
        const mode = modeSetEl ? getSelectedMode(modeSetEl) : item.mode;
        listNow[idx] = { ...item, width: w, height: h, fps, mode };
        saveResolutions(listNow);
        try {
          await invoke('apply_resolution', {
            path: currentConfigPath || null,
            width: w,
            height: h,
            fullscreenMode: mode,
            fpsLimit: fps,
            setReadOnly: null,
          });
          await refreshFConfigStatus();
          const running = await invoke('is_fortnite_running').catch(() => false);
          const isEn = currentLang === 'en';
          showFConfigToast(
            running
              ? (isEn ? `Applied: ${w}×${h} — restart Fortnite` : `Применено: ${w}×${h} — перезапусти Fortnite`)
              : (isEn ? `Applied: ${w}×${h}` : `Применено: ${w}×${h}`)
          );
        } catch (err) {
          showFConfigToast(String(err), true);
        }
      });
    });

    tabResGrid.querySelectorAll('[data-del-res]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const item = getSavedResolutions().find((x) => x.id === btn.dataset.delRes);
        const label = item ? `${item.width}×${item.height}` : 'resolution';
        const ok = await showDeleteConfirm(label, 'resolution');
        if (!ok) return;
        const updated = getSavedResolutions().filter((x) => x.id !== btn.dataset.delRes);
        saveResolutions(updated);
        loadResolutions();
        showFConfigToast(currentLang === 'en' ? 'Resolution deleted' : 'Разрешение удалено');
      });
    });

    const addCard = document.createElement('button');
    addCard.type = 'button';
    addCard.className = 'add-macro-card';
    addCard.innerHTML = `
      <span class="material-symbols-rounded add-macro-card-icon">add</span>
      <span class="add-macro-card-label">${isEn ? 'New resolution' : 'Новое разрешение'}</span>
    `;
    addCard.addEventListener('click', () => openResolutionDialog(null));
    tabResGrid.appendChild(addCard);
  }

  async function loadConfigs() {
    if (!tabConfigsGrid) return;
    try {
      const presets = await invoke('list_presets');
      tabConfigsGrid.innerHTML = '';
      const isEn = currentLang === 'en';

      if (presets && presets.length > 0) {
        const QUAL_LABELS = isEn
          ? ['Low', 'Medium', 'High', 'Epic']
          : ['Низкое', 'Среднее', 'Высокое', 'Эпическое'];
        const REFLEX_LABELS = isEn
          ? ['Off', 'On', 'On + Boost']
          : ['Выкл', 'Вкл', 'Вкл + Boost'];
        const VIEW_ROWS = isEn ? [
          { key: 'viewDistance', title: 'View Distance' },
          { key: 'shadows', title: 'Shadows' },
          { key: 'globalIllumination', title: 'Global Illumination' },
          { key: 'reflections', title: 'Reflections' },
          { key: 'antiAliasing', title: 'Anti-Aliasing' },
          { key: 'textures', title: 'Textures' },
          { key: 'effects', title: 'Effects' },
          { key: 'postProcess', title: 'Post Processing' },
          { key: 'foliage', title: 'Foliage' },
        ] : [
          { key: 'viewDistance', title: 'Дальность прорисовки' },
          { key: 'shadows', title: 'Тени' },
          { key: 'globalIllumination', title: 'Глобальное освещение' },
          { key: 'reflections', title: 'Отражения' },
          { key: 'antiAliasing', title: 'Сглаживание' },
          { key: 'textures', title: 'Текстуры' },
          { key: 'effects', title: 'Эффекты' },
          { key: 'postProcess', title: 'Постобработка' },
          { key: 'foliage', title: 'Растительность' },
        ];

        for (const p of presets) {
          const rq = p.resolutionQuality != null ? Math.round(p.resolutionQuality) : 100;
          const ex = p.extra || {};
          const modeLabel = MODE_LABELS[p.fullscreenMode] ?? '—';
          const fpsLabel = p.fpsLimit === 0 ? (isEn ? 'Unlimited' : 'Без лимита') : `${Math.round(p.fpsLimit)} FPS`;
          const reflexLabel = ex.reflexMode != null ? (REFLEX_LABELS[ex.reflexMode] ?? '—') : '—';

          const infoRow = (title, val) => `
            <div class="preset-setting-divider"></div>
            <div class="preset-setting-row">
              <div class="settings-label">
                <div class="settings-label-title">${title}</div>
              </div>
              <span style="font-size:13px;color:var(--md-sys-color-on-surface-variant);font-weight:500;">${val}</span>
            </div>
          `;

          const scalHtml = VIEW_ROWS.map((r) =>
            infoRow(r.title, ex[r.key] != null ? (QUAL_LABELS[ex[r.key]] ?? ex[r.key]) : '—')
          ).join('');

          const card = document.createElement('article');
          card.className = 'preset-card';
          const renderShort = (ex.renderMode || 'perf').toUpperCase();
          card.innerHTML = `
            <div class="preset-card-top">
              <div class="preset-back-wrap">
                <md-icon-button class="btn-preset-back" aria-label="${isEn ? 'Back' : 'Назад'}">
                  <span class="material-symbols-rounded">arrow_back</span>
                </md-icon-button>
              </div>
              <div>
                <div class="preset-card-title">${escapeHtml(p.name)}</div>
                <div class="preset-card-desc">${p.width}×${p.height} • ${modeLabel} • ${fpsLabel} • ${renderShort}</div>
              </div>
            </div>
            <div class="preset-card-body" style="max-height:calc(100vh - 230px);overflow-y:auto;">
              <div class="preset-settings">
                <div class="preset-setting-row">
                  <div class="settings-label">
                    <div class="settings-label-title">${isEn ? 'Config name' : 'Название конфига'}</div>
                    <div class="settings-label-desc">${isEn ? 'Profile name in the list' : 'Имя профиля в списке'}</div>
                  </div>
                  <input class="delay-input cfg-edit-name" type="text" value="${escapeHtml(p.name)}" style="width:190px;padding:8px 12px;border-radius:10px;border:1px solid var(--md-sys-color-outline-variant);text-align:center;" />
                </div>
                <div class="preset-setting-divider"></div>
                <div class="preset-setting-row">
                  <div class="settings-label">
                    <div class="settings-label-title">${isEn ? 'Resolution (X × Y)' : 'Разрешение (X × Y)'}</div>
                    <div class="settings-label-desc">${isEn ? 'Custom screen resolution' : 'Изменяемое разрешение экрана'}</div>
                  </div>
                  <div style="display:flex;gap:8px;align-items:center;">
                    <input class="delay-input cfg-edit-w" type="number" value="${p.width}" style="width:76px;text-align:center;padding:6px 8px;border-radius:10px;border:1px solid var(--md-sys-color-outline-variant);" />
                    <span>×</span>
                    <input class="delay-input cfg-edit-h" type="number" value="${p.height}" style="width:76px;text-align:center;padding:6px 8px;border-radius:10px;border:1px solid var(--md-sys-color-outline-variant);" />
                  </div>
                </div>
                <div class="preset-setting-divider"></div>
                <div class="preset-setting-row">
                  <div class="settings-label">
                    <div class="settings-label-title">${isEn ? 'Window mode' : 'Режим экрана'}</div>
                    <div class="settings-label-desc">Fullscreen / Windowed FS / Windowed</div>
                  </div>
                  <md-outlined-segmented-button-set class="compact-segmented cfg-edit-mode">
                    <md-outlined-segmented-button label="FS" no-checkmark data-mode="0"></md-outlined-segmented-button>
                    <md-outlined-segmented-button label="WFS" no-checkmark data-mode="1"></md-outlined-segmented-button>
                    <md-outlined-segmented-button label="Win" no-checkmark data-mode="2"></md-outlined-segmented-button>
                  </md-outlined-segmented-button-set>
                </div>
                <div class="preset-setting-divider"></div>
                <div class="preset-setting-row preset-setting-row--slider">
                  <div class="settings-label">
                    <div class="settings-label-title">${isEn ? 'FPS Limit' : 'Лимит FPS'}</div>
                    <div class="settings-label-desc">${isEn ? '0 = unlimited' : '0 = без ограничения'}</div>
                  </div>
                  <div class="delay-control">
                    <md-slider class="cfg-edit-fps-slider" min="0" max="360" step="10" value="${Math.min(360, Math.round(p.fpsLimit))}" labeled></md-slider>
                    <label class="delay-input-box">
                      <input class="delay-input cfg-edit-fps" type="number" min="0" max="999" value="${Math.round(p.fpsLimit)}" />
                      <span>FPS</span>
                    </label>
                  </div>
                </div>
                <div class="preset-setting-divider"></div>
                <div class="preset-setting-row">
                  <div class="settings-label">
                    <div class="settings-label-title">${isEn ? 'Rendering mode' : 'Режим отрисовки'}</div>
                    <div class="settings-label-desc">${isEn ? 'DirectX 12 / Performance' : 'DirectX 12 / Производительность'}</div>
                  </div>
                  <md-outlined-segmented-button-set class="compact-segmented cfg-edit-render">
                    <md-outlined-segmented-button label="DX12" no-checkmark data-rm="dx12"></md-outlined-segmented-button>
                    <md-outlined-segmented-button label="Perf" no-checkmark data-rm="perf"></md-outlined-segmented-button>
                  </md-outlined-segmented-button-set>
                </div>
                <div class="preset-setting-divider"></div>
                <details class="cfg-more-details" style="width:100%;">
                  <summary class="preset-setting-row" style="cursor:pointer;font-size:13px;font-weight:500;color:var(--md-sys-color-on-surface-variant);user-select:none;display:flex;align-items:center;justify-content:space-between;list-style:none;">
                    <span>${isEn ? 'More settings' : 'Дополнительные настройки'}</span>
                    <span class="material-symbols-rounded" style="font-size:20px;opacity:0.8;">expand_more</span>
                  </summary>
                  <div style="padding-bottom:6px;">
                    ${infoRow(isEn ? '3D Resolution' : '3D Разрешение', `${rq}%`)}
                    ${infoRow(isEn ? 'Anti-Aliasing Method' : 'Метод сглаживания', ex.aaMethod || '—')}
                    ${scalHtml}
                    ${infoRow('NVIDIA Reflex', reflexLabel)}
                    ${infoRow('VSync', ex.vsync == null ? '—' : ex.vsync ? (isEn ? 'On' : 'Вкл') : (isEn ? 'Off' : 'Выкл'))}
                    ${infoRow(isEn ? 'Show FPS' : 'Показывать FPS', ex.showFps == null ? '—' : ex.showFps ? (isEn ? 'On' : 'Вкл') : (isEn ? 'Off' : 'Выкл'))}
                    ${infoRow(isEn ? 'Motion Blur' : 'Размытие в движении', ex.motionBlur == null ? '—' : ex.motionBlur ? (isEn ? 'On' : 'Вкл') : (isEn ? 'Off' : 'Выкл'))}
                    ${infoRow(isEn ? 'Record Replays' : 'Запись повторов', ex.recordReplays == null ? '—' : ex.recordReplays ? (isEn ? 'On' : 'Вкл') : (isEn ? 'Off' : 'Выкл'))}
                  </div>
                </details>
              </div>
            </div>
            <div class="preset-card-footer">
              <div style="display:flex;gap:2px;">
                <md-icon-button data-copy-cfg="${p.id}" aria-label="${isEn ? 'Export' : 'Экспорт'}">
                  <span class="material-symbols-rounded">download</span>
                </md-icon-button>
                <md-icon-button data-del-cfg="${p.id}" aria-label="${isEn ? 'Delete' : 'Удалить'}">
                  <span class="material-symbols-rounded">delete</span>
                </md-icon-button>
              </div>
              <md-filled-button data-apply-cfg="${p.id}">${isEn ? 'Apply' : 'Применить'}</md-filled-button>
            </div>
          `;
          tabConfigsGrid.appendChild(card);

          const nameIn = card.querySelector('.cfg-edit-name');
          const wIn = card.querySelector('.cfg-edit-w');
          const hIn = card.querySelector('.cfg-edit-h');
          const modeSet = card.querySelector('.cfg-edit-mode');
          const renderSet = card.querySelector('.cfg-edit-render');
          const renderBtns = Array.from(renderSet.querySelectorAll('md-outlined-segmented-button'));
          const initRm = ex.renderMode || 'perf';
          renderBtns.forEach((b) => {
            const match = b.dataset.rm === initRm;
            b.selected = match;
            if (match) b.setAttribute('selected', '');
            else b.removeAttribute('selected');
            b.addEventListener('click', () => {
              renderBtns.forEach((x) => {
                const m = x === b;
                x.selected = m;
                if (m) x.setAttribute('selected', '');
                else x.removeAttribute('selected');
              });
              setTimeout(() => saveChanges(false), 0);
            });
          });
          const fpsSlider = card.querySelector('.cfg-edit-fps-slider');
          const fpsIn = card.querySelector('.cfg-edit-fps');
          setupSegmentedMode(modeSet, p.fullscreenMode);

          const saveChanges = async (recapture = false) => {
            const newName = nameIn.value.trim() || p.name;
            const newW = parseInt(wIn.value, 10) || p.width;
            const newH = parseInt(hIn.value, 10) || p.height;
            const newMode = getSelectedMode(modeSet);
            const newFps = parseFloat(fpsIn.value) || 0;
            const newRo = Boolean(document.getElementById('settings-cfg-ro')?.selected);
            const activeRmBtn = renderBtns.find((b) => b.selected || b.hasAttribute('selected'));
            const newRm = activeRmBtn?.dataset.rm || 'perf';
            const newExtra = { ...(p.extra || {}), renderMode: newRm };

            try {
              await invoke('update_preset', {
                id: p.id,
                name: newName,
                width: newW,
                height: newH,
                fullscreenMode: newMode,
                fpsLimit: newFps,
                resolutionQuality: p.resolutionQuality,
                readOnly: newRo,
                extra: newExtra,
                recaptureIni: recapture,
                configPath: currentConfigPath || null,
              });
              p.name = newName;
              p.width = newW;
              p.height = newH;
              p.fullscreenMode = newMode;
              p.fpsLimit = newFps;
              p.readOnly = newRo;
              p.extra = newExtra;
              card.querySelector('.preset-card-title').textContent = newName;
              const mLabel = MODE_LABELS[newMode] ?? '—';
              const fLabel = newFps === 0 ? (currentLang === 'en' ? 'Unlimited' : 'Без лимита') : `${Math.round(newFps)} FPS`;
              card.querySelector('.preset-card-desc').textContent = `${newW}×${newH} • ${mLabel} • ${fLabel} • ${newRm.toUpperCase()}`;
              if (recapture) showFConfigToast('INI обновлён из текущего файла');
            } catch (err) {
              showFConfigToast(String(err), true);
            }
          };

          fpsSlider.addEventListener('input', () => { fpsIn.value = fpsSlider.value; });
          fpsSlider.addEventListener('change', () => saveChanges(false));
          fpsIn.addEventListener('change', () => { fpsSlider.value = Math.min(360, parseInt(fpsIn.value, 10) || 0); saveChanges(false); });
          modeSet.addEventListener('click', () => setTimeout(() => saveChanges(false), 0));
          nameIn.addEventListener('change', () => saveChanges(false));
          wIn.addEventListener('change', () => saveChanges(false));
          hIn.addEventListener('change', () => saveChanges(false));

          attachCardInteractions(card, tabConfigsGrid);
        }

        tabConfigsGrid.querySelectorAll('[data-apply-cfg]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const item = presets.find((x) => x.id === btn.dataset.applyCfg);
            try {
              await invoke('apply_preset', { id: btn.dataset.applyCfg, path: currentConfigPath || null });
              await refreshFConfigStatus();
              const running = await invoke('is_fortnite_running').catch(() => false);
              const label = item ? item.name : 'Config';
              const isEn = currentLang === 'en';
              showFConfigToast(
                running
                  ? (isEn ? `Applied: ${label} — restart Fortnite` : `Применено: ${label} — перезапусти Fortnite`)
                  : (isEn ? `Applied: ${label}` : `Применено: ${label}`)
              );
            } catch (err) {
              showFConfigToast(String(err), true);
            }
          });
        });

        tabConfigsGrid.querySelectorAll('[data-copy-cfg]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const item = presets.find((x) => x.id === btn.dataset.copyCfg);
            if (!item) return;
            const isEn = currentLang === 'en';
            const safeName = (item.name || 'config').replace(/[<>:"/\\|?*]+/g, '_');
            const chosenFolder = await openCustomPathPicker({
              mode: 'folder',
              title: isEn ? 'Choose folder to save config' : 'Выберите папку для сохранения конфига',
            });
            if (!chosenFolder) return;
            const sep = chosenFolder.endsWith('\\') || chosenFolder.endsWith('/') ? '' : '\\';
            try {
              await invoke('write_fs_file_text', {
                path: `${chosenFolder}${sep}${safeName}.json`,
                content: JSON.stringify(item, null, 2),
              });
              showFConfigToast(isEn ? `Exported: ${item.name}` : `Экспортировано: ${item.name}`);
            } catch (err) {
              showFConfigToast(String(err), true);
            }
          });
        });

        tabConfigsGrid.querySelectorAll('[data-del-cfg]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const item = presets.find((x) => x.id === btn.dataset.delCfg);
            const ok = await showDeleteConfirm(item ? item.name : 'config', 'config');
            if (!ok) return;
            try {
              await invoke('delete_preset', { id: btn.dataset.delCfg });
              await loadConfigs();
              showFConfigToast(currentLang === 'en' ? 'Config deleted' : 'Конфиг удалён');
            } catch (err) {
              showFConfigToast(String(err), true);
            }
          });
        });
      }

      const addCard = document.createElement('div');
      addCard.className = 'add-macro-split-card';
      addCard.innerHTML = `
        <button type="button" class="add-macro-half add-macro-new">
          <span class="material-symbols-rounded add-macro-card-icon">add</span>
          <span class="add-macro-card-label">${isEn ? 'New config' : 'Новый конфиг'}</span>
        </button>
        <div class="add-macro-divider"></div>
        <button type="button" class="add-macro-half add-macro-paste">
          <span class="material-symbols-rounded add-macro-card-icon">file_upload</span>
          <span class="add-macro-card-label">${isEn ? 'Import' : 'Импорт'}</span>
        </button>
      `;
      addCard.querySelector('.add-macro-new').addEventListener('click', async () => {
        try {
          const info = await invoke('read_config_info', { path: currentConfigPath || null });
          if (!info.exists) {
            showFConfigToast(isEn ? 'GameUserSettings.ini not found' : 'Файл GameUserSettings.ini не найден', true);
            return;
          }
          const w = info.resolutionX || 1920;
          const h = info.resolutionY || 1080;
          const count = (presets ? presets.length : 0) + 1;
          await invoke('save_preset', {
            name: `${isEn ? 'Config' : 'Конфиг'} ${count} (${w}×${h})`,
            width: w,
            height: h,
            fullscreenMode: info.fullscreenMode ?? 0,
            fpsLimit: info.frameRateLimit ?? 0,
            resolutionQuality: null,
            readOnly: Boolean(info.readOnly),
            description: null,
            captureCurrentIni: true,
            configPath: currentConfigPath || null,
          });
          await loadConfigs();
          showFConfigToast(isEn ? 'Current config added' : 'Текущий конфиг добавлен');
        } catch (err) {
          showFConfigToast(String(err), true);
        }
      });
      addCard.querySelector('.add-macro-paste').addEventListener('click', async () => {
        const chosen = await openCustomPathPicker({
          mode: 'file',
          title: isEn ? 'Import config (JSON / INI)' : 'Импорт конфига (JSON / INI)',
          extensions: ['json', 'ini'],
        });
        if (!chosen) return;
        try {
          const text = await invoke('read_fs_file_text', { path: chosen });
          const fileName = chosen.split(/[\\/]/).pop() || 'config.json';
          await importConfigText(fileName, text);
        } catch (err) {
          showFConfigToast(String(err), true);
        }
      });
      tabConfigsGrid.appendChild(addCard);
    } catch (_) {}
  }

  document.getElementById('settings-cfg-ro')?.addEventListener('change', async (e) => {
    try {
      const ro = Boolean(e.target.selected);
      await invoke('set_read_only', { path: currentConfigPath || null, readOnly: ro });
      await refreshFConfigStatus();
      showFConfigToast(ro ? 'Только чтение: Вкл' : 'Только чтение: Выкл');
    } catch (err) {
      showFConfigToast(String(err), true);
    }
  });

  document.getElementById('btn-cfg-open-file')?.addEventListener('click', async () => {
    try {
      await invoke('open_config_file', { path: currentConfigPath || null });
    } catch (err) {
      showFConfigToast(String(err), true);
    }
  });

  document.getElementById('btn-cfg-folder')?.addEventListener('click', async () => {
    try {
      await invoke('open_config_folder', { path: currentConfigPath || null });
    } catch (err) {
      showFConfigToast(String(err), true);
    }
  });

  async function importConfigText(fileName, text) {
    const isEn = currentLang === 'en';
    try {
      if (fileName.toLowerCase().endsWith('.json')) {
        const data = JSON.parse(text);
        await invoke('save_preset', {
          name: data.name || fileName.replace(/\.json$/i, ''),
          width: data.width || 1920,
          height: data.height || 1080,
          fullscreenMode: data.fullscreenMode ?? 0,
          fpsLimit: data.fpsLimit ?? 0,
          resolutionQuality: data.resolutionQuality ?? null,
          readOnly: Boolean(data.readOnly),
          description: data.description || null,
          captureCurrentIni: false,
          configPath: currentConfigPath || null,
          rawIniOverride: data.rawIni || null,
        });
      } else {
        const mW = text.match(/^ResolutionSizeX=(\d+)/m);
        const mH = text.match(/^ResolutionSizeY=(\d+)/m);
        const mFps = text.match(/^FrameRateLimit=([\d.]+)/m);
        const mMode = text.match(/^FullscreenMode=(\d+)/m);
        await invoke('save_preset', {
          name: fileName.replace(/\.ini$/i, ''),
          width: mW ? parseInt(mW[1], 10) : 1920,
          height: mH ? parseInt(mH[1], 10) : 1080,
          fullscreenMode: mMode ? parseInt(mMode[1], 10) : 0,
          fpsLimit: mFps ? parseFloat(mFps[1]) : 0,
          resolutionQuality: null,
          readOnly: false,
          description: null,
          captureCurrentIni: false,
          configPath: currentConfigPath || null,
          rawIniOverride: text,
        });
      }
      await loadConfigs();
      showFConfigToast(isEn ? 'Config imported' : 'Конфиг импортирован');
    } catch (_) {
      showFConfigToast(isEn ? 'Failed to import file' : 'Ошибка импорта файла', true);
    }
  }

  async function importConfigFile(file) {
    const text = await file.text();
    await importConfigText(file.name, text);
  }

  document.body.addEventListener('dragover', (e) => {
    if (activeSection === 'fconfig') e.preventDefault();
  });
  document.body.addEventListener('drop', async (e) => {
    if (activeSection !== 'fconfig') return;
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.json') || lower.endsWith('.ini')) {
      await importConfigFile(file);
    }
  });

  const btnLaunchFn = document.getElementById('btn-launch-fn');
  async function updateLaunchIcon() {
    if (!btnLaunchFn) return;
    const isEn = currentLang === 'en';
    try {
      const running = await invoke('is_fortnite_running');
      const icon = btnLaunchFn.querySelector('.material-symbols-rounded');
      if (icon) icon.textContent = running ? 'restart_alt' : 'play_arrow';
      btnLaunchFn.title = running
        ? (isEn ? 'Restart Fortnite' : 'Перезапустить Fortnite')
        : (isEn ? 'Launch Fortnite' : 'Запустить Fortnite');
    } catch (_) {}
  }
  updateLaunchIcon();
  setInterval(updateLaunchIcon, 5000);

  btnLaunchFn?.addEventListener('click', async () => {
    const isEn = currentLang === 'en';
    try {
      const running = await invoke('is_fortnite_running');
      if (running) {
        const ok = await showActionConfirm({
          title: isEn ? 'Restart Fortnite?' : 'Перезапустить Fortnite?',
          desc: isEn
            ? 'Fortnite is currently running. Close and relaunch it to apply settings?'
            : 'Игра сейчас запущена. Закрыть её и запустить заново, чтобы применить настройки?',
          okText: isEn ? 'Restart' : 'Перезапустить',
          danger: true,
        });
        if (!ok) return;
        await invoke('restart_fortnite');
        showFConfigToast(isEn ? 'Restarting Fortnite...' : 'Перезапуск Fortnite...');
      } else {
        await invoke('launch_fortnite');
        showFConfigToast(isEn ? 'Launching Fortnite...' : 'Запуск Fortnite...');
      }
    } catch (err) {
      showFConfigToast(String(err), true);
    }
  });

  window.__fconfigRefreshLang = () => {
    refreshFConfigStatus();
    loadResolutions();
    loadConfigs();
  };

  window.__fconfigOnOpen = () => {
    refreshFConfigStatus();
    loadResolutions();
    loadConfigs();
    updateLaunchIcon();
  };

  await refreshFConfigStatus();
  loadResolutions();
  await loadConfigs();
})();

// Default Crosshair Preview Background setting (independent of theme)
(function initXhairDefaultBgSetting() {
  const dropdown = document.getElementById('xhair-default-bg-dropdown');
  const btn = document.getElementById('xhair-default-bg-btn');
  const label = document.getElementById('xhair-default-bg-label');
  const menu = document.getElementById('xhair-default-bg-menu');
  const STORAGE_KEY = 'stormhub-xhair-default-bg';
  const NAMES = {
    ru: { dark: 'Тёмный', light: 'Светлый', sky: 'Небо', grass: 'Трава' },
    en: { dark: 'Dark', light: 'Light', sky: 'Sky', grass: 'Grass' },
  };

  function applyDefaultXhairBg(bg, syncEditor = true) {
    const valid = ['dark', 'light', 'sky', 'grass'].includes(bg) ? bg : 'dark';
    document.documentElement.dataset.xhairBg = valid;
    localStorage.setItem(STORAGE_KEY, valid);
    const dict = NAMES[currentLang === 'en' ? 'en' : 'ru'];
    if (label) label.textContent = dict[valid] || dict.dark;
    menu?.querySelectorAll('.custom-mode-option').forEach((opt) => {
      const k = opt.dataset.xhairDefaultBg || 'dark';
      opt.textContent = dict[k] || k;
      opt.classList.toggle('active', k === valid);
    });
    if (syncEditor && crosshairPreviewCard && crosshairPreviewCard.dataset.bg !== 'custom') {
      crosshairPreviewCard.dataset.bg = valid;
      crosshairPreviewCard.style.backgroundImage = '';
      document.querySelectorAll('.xhair-bg-dot').forEach((d) => {
        d.classList.toggle('is-active', d.dataset.bg === valid);
      });
    }
  }

  const saved = localStorage.getItem(STORAGE_KEY) || (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
  applyDefaultXhairBg(saved, true);

  btn?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!menu) return;
    const open = menu.hidden;
    menu.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  menu?.querySelectorAll('.custom-mode-option').forEach((opt) => {
    opt.addEventListener('click', (e) => {
      e.stopPropagation();
      const next = opt.dataset.xhairDefaultBg || 'dark';
      applyDefaultXhairBg(next, true);
      menu.hidden = true;
      btn?.setAttribute('aria-expanded', 'false');
    });
  });

  document.addEventListener('click', (e) => {
    if (!dropdown || !menu || menu.hidden) return;
    if (e.target instanceof Element && e.target.closest('#xhair-default-bg-dropdown')) return;
    menu.hidden = true;
    btn?.setAttribute('aria-expanded', 'false');
  });
})();


// ===== ZAPRET MANAGER =====
(() => {
  const LS_DIR_KEY = 'stormhub-zapret-dir';
  const LS_SEL_KEY = 'stormhub-zapret-selected-strategy';
  const LS_PINNED_KEY = 'stormhub-zapret-pinned';
  const LS_BENCH_KEY = 'stormhub-zapret-bench-rows';
  const LS_TARGETS_KEY = 'stormhub-zapret-targets-results';

  const hero = document.getElementById('zp-hero');
  const statusIcon = document.getElementById('zp-status-icon');
  const statusTitle = document.getElementById('zp-status-title');
  const statusSub = document.getElementById('zp-status-sub');
  const powerStrategyLabel = document.getElementById('zp-power-strategy-label');
  const modePill = document.getElementById('zp-mode-pill');
  const serviceSwitch = document.getElementById('zp-service-switch');
  const chipService = document.getElementById('zp-chip-service');
  const chipWindivert = document.getElementById('zp-chip-windivert');
  const btnPrimary = document.getElementById('zp-btn-primary');

  const isZpEn = () => currentLang === 'en';
  const zpT = (ru, en) => (isZpEn() ? en : ru);

  const btnRefreshStrat = document.getElementById('zp-btn-refresh-strat');
  const currentTestDesc = document.getElementById('zp-current-test-desc');

  const kpiTargets = document.getElementById('zp-kpi-targets');
  const kpiLatency = document.getElementById('zp-kpi-latency');
  const kpiDiag = document.getElementById('zp-kpi-diag');
  const targetsProgress = document.getElementById('zp-targets-progress');

  const pathDisplay = document.getElementById('zp-path-display');
  const btnPickDir = document.getElementById('zp-btn-pick-dir');
  const btnOpenDir = document.getElementById('zp-btn-open-dir');
  const btnRefresh = document.getElementById('zp-btn-refresh');
  const invalidBanner = document.getElementById('zp-invalid-banner');
  const invalidText = document.getElementById('zp-invalid-text');

  const strategiesCount = document.getElementById('zp-strategies-count');
  const strategySearch = document.getElementById('zp-strategy-search');
  const strategyGrid = document.getElementById('zp-strategy-grid');

  const gfBadge = document.getElementById('zp-gf-badge');
  const gfModes = document.querySelectorAll('#zp-gf-modes .zp-seg-btn');
  const gfTcp = document.getElementById('zp-gf-tcp');
  const gfUdp = document.getElementById('zp-gf-udp');
  const gfSave = document.getElementById('zp-gf-save');

  const ipsetDesc = document.getElementById('zp-ipset-desc');
  const ipsetModes = document.querySelectorAll('#zp-ipset-modes .zp-seg-btn');
  const btnUpdateIpset = document.getElementById('zp-btn-update-ipset');

  const ytwsBadge = document.getElementById('zp-ytws-badge');
  const ytwsModes = document.querySelectorAll('#zp-ytws-modes .zp-seg-btn');

  const fakeDiscord = document.getElementById('zp-fake-discord');
  const fakeGame = document.getElementById('zp-fake-game');

  const switchUpdates = document.getElementById('zp-switch-updates');
  const updateStatus = document.getElementById('zp-update-status');
  const btnCheckUpdate = document.getElementById('zp-btn-check-update');
  const btnUpdateHosts = document.getElementById('zp-btn-update-hosts');
  const hostsStatus = document.getElementById('zp-hosts-status');
  const btnFixConflicts = document.getElementById('zp-btn-fix-conflicts');
  const btnClearDiscord = document.getElementById('zp-btn-clear-discord');
  const btnRunPs1 = document.getElementById('zp-btn-run-ps1');
  const benchCard = document.getElementById('zp-bench-card');
  const benchStatus = document.getElementById('zp-bench-status');
  const benchBar = document.getElementById('zp-bench-bar');
  const benchList = document.getElementById('zp-bench-list');
  const benchProgress = document.getElementById('zp-bench-progress');
  const btnStopBench = document.getElementById('zp-btn-stop-bench');
  const testSubtabs = document.querySelectorAll('#zp-test-subtabs .zp-seg-btn');
  const testPanes = document.querySelectorAll('#zp-tab-checks .zp-test-pane');
  const termBackdrop = document.getElementById('zp-term-backdrop');
  const termTitle = document.getElementById('zp-term-title');
  const termBody = document.getElementById('zp-term-body');
  const termClose = document.getElementById('zp-term-close');
  const termDone = document.getElementById('zp-term-done');
  const termPick = document.getElementById('zp-term-pick');
  const termSummary = document.getElementById('zp-term-summary');
  const termCopy = document.getElementById('zp-term-copy');
  let lastTermPlainText = '';
  let lastTermFile = '';
  let benchRows = [];
  let benchRunning = false;
  let benchListenerReady = false;

  function openBenchTerminal(row) {
    if (!termBackdrop || !termBody || !row) return;
    lastTermFile = row.file || '';
    if (termTitle) termTitle.textContent = row.file || zpT('Результат теста', 'Test result');
    const details = Array.isArray(row.details) ? row.details : [];
    const linesHtml = [];
    const linesPlain = [];

    if (details.length === 0) {
      const noLog = zpT('Детальный лог недоступен для этой записи.', 'Detailed log is unavailable for this entry.');
      linesHtml.push(`<span class="zp-t-dim">${escHtml(noLog)}</span>`);
      linesPlain.push(noLog);
    } else {
      details.forEach((d) => {
        const tag = d.ok ? ' OK ' : 'FAIL';
        const keyPad = String(d.key || '').padEnd(22, ' ');
        const codePad = (d.code > 0 ? `HTTP ${d.code}` : 'TIMEOUT').padEnd(8, ' ');
        const msPad = (d.ms != null ? `${d.ms} ms` : '—').padEnd(8, ' ');
        linesHtml.push(
          `<span class="${d.ok ? 'zp-t-ok' : 'zp-t-fail'}">[${tag}]</span>  ${escHtml(keyPad)} ${escHtml(codePad)} ${escHtml(msPad)} <span class="zp-t-url">${escHtml(d.url)}</span>`
        );
        linesPlain.push(`[${tag}]  ${keyPad} ${codePad} ${msPad} ${d.url}`);
      });
    }

    const summary = zpT(
      `Доступно: ${row.ok}/${row.total}${row.avgMs != null ? ` · средний пинг ${row.avgMs} ms` : ''}`,
      `Reachable: ${row.ok}/${row.total}${row.avgMs != null ? ` · avg ${row.avgMs} ms` : ''}`
    );
    if (termSummary) termSummary.textContent = summary;

    termBody.innerHTML = linesHtml.join('\n');
    lastTermPlainText = `${row.file}\n${linesPlain.join('\n')}\n\n${summary}`;
    termBackdrop.hidden = false;
  }

  function closeBenchTerminal() {
    if (termBackdrop) termBackdrop.hidden = true;
  }

  termClose?.addEventListener('click', closeBenchTerminal);
  termDone?.addEventListener('click', closeBenchTerminal);
  termPick?.addEventListener('click', () => {
    if (!lastTermFile) return;
    selectedStrategy = lastTermFile;
    localStorage.setItem(LS_SEL_KEY, lastTermFile);
    syncStrategyLabels();
    if (powerStrategyLabel) powerStrategyLabel.textContent = formatStrategyTitle(lastTermFile);
    if (lastStatus) renderStrategies(lastStatus, true);
    showNoticeToast(zpT(`Выбрана стратегия: ${formatStrategyTitle(lastTermFile)}`, `Selected: ${formatStrategyTitle(lastTermFile)}`), true);
    closeBenchTerminal();
  });
  termBackdrop?.addEventListener('click', (e) => {
    if (e.target === termBackdrop) closeBenchTerminal();
  });
  termCopy?.addEventListener('click', async () => {
    if (!lastTermPlainText) return;
    try {
      await navigator.clipboard.writeText(lastTermPlainText);
      showNoticeToast(zpT('Лог скопирован', 'Log copied'), true);
    } catch {
      showNoticeToast(zpT('Не удалось скопировать лог', 'Failed to copy log'), false);
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && termBackdrop && !termBackdrop.hidden) {
      closeBenchTerminal();
    }
  });

  function setTestSubtab(name) {
    testSubtabs.forEach((b) => b.classList.toggle('is-active', b.dataset.testPane === name));
    testPanes.forEach((p) => {
      p.hidden = p.dataset.testPane !== name;
    });
  }

  testSubtabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.testPane) setTestSubtab(btn.dataset.testPane);
    });
  });

  const btnRunDiag = document.getElementById('zp-btn-run-diag');
  const diagSummary = document.getElementById('zp-diag-summary');
  const diagGrid = document.getElementById('zp-diag-grid');

  const btnRunTargets = document.getElementById('zp-btn-run-targets');
  const targetsSummary = document.getElementById('zp-targets-summary');
  const targetsList = document.getElementById('zp-targets-list');

  const listChips = document.querySelectorAll('#zp-list-chips .zp-list-chip');
  const listEditor = document.getElementById('zp-list-editor');
  const listMeta = document.getElementById('zp-list-meta');
  const btnOpenListsDir = document.getElementById('zp-btn-open-lists-dir');
  const btnReloadList = document.getElementById('zp-btn-reload-list');
  const btnSaveList = document.getElementById('zp-btn-save-list');

  if (!hero) return;

  let zapretDir = localStorage.getItem(LS_DIR_KEY) || '';
  let selectedStrategy = localStorage.getItem(LS_SEL_KEY) || '';
  let pinnedStrategies = [];
  try {
    const parsedPins = JSON.parse(localStorage.getItem(LS_PINNED_KEY) || '[]');
    if (Array.isArray(parsedPins)) pinnedStrategies = parsedPins.filter((x) => typeof x === 'string');
  } catch {}
  let serviceMode = false;
  let lastStatus = null;
  let currentListName = 'list-general-user.txt';
  let initialized = false;
  let busy = false;
  let pollingInFlight = false;
  let pollTimer = null;
  let lastStrategiesKey = '';
  let lastFakesKey = '';
  let syncingSwitch = false;

  function escHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatStrategyTitle(fileName) {
    const base = String(fileName || '').replace(/\.bat$/i, '');
    const m = base.match(/^general\s*\((.+)\)$/i);
    if (m) return m[1];
    if (base.toLowerCase() === 'general') return zpT('General (стандарт)', 'General (default)');
    return base;
  }

  function setBusy(flag) {
    busy = flag;
    if (btnPrimary) {
      btnPrimary.disabled = flag || !lastStatus?.valid;
      btnPrimary.classList.toggle('is-busy', flag);
    }
    if (serviceSwitch) serviceSwitch.disabled = flag || !lastStatus?.valid;
    if (btnRefresh) btnRefresh.classList.toggle('is-spinning', flag);
    if (btnRefreshStrat) btnRefreshStrat.classList.toggle('is-spinning', flag);
  }

  function syncStrategyLabels() {
    if (currentTestDesc) {
      currentTestDesc.textContent = selectedStrategy
        ? zpT(
            `Проверка «${formatStrategyTitle(selectedStrategy)}» по Discord, YouTube, Google, Cloudflare и DNS`,
            `Check "${formatStrategyTitle(selectedStrategy)}" against Discord, YouTube, Google, Cloudflare & DNS`
          )
        : zpT(
            'Быстрая проверка Discord, YouTube, Google, Cloudflare и DNS',
            'Quick check of Discord, YouTube, Google, Cloudflare & DNS'
          );
    }
  }

  function renderStatus(st) {
    lastStatus = st;
    if (pathDisplay) {
      pathDisplay.textContent = st.path || zpT('Папка не выбрана', 'No folder selected');
      pathDisplay.title = st.path || '';
    }
    if (invalidBanner) {
      invalidBanner.hidden = st.valid;
      if (!st.valid && invalidText) {
        invalidText.textContent =
          st.error ||
          zpT(
            'Укажите папку с zapret-discord-youtube во вкладке «Настройки».',
            'Select your zapret-discord-youtube folder in Settings.'
          );
      }
    }

    // Ensure selected strategy exists first so labels are accurate
    if (st.valid && st.strategies.length > 0) {
      if (!selectedStrategy || !st.strategies.includes(selectedStrategy)) {
        const svcFile = st.serviceStrategy ? `${st.serviceStrategy}.bat` : '';
        if (svcFile && st.strategies.includes(svcFile)) {
          selectedStrategy = svcFile;
        } else if (st.strategies.includes('general.bat')) {
          selectedStrategy = 'general.bat';
        } else {
          selectedStrategy = st.strategies[0];
        }
        localStorage.setItem(LS_SEL_KEY, selectedStrategy);
      }
    }

    const svcState = st.zapretServiceState || 'NOT_INSTALLED';
    const isSvcRunning = svcState === 'RUNNING';
    const isSvcInstalled =
      svcState === 'RUNNING' ||
      svcState === 'STOPPED' ||
      svcState === 'START_PENDING' ||
      svcState === 'STOP_PENDING';
    const isRunning = Boolean(st.processRunning);

    // Single source of truth: switch is ON iff the currently selected strategy IS the installed service.
    const selBase = (selectedStrategy || '').replace(/\.bat$/i, '').toLowerCase();
    const svcBase = (st.serviceStrategy || '').toLowerCase();
    const selMatchesSvc = isSvcInstalled && selBase !== '' && selBase === svcBase;
    if (!busy) {
      serviceMode = selMatchesSvc;
    }
    if (serviceSwitch && !busy) {
      syncingSwitch = true;
      serviceSwitch.selected = serviceMode;
      serviceSwitch.disabled = !st.valid;
      syncingSwitch = false;
    }

    hero.classList.toggle('is-service', isSvcRunning);
    hero.classList.toggle('is-running', !isSvcRunning && isRunning);

    const activeName = st.serviceStrategy || st.lastStrategy || '';
    const displayStrat =
      isSvcRunning && st.serviceStrategy
        ? formatStrategyTitle(st.serviceStrategy)
        : isRunning && st.lastStrategy
          ? formatStrategyTitle(st.lastStrategy)
          : selectedStrategy
            ? formatStrategyTitle(selectedStrategy)
            : zpT('Не выбрана', 'None');

    if (powerStrategyLabel) powerStrategyLabel.textContent = displayStrat;

    if (isSvcRunning) {
      if (statusIcon) statusIcon.textContent = 'power_settings_new';
      if (statusTitle) statusTitle.textContent = zpT('Включён', 'On');
      if (modePill) {
        modePill.hidden = false;
        modePill.textContent = zpT('СЛУЖБА', 'SERVICE');
      }
      if (statusSub) {
        statusSub.textContent = activeName
          ? zpT(`Служба zapret запущена (${activeName})`, `zapret service running (${activeName})`)
          : zpT('Служба zapret работает в фоне', 'zapret service running in background');
      }
    } else if (isRunning) {
      if (statusIcon) statusIcon.textContent = 'power_settings_new';
      if (statusTitle) statusTitle.textContent = zpT('Включён', 'On');
      if (modePill) {
        modePill.hidden = false;
        modePill.textContent = zpT('ПРОЦЕСС', 'PROCESS');
      }
      if (statusSub) {
        statusSub.textContent = activeName
          ? zpT(`Запущена стратегия ${activeName}`, `Running strategy ${activeName}`)
          : zpT(`Процесс ${st.winwsExe} активен`, `${st.winwsExe} is running`);
      }
    } else {
      if (statusIcon) statusIcon.textContent = 'power_settings_new';
      if (statusTitle) statusTitle.textContent = zpT('Выключен', 'Off');
      if (modePill) {
        modePill.hidden = true;
      }
      if (statusSub) {
        statusSub.textContent = st.valid
          ? selMatchesSvc
            ? zpT('Нажмите кнопку питания, чтобы запустить службу', 'Press power to start the service')
            : zpT('Нажмите кнопку питания, чтобы запустить Zapret', 'Press power to start Zapret')
          : zpT('Укажите папку zapret во вкладке «Настройки»', 'Select zapret folder in Settings');
      }
    }

    if (chipService) {
      chipService.className = 'zp-chip';
      if (isSvcRunning) {
        chipService.textContent = st.serviceStrategy
          ? zpT(`Служба: ${formatStrategyTitle(st.serviceStrategy)}`, `Service: ${formatStrategyTitle(st.serviceStrategy)}`)
          : zpT('Служба: запущена', 'Service: running');
        chipService.classList.add('is-ok');
      } else if (svcState === 'STOP_PENDING') {
        chipService.textContent = zpT('Служба: останавливается', 'Service: stopping');
        chipService.classList.add('is-warn');
      } else if (svcState === 'START_PENDING') {
        chipService.textContent = zpT('Служба: запускается', 'Service: starting');
        chipService.classList.add('is-warn');
      } else if (isSvcInstalled) {
        chipService.textContent = st.serviceStrategy
          ? zpT(`Служба: ${formatStrategyTitle(st.serviceStrategy)} (выкл)`, `Service: ${formatStrategyTitle(st.serviceStrategy)} (off)`)
          : zpT('Служба: остановлена', 'Service: stopped');
        chipService.classList.add('is-warn');
      } else if (svcState === 'UNKNOWN') {
        chipService.textContent = zpT('Служба: ?', 'Service: ?');
        chipService.classList.add('is-warn');
      } else {
        chipService.textContent = zpT('Служба: нет', 'Service: none');
      }
    }

    if (chipWindivert) {
      chipWindivert.className = 'zp-chip';
      if (!st.windivertSysExists && st.valid) {
        chipWindivert.textContent = zpT('WinDivert: нет .sys', 'WinDivert: missing .sys');
        chipWindivert.classList.add('is-err');
      } else if (st.windivertServiceState === 'RUNNING') {
        chipWindivert.textContent = zpT('WinDivert: активен', 'WinDivert: active');
        chipWindivert.classList.add('is-ok');
      } else {
        chipWindivert.textContent = zpT('WinDivert: готов', 'WinDivert: ready');
      }
    }

    if (btnPrimary) btnPrimary.disabled = busy || !st.valid;

    syncStrategyLabels(st);
    renderStrategies(st);
    renderSettings(st);
  }

  function isStrategyPinned(file) {
    return pinnedStrategies.includes(file);
  }

  function toggleStrategyPin(file) {
    if (!file) return;
    const idx = pinnedStrategies.indexOf(file);
    if (idx >= 0) {
      pinnedStrategies.splice(idx, 1);
      showNoticeToast(zpT(`Откреплена: ${formatStrategyTitle(file)}`, `Unpinned: ${formatStrategyTitle(file)}`), true);
    } else {
      pinnedStrategies.push(file);
      showNoticeToast(zpT(`Закреплена: ${formatStrategyTitle(file)}`, `Pinned: ${formatStrategyTitle(file)}`), true);
    }
    try {
      localStorage.setItem(LS_PINNED_KEY, JSON.stringify(pinnedStrategies));
    } catch {}
    if (lastStatus) renderStrategies(lastStatus, true);
  }

  function selectStrategyItem(file) {
    if (!file) return;
    selectedStrategy = file;
    localStorage.setItem(LS_SEL_KEY, file);
    syncStrategyLabels();
    if (lastStatus) renderStatus(lastStatus);
    showNoticeToast(zpT(`Выбрана: ${formatStrategyTitle(file)}`, `Selected: ${formatStrategyTitle(file)}`), true);
  }

  function renderStrategies(st, force = false) {
    if (!strategyGrid) return;
    const q = (strategySearch?.value || '').trim().toLowerCase();
    const rawList = (st.strategies || []).filter((file) => {
      if (!q) return true;
      return file.toLowerCase().includes(q) || formatStrategyTitle(file).toLowerCase().includes(q);
    });
    // Sort pinned strategies to the top, preserving natural order inside each group.
    const pinnedSet = new Set(pinnedStrategies);
    const list = [
      ...rawList.filter((f) => pinnedSet.has(f)),
      ...rawList.filter((f) => !pinnedSet.has(f)),
    ];
    if (strategiesCount) strategiesCount.textContent = String(list.length);

    const svcName = (st.serviceStrategy || '').toLowerCase();
    const lastName = (st.lastStrategy || '').toLowerCase();
    const isSvcRunning = st.zapretServiceState === 'RUNNING';
    const isProcRunning = Boolean(st.processRunning);
    const svcState = st.zapretServiceState || 'NOT_INSTALLED';
    const renderKey = `${currentLang}|${st.valid}|${q}|${svcState}|${isProcRunning}|${svcName}|${lastName}|${selectedStrategy}|${pinnedStrategies.join(',')}|${list.join(',')}`;
    if (!force && renderKey === lastStrategiesKey) return;
    lastStrategiesKey = renderKey;

    if (!st.valid) {
      strategyGrid.innerHTML = `<div class="zp-empty">${escHtml(zpT('Папка zapret не выбрана или повреждена', 'Zapret folder is missing or invalid'))}</div>`;
      return;
    }
    if (list.length === 0) {
      strategyGrid.innerHTML = `<div class="zp-empty">${escHtml(zpT('Стратегии не найдены', 'No strategies found'))}</div>`;
      return;
    }

    const isSvcInstalled =
      svcState === 'RUNNING' ||
      svcState === 'STOPPED' ||
      svcState === 'START_PENDING' ||
      svcState === 'STOP_PENDING';

    strategyGrid.innerHTML = list
      .map((file) => {
        const base = file.replace(/\.bat$/i, '').toLowerCase();
        const isSvcBadge = isSvcInstalled && svcName === base;
        const isRunBadge = !isSvcRunning && isProcRunning && lastName === base;
        const isSel = selectedStrategy === file;
        const isPinned = pinnedSet.has(file);
        const badges = [];
        if (isSvcBadge) badges.push(`<span class="zp-strategy-badge is-svc">${zpT('служба', 'service')}</span>`);
        if (isRunBadge) badges.push(`<span class="zp-strategy-badge is-running">${zpT('работает', 'active')}</span>`);
        if (isSel) badges.push(`<span class="zp-strategy-badge is-selected">${zpT('выбрана', 'selected')}</span>`);
        const pinIcon = isPinned
          ? `<span class="material-symbols-rounded zp-pin-icon" title="${zpT('Закреплена', 'Pinned')}">keep</span>`
          : '';
        return `
          <div class="zp-strategy-card${isSel ? ' is-selected' : ''}${isRunBadge || isSvcBadge ? ' is-active' : ''}${isPinned ? ' is-pinned' : ''}" data-strategy="${escHtml(file)}">
            <div class="zp-strategy-top">
              <div style="min-width:0;flex:1">
                <div class="zp-strategy-name-row">
                  ${pinIcon}
                  <div class="zp-strategy-name">${escHtml(formatStrategyTitle(file))}</div>
                </div>
                <div class="zp-strategy-file" title="${escHtml(file)}">${escHtml(file)}</div>
              </div>
              <div class="zp-strategy-badges">${badges.join('')}</div>
            </div>
          </div>`;
      })
      .join('');

    strategyGrid.querySelectorAll('.zp-strategy-card').forEach((card) => {
      card.addEventListener('click', () => {
        const file = card.dataset.strategy;
        if (file) selectStrategyItem(file);
      });
    });
  }

  function renderSettings(st) {
    // Game Filter
    if (st.gameFilter) {
      if (gfBadge) gfBadge.textContent = st.gameFilter.mode;
      gfModes.forEach((b) => b.classList.toggle('is-active', b.dataset.gfMode === st.gameFilter.mode));
      if (gfTcp && document.activeElement !== gfTcp) gfTcp.value = st.gameFilter.tcpRange || '1024-65535';
      if (gfUdp && document.activeElement !== gfUdp) gfUdp.value = st.gameFilter.udpRange || '1024-65535';
    }

    // IPSet
    if (st.ipset) {
      ipsetModes.forEach((b) => b.classList.toggle('is-active', b.dataset.ipsetMode === st.ipset.mode));
      if (ipsetDesc) {
        if (st.ipset.mode === 'loaded') {
          ipsetDesc.textContent = zpT(`Загружен список: ${st.ipset.lineCount} записей`, `Loaded list: ${st.ipset.lineCount} entries`);
        } else if (st.ipset.mode === 'any') {
          ipsetDesc.textContent = zpT('Режим any: обход применяется ко всем IP (ipset-all.txt пуст)', 'Any mode: applies to all IPs (ipset-all.txt is empty)');
        } else {
          ipsetDesc.textContent = zpT(
            `Режим none: заглушка 203.0.113.113/32${st.ipset.hasBackup ? ' (есть backup)' : ''}`,
            `None mode: dummy 203.0.113.113/32${st.ipset.hasBackup ? ' (backup saved)' : ''}`
          );
        }
      }
    }

    // YouTube WS
    if (ytwsBadge) ytwsBadge.textContent = st.youtubeWsMode || 'disabled';
    ytwsModes.forEach((b) => b.classList.toggle('is-active', b.dataset.ytwsMode === st.youtubeWsMode));

    // Active Fakes (rebuild options only when list or selection changes)
    if (st.fakes && Array.isArray(st.fakes.available)) {
      const fakesKey = `${st.fakes.discordCurrent}|${st.fakes.gameCurrent}|${st.fakes.available.join(',')}`;
      if (fakesKey !== lastFakesKey) {
        lastFakesKey = fakesKey;
        const fillSelect = (sel, current) => {
          if (!sel) return;
          const opts = st.fakes.available
            .map((name) => `<option value="${escHtml(name)}"${name === current ? ' selected' : ''}>${escHtml(name)}</option>`)
            .join('');
          sel.innerHTML = opts || `<option value="">${zpT('Нет .bin файлов', 'No .bin files')}</option>`;
        };
        fillSelect(fakeDiscord, st.fakes.discordCurrent);
        fillSelect(fakeGame, st.fakes.gameCurrent);
      }
    }

    // Check updates switch
    if (switchUpdates) {
      switchUpdates.selected = Boolean(st.checkUpdatesEnabled);
    }
  }

  async function refreshStatus() {
    if (pollingInFlight) return;
    pollingInFlight = true;
    try {
      const st = await invoke('zapret_get_status', { dir: zapretDir });
      renderStatus(st);
    } catch (err) {
      console.error('zapret_get_status:', err);
    } finally {
      pollingInFlight = false;
    }
  }

  async function runStrategy(file, stopServiceFirst = true) {
    if (!zapretDir || busy) return;
    selectedStrategy = file;
    localStorage.setItem(LS_SEL_KEY, file);
    setBusy(true);
    try {
      const name = await invoke('zapret_start_strategy', {
        dir: zapretDir,
        strategyFile: file,
        removeServiceFirst: stopServiceFirst,
      });
      showNoticeToast(zpT(`Zapret запущен: ${name}`, `Zapret started: ${name}`), true);
    } catch (err) {
      showNoticeToast(String(err), false);
    } finally {
      setBusy(false);
      await refreshStatus();
    }
  }

  async function startInstalledService() {
    if (busy) return;
    setBusy(true);
    try {
      await invoke('zapret_start_service');
      showNoticeToast(zpT('Служба zapret запущена', 'zapret service started'), true);
    } catch (err) {
      showNoticeToast(String(err), false);
    } finally {
      setBusy(false);
      await refreshStatus();
    }
  }

  async function stopZapret() {
    if (busy) return;
    setBusy(true);
    try {
      await invoke('zapret_stop');
      showNoticeToast(zpT('Zapret остановлен', 'Zapret stopped'), true);
    } catch (err) {
      showNoticeToast(String(err), false);
    } finally {
      setBusy(false);
      await refreshStatus();
    }
  }

  async function installService(file) {
    if (!zapretDir || busy) return;
    selectedStrategy = file;
    localStorage.setItem(LS_SEL_KEY, file);
    setBusy(true);
    try {
      const name = await invoke('zapret_install_service', { dir: zapretDir, strategyFile: file });
      showNoticeToast(zpT(`Служба установлена: ${name}`, `Service installed: ${name}`), true);
    } catch (err) {
      showNoticeToast(String(err), false);
    } finally {
      setBusy(false);
      await refreshStatus();
    }
  }

  async function removeService() {
    if (busy) return;
    setBusy(true);
    try {
      await invoke('zapret_remove_service');
      showNoticeToast(zpT('Служба zapret и WinDivert удалены', 'zapret service and WinDivert removed'), true);
    } catch (err) {
      showNoticeToast(String(err), false);
    } finally {
      setBusy(false);
      await refreshStatus();
    }
  }

  window.__zapretCtx = {
    formatName: formatStrategyTitle,
    isPinned: isStrategyPinned,
    togglePin: toggleStrategyPin,
    selectStrategy: selectStrategyItem,
    startStrategy: (file) => runStrategy(file, true),
    installService,
    removeService,
    getSelectedStrategy: () => selectedStrategy,
    isServiceOnStrategy: (file) => {
      if (!lastStatus) return false;
      const s = lastStatus.zapretServiceState || 'NOT_INSTALLED';
      const installed =
        s === 'RUNNING' || s === 'STOPPED' || s === 'START_PENDING' || s === 'STOP_PENDING';
      if (!installed) return false;
      return (
        (lastStatus.serviceStrategy || '').toLowerCase() ===
        String(file || '').replace(/\.bat$/i, '').toLowerCase()
      );
    },
  };

  btnPrimary?.addEventListener('click', () => {
    if (!lastStatus || busy) return;
    const isActive =
      Boolean(lastStatus.processRunning) || lastStatus.zapretServiceState === 'RUNNING';
    if (isActive) {
      stopZapret();
      return;
    }
    if (!selectedStrategy) {
      showNoticeToast(zpT('Выберите стратегию во вкладке «Стратегии»', 'Select a strategy in the Strategies tab'), false);
      return;
    }
    if (serviceMode && window.__zapretCtx.isServiceOnStrategy(selectedStrategy)) {
      startInstalledService();
    } else {
      runStrategy(selectedStrategy, true);
    }
  });

  serviceSwitch?.addEventListener('change', () => {
    if (syncingSwitch || busy || !lastStatus?.valid) return;
    const nextMode = Boolean(serviceSwitch.selected);
    if (!selectedStrategy && nextMode) {
      syncingSwitch = true;
      serviceSwitch.selected = false;
      syncingSwitch = false;
      showNoticeToast(zpT('Сначала выберите стратегию во вкладке «Стратегии»', 'Select a strategy in the Strategies tab first'), false);
      return;
    }
    if (nextMode) {
      installService(selectedStrategy);
    } else {
      removeService();
    }
  });

  btnRefreshStrat?.addEventListener('click', async () => {
    btnRefreshStrat.classList.add('is-spinning');
    await refreshStatus();
    setTimeout(() => btnRefreshStrat.classList.remove('is-spinning'), 350);
  });

  btnPickDir?.addEventListener('click', async () => {
    const picked = await openCustomPathPicker({
      mode: 'folder',
      title: zpT('Выберите папку zapret-discord-youtube', 'Select zapret-discord-youtube folder'),
      startDir: zapretDir || '',
    });
    if (picked) {
      zapretDir = picked;
      localStorage.setItem(LS_DIR_KEY, picked);
      await refreshStatus();
      if (activeZapretTab === 'settings') loadCurrentList();
    }
  });

  btnOpenDir?.addEventListener('click', () => {
    if (!zapretDir) return;
    invoke('zapret_open_folder', { dir: zapretDir, subfolder: 'root' }).catch((e) =>
      showNoticeToast(String(e), false)
    );
  });

  btnRefresh?.addEventListener('click', async () => {
    btnRefresh.classList.add('is-spinning');
    await refreshStatus();
    setTimeout(() => btnRefresh.classList.remove('is-spinning'), 350);
  });

  strategySearch?.addEventListener('input', () => {
    if (lastStatus) renderStrategies(lastStatus);
  });

  // Settings handlers
  gfModes.forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!lastStatus?.valid) return;
      const mode = btn.dataset.gfMode || 'disabled';
      try {
        await invoke('zapret_set_game_filter', {
          dir: zapretDir,
          mode,
          tcpRange: gfTcp?.value || '1024-65535',
          udpRange: gfUdp?.value || '1024-65535',
        });
        showNoticeToast(zpT(`Game Filter: ${mode} (перезапустите стратегию)`, `Game Filter: ${mode} (restart strategy)`), true);
        await refreshStatus();
      } catch (err) {
        showNoticeToast(String(err), false);
      }
    });
  });

  gfSave?.addEventListener('click', async () => {
    if (!lastStatus?.valid) return;
    const mode = lastStatus.gameFilter?.mode || 'disabled';
    try {
      await invoke('zapret_set_game_filter', {
        dir: zapretDir,
        mode,
        tcpRange: gfTcp?.value || '1024-65535',
        udpRange: gfUdp?.value || '1024-65535',
      });
      showNoticeToast(zpT('Порты Game Filter сохранены', 'Game Filter ports saved'), true);
      await refreshStatus();
    } catch (err) {
      showNoticeToast(String(err), false);
    }
  });

  ipsetModes.forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!lastStatus?.valid) return;
      const mode = btn.dataset.ipsetMode || 'none';
      try {
        await invoke('zapret_set_ipset_mode', { dir: zapretDir, mode });
        showNoticeToast(zpT(`IPSet режим: ${mode}`, `IPSet mode: ${mode}`), true);
        await refreshStatus();
      } catch (err) {
        showNoticeToast(String(err), false);
      }
    });
  });

  btnUpdateIpset?.addEventListener('click', async () => {
    if (!lastStatus?.valid) return;
    btnUpdateIpset.disabled = true;
    try {
      const res = await invoke('zapret_update_ipset', { dir: zapretDir });
      showNoticeToast(zpT(`IPSet обновлён (${res.lineCount} записей)`, `IPSet updated (${res.lineCount} entries)`), true);
      await refreshStatus();
    } catch (err) {
      showNoticeToast(String(err), false);
    } finally {
      btnUpdateIpset.disabled = false;
    }
  });

  ytwsModes.forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!lastStatus?.valid) return;
      const mode = btn.dataset.ytwsMode || 'disabled';
      try {
        await invoke('zapret_set_youtube_ws', { dir: zapretDir, mode });
        showNoticeToast(zpT(`YouTube WS: ${mode} (перезапустите стратегию)`, `YouTube WS: ${mode} (restart strategy)`), true);
        await refreshStatus();
      } catch (err) {
        showNoticeToast(String(err), false);
      }
    });
  });

  fakeDiscord?.addEventListener('change', async () => {
    if (!lastStatus?.valid || !fakeDiscord.value) return;
    try {
      await invoke('zapret_replace_active_fake', {
        dir: zapretDir,
        target: 'discord',
        sourceName: fakeDiscord.value,
      });
      showNoticeToast(`Discord UDP fake → ${fakeDiscord.value}`, true);
    } catch (err) {
      showNoticeToast(String(err), false);
    }
  });

  fakeGame?.addEventListener('change', async () => {
    if (!lastStatus?.valid || !fakeGame.value) return;
    try {
      await invoke('zapret_replace_active_fake', {
        dir: zapretDir,
        target: 'game',
        sourceName: fakeGame.value,
      });
      showNoticeToast(`GameFilter UDP fake → ${fakeGame.value}`, true);
    } catch (err) {
      showNoticeToast(String(err), false);
    }
  });

  switchUpdates?.addEventListener('change', async () => {
    if (!lastStatus?.valid) return;
    try {
      const enabled = Boolean(switchUpdates.selected);
      await invoke('zapret_set_check_updates', { dir: zapretDir, enabled });
      showNoticeToast(enabled ? zpT('Автопроверка включена', 'Auto-check enabled') : zpT('Автопроверка выключена', 'Auto-check disabled'), true);
    } catch (err) {
      showNoticeToast(String(err), false);
    }
  });

  btnCheckUpdate?.addEventListener('click', async () => {
    if (!lastStatus?.valid) return;
    btnCheckUpdate.disabled = true;
    if (updateStatus) updateStatus.textContent = zpT('Проверка обновлений на GitHub...', 'Checking for updates on GitHub...');
    try {
      const res = await invoke('zapret_update_check', { dir: zapretDir });
      if (res.updateAvailable) {
        if (updateStatus) {
          updateStatus.textContent = zpT(
            `Доступна новая версия: v${res.latestVersion} (у вас v${res.currentVersion})`,
            `New version available: v${res.latestVersion} (installed v${res.currentVersion})`
          );
        }
        showNoticeToast(zpT(`Доступна v${res.latestVersion}`, `v${res.latestVersion} available`), true);
        invoke('open_external_url', { url: res.releaseUrl }).catch(() => {});
      } else {
        if (updateStatus) {
          updateStatus.textContent = zpT(
            `Установлена последняя версия: v${res.currentVersion}`,
            `Up to date: v${res.currentVersion}`
          );
        }
        showNoticeToast(zpT('У вас последняя версия', 'You are up to date'), true);
      }
    } catch (err) {
      if (updateStatus) updateStatus.textContent = String(err);
      showNoticeToast(String(err), false);
    } finally {
      btnCheckUpdate.disabled = false;
    }
  });

  btnUpdateHosts?.addEventListener('click', async () => {
    btnUpdateHosts.disabled = true;
    if (hostsStatus) hostsStatus.textContent = zpT('Проверяю hosts на GitHub...', 'Checking hosts on GitHub...');
    try {
      const res = await invoke('zapret_update_hosts');
      if (hostsStatus) hostsStatus.textContent = res.message;
      showNoticeToast(
        res.upToDate
          ? zpT('Файл hosts актуален', 'Hosts file is up to date')
          : zpT('Новый hosts открыт в Блокноте', 'New hosts opened in Notepad'),
        true
      );
    } catch (err) {
      if (hostsStatus) hostsStatus.textContent = String(err);
      showNoticeToast(String(err), false);
    } finally {
      btnUpdateHosts.disabled = false;
    }
  });

  btnFixConflicts?.addEventListener('click', async () => {
    btnFixConflicts.disabled = true;
    try {
      const msg = await invoke('zapret_fix_conflicts');
      showNoticeToast(msg, true);
      await refreshStatus();
    } catch (err) {
      showNoticeToast(String(err), false);
    } finally {
      btnFixConflicts.disabled = false;
    }
  });

  btnClearDiscord?.addEventListener('click', async () => {
    btnClearDiscord.disabled = true;
    try {
      const msg = await invoke('zapret_clear_discord_cache');
      showNoticeToast(msg, true);
    } catch (err) {
      showNoticeToast(String(err), false);
    } finally {
      btnClearDiscord.disabled = false;
    }
  });

  function renderBenchRows() {
    if (!benchList) return;
    const sorted = [...benchRows].sort((a, b) => {
      if (b.ok !== a.ok) return b.ok - a.ok;
      return (a.avgMs ?? 99999) - (b.avgMs ?? 99999);
    });
    if (sorted.length === 0) {
      benchList.innerHTML = `<div class="zp-empty">${zpT('Ожидаю первый результат...', 'Waiting for first result...')}</div>`;
      return;
    }
    benchList.innerHTML = sorted
      .map((r, i) => {
        const pct = r.total > 0 ? Math.round((r.ok / r.total) * 100) : 0;
        const barCls = r.ok === 0 ? ' is-fail' : r.ok < r.total ? ' is-slow' : '';
        const msText = r.avgMs != null ? `${r.avgMs} ms` : '—';
        return `
          <div class="zp-bench-row${i === 0 && r.ok > 0 ? ' is-top' : ''}" data-bench-file="${escHtml(r.file)}" title="${zpT('Нажмите, чтобы открыть подробный лог', 'Click to view detailed log')}">
            <div class="zp-bench-rank">${i + 1}</div>
            <div class="zp-bench-main">
              <div class="zp-bench-name">${escHtml(formatStrategyTitle(r.file))}</div>
              <div class="zp-latency-bar">
                <div class="zp-latency-fill${barCls}" style="width:${pct}%"></div>
              </div>
              <div class="zp-bench-tags">
                <span class="zp-chip${r.discordOk ? ' is-ok' : ' is-err'}">Discord</span>
                <span class="zp-chip${r.youtubeOk ? ' is-ok' : ' is-err'}">YouTube</span>
              </div>
            </div>
            <div class="zp-bench-score">
              <span class="zp-badge-mono${r.ok === r.total ? ' is-ok' : r.ok === 0 ? ' is-fail' : ''}">${r.ok}/${r.total}</span>
              <span class="zp-badge-mono">${escHtml(msText)}</span>
              <button type="button" class="zp-bench-pick" data-bench-pick="${escHtml(r.file)}">${zpT('Выбрать', 'Select')}</button>
            </div>
          </div>`;
      })
      .join('');

    benchList.querySelectorAll('button[data-bench-pick]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const file = btn.dataset.benchPick;
        if (!file) return;
        selectedStrategy = file;
        localStorage.setItem(LS_SEL_KEY, file);
        syncStrategyLabels();
        if (powerStrategyLabel) powerStrategyLabel.textContent = formatStrategyTitle(file);
        if (lastStatus) renderStrategies(lastStatus, true);
        showNoticeToast(zpT(`Выбрана лучшая стратегия: ${formatStrategyTitle(file)}`, `Selected strategy: ${formatStrategyTitle(file)}`), true);
      });
    });

    benchList.querySelectorAll('.zp-bench-row[data-bench-file]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target instanceof Element && e.target.closest('button')) return;
        const file = el.dataset.benchFile;
        const row = benchRows.find((r) => r.file === file);
        if (row) openBenchTerminal(row);
      });
    });
  }

  async function ensureBenchListener() {
    if (benchListenerReady) return;
    benchListenerReady = true;
    try {
      await listen('zapret-bench-progress', (event) => {
        const p = event?.payload;
        if (!p) return;
        if (benchCard) benchCard.hidden = false;
        const pct = p.total > 0 ? Math.min(100, Math.round((p.current / p.total) * 100)) : 0;
        if (benchBar) benchBar.style.width = `${pct}%`;

        if (p.row) {
          benchRows.push(p.row);
          try {
            localStorage.setItem(LS_BENCH_KEY, JSON.stringify(benchRows));
          } catch {}
          renderBenchRows();
        }
        if (p.phase === 'running') {
          if (benchProgress) benchProgress.hidden = false;
          if (benchStatus) {
            benchStatus.textContent = p.current > 0
              ? zpT(`Проверено ${p.current} из ${p.total}: ${p.currentName}`, `Tested ${p.current} of ${p.total}: ${p.currentName}`)
              : p.currentName || zpT('Подготовка...', 'Preparing...');
          }
          if (btnStopBench) btnStopBench.hidden = false;
        } else {
          benchRunning = false;
          if (btnRunPs1) btnRunPs1.disabled = false;
          if (btnStopBench) btnStopBench.hidden = true;
          if (benchStatus) benchStatus.textContent = p.message || zpT('Готово', 'Done');
          if (p.phase === 'done' && benchBar) benchBar.style.width = '100%';
          if (p.message) showNoticeToast(p.message, p.phase === 'done');
          refreshStatus();
        }
      });
    } catch (e) {
      console.error('zapret-bench-progress listen:', e);
    }
  }

  btnStopBench?.addEventListener('click', () => {
    invoke('zapret_cancel_benchmark').catch(() => {});
    if (benchStatus) benchStatus.textContent = zpT('Остановка после текущей стратегии...', 'Stopping after current strategy...');
  });

  btnRunPs1?.addEventListener('click', async (e) => {
    if (!lastStatus?.valid) {
      showNoticeToast(zpT('Сначала выберите папку zapret', 'Select the zapret folder first'), false);
      return;
    }
    // Shift+Click opens the classic external console test script
    if (e.shiftKey) {
      try {
        await invoke('zapret_run_tests_script', { dir: zapretDir });
        showNoticeToast(zpT('Открыт utils\\test zapret.ps1 в консоли', 'Opened utils\\test zapret.ps1 in console'), true);
      } catch (err) {
        showNoticeToast(String(err), false);
      }
      return;
    }
    setTestSubtab('bench');
    if (benchRunning) return;
    await ensureBenchListener();
    benchRunning = true;
    benchRows = [];
    try {
      localStorage.removeItem(LS_BENCH_KEY);
    } catch {}
    if (benchProgress) benchProgress.hidden = false;
    if (btnStopBench) btnStopBench.hidden = false;
    if (benchBar) benchBar.style.width = '0%';
    if (benchStatus) benchStatus.textContent = zpT('Запуск полного теста (подтвердите UAC)...', 'Starting full test (confirm UAC)...');
    renderBenchRows();
    btnRunPs1.disabled = true;
    try {
      await invoke('zapret_run_full_benchmark', { dir: zapretDir });
    } catch (err) {
      benchRunning = false;
      btnRunPs1.disabled = false;
      if (btnStopBench) btnStopBench.hidden = true;
      if (benchStatus) benchStatus.textContent = String(err);
      showNoticeToast(String(err), false);
    }
  });

  // Diagnostics & Connectivity Checks
  btnRunDiag?.addEventListener('click', async () => {
    if (!lastStatus?.valid) {
      showNoticeToast('Сначала выберите папку zapret', false);
      return;
    }
    btnRunDiag.disabled = true;
    if (diagGrid) diagGrid.innerHTML = `<div class="zp-empty">${zpT('Выполняется диагностика...', 'Running diagnostics...')}</div>`;
    try {
      const items = await invoke('zapret_run_diagnostics', { dir: zapretDir });
      const okCount = items.filter((i) => i.status === 'ok').length;
      const warnCount = items.filter((i) => i.status === 'warn').length;
      const errCount = items.filter((i) => i.status === 'error').length;
      if (diagSummary) {
        diagSummary.textContent = zpT(
          `OK: ${okCount} · Предупреждений: ${warnCount} · Ошибок: ${errCount}`,
          `OK: ${okCount} · Warnings: ${warnCount} · Errors: ${errCount}`
        );
      }
      if (kpiDiag) {
        kpiDiag.textContent = `${okCount}/${items.length}`;
      }
      if (diagGrid) {
        diagGrid.innerHTML = items
          .map((item) => {
            const icon =
              item.status === 'ok'
                ? 'check_circle'
                : item.status === 'warn'
                  ? 'warning'
                  : 'error';
            return `
              <div class="zp-diag-item is-${escHtml(item.status)}">
                <span class="material-symbols-rounded">${icon}</span>
                <div>
                  <div class="zp-diag-title">${escHtml(item.title)}</div>
                  <div class="zp-diag-detail">${escHtml(item.detail)}</div>
                </div>
              </div>`;
          })
          .join('');
      }
    } catch (err) {
      if (diagGrid) diagGrid.innerHTML = `<div class="zp-empty">${escHtml(String(err))}</div>`;
    } finally {
      btnRunDiag.disabled = false;
    }
  });

  function renderTargetResults(results) {
    if (!Array.isArray(results) || results.length === 0) return;
    const okCount = results.filter((r) => r.ok).length;
    const latValues = results
      .filter((r) => r.ok && r.latencyMs != null)
      .map((r) => Number(r.latencyMs));
    const avgLat =
      latValues.length > 0
        ? Math.round(latValues.reduce((a, b) => a + b, 0) / latValues.length)
        : null;
    if (targetsSummary) {
      targetsSummary.textContent = zpT(
        `Доступно: ${okCount} из ${results.length}`,
        `Reachable: ${okCount} of ${results.length}`
      );
    }
    if (kpiTargets) kpiTargets.textContent = `${okCount} / ${results.length}`;
    if (kpiLatency) kpiLatency.textContent = avgLat != null ? `${avgLat} ms` : '—';
    const groups = new Map();
    results.forEach((r) => {
      if (!groups.has(r.group)) groups.set(r.group, []);
      groups.get(r.group).push(r);
    });
    if (targetsList) {
      targetsList.innerHTML = Array.from(groups.entries())
        .map(
          ([group, rows]) => `
            <div>
              <div class="zp-target-group-title">${escHtml(group)}</div>
              <div class="zp-target-grid">
                ${rows
                  .map((r) => {
                    const codeLabel =
                      r.kind === 'ping'
                        ? 'PING'
                        : r.statusCode
                          ? `HTTP ${r.statusCode}`
                          : 'FAIL';
                    const latLabel = r.latencyMs != null ? `${r.latencyMs} ms` : '—';
                    const pct = r.ok
                      ? Math.max(8, Math.min(100, Math.round(((r.latencyMs || 40) / 1000) * 100)))
                      : 100;
                    const barCls = !r.ok ? ' is-fail' : (r.latencyMs || 0) > 450 ? ' is-slow' : '';
                    return `
                      <div class="zp-target-row" title="${escHtml(r.error || r.target)}">
                        <div style="flex:1;min-width:0">
                          <div class="zp-target-left">
                            <span class="zp-dot${r.ok ? '' : ' is-fail'}"></span>
                            <div style="min-width:0">
                              <div class="zp-target-key">${escHtml(r.key)}</div>
                              <div class="zp-target-url">${escHtml(r.target)}</div>
                            </div>
                          </div>
                          <div class="zp-latency-bar">
                            <div class="zp-latency-fill${barCls}" style="width:${pct}%"></div>
                          </div>
                        </div>
                        <div class="zp-target-meta">
                          <span class="zp-badge-mono${r.ok ? ' is-ok' : ' is-fail'}">${escHtml(codeLabel)}</span>
                          <span class="zp-badge-mono">${escHtml(latLabel)}</span>
                        </div>
                      </div>`;
                  })
                  .join('')}
              </div>
            </div>`
        )
        .join('');
    }
  }

  btnRunTargets?.addEventListener('click', async () => {
    if (!lastStatus?.valid) {
      showNoticeToast('Сначала выберите папку zapret', false);
      return;
    }
    setTestSubtab('targets');
    btnRunTargets.disabled = true;
    if (targetsProgress) targetsProgress.hidden = false;
    if (targetsList) {
      targetsList.innerHTML = `<div class="zp-empty">${zpT('Проверяю узлы из targets.txt...', 'Checking endpoints from targets.txt...')}</div>`;
    }
    try {
      const results = await invoke('zapret_check_targets', { dir: zapretDir });
      try {
        localStorage.setItem(LS_TARGETS_KEY, JSON.stringify(results));
      } catch {}
      renderTargetResults(results);
    } catch (err) {
      if (targetsList) targetsList.innerHTML = `<div class="zp-empty">${escHtml(String(err))}</div>`;
    } finally {
      if (targetsProgress) targetsProgress.hidden = true;
      btnRunTargets.disabled = false;
    }
  });

  // Lists editor
  async function loadCurrentList() {
    if (!lastStatus?.valid) return;
    try {
      const content = await invoke('zapret_read_list', {
        dir: zapretDir,
        name: currentListName,
      });
      if (listEditor) listEditor.value = content;
      const count = content
        .split(/\r?\n/)
        .filter((l) => {
          const t = l.trim();
          return t && !t.startsWith('#');
        }).length;
      if (listMeta) listMeta.textContent = zpT(`${currentListName} · ${count} записей`, `${currentListName} · ${count} entries`);
    } catch (err) {
      if (listMeta) listMeta.textContent = String(err);
    }
  }

  listChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const name = chip.dataset.listName;
      if (!name) return;
      currentListName = name;
      listChips.forEach((c) => c.classList.toggle('is-active', c.dataset.listName === name));
      loadCurrentList();
    });
  });

  btnOpenListsDir?.addEventListener('click', () => {
    if (!zapretDir) return;
    invoke('zapret_open_folder', { dir: zapretDir, subfolder: 'lists' }).catch((e) =>
      showNoticeToast(String(e), false)
    );
  });

  btnReloadList?.addEventListener('click', loadCurrentList);

  btnSaveList?.addEventListener('click', async () => {
    if (!lastStatus?.valid || !listEditor) return;
    try {
      const count = await invoke('zapret_save_list', {
        dir: zapretDir,
        name: currentListName,
        content: listEditor.value,
      });
      if (listMeta) listMeta.textContent = zpT(`${currentListName} · ${count} записей`, `${currentListName} · ${count} entries`);
      showNoticeToast(zpT(`Сохранено: ${currentListName} (${count})`, `Saved: ${currentListName} (${count})`), true);
    } catch (err) {
      showNoticeToast(String(err), false);
    }
  });

  function startPolling() {
    if (pollTimer) return;
    pollTimer = setInterval(() => {
      if (activeSection === 'zapret' && !busy && !document.hidden) {
        refreshStatus();
      }
    }, 5000);
  }

  window.__zapretOnTabChange = (tab) => {
    if (tab === 'settings') loadCurrentList();
  };

  window.__zapretRefreshLang = () => {
    if (strategySearch) strategySearch.placeholder = zpT('Поиск...', 'Search...');
    if (listEditor) {
      listEditor.placeholder = zpT(
        '# Домены или подсети по одной на строку',
        '# One domain or subnet per line'
      );
    }
    const runPs1El = document.getElementById('zp-btn-run-ps1');
    if (runPs1El) {
      runPs1El.title = zpT(
        'Shift+клик — открыть test zapret.ps1 в консоли',
        'Shift+click — open test zapret.ps1 in console'
      );
    }
    syncStrategyLabels();
    if (lastStatus) {
      renderStatus(lastStatus);
      renderStrategies(lastStatus, true);
    }
    if (benchRows.length > 0) {
      if (benchStatus && !benchRunning) {
        benchStatus.textContent = zpT(
          `Сохранённый рейтинг: ${benchRows.length} стратегий`,
          `Saved ranking: ${benchRows.length} strategies`
        );
      }
      renderBenchRows();
    } else if (benchStatus && !benchRunning) {
      benchStatus.textContent = zpT(
        'Нажмите «Полный тест стратегий», чтобы сравнить все .bat',
        'Click "Full strategy test" to compare all .bat files'
      );
    }
    try {
      const savedTargets = JSON.parse(localStorage.getItem(LS_TARGETS_KEY) || '[]');
      if (Array.isArray(savedTargets) && savedTargets.length > 0) {
        renderTargetResults(savedTargets);
      } else if (targetsSummary) {
        targetsSummary.textContent = zpT(
          'Запустите тест выбранной стратегии выше',
          'Run the selected strategy test above'
        );
      }
    } catch {}
    if (updateStatus) {
      updateStatus.textContent = zpT(
        'Управляет файлом utils\\check_updates.enabled',
        'Controls utils\\check_updates.enabled'
      );
    }
    if (hostsStatus) {
      hostsStatus.textContent = zpT(
        'Сравнение и обновление hosts из репозитория zapret',
        'Compare and update hosts from the zapret repo'
      );
    }
  };

  window.__zapretOnOpen = async () => {
    window.__zapretRefreshLang?.();
    if (!initialized) {
      initialized = true;
      if (!zapretDir) {
        try {
          const detected = await invoke('zapret_detect_default_path');
          if (detected) {
            zapretDir = detected;
            localStorage.setItem(LS_DIR_KEY, detected);
          }
        } catch (e) {
          console.error('zapret_detect_default_path:', e);
        }
      }
      startPolling();
      try {
        const savedBench = JSON.parse(localStorage.getItem(LS_BENCH_KEY) || '[]');
        if (Array.isArray(savedBench) && savedBench.length > 0) {
          benchRows = savedBench;
          if (benchStatus) benchStatus.textContent = `Сохранённый рейтинг: ${savedBench.length} стратегий`;
          if (benchBar) benchBar.style.width = '100%';
          renderBenchRows();
        }
      } catch {}
      try {
        const savedTargets = JSON.parse(localStorage.getItem(LS_TARGETS_KEY) || '[]');
        if (Array.isArray(savedTargets) && savedTargets.length > 0) {
          renderTargetResults(savedTargets);
        }
      } catch {}
    }
    await refreshStatus();
    if (activeZapretTab === 'settings') loadCurrentList();
  };
})();
