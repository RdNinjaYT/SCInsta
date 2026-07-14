/* Legal Rush — 3D character & prop builders.
   All models are assembled from Three.js primitives with MeshToonMaterial
   (shared gradient map) so the whole scene has a consistent, cartoon-but-
   shaded look. Each builder returns a THREE.Group; groups that animate get
   a userData.tick(t) callback driven by the game loop. */
(function () {
  'use strict';

  var LF = (window.LF = window.LF || {});
  var T = LF.Textures;

  var gradientMap = null;
  function grad() {
    if (!gradientMap) gradientMap = T.gradientMap();
    return gradientMap;
  }

  var matCache = {};
  function toonMat(color, opts) {
    opts = opts || {};
    var key = color + '|' + (opts.map ? opts.map.uuid : '') + '|' + (opts.emissive || '');
    if (!opts.noCache && matCache[key]) return matCache[key];
    var m = new THREE.MeshToonMaterial({
      color: color,
      gradientMap: grad(),
      map: opts.map || null
    });
    if (opts.emissive) m.emissive = new THREE.Color(opts.emissive);
    if (opts.side) m.side = opts.side;
    if (!opts.noCache) matCache[key] = m;
    return m;
  }

  function box(w, h, d, mat, x, y, z) {
    var mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x || 0, y || 0, z || 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  function sphere(r, mat, x, y, z, wSeg, hSeg) {
    var mesh = new THREE.Mesh(new THREE.SphereGeometry(r, wSeg || 14, hSeg || 12), mat);
    mesh.position.set(x || 0, y || 0, z || 0);
    mesh.castShadow = true;
    return mesh;
  }

  function cyl(rTop, rBot, h, mat, x, y, z, seg) {
    var mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg || 12), mat);
    mesh.position.set(x || 0, y || 0, z || 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  // ------------------------------------------------------------------
  // Shared little pieces
  // ------------------------------------------------------------------

  function makeEyes(headR, skinY, faceZ, angry) {
    var g = new THREE.Group();
    var white = toonMat('#ffffff');
    var dark = toonMat('#241a10');
    [-1, 1].forEach(function (side) {
      var eye = sphere(headR * 0.22, white, side * headR * 0.38, skinY + headR * 0.08, faceZ, 8, 8);
      var pupil = sphere(headR * 0.1, dark, side * headR * 0.38, skinY + headR * 0.08, faceZ + headR * 0.16, 6, 6);
      g.add(eye, pupil);
      if (angry) {
        var brow = box(headR * 0.42, headR * 0.1, headR * 0.1, dark,
          side * headR * 0.38, skinY + headR * 0.38, faceZ + headR * 0.05);
        brow.rotation.z = side * -0.5; // slanted inward = grumpy
        g.add(brow);
      }
    });
    return g;
  }

  function makeBriefcase(color) {
    var g = new THREE.Group();
    var mat = toonMat(color || '#6d4520');
    g.add(box(0.42, 0.3, 0.12, mat, 0, 0, 0));
    var handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.08, 0.025, 6, 10, Math.PI),
      toonMat('#4a2d12')
    );
    handle.position.set(0, 0.16, 0);
    handle.castShadow = true;
    g.add(handle);
    var clasp = box(0.08, 0.05, 0.02, toonMat('#e8c34a'), 0, 0.06, 0.07);
    g.add(clasp);
    return g;
  }

  // Generic business-person rig shared by the hero, clients and rivals.
  // Returns { group, parts } where parts holds limbs for animation.
  function makePerson(cfg) {
    var g = new THREE.Group();
    var suitTex = T.suit(cfg.suitBase, cfg.pinstripe);
    var suit = new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: grad(), map: suitTex });
    var trousers = toonMat(cfg.trousers);
    var skin = toonMat(cfg.skin);
    var shoe = toonMat('#2a1c10');

    var s = cfg.scale || 1;

    // Legs (pivot at hip so they can swing)
    var legs = [];
    [-1, 1].forEach(function (side) {
      var leg = new THREE.Group();
      leg.position.set(side * 0.14 * s, 0.52 * s, 0);
      leg.add(box(0.16 * s, 0.5 * s, 0.18 * s, trousers, 0, -0.25 * s, 0));
      leg.add(box(0.18 * s, 0.1 * s, 0.32 * s, shoe, 0, -0.52 * s, 0.06 * s));
      g.add(leg);
      legs.push(leg);
    });

    // Torso: suit jacket, slightly wider at shoulders
    var torso = box(0.62 * s, 0.62 * s, 0.36 * s, suit, 0, 0.86 * s, 0);
    g.add(torso);
    // Shirt + tie front panel
    var shirt = box(0.26 * s, 0.5 * s, 0.05 * s, toonMat('#f4f4f0'), 0, 0.88 * s, 0.18 * s);
    g.add(shirt);
    var tie = box(0.1 * s, 0.38 * s, 0.04 * s, toonMat(cfg.tie), 0, 0.84 * s, 0.21 * s);
    g.add(tie);
    var tieKnot = box(0.13 * s, 0.09 * s, 0.05 * s, toonMat(cfg.tie), 0, 1.06 * s, 0.21 * s);
    g.add(tieKnot);

    // Arms (pivot at shoulder)
    var arms = [];
    [-1, 1].forEach(function (side) {
      var arm = new THREE.Group();
      arm.position.set(side * 0.37 * s, 1.08 * s, 0);
      arm.add(box(0.14 * s, 0.5 * s, 0.16 * s, suit, 0, -0.22 * s, 0));
      arm.add(sphere(0.08 * s, skin, 0, -0.5 * s, 0, 8, 8));
      g.add(arm);
      arms.push(arm);
    });

    // Head
    var headY = 1.42 * s;
    var head = sphere(0.26 * s, skin, 0, headY, 0);
    head.scale.y = 1.08;
    g.add(head);
    // Ears
    [-1, 1].forEach(function (side) {
      g.add(sphere(0.06 * s, skin, side * 0.26 * s, headY, 0, 6, 6));
    });
    // Nose
    g.add(sphere(0.06 * s, skin, 0, headY - 0.02 * s, 0.25 * s, 6, 6));
    // Hair cap
    var hair = sphere(0.27 * s, toonMat(cfg.hair), 0, headY + 0.06 * s, -0.02 * s);
    hair.scale.set(1, 0.75, 1);
    g.add(hair);
    // Face
    var eyes = makeEyes(0.26 * s, headY, 0.2 * s, cfg.angry);
    g.add(eyes);
    // Mouth
    var mouthMat = toonMat(cfg.angry ? '#7a2020' : '#b0503c');
    var mouth = box(0.14 * s, cfg.angry ? 0.09 * s : 0.04 * s, 0.03 * s, mouthMat, 0, headY - 0.13 * s, 0.24 * s);
    g.add(mouth);

    return {
      group: g,
      parts: { legs: legs, arms: arms, head: head, torso: torso },
      height: 1.7 * s
    };
  }

  // ------------------------------------------------------------------
  // Hero: Lawyer Larry
  // ------------------------------------------------------------------

  LF.Models = {};

  LF.Models.makeLawyerHero = function () {
    var p = makePerson({
      suitBase: '#35548f', pinstripe: true,
      trousers: '#2b3f68', skin: '#f0b98a',
      tie: '#d8342c', hair: '#5a3a1c'
    });
    var g = p.group;

    // Round glasses — Larry's signature look
    var frame = toonMat('#3a3a3a');
    [-1, 1].forEach(function (side) {
      var lens = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 6, 14), frame);
      lens.position.set(side * 0.1, 1.44, 0.24);
      g.add(lens);
    });
    var bridge = box(0.05, 0.02, 0.02, frame, 0, 1.44, 0.25);
    g.add(bridge);

    // Briefcase in right hand
    var briefcase = makeBriefcase('#6d4520');
    briefcase.position.set(-0.5, 0.42, 0.05);
    g.add(briefcase);

    g.userData.parts = p.parts;
    g.userData.tick = function (t) {
      // Idle: gentle breathing bob + briefcase swing
      p.parts.torso.position.y = 0.86 + Math.sin(t * 3) * 0.012;
      p.parts.head.position.y = 1.42 + Math.sin(t * 3) * 0.02;
      briefcase.rotation.x = Math.sin(t * 2.2) * 0.08;
    };
    g.userData.setHopPose = function (amount) {
      // amount 0..1..0 over a hop: tuck legs, raise arms
      p.parts.legs[0].rotation.x = -amount * 0.9;
      p.parts.legs[1].rotation.x = -amount * 0.9;
      p.parts.arms[0].rotation.z = amount * 0.7;
      p.parts.arms[1].rotation.z = -amount * 0.7;
    };
    return g;
  };

  // ------------------------------------------------------------------
  // Obstacles
  // ------------------------------------------------------------------

  // Flying stack of legal papers
  LF.Models.makePaperStack = function () {
    var g = new THREE.Group();
    var paperMat = new THREE.MeshToonMaterial({
      color: '#ffffff', gradientMap: grad(), map: T.paper(), side: THREE.DoubleSide
    });
    var sheets = [];
    for (var i = 0; i < 4; i++) {
      var sheet = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.012, 0.82), paperMat);
      sheet.position.set((Math.random() - 0.5) * 0.3, 0.5 + i * 0.16, (Math.random() - 0.5) * 0.3);
      sheet.rotation.y = (Math.random() - 0.5) * 1.2;
      sheet.castShadow = true;
      g.add(sheet);
      sheets.push({ mesh: sheet, phase: Math.random() * Math.PI * 2, baseY: sheet.position.y });
    }
    g.userData.tick = function (t) {
      for (var i = 0; i < sheets.length; i++) {
        var s = sheets[i];
        s.mesh.position.y = s.baseY + Math.sin(t * 5 + s.phase) * 0.09;
        s.mesh.rotation.z = Math.sin(t * 4 + s.phase) * 0.35;
        s.mesh.rotation.x = Math.cos(t * 3.4 + s.phase) * 0.2;
      }
    };
    g.userData.halfWidth = 0.55;
    return g;
  };

  // Rolling office chair
  LF.Models.makeOfficeChair = function () {
    var g = new THREE.Group();
    var fabric = toonMat('#37474f');
    var metal = toonMat('#9aa4ab');
    var dark = toonMat('#22292e');

    var seat = box(0.6, 0.12, 0.6, fabric, 0, 0.55, 0);
    var back = box(0.58, 0.7, 0.12, fabric, 0, 0.95, -0.26);
    back.rotation.x = -0.12;
    g.add(seat, back);
    g.add(cyl(0.05, 0.05, 0.36, metal, 0, 0.36, 0));
    // 5-star base with casters
    for (var i = 0; i < 5; i++) {
      var a = (i / 5) * Math.PI * 2;
      var legMesh = box(0.4, 0.05, 0.08, metal, Math.cos(a) * 0.2, 0.14, Math.sin(a) * 0.2);
      legMesh.rotation.y = -a;
      g.add(legMesh);
      g.add(sphere(0.06, dark, Math.cos(a) * 0.38, 0.07, Math.sin(a) * 0.38, 6, 6));
    }
    // Loose paper on the seat for flavor
    var sheet = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.01, 0.5),
      new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: grad(), map: T.paper() })
    );
    sheet.position.set(0.05, 0.62, 0.02);
    sheet.rotation.y = 0.4;
    g.add(sheet);

    g.userData.tick = function (t) {
      g.rotation.y = t * 1.6; // lazy spin while it rolls
    };
    g.userData.halfWidth = 0.62;
    return g;
  };

  // Computer on a rolling AV cart
  LF.Models.makeComputerCart = function () {
    var g = new THREE.Group();
    var cartMat = toonMat('#7d8b94');
    var beige = toonMat('#d9cfb4');
    var dark = toonMat('#2a2a2a');

    g.add(box(0.9, 0.06, 0.7, cartMat, 0, 0.5, 0));
    g.add(box(0.9, 0.06, 0.7, cartMat, 0, 0.16, 0));
    [-1, 1].forEach(function (sx) {
      [-1, 1].forEach(function (sz) {
        g.add(cyl(0.03, 0.03, 0.36, cartMat, sx * 0.4, 0.33, sz * 0.3, 8));
        g.add(sphere(0.07, dark, sx * 0.38, 0.06, sz * 0.28, 6, 6));
      });
    });
    // Chunky CRT monitor
    var crt = box(0.62, 0.5, 0.55, beige, 0, 0.81, -0.02);
    g.add(crt);
    var screen = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.38, 0.02),
      new THREE.MeshToonMaterial({
        color: '#ffffff', gradientMap: grad(), map: T.screen(), emissive: new THREE.Color('#22406b')
      })
    );
    screen.position.set(0, 0.82, 0.27);
    g.add(screen);
    // Keyboard on lower shelf
    g.add(box(0.5, 0.04, 0.2, toonMat('#c9c2ae'), 0, 0.21, 0.18));

    g.userData.tick = function (t) {
      crt.rotation.z = Math.sin(t * 6) * 0.02; // wobbles as it rolls
      screen.rotation.z = crt.rotation.z;
    };
    g.userData.halfWidth = 0.72;
    return g;
  };

  // Angry client stomping across the office
  LF.Models.makeAngryClient = function () {
    var variants = [
      { suitBase: '#8f3535', trousers: '#5a2222', skin: '#e8a87c', tie: '#3a3a3a', hair: '#2c2c2c' },
      { suitBase: '#6b8f35', trousers: '#44571f', skin: '#c98a5b', tie: '#26436b', hair: '#4a3018' },
      { suitBase: '#8f6b35', trousers: '#5e4620', skin: '#f0c092', tie: '#5c2440', hair: '#c9c9c9' }
    ];
    var cfg = variants[Math.floor(Math.random() * variants.length)];
    cfg.angry = true;
    cfg.scale = 1.05;
    var p = makePerson(cfg);
    var g = p.group;

    // Waving a crumpled contract overhead
    var paper = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.02, 0.44),
      new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: grad(), map: T.paper() })
    );
    paper.position.set(0.55, 1.75, 0);
    paper.rotation.z = 0.4;
    g.add(paper);
    p.parts.arms[1].rotation.z = -2.4; // arm thrust up

    var phase = Math.random() * Math.PI * 2;
    g.userData.tick = function (t) {
      var w = t * 9 + phase;
      p.parts.legs[0].rotation.x = Math.sin(w) * 0.55;      // stomp stomp
      p.parts.legs[1].rotation.x = Math.sin(w + Math.PI) * 0.55;
      p.parts.arms[0].rotation.x = Math.sin(w + Math.PI) * 0.5;
      p.parts.arms[1].rotation.z = -2.4 + Math.sin(w * 1.3) * 0.25; // shaking the contract
      paper.position.y = 1.75 + Math.sin(w * 1.3) * 0.06;
      p.parts.head.rotation.z = Math.sin(w * 0.5) * 0.08;
      g.position.y = Math.abs(Math.sin(w)) * 0.04;
    };
    g.userData.halfWidth = 0.62;
    return g;
  };

  // Rival lawyer striding with a briefcase (and sunglasses, obviously)
  LF.Models.makeRivalLawyer = function () {
    var p = makePerson({
      suitBase: '#23262e', pinstripe: true,
      trousers: '#1a1c22', skin: '#d9a06c',
      tie: '#b09018', hair: '#151515'
    });
    var g = p.group;

    // Sunglasses
    var shades = box(0.34, 0.09, 0.03, toonMat('#0d0d0d'), 0, 1.45, 0.23);
    g.add(shades);

    var briefcase = makeBriefcase('#1f1f1f');
    briefcase.position.set(0.5, 0.42, 0.05);
    g.add(briefcase);

    var phase = Math.random() * Math.PI * 2;
    g.userData.tick = function (t) {
      var w = t * 7 + phase;
      p.parts.legs[0].rotation.x = Math.sin(w) * 0.7;       // confident stride
      p.parts.legs[1].rotation.x = Math.sin(w + Math.PI) * 0.7;
      p.parts.arms[0].rotation.x = Math.sin(w + Math.PI) * 0.55;
      p.parts.arms[1].rotation.x = Math.sin(w) * 0.35;
      briefcase.position.y = 0.42 + Math.sin(w) * 0.03;
      g.position.y = Math.abs(Math.sin(w)) * 0.03;
    };
    g.userData.halfWidth = 0.6;
    return g;
  };

  // Mail cart — the rideable "log" for coffee-spill lanes
  LF.Models.makeMailCart = function () {
    var g = new THREE.Group();
    var body = toonMat('#c2c8cd');
    var accent = toonMat('#33628f');
    var dark = toonMat('#2a2a2a');

    g.add(box(2.2, 0.1, 1.0, body, 0, 0.34, 0));      // deck (Larry stands here)
    g.add(box(2.2, 0.26, 0.08, accent, 0, 0.2, 0.46)); // side rails
    g.add(box(2.2, 0.26, 0.08, accent, 0, 0.2, -0.46));
    g.add(box(0.08, 0.5, 1.0, accent, 1.06, 0.32, 0)); // push handle end
    g.add(cyl(0.03, 0.03, 0.5, body, 1.06, 0.7, 0.3, 6));
    g.add(cyl(0.03, 0.03, 0.5, body, 1.06, 0.7, -0.3, 6));
    g.add(box(0.7, 0.05, 0.05, body, 1.06, 0.95, 0));
    [-0.8, 0.8].forEach(function (sx) {
      [-0.35, 0.35].forEach(function (sz) {
        g.add(sphere(0.11, dark, sx, 0.11, sz, 8, 6));
      });
    });
    // Mail bundles on the front half
    g.add(box(0.5, 0.22, 0.6, toonMat('#d8c48e'), -0.72, 0.5, 0));
    g.add(box(0.34, 0.14, 0.4, toonMat('#f2ecd8'), -0.7, 0.68, 0.05));

    g.userData.tick = function (t) {
      g.rotation.z = Math.sin(t * 3) * 0.012; // gentle bob on the spill
    };
    g.userData.halfWidth = 1.15;  // collision/riding half width
    g.userData.deckHeight = 0.4;
    return g;
  };

  // ------------------------------------------------------------------
  // Scenery
  // ------------------------------------------------------------------

  // Judge's bench filling the goal row
  LF.Models.makeCourtroom = function (width) {
    var g = new THREE.Group();
    var woodMat = new THREE.MeshToonMaterial({ color: '#b98a52', gradientMap: grad(), map: T.wood() });
    var darkWood = toonMat('#6b451f');

    var bench = box(width * 0.66, 1.5, 1.1, woodMat, 0, 0.75, -0.4);
    g.add(bench);
    g.add(box(width * 0.7, 0.18, 1.2, darkWood, 0, 1.56, -0.4));
    // Judge peeking over the bench
    var judgeSkin = toonMat('#eab080');
    g.add(sphere(0.34, judgeSkin, 0, 2.0, -0.5));
    var wig = sphere(0.36, toonMat('#f2f2f2'), 0, 2.12, -0.56);
    wig.scale.set(1.1, 0.7, 1);
    g.add(wig);
    [-1, 1].forEach(function (side) {
      var curl = sphere(0.12, toonMat('#f2f2f2'), side * 0.36, 1.9, -0.5, 8, 6);
      g.add(curl);
    });
    g.add(sphere(0.05, toonMat('#241a10'), -0.12, 2.02, -0.19, 6, 6));
    g.add(sphere(0.05, toonMat('#241a10'), 0.12, 2.02, -0.19, 6, 6));
    // Gavel
    var gavel = new THREE.Group();
    var handle = cyl(0.03, 0.03, 0.5, darkWood, 0, 0, 0, 8);
    handle.rotation.z = Math.PI / 2;
    var gavelHead = cyl(0.09, 0.09, 0.24, darkWood, 0.25, 0, 0, 10);
    gavelHead.rotation.x = Math.PI / 2;
    gavel.add(handle, gavelHead);
    gavel.position.set(width * 0.18, 1.75, -0.2);
    gavel.rotation.z = 0.5;
    g.add(gavel);
    // Flanking pillars
    [-1, 1].forEach(function (side) {
      g.add(cyl(0.22, 0.28, 2.6, toonMat('#e4ddcc'), side * width * 0.42, 1.3, -0.4, 10));
      g.add(box(0.7, 0.16, 0.7, toonMat('#d4cbb4'), side * width * 0.42, 2.68, -0.4));
    });

    g.userData.tick = function (t) {
      gavel.rotation.z = 0.5 + Math.sin(t * 2) * 0.15; // judge idly waves the gavel
    };
    return g;
  };

  // Larry's desk corner decorating the start row edges
  LF.Models.makeDesk = function () {
    var g = new THREE.Group();
    var woodMat = new THREE.MeshToonMaterial({ color: '#a97a48', gradientMap: grad(), map: T.wood() });
    g.add(box(1.4, 0.08, 0.8, woodMat, 0, 0.72, 0));
    [-0.6, 0.6].forEach(function (sx) {
      g.add(box(0.08, 0.72, 0.7, woodMat, sx, 0.36, 0));
    });
    // Desk lamp
    g.add(cyl(0.1, 0.14, 0.04, toonMat('#2f5d3a'), -0.4, 0.78, -0.1, 10));
    var stem = cyl(0.02, 0.02, 0.4, toonMat('#caa64a'), -0.4, 0.98, -0.1, 6);
    stem.rotation.x = 0.3;
    g.add(stem);
    var shadeMesh = cyl(0.08, 0.16, 0.14, toonMat('#2f5d3a'), -0.4, 1.16, 0.0, 10);
    shadeMesh.rotation.x = 0.5;
    g.add(shadeMesh);
    // Stack of case files
    g.add(box(0.4, 0.3, 0.5, toonMat('#e8dcb8'), 0.35, 0.92, 0));
    return g;
  };

  // Potted office plant for safe-lane edges
  LF.Models.makePlant = function () {
    var g = new THREE.Group();
    g.add(cyl(0.2, 0.26, 0.34, toonMat('#b0562e'), 0, 0.17, 0, 10));
    var leaf = toonMat('#3f8f4a');
    for (var i = 0; i < 6; i++) {
      var a = (i / 6) * Math.PI * 2;
      var l = sphere(0.16, leaf, Math.cos(a) * 0.16, 0.52 + (i % 2) * 0.12, Math.sin(a) * 0.16, 8, 6);
      l.scale.set(1, 1.6, 1);
      l.rotation.set(Math.sin(a) * 0.5, 0, Math.cos(a) * -0.5);
      g.add(l);
    }
    g.add(sphere(0.15, leaf, 0, 0.72, 0, 8, 6));
    return g;
  };

  // Single tumbling paper particle (for bonk bursts & confetti)
  LF.Models.makePaperParticle = function () {
    var mat = new THREE.MeshToonMaterial({
      color: '#ffffff', gradientMap: grad(), map: T.paper(), side: THREE.DoubleSide
    });
    var mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.4), mat);
    mesh.castShadow = false;
    return mesh;
  };

  LF.Models.toonMat = toonMat;
})();
