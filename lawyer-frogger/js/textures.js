/* Legal Rush — procedural canvas textures.
   Everything is generated at runtime so the game has zero binary assets
   and works fully offline. */
(function () {
  'use strict';

  var LF = (window.LF = window.LF || {});

  function makeCanvas(size) {
    var c = document.createElement('canvas');
    c.width = c.height = size;
    return c;
  }

  // Deterministic pseudo-random so textures look identical every load.
  function makeRng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function canvasTexture(canvas, repeatX, repeatY) {
    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX || 1, repeatY || 1);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    return tex;
  }

  // Three-tone gradient map that gives MeshToonMaterial its cartoon banding
  // while keeping enough steps to still read as "shaded".
  function makeGradientMap() {
    var data = new Uint8Array([90, 160, 220, 255]);
    var tex = new THREE.DataTexture(data, 4, 1, THREE.RedFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    return tex;
  }

  function carpet(baseColor, dotColor, seed) {
    var size = 256;
    var c = makeCanvas(size);
    var ctx = c.getContext('2d');
    var rng = makeRng(seed || 7);
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, size, size);
    // Fiber speckle
    for (var i = 0; i < 2600; i++) {
      var shade = rng();
      ctx.fillStyle = shade > 0.5 ? dotColor : 'rgba(0,0,0,0.10)';
      ctx.globalAlpha = 0.16 + rng() * 0.25;
      ctx.fillRect(rng() * size, rng() * size, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;
    return c;
  }

  function woodFloor(seed) {
    var size = 256;
    var c = makeCanvas(size);
    var ctx = c.getContext('2d');
    var rng = makeRng(seed || 21);
    ctx.fillStyle = '#a9743f';
    ctx.fillRect(0, 0, size, size);
    var plank = size / 4;
    for (var p = 0; p < 4; p++) {
      var y = p * plank;
      var g = ctx.createLinearGradient(0, y, 0, y + plank);
      var l = 0.9 + rng() * 0.2;
      g.addColorStop(0, 'rgba(120,72,30,' + (0.35 * l) + ')');
      g.addColorStop(0.5, 'rgba(210,150,90,' + (0.25 * l) + ')');
      g.addColorStop(1, 'rgba(90,52,20,' + (0.4 * l) + ')');
      ctx.fillStyle = g;
      ctx.fillRect(0, y, size, plank);
      // grain lines
      ctx.strokeStyle = 'rgba(80,45,15,0.35)';
      ctx.lineWidth = 1;
      for (var i = 0; i < 5; i++) {
        var gy = y + 4 + rng() * (plank - 8);
        ctx.beginPath();
        ctx.moveTo(0, gy);
        for (var x = 0; x <= size; x += 32) {
          ctx.lineTo(x, gy + Math.sin(x * 0.05 + rng() * 6) * 2);
        }
        ctx.stroke();
      }
      // plank seam
      ctx.fillStyle = 'rgba(50,28,10,0.8)';
      ctx.fillRect(0, y + plank - 2, size, 2);
    }
    return c;
  }

  function marble(seed) {
    var size = 256;
    var c = makeCanvas(size);
    var ctx = c.getContext('2d');
    var rng = makeRng(seed || 33);
    var g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, '#efeae0');
    g.addColorStop(0.5, '#ddd6c8');
    g.addColorStop(1, '#f4f0e6');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    // Veins
    for (var v = 0; v < 9; v++) {
      ctx.strokeStyle = 'rgba(140,130,110,' + (0.18 + rng() * 0.2) + ')';
      ctx.lineWidth = 0.8 + rng() * 1.6;
      ctx.beginPath();
      var x = rng() * size;
      var y = 0;
      ctx.moveTo(x, y);
      while (y < size) {
        y += 8 + rng() * 18;
        x += (rng() - 0.5) * 34;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    return c;
  }

  function coffeeSpill(seed) {
    var size = 256;
    var c = makeCanvas(size);
    var ctx = c.getContext('2d');
    var rng = makeRng(seed || 55);
    var g = ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, '#5b3a1e');
    g.addColorStop(0.5, '#6f4a26');
    g.addColorStop(1, '#4d2f16');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    // Creamy swirls
    for (var i = 0; i < 14; i++) {
      ctx.strokeStyle = 'rgba(214,178,128,' + (0.18 + rng() * 0.22) + ')';
      ctx.lineWidth = 3 + rng() * 6;
      ctx.beginPath();
      var y = rng() * size;
      ctx.moveTo(0, y);
      for (var x = 0; x <= size; x += 16) {
        ctx.lineTo(x, y + Math.sin(x * 0.04 + i) * (6 + rng() * 8));
      }
      ctx.stroke();
    }
    // Bubbles
    for (var b = 0; b < 40; b++) {
      ctx.fillStyle = 'rgba(230,200,160,' + (0.15 + rng() * 0.3) + ')';
      ctx.beginPath();
      ctx.arc(rng() * size, rng() * size, 1 + rng() * 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    return c;
  }

  function paperSheet() {
    var size = 128;
    var c = makeCanvas(size);
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#fdfdf6';
    ctx.fillRect(0, 0, size, size);
    // Legal-pad style ruled lines + a header block, so papers read as documents
    ctx.fillStyle = '#c9d4e8';
    for (var y = 34; y < size - 8; y += 12) {
      ctx.fillRect(14, y, size - 28, 2);
    }
    ctx.fillStyle = '#8ea3c4';
    ctx.fillRect(14, 12, size * 0.45, 6);
    ctx.fillRect(14, 22, size * 0.3, 4);
    ctx.strokeStyle = 'rgba(190,80,80,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(24, 8);
    ctx.lineTo(24, size - 8);
    ctx.stroke();
    return c;
  }

  function computerScreen() {
    var size = 128;
    var c = makeCanvas(size);
    var ctx = c.getContext('2d');
    var g = ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, '#2c62b8');
    g.addColorStop(1, '#153a75');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    // Window + "document" lines
    ctx.fillStyle = '#e8eef8';
    ctx.fillRect(16, 20, size - 32, size - 44);
    ctx.fillStyle = '#5a7bb0';
    ctx.fillRect(16, 20, size - 32, 12);
    ctx.fillStyle = '#b8c6dd';
    for (var y = 40; y < size - 30; y += 9) {
      ctx.fillRect(22, y, (size - 44) * (0.55 + 0.4 * Math.sin(y)), 4);
    }
    return c;
  }

  function suitFabric(base, pinstripe) {
    var size = 64;
    var c = makeCanvas(size);
    var ctx = c.getContext('2d');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    if (pinstripe) {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      for (var x = 0; x < size; x += 8) ctx.fillRect(x, 0, 1, size);
    }
    return c;
  }

  LF.Textures = {
    gradientMap: makeGradientMap,
    carpetBlue: function () { return canvasTexture(carpet('#3c5a8c', '#5b7cb0', 7), 3, 1.2); },
    carpetGreen: function () { return canvasTexture(carpet('#4a7a52', '#6b9c72', 17), 3, 1.2); },
    carpetRed: function () { return canvasTexture(carpet('#8c3c46', '#b05b66', 27), 3, 1.2); },
    wood: function () { return canvasTexture(woodFloor(), 3, 1); },
    marble: function () { return canvasTexture(marble(), 2.4, 1); },
    coffee: function () { return canvasTexture(coffeeSpill(), 3, 1); },
    paper: function () { return canvasTexture(paperSheet(), 1, 1); },
    screen: function () { return canvasTexture(computerScreen(), 1, 1); },
    suit: function (base, pinstripe) { return canvasTexture(suitFabric(base, pinstripe), 1, 1); }
  };
})();
