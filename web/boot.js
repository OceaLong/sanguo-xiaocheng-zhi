// This file must parse in WebViews too old to understand the game modules.
(function (win, doc) {
  'use strict';
  var nativeBoot = win.NativeBoot;
  var root = doc.getElementById('game');
  var indicator = doc.getElementById('boot-stage');
  var entry = doc.createElement('script');
  var stage = '检查游戏脚本支持';
  var finished = false;
  var playable = false;
  var handled = 0;
  var lastHandled = -Infinity;
  var missed = 0;
  var lastMiss = 0;
  var timer;

  function phase(name) {
    if (finished) return;
    stage = name;
    if (indicator) indicator.textContent = '正在' + stage + '…';
    if (nativeBoot) nativeBoot.phase(stage);
  }

  function line(parent, tag, value) {
    var element = doc.createElement(tag);
    element.textContent = value;
    parent.appendChild(element);
    return element;
  }

  function fail(message) {
    if (finished) return;
    finished = true;
    win.clearTimeout(timer);
    var detail = String(message || '启动时发生错误。').slice(0, 240);
    if (nativeBoot) nativeBoot.failed(stage, detail);
    var screen = doc.createElement('main');
    screen.className = 'loading';
    screen.setAttribute('role', 'alert');
    line(screen, 'h1', '战局暂未打开');
    line(screen, 'p', '失败阶段 · ' + stage);
    line(screen, 'p', detail);
    line(screen, 'p', '已有存档会保留。');
    var button = line(screen, 'button', '重试启动');
    button.className = 'btn primary';
    button.onclick = function () { win.location.reload(); };
    root.textContent = '';
    root.appendChild(screen);
  }

  function buttonAt(x, y) {
    var nodes = doc.elementsFromPoint ? doc.elementsFromPoint(x, y) : [doc.elementFromPoint(x, y)];
    var dialog = doc.querySelector('[role="dialog"]');
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (dialog && !dialog.contains(node)) continue;
      while (node && node !== root) {
        if (node.tagName === 'SELECT') return false;
        if (node.tagName === 'BUTTON') return !node.disabled && node.hasAttribute('data-act');
        node = node.parentElement;
      }
    }
    return false;
  }

  function elapsed() {
    return win.performance && win.performance.now ? win.performance.now() : Date.now();
  }

  win.GameBoot = {
    opening: function () { phase('打开战局'); },
    failed: fail,
    interaction: function () {
      handled++;
      lastHandled = elapsed();
      missed = 0;
    },
    // Android calls this for short, single-finger taps only, without consuming the touch.
    // The renderer may schedule this check just before or just after the corresponding click.
    checkTap: function (xFraction, yFraction) {
      if (!playable || !nativeBoot || elapsed() - lastHandled < 300) return;
      if (!buttonAt(xFraction * win.innerWidth, yFraction * win.innerHeight)) return;
      var before = handled;
      win.setTimeout(function () {
        if (!playable || before !== handled) return;
        var now = elapsed();
        if (now - lastMiss > 8000) missed = 0;
        lastMiss = now;
        if (++missed === 3) {
          playable = false;
          nativeBoot.unansweredTaps();
        }
      }, 700);
    },
    ready: function () {
      if (finished) return;
      finished = true;
      playable = true;
      win.clearTimeout(timer);
      if (nativeBoot) nativeBoot.ready();
    }
  };
  win.addEventListener('error', function (event) {
    if (event.message) {
      var hint = stage === '载入游戏脚本' ? '游戏脚本执行失败。请检查系统网页组件更新。' : '';
      fail(hint + event.message);
    }
  });
  win.addEventListener('unhandledrejection', function (event) {
    var reason = event.reason;
    fail(reason && reason.message || reason || '游戏脚本启动失败。');
  });

  if (!('noModule' in entry)) {
    fail('当前网页组件无法加载游戏模块。请更新 Android System WebView 或 Chrome，然后重试。');
    return;
  }
  // Map rendering can succeed on WebViews that lack this API used by orders and city controls.
  if (typeof Object.hasOwn !== 'function') {
    Object.defineProperty(Object, 'hasOwn', {
      configurable: true, writable: true,
      value: function (object, key) { return Object.prototype.hasOwnProperty.call(object, key); }
    });
  }
  phase('载入游戏脚本');
  timer = win.setTimeout(function () { fail('启动超时，尚未收到首屏就绪信号。'); }, 12000);
  entry.type = 'module';
  entry.src = './app.js';
  entry.onerror = function () {
    fail('游戏脚本或其依赖加载失败。请重试，并确认系统网页组件已更新。');
  };
  doc.head.appendChild(entry);
}(window, document));
