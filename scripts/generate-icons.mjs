import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  var table = new Uint32Array(256);
  for (var n = 0; n < 256; n++) {
    var c = n;
    for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  var c = 0xFFFFFFFF;
  for (var i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function chunk(type, data) {
  var len = data.length;
  var b = new Uint8Array(4);
  b[0] = (len >>> 24) & 0xFF; b[1] = (len >>> 16) & 0xFF; b[2] = (len >>> 8) & 0xFF; b[3] = len & 0xFF;
  var t = new TextEncoder().encode(type);
  var crc = crc32(new Uint8Array([...t, ...data]));
  var out = new Uint8Array(4 + 4 + data.length + 4);
  out.set(b, 0); out.set(b, 4); out.set(t, 8); out.set(data, 8 + t.length);
  var cb = new Uint8Array(4);
  cb[0] = (crc >>> 24) & 0xFF; cb[1] = (crc >>> 16) & 0xFF; cb[2] = (crc >>> 8) & 0xFF; cb[3] = crc & 0xFF;
  out.set(cb, out.length - 4);
  return out;
}
function writePNG(w, h, rgba) {
  var rows = [];
  var stride = w * 4;
  for (var y = 0; y < h; y++) {
    var line = new Uint8Array(1 + stride);
    line[0] = 0;
    line.set(rgba.subarray(y * stride, y * stride + stride), 1);
    rows.push(line);
  }
  var total = rows.reduce(function (a, b) { return a + b.length; }, 0);
  var raw = new Uint8Array(total);
  var off = 0;
  for (var r = 0; r < rows.length; r++) { raw.set(rows[r], off); off += rows[r].length; }
  var compressed = zlib.deflateSync(raw, { level: 9 });
  var ihdr = new Uint8Array(13);
  var dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w, false); dv.setUint32(4, h, false);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  var sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  var iend = new Uint8Array([0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
  var parts = [sig, chunk('IHDR', ihdr), chunk('IDAT', compressed), iend];
  var outLen = parts.reduce(function (a, b) { return a + b.length; }, 0);
  var out = new Uint8Array(outLen); off = 0;
  for (var p = 0; p < parts.length; p++) { out.set(parts[p], off); off += parts[p].length; }
  return out;
}
function setPixel(img, w, h, x, y, r, g, b, a) {
  if (x < 0 || x >= w || y < 0 || y >= h) return;
  var i = (y * w + x) * 4;
  img[i] = r; img[i + 1] = g; img[i + 2] = b; img[i + 3] = a;
}
function fillCircle(img, w, h, cx, cy, r, color) {
  var r2 = r * r;
  for (var y = cy - r; y <= cy + r; y++) {
    for (var x = cx - r; x <= cx + r; x++) {
      var dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy <= r2) setPixel(img, w, h, x, y, color[0], color[1], color[2], color[3]);
    }
  }
}
function fillPoly(img, w, h, pts, color) {
  var minX = Math.max(0, Math.floor(Math.min.apply(null, pts.map(function (p) { return p[0]; }))));
  var maxX = Math.min(w - 1, Math.ceil(Math.max.apply(null, pts.map(function (p) { return p[0]; }))));
  var minY = Math.max(0, Math.floor(Math.min.apply(null, pts.map(function (p) { return p[1]; }))));
  var maxY = Math.min(h - 1, Math.ceil(Math.max.apply(null, pts.map(function (p) { return p[1]; }))));
  function inside(px, py) {
    var insideFlag = false;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      var xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
      if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) insideFlag = !insideFlag;
    }
    return insideFlag;
  }
  for (var y = minY; y <= maxY; y++) for (var x = minX; x <= maxX; x++) if (inside(x, y)) setPixel(img, w, h, x, y, color[0], color[1], color[2], color[3]);
}
function drawLine(img, w, h, x0, y0, x1, y1, color, thick) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  thick = Math.max(1, Math.round(thick || 1));
  var dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  var sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  var err = dx - dy, x = x0, y = y0;
  while (true) {
    var half = Math.floor(thick / 2);
    for (var oy = -half; oy <= half; oy++) for (var ox = -half; ox <= half; ox++) setPixel(img, w, h, x + ox, y + oy, color[0], color[1], color[2], color[3]);
    if (x === x1 && y === y1) break;
    var e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
}
function downsample(src, sw, sh, dw, dh) {
  var out = new Uint8ClampedArray(dw * dh * 4);
  var sx = sw / dw, sy = sh / dh;
  for (var y = 0; y < dh; y++) {
    for (var x = 0; x < dw; x++) {
      var r = 0, g = 0, b = 0, a = 0, n = 0;
      var y0 = Math.floor(y * sy), y1 = Math.min(sh, Math.ceil((y + 1) * sy));
      var x0 = Math.floor(x * sx), x1 = Math.min(sw, Math.ceil((x + 1) * sx));
      for (var yy = y0; yy < y1; yy++) for (var xx = x0; xx < x1; xx++) {
        var i = (yy * sw + xx) * 4;
        r += src[i]; g += src[i + 1]; b += src[i + 2]; a += src[i + 3]; n++;
      }
      var o = (y * dw + x) * 4;
      out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = a / n;
    }
  }
  return out;
}
function render(size) {
  var S = size * 4;
  var img = new Uint8ClampedArray(S * S * 4);
  var blue = [26, 115, 232, 255];
  var white = [255, 255, 255, 255];
  var pts = [
    [S * 0.20, S * 0.26], [S * 0.80, S * 0.26],
    [S * 0.80, S * 0.58], [S * 0.50, S * 0.90], [S * 0.20, S * 0.58]
  ];
  fillPoly(img, S, S, pts, blue);
  drawLine(img, S, S, S * 0.38, S * 0.58, S * 0.47, S * 0.66, white, S * 0.08);
  drawLine(img, S, S, S * 0.47, S * 0.66, S * 0.70, S * 0.44, white, S * 0.08);
  return downsample(img, S, S, size, size);
}
function main() {
  var dir = path.join(process.cwd(), 'icons');
  fs.mkdirSync(dir, { recursive: true });
  [16, 32, 48, 128].forEach(function (size) {
    var rgba = render(size);
    var png = writePNG(size, size, rgba);
    fs.writeFileSync(path.join(dir, 'icon-' + size + '.png'), Buffer.from(png));
  });
  console.log('icons generated');
}
main();
