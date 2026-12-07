/* ============================================================
   校园教学一体化平台 · 访问入口 — 交互逻辑
   ------------------------------------------------------------
   · 唯一数据源：对外短链 CONFIG.link（spoo.me/campus-teach）
     展示文字 / 复制内容 / 二维码 / 备用入口 / 跳转目标全部取自它
   · 自动倒计时跳转（可暂停 / 继续 / 手动触发）
   · 复制链接（Clipboard API + execCommand 兼容回退）
   · 支持 ?to= / ?delay= / ?noauto=1 参数，便于复用与调试
   · 无障碍：aria-live 状态播报、键盘 Enter/Esc、可见性校正
   ============================================================ */

(function () {
  'use strict';

  /* ---------------- 配置：集中管理，改这一处即可换链 ---------------- */
  var CONFIG = {
    // 对外短链。短链会 302 到真实平台，因此这里无需写死带凭证的地址。
    link: 'https://spoo.me/campus-teach',
    // 自动跳转等待秒数
    delay: 5,
    // 倒计时环半径（与 styles.css 中 circle r="52" 保持一致）
    ringRadius: 52
  };

  var $ = function (id) { return document.getElementById(id); };
  var clamp = function (n, min, max) { return Math.min(max, Math.max(min, n)); };

  /* ---------------- 运行时状态 ---------------- */
  var params = new URLSearchParams(window.location.search);
  var C = 2 * Math.PI * CONFIG.ringRadius;

  var state = {
    target: resolveTarget(params.get('to')),
    total: clamp(parseInt(params.get('delay'), 10) || CONFIG.delay, 0, 60),
    auto: params.get('noauto') !== '1',
    remaining: 0,
    deadline: 0,
    timer: null,
    paused: false,
    navigating: false
  };
  state.remaining = state.total;

  /* ---------------- DOM 引用 ---------------- */
  var els = {
    countdown: $('countdown'),
    number: $('countdownNumber'),
    ring: $('ringProgress'),
    statusTitle: $('statusTitle'),
    statusHint: $('statusHint'),
    enterBtn: $('enterBtn'),
    cancelBtn: $('cancelBtn'),
    copyBtn: $('copyBtn'),
    shortUrl: $('shortUrl'),
    fallback: $('fallbackLink'),
    toast: $('toast')
  };
  var toastTimer = null;

  /* ---------------- 工具函数 ---------------- */

  /** 去掉协议头，用于界面展示；如 spoo.me/campus-teach */
  function shortLabel(url) {
    return String(url).replace(/^https?:\/\//, '').replace(/\/$/, '');
  }

  /** 仅接受 http/https 目标，避免 javascript: 等不安全协议注入 */
  function resolveTarget(raw) {
    if (!raw) return CONFIG.link;
    try {
      var url = new URL(raw, window.location.href);
      return /^https?:$/.test(url.protocol) ? url.href : CONFIG.link;
    } catch (err) {
      return CONFIG.link;
    }
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      els.toast.classList.remove('is-visible');
    }, 2200);
  }

  /* ---------------- 复制链接 ---------------- */

  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    document.body.removeChild(ta);
    showToast(ok ? '链接已复制' : '复制失败，请手动长按选择');
  }

  function copyLink() {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(CONFIG.link)
        .then(function () { showToast('链接已复制'); })
        .catch(function () { legacyCopy(CONFIG.link); });
    } else {
      legacyCopy(CONFIG.link);
    }
  }

  /* ---------------- 倒计时 ---------------- */

  function paint(remaining) {
    els.ring.style.strokeDashoffset = String(C * (1 - remaining / (state.total || 1)));
    els.number.textContent = String(Math.max(1, Math.ceil(remaining)));
  }

  function navigate() {
    if (state.navigating) return;
    state.navigating = true;
    window.clearInterval(state.timer);
    els.statusTitle.textContent = '正在打开平台…';
    els.statusHint.textContent = '如未跳转，请点击下方按钮';
    window.location.assign(state.target);
  }

  function tick() {
    if (state.paused || state.navigating) return;
    var remaining = Math.max(0, (state.deadline - Date.now()) / 1000);
    state.remaining = remaining;
    paint(remaining);
    if (remaining <= 0) navigate();
  }

  function setPaused(paused) {
    if (state.navigating) return;
    state.paused = paused;
    window.clearInterval(state.timer);

    if (paused) {
      els.countdown.classList.add('is-paused');
      els.statusTitle.textContent = '已暂停自动跳转';
      els.statusHint.textContent = '点击下方按钮进入平台';
      els.cancelBtn.textContent = '继续自动跳转';
      paint(state.remaining);
    } else {
      els.countdown.classList.remove('is-paused');
      els.statusTitle.textContent = '正在进入平台…';
      els.statusHint.textContent = '即将自动跳转，请稍候';
      els.cancelBtn.textContent = '取消自动跳转';
      state.deadline = Date.now() + state.remaining * 1000;
      if (state.remaining <= 0) { navigate(); return; }
      state.timer = window.setInterval(tick, 60);
      tick();
    }
  }

  /* ---------------- 初始化 ---------------- */

  function init() {
    // 文案与链接：全部来自 CONFIG.link，保持单一数据源
    els.shortUrl.textContent = shortLabel(CONFIG.link);
    els.fallback.href = CONFIG.link;
    els.ring.style.strokeDasharray = String(C);

    // 事件绑定
    els.enterBtn.addEventListener('click', navigate);
    els.cancelBtn.addEventListener('click', function () { setPaused(!state.paused); });
    els.copyBtn.addEventListener('click', copyLink);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); navigate(); }
      else if (e.key === 'Escape') { setPaused(!state.paused); }
    });
    // 用户切回页面时按真实时间立即校正（后台标签页计时器会被节流）
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) tick();
    });

    if (state.total === 0) { navigate(); return; }
    paint(state.total);
    if (state.auto) setPaused(false);
    else setPaused(true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
