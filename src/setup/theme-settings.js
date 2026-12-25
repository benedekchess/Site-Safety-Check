(function () {
  'use strict';
  var T = globalThis.ScamShield.theme;
  var el = function (id) { return document.getElementById(id); };
  var wheel = el('ss-wheel');
  var ctx = wheel.getContext('2d');
  var theme = T.normalize(null);
  var selected = 'bg';
  var hsv = { h: 0, s: 0, v: 1 };
  var saveTimer = null;

  function hexToRgb(hex) { return [1, 3, 5].map(function (i) { return parseInt(hex.slice(i, i + 2), 16); }); }
  function rgbToHex(rgb) { return '#' + rgb.map(function (n) { return Math.round(n).toString(16).padStart(2, '0'); }).join(''); }
  function rgbToHsv(rgb) {
    var r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255;
    var max = Math.max(r, g, b), d = max - Math.min(r, g, b), h = 0;
    if (d) h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: h * 60, s: max ? d / max : 0, v: max };
  }
  function hsvToRgb(h, s, v) {
    return [5, 3, 1].map(function (n) {
      var k = (n + h / 60) % 6;
      return (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255;
    });
  }

  function drawWheel() {
    var size = wheel.width, r = size / 2;
    var img = ctx.createImageData(size, size);
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        var dx = x - r, dy = y - r, dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > r) continue;
        var rgb = hsvToRgb((Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360, dist / r, hsv.v);
        var i = (y * size + x) * 4;
        img.data[i] = rgb[0]; img.data[i + 1] = rgb[1]; img.data[i + 2] = rgb[2]; img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    var a = hsv.h * Math.PI / 180;
    var mx = r + Math.cos(a) * hsv.s * r, my = r + Math.sin(a) * hsv.s * r;
    ctx.lineWidth = 2;
    [['#000', 7], ['#fff', 5]].forEach(function (ring) {
      ctx.strokeStyle = ring[0];
      ctx.beginPath(); ctx.arc(mx, my, ring[1], 0, Math.PI * 2); ctx.stroke();
    });
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { T.save(theme); }, 150);
  }

  function renderPresets() {
    var ids = Object.keys(T.PRESETS).concat('custom');
    el('ss-themes').innerHTML = ids.map(function (id) {
      var name = id === 'custom' ? 'Custom theme' : T.PRESETS[id].name;
      var colors = id === 'custom' ? (theme.custom || T.colorsFor(theme)) : T.PRESETS[id].colors;
      var dots = ['bg', 'text', 'accent', 'safe', 'danger'].map(function (k) { return '<i style="background:' + colors[k] + '"></i>'; }).join('');
      return '<button type="button" class="theme-option' + (theme.preset === id ? ' selected' : '') + '" data-theme="' + id + '" aria-pressed="' + (theme.preset === id) + '"><span class="dots">' + dots + '</span>' + name + '</button>';
    }).join('');
  }

  function renderColorList() {
    var colors = T.colorsFor(theme);
    el('ss-objects').innerHTML = T.COLOR_KEYS.map(function (entry) {
      return '<button type="button" class="object' + (entry[0] === selected ? ' selected' : '') + '" data-key="' + entry[0] + '"><i style="background:' + colors[entry[0]] + '"></i>' + entry[1] + '</button>';
    }).join('');
  }

  function syncInputs() {
    var hex = T.colorsFor(theme)[selected];
    var rgb = hexToRgb(hex);
    el('ss-r').value = rgb[0]; el('ss-g').value = rgb[1]; el('ss-b').value = rgb[2];
    el('ss-hex').textContent = hex;
    el('ss-brightness').value = Math.round(hsv.v * 100);
  }

  function selectObject(key) {
    selected = key;
    hsv = rgbToHsv(hexToRgb(T.colorsFor(theme)[key]));
    renderColorList(); syncInputs(); drawWheel();
  }

  function render() {
    T.apply(document.documentElement, theme);
    renderPresets();
    el('ss-scale').value = Math.round(theme.scale * 100);
    el('ss-scale-value').textContent = Math.round(theme.scale * 100) + '%';
    el('ss-custom').hidden = theme.preset !== 'custom';
    if (theme.preset === 'custom') selectObject(selected);
  }

  function setColor(hex) {
    theme.custom[selected] = hex;
    T.apply(document.documentElement, theme);
    renderPresets(); renderColorList(); syncInputs(); drawWheel();
    scheduleSave();
  }

  el('ss-themes').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-theme]');
    if (!btn) return;
    var id = btn.getAttribute('data-theme');
    // A first custom theme starts as a copy of whatever is selected now.
    if (id === 'custom' && !theme.custom) theme.custom = Object.assign({}, T.colorsFor(theme));
    theme.preset = id;
    render(); scheduleSave();
  });
  el('ss-scale').addEventListener('input', function (e) {
    theme.scale = Number(e.target.value) / 100;
    render(); scheduleSave();
  });
  el('ss-objects').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-key]');
    if (btn) selectObject(btn.getAttribute('data-key'));
  });

  function pick(e) {
    var box = wheel.getBoundingClientRect(), r = box.width / 2;
    var dx = e.clientX - box.left - r, dy = e.clientY - box.top - r;
    hsv.h = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
    hsv.s = Math.min(1, Math.sqrt(dx * dx + dy * dy) / r);
    setColor(rgbToHex(hsvToRgb(hsv.h, hsv.s, hsv.v)));
  }
  wheel.addEventListener('pointerdown', function (e) { wheel.setPointerCapture(e.pointerId); pick(e); });
  wheel.addEventListener('pointermove', function (e) { if (e.buttons & 1) pick(e); });
  el('ss-brightness').addEventListener('input', function (e) {
    hsv.v = Number(e.target.value) / 100;
    setColor(rgbToHex(hsvToRgb(hsv.h, hsv.s, hsv.v)));
  });
  ['ss-r', 'ss-g', 'ss-b'].forEach(function (id) {
    el(id).addEventListener('change', function () {
      var rgb = ['ss-r', 'ss-g', 'ss-b'].map(function (i) { return Math.min(255, Math.max(0, Number(el(i).value) || 0)); });
      hsv = rgbToHsv(rgb);
      setColor(rgbToHex(rgb));
    });
  });
  el('ss-reset-custom').addEventListener('click', function () {
    theme.custom = Object.assign({}, T.PRESETS.light.colors);
    render(); scheduleSave();
  });

  T.load().then(function (loaded) { theme = loaded; render(); });
})();
