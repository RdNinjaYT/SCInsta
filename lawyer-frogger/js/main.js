/* Legal Rush — bootstrap: renderer, camera, lights, input & game loop. */
(function () {
  'use strict';

  var LF = window.LF;
  var C = LF.Game.CONST;

  // ---------------- renderer ----------------

  var container = document.getElementById('game-container');
  var renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  var scene = new THREE.Scene();
  scene.background = new THREE.Color('#2b3a58');
  scene.fog = new THREE.Fog('#2b3a58', 48, 90);

  // ---------------- lights ----------------

  var hemi = new THREE.HemisphereLight('#cfe0ff', '#5d4a30', 0.7);
  scene.add(hemi);

  var sun = new THREE.DirectionalLight('#fff1d6', 1.0);
  sun.position.set(12, 22, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -24;
  sun.shadow.camera.right = 24;
  sun.shadow.camera.top = 12;
  sun.shadow.camera.bottom = -34;
  sun.shadow.camera.near = 4;
  sun.shadow.camera.far = 70;
  sun.shadow.bias = -0.0015;
  scene.add(sun);
  // Keep the shadow frustum centred on the board
  sun.target.position.set(0, 0, -(C.ROWS - 1));
  scene.add(sun.target);

  // ---------------- camera (auto-fits the whole board) ----------------

  var camera = new THREE.PerspectiveCamera(52, 1, 0.5, 220);
  var lookTarget = new THREE.Vector3(0, 0, -((C.ROWS - 1) * C.TILE) / 2 + 0.5);

  // Points that must stay on screen: board corners near & far, plus the
  // courtroom's height at the back.
  var fitPoints = [
    new THREE.Vector3(-(C.HALF_W + 2.2), 0, C.TILE * 1.4),
    new THREE.Vector3(C.HALF_W + 2.2, 0, C.TILE * 1.4),
    new THREE.Vector3(-(C.HALF_W + 2.2), 3.2, -((C.ROWS - 1) * C.TILE) - 1.6),
    new THREE.Vector3(C.HALF_W + 2.2, 3.2, -((C.ROWS - 1) * C.TILE) - 1.6)
  ];
  var tmp = new THREE.Vector3();

  function cameraFits(dist) {
    var elev = 0.94; // radians above horizontal — high, classic Frogger tilt
    camera.position.set(
      0,
      lookTarget.y + Math.sin(elev) * dist,
      lookTarget.z + Math.cos(elev) * dist
    );
    camera.lookAt(lookTarget);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
    for (var i = 0; i < fitPoints.length; i++) {
      tmp.copy(fitPoints[i]).project(camera);
      // leave headroom at the top for the HUD pill
      if (Math.abs(tmp.x) > 0.96 || tmp.y > 0.82 || tmp.y < -0.97) return false;
    }
    return true;
  }

  function layout() {
    var w = window.innerWidth;
    var h = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    camera.aspect = w / h;
    // Portrait phones need a wider view cone
    camera.fov = camera.aspect < 0.8 ? 62 : 52;
    camera.updateProjectionMatrix();
    // Walk the camera back until every fit point is on screen
    var dist = 16;
    while (!cameraFits(dist) && dist < 130) dist += 0.75;
  }

  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', function () {
    setTimeout(layout, 250); // wait for the browser chrome to settle
  });
  layout();

  // ---------------- game + audio + input ----------------

  var audio = new LF.AudioEngine();
  var game = new LF.Game(scene, audio);
  window.game = game;   // exposed for the automated control checks
  window.LFaudio = audio;

  function startIfWaiting() {
    if (game.state === 'menu' || game.state === 'over') {
      game.start();
      return true;
    }
    return false;
  }

  new LF.Input({
    onAnyInput: function () { audio.unlock(); },
    onMove: function (dir) {
      if (startIfWaiting()) return;
      game.handleMove(dir);
    }
  });

  document.getElementById('btn-start').addEventListener('click', function () {
    audio.unlock();
    startIfWaiting();
  });
  document.getElementById('btn-retry').addEventListener('click', function () {
    audio.unlock();
    startIfWaiting();
  });

  var muteBtn = document.getElementById('mute-btn');
  muteBtn.addEventListener('click', function () {
    audio.unlock();
    audio.setMuted(!audio.muted);
    muteBtn.textContent = audio.muted ? '🔇' : '🔊';
  });

  // ---------------- main loop ----------------

  var clock = new THREE.Clock();
  var elapsed = 0;
  function loop() {
    requestAnimationFrame(loop);
    var dt = Math.min(clock.getDelta(), 0.05); // clamp after tab-switch pauses
    elapsed += dt;
    game.update(dt, elapsed);
    renderer.render(scene, camera);
  }
  loop();
})();
