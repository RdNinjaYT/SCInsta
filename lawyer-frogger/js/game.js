/* Legal Rush — core game logic.
   Frogger-style grid: Lawyer Larry starts at his desk (row 0) and must reach
   the courtroom (top row). Lanes between are filled with moving office
   hazards; coffee-spill lanes can only be crossed by riding mail carts. */
(function () {
  'use strict';

  var LF = (window.LF = window.LF || {});
  var M = LF.Models;

  // Board geometry (world units)
  var TILE = 2;
  var COLS = 11;                 // columns 0..10, col 5 = center
  var ROWS = 13;                 // rows 0 (start) .. 12 (courtroom)
  var HALF_W = ((COLS - 1) / 2) * TILE;         // x of last column = ±10
  var WRAP_HALF = HALF_W + 3 * TILE;            // obstacles wrap outside view
  var FLOOR_W = COLS * TILE + 16;               // visual floor width

  var HOP_TIME = 0.16;
  var HOP_HEIGHT = 0.55;

  function colToX(col) { return (col - (COLS - 1) / 2) * TILE; }
  function rowToZ(row) { return -row * TILE; }

  // ------------------------------------------------------------------
  // Lane recipes
  // ------------------------------------------------------------------

  var LANE_DEFS = {
    paper:    { make: function () { return M.makePaperStack(); },   speed: 3.4, count: 4, floor: 'wood' },
    chair:    { make: function () { return M.makeOfficeChair(); },  speed: 2.6, count: 3, floor: 'wood' },
    computer: { make: function () { return M.makeComputerCart(); }, speed: 2.2, count: 3, floor: 'wood' },
    client:   { make: function () { return M.makeAngryClient(); },  speed: 1.5, count: 2, floor: 'carpetRed' },
    rival:    { make: function () { return M.makeRivalLawyer(); },  speed: 2.0, count: 3, floor: 'carpetGreen' },
    coffee:   { make: function () { return M.makeMailCart(); },     speed: 1.8, count: 3, floor: 'coffee' },
    safe:     { floor: 'carpetBlue' }
  };

  function layoutForLevel(level) {
    // rows 1..11; alternating hazard and rest lanes, harder with level
    return [
      { row: 1,  type: 'paper' },
      { row: 2,  type: 'safe' },
      { row: 3,  type: 'chair' },
      { row: 4,  type: 'client' },
      { row: 5,  type: 'safe' },
      { row: 6,  type: 'rival' },
      { row: 7,  type: 'computer' },
      { row: 8,  type: level >= 3 ? 'coffee' : 'safe' },
      { row: 9,  type: 'paper' },
      { row: 10, type: level % 2 === 0 ? 'rival' : 'client' },
      { row: 11, type: 'chair' }
    ];
  }

  // ------------------------------------------------------------------
  // Game
  // ------------------------------------------------------------------

  function Game(scene, audio) {
    this.scene = scene;
    this.audio = audio;
    this.state = 'menu';
    this.level = 1;
    this.score = 0;
    this.lives = 3;
    try {
      this.best = parseInt(localStorage.getItem('legalRushHighScore') || '0', 10) || 0;
    } catch (e) { this.best = 0; } // storage can be blocked in sandboxed embeds

    this.root = new THREE.Group();
    scene.add(this.root);
    this.boardGroup = null;        // floors & scenery (rebuilt per level)
    this.obstacleGroup = null;     // moving hazards (rebuilt per level)
    this.lanes = [];
    this.decor = [];               // animated scenery (courtroom, hero…)
    this.time = 0;
    this.stateTimer = 0;

    this._buildStaticScenery();
    this._buildBoard(this.level);

    // Hero
    this.lawyer = {
      mesh: M.makeLawyerHero(),
      x: 0, row: 0,
      hop: null,           // {fromX, toX, fromRow, toRow, t}
      queued: null,
      riding: null,        // mail cart obstacle while on a coffee lane
      maxRow: 0
    };
    this.lawyer.mesh.rotation.y = Math.PI; // face the courtroom
    this.root.add(this.lawyer.mesh);
    this._placeLawyerAtStart();

    // Paper-burst particle pool
    this.particles = [];
    for (var i = 0; i < 26; i++) {
      var p = M.makePaperParticle();
      p.visible = false;
      p.material.transparent = true;
      this.root.add(p);
      this.particles.push({ mesh: p, vel: new THREE.Vector3(), spin: new THREE.Vector3(), life: 0 });
    }

    this._hud();
  }

  // ---------------- board construction ----------------

  Game.prototype._buildStaticScenery = function () {
    // Wide base slab under everything — runs far into the foreground so
    // tall portrait screens never show empty void below the board.
    var base = new THREE.Mesh(
      new THREE.BoxGeometry(FLOOR_W + 70, 1, ROWS * TILE + 110),
      M.toonMat('#31415c')
    );
    base.position.set(0, -0.55, -((ROWS - 1) * TILE) / 2 + 32);
    base.receiveShadow = true;
    this.root.add(base);

    // Tall office back wall with glowing windows behind the courtroom
    var wall = new THREE.Mesh(
      new THREE.BoxGeometry(FLOOR_W + 24, 22, 0.6),
      M.toonMat('#93a5bd')
    );
    wall.position.set(0, 10.5, rowToZ(ROWS - 1) - 2.6);
    wall.receiveShadow = true;
    this.root.add(wall);
    var winMat = new THREE.MeshToonMaterial({
      color: '#a8d4ff', gradientMap: null, emissive: new THREE.Color('#6fa8e0')
    });
    for (var wx = -3; wx <= 3; wx++) {
      for (var wy = 0; wy < 3; wy++) {
        var win = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.6, 0.2), winMat);
        win.position.set(wx * 4.4, 4.6 + wy * 4.2, rowToZ(ROWS - 1) - 2.28);
        this.root.add(win);
      }
    }
  };

  Game.prototype._buildBoard = function (level) {
    var self = this;
    // Tear down previous level's board & hazards
    [this.boardGroup, this.obstacleGroup].forEach(function (g) {
      if (!g) return;
      g.traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
      self.root.remove(g);
    });
    this.decor = [];
    this.boardGroup = new THREE.Group();
    this.obstacleGroup = new THREE.Group();
    this.root.add(this.boardGroup, this.obstacleGroup);
    this.lanes = [];

    var Tx = LF.Textures;
    var floorTex = {
      wood: Tx.wood(), carpetBlue: Tx.carpetBlue(), carpetGreen: Tx.carpetGreen(),
      carpetRed: Tx.carpetRed(), marble: Tx.marble(), coffee: Tx.coffee()
    };
    function floorMat(kind) {
      return new THREE.MeshToonMaterial({
        color: '#ffffff',
        gradientMap: null,
        map: floorTex[kind]
      });
    }
    function addFloor(row, kind, sunken) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(FLOOR_W, 0.3, TILE), floorMat(kind));
      m.position.set(0, sunken ? -0.22 : -0.15, rowToZ(row));
      m.receiveShadow = true;
      self.boardGroup.add(m);
    }

    // Start row: blue carpet + Larry's desk corners
    addFloor(0, 'carpetBlue');
    [-1, 1].forEach(function (side) {
      var desk = M.makeDesk();
      desk.position.set(side * (HALF_W + 2.4), 0, rowToZ(0));
      desk.rotation.y = -side * Math.PI / 2;
      self.boardGroup.add(desk);
    });

    // Goal row: marble + courtroom
    addFloor(ROWS - 1, 'marble');
    var court = M.makeCourtroom(FLOOR_W * 0.8);
    court.position.set(0, 0, rowToZ(ROWS - 1));
    this.boardGroup.add(court);
    this.decor.push(court);

    // Hazard / rest lanes
    var speedMul = Math.min(1 + (level - 1) * 0.13, 2.1);
    var extra = Math.min(Math.floor((level - 1) / 3), 2);

    layoutForLevel(level).forEach(function (def, i) {
      var recipe = LANE_DEFS[def.type];
      addFloor(def.row, recipe.floor, def.type === 'coffee');

      // Potted plants decorate the out-of-bounds edges of rest lanes
      if (def.type === 'safe') {
        [-1, 1].forEach(function (side) {
          var plant = M.makePlant();
          plant.position.set(side * (HALF_W + 2.6), 0, rowToZ(def.row));
          self.boardGroup.add(plant);
        });
      }
      if (def.type === 'safe') return;

      var lane = {
        row: def.row,
        type: def.type,
        z: rowToZ(def.row),
        dir: i % 2 === 0 ? 1 : -1,
        speed: recipe.speed * speedMul,
        obstacles: []
      };
      // Rideable carts keep a fixed count so gaps stay fair
      var count = def.type === 'coffee' ? recipe.count : recipe.count + extra;
      var spacing = (WRAP_HALF * 2) / count;
      for (var k = 0; k < count; k++) {
        var group = recipe.make();
        group.rotation.y = lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        if (def.type === 'coffee') group.rotation.y = 0; // carts roll sideways
        var ob = {
          group: group,
          x: -WRAP_HALF + spacing * (k + 0.5) + (Math.random() - 0.5) * spacing * 0.3,
          halfWidth: group.userData.halfWidth || 0.7
        };
        group.position.set(ob.x, 0, lane.z);
        self.obstacleGroup.add(group);
        lane.obstacles.push(ob);
      }
      self.lanes.push(lane);
    });
  };

  Game.prototype._placeLawyerAtStart = function () {
    this.lawyer.x = 0;
    this.lawyer.row = 0;
    this.lawyer.hop = null;
    this.lawyer.queued = null;
    this.lawyer.riding = null;
    this.lawyer.maxRow = 0;
    this.lawyer.mesh.position.set(0, 0, rowToZ(0));
    this.lawyer.mesh.rotation.set(0, Math.PI, 0);
    this.lawyer.mesh.scale.set(1, 1, 1);
    this.lawyer.mesh.visible = true;
    if (this.lawyer.mesh.userData.setHopPose) this.lawyer.mesh.userData.setHopPose(0);
  };

  // ---------------- flow ----------------

  Game.prototype.start = function () {
    this.level = 1;
    this.score = 0;
    this.lives = 3;
    this.state = 'play';
    this._buildBoard(this.level);
    this._placeLawyerAtStart();
    document.getElementById('screen-start').classList.add('hidden');
    document.getElementById('screen-over').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    document.getElementById('lives').classList.remove('hidden');
    this.audio.startMusic();
    this._hud();
  };

  Game.prototype._gameOver = function () {
    this.state = 'over';
    this.audio.stopMusic();
    this.audio.sfxGameOver();
    if (this.score > this.best) {
      this.best = this.score;
      try { localStorage.setItem('legalRushHighScore', String(this.best)); } catch (e) { /* private mode */ }
    }
    document.getElementById('over-score').textContent = this.score;
    document.getElementById('over-best').textContent = this.best;
    document.getElementById('screen-over').classList.remove('hidden');
    this._hud();
  };

  Game.prototype._toast = function (msg) {
    var el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(function () { el.classList.add('hidden'); }, 1400);
  };

  Game.prototype._hud = function () {
    document.getElementById('hud-score').textContent = this.score;
    document.getElementById('hud-level').textContent = this.level;
    document.getElementById('hud-best').textContent = this.best;
    var hearts = '';
    for (var i = 0; i < this.lives; i++) hearts += '⚖️';
    document.getElementById('lives').textContent = hearts;
  };

  // ---------------- input ----------------

  Game.prototype.handleMove = function (dir) {
    if (this.state !== 'play') return;
    var L = this.lawyer;
    if (L.hop) {                 // buffer one move while mid-hop
      L.queued = dir;
      return;
    }
    var dc = 0, dr = 0;
    if (dir === 'up') dr = 1;
    else if (dir === 'down') dr = -1;
    else if (dir === 'left') dc = -1;
    else if (dir === 'right') dc = 1;

    var fromCol = Math.round(L.x / TILE + (COLS - 1) / 2);
    var toCol = Math.max(0, Math.min(COLS - 1, fromCol + dc));
    var toRow = Math.max(0, Math.min(ROWS - 1, L.row + dr));
    var toX = colToX(toCol);
    if (Math.abs(toX - L.x) < 0.01 && toRow === L.row) {
      // bumped the board edge — face that way but stay put
      this._faceDir(dir);
      return;
    }
    L.riding = null;
    L.hop = { fromX: L.x, toX: toX, fromRow: L.row, toRow: toRow, t: 0 };
    this._faceDir(dir);
    this.audio.sfxHop();
  };

  Game.prototype._faceDir = function (dir) {
    var y = { up: Math.PI, down: 0, left: -Math.PI / 2, right: Math.PI / 2 }[dir];
    this.lawyer.mesh.rotation.y = y;
  };

  // ---------------- update ----------------

  Game.prototype.update = function (dt, t) {
    this.time = t;
    var L = this.lawyer;

    // Move & wrap hazards, run their idle animations
    for (var i = 0; i < this.lanes.length; i++) {
      var lane = this.lanes[i];
      for (var k = 0; k < lane.obstacles.length; k++) {
        var ob = lane.obstacles[k];
        ob.x += lane.speed * lane.dir * dt;
        if (lane.dir > 0 && ob.x > WRAP_HALF) ob.x -= WRAP_HALF * 2;
        if (lane.dir < 0 && ob.x < -WRAP_HALF) ob.x += WRAP_HALF * 2;
        ob.group.position.x = ob.x;
        if (ob.group.userData.tick) ob.group.userData.tick(t);
      }
    }
    for (var d = 0; d < this.decor.length; d++) {
      if (this.decor[d].userData.tick) this.decor[d].userData.tick(t);
    }
    this._updateParticles(dt);

    if (this.state === 'hit') {
      this.stateTimer -= dt;
      L.mesh.rotation.y += dt * 14;                 // dizzy spin
      var s = Math.max(0.25, this.stateTimer);
      L.mesh.scale.set(1, 0.7 + s * 0.3, 1);
      if (this.stateTimer <= 0) {
        if (this.lives > 0) {
          this._placeLawyerAtStart();
          this.state = 'play';
        } else {
          this._gameOver();
        }
      }
      return;
    }

    if (this.state === 'goal') {
      this.stateTimer -= dt;
      L.mesh.position.y = Math.abs(Math.sin((1.4 - this.stateTimer) * 9)) * 0.5; // happy bounce
      L.mesh.rotation.y += dt * 6;
      if (this.stateTimer <= 0) {
        this.level++;
        this._buildBoard(this.level);
        this._placeLawyerAtStart();
        this.state = 'play';
        this._hud();
      }
      return;
    }

    if (this.state !== 'play') {
      if (L.mesh.userData.tick) L.mesh.userData.tick(t);
      return;
    }

    // --- hop tween ---
    if (L.hop) {
      var h = L.hop;
      h.t += dt / HOP_TIME;
      var p = Math.min(h.t, 1);
      var ease = p * p * (3 - 2 * p); // smoothstep
      L.x = h.fromX + (h.toX - h.fromX) * ease;
      var z0 = rowToZ(h.fromRow), z1 = rowToZ(h.toRow);
      L.mesh.position.z = z0 + (z1 - z0) * ease;
      L.mesh.position.y = Math.sin(p * Math.PI) * HOP_HEIGHT;
      if (L.mesh.userData.setHopPose) L.mesh.userData.setHopPose(Math.sin(p * Math.PI));
      if (p >= 1) {
        L.row = h.toRow;
        L.hop = null;
        L.mesh.position.y = 0;
        this._onLanded();
        if (this.state !== 'play') return; // landing may have cost a life
        if (L.queued) {
          var q = L.queued;
          L.queued = null;
          this.handleMove(q);
        }
      }
    } else {
      if (L.mesh.userData.tick) L.mesh.userData.tick(t);
    }
    L.mesh.position.x = L.x;

    // --- coffee-spill riding ---
    var lane2 = this._laneAt(L.row);
    if (!L.hop && lane2 && lane2.type === 'coffee') {
      if (L.riding) {
        L.x += lane2.speed * lane2.dir * dt;
        L.mesh.position.x = L.x;
        L.mesh.position.y = L.riding.group.userData.deckHeight || 0.4;
        if (Math.abs(L.x) > HALF_W + 1.2) {
          this._loseLife(true); // carried out the office door!
          return;
        }
      }
    } else if (!L.hop) {
      L.mesh.position.y = 0;
    }

    // --- collisions ---
    if (!this._checkCollisions()) return;

    // --- goal ---
    if (!L.hop && L.row === ROWS - 1) {
      this.score += 100 + this.level * 50;
      this.state = 'goal';
      this.stateTimer = 1.4;
      this.audio.sfxLevelUp();
      this._burstPapers(L.x, 1.2, rowToZ(L.row), 16, true);
      this._toast('🎉 Case won! Level ' + (this.level + 1) + '!');
      this._hud();
    }
  };

  Game.prototype._onLanded = function () {
    var L = this.lawyer;
    if (L.row > L.maxRow) {
      L.maxRow = L.row;
      this.score += 10;
      this._hud();
    }
    var lane = this._laneAt(L.row);
    if (lane && lane.type === 'coffee') {
      // must land on a mail cart
      var cart = null;
      for (var i = 0; i < lane.obstacles.length; i++) {
        if (Math.abs(lane.obstacles[i].x - L.x) <= lane.obstacles[i].halfWidth) {
          cart = lane.obstacles[i];
          break;
        }
      }
      if (cart) {
        L.riding = cart;
        L.x = cart.x;         // snap onto the deck
      } else {
        this._loseLife(true); // splash!
      }
    }
  };

  Game.prototype._laneAt = function (row) {
    for (var i = 0; i < this.lanes.length; i++) {
      if (this.lanes[i].row === row) return this.lanes[i];
    }
    return null;
  };

  // Returns false if a life was lost this frame
  Game.prototype._checkCollisions = function () {
    var L = this.lawyer;
    // While hopping, Larry is "in" whichever row he's closest to
    var row = L.hop
      ? (L.hop.t < 0.5 ? L.hop.fromRow : L.hop.toRow)
      : L.row;
    var lane = this._laneAt(row);
    if (!lane || lane.type === 'coffee') return true; // carts are friendly
    for (var i = 0; i < lane.obstacles.length; i++) {
      var ob = lane.obstacles[i];
      if (Math.abs(ob.x - L.x) < ob.halfWidth + 0.32) {
        this._loseLife(false);
        return false;
      }
    }
    return true;
  };

  Game.prototype._loseLife = function (splashed) {
    var L = this.lawyer;
    this.lives--;
    this.state = 'hit';
    this.stateTimer = 1.0;
    L.hop = null;
    L.queued = null;
    L.riding = null;
    if (splashed) this.audio.sfxSplash();
    else this.audio.sfxBonk();
    this._burstPapers(L.x, 1.0, rowToZ(L.row), 12, false);
    this._hud();
    if (this.lives <= 0) {
      // let the spin play out, then _gameOver() fires from update()
      this._toast('💼 Overruled!');
    }
  };

  // ---------------- particles ----------------

  Game.prototype._burstPapers = function (x, y, z, n, festive) {
    var used = 0;
    for (var i = 0; i < this.particles.length && used < n; i++) {
      var p = this.particles[i];
      if (p.life > 0) continue;
      used++;
      p.life = 1.1 + Math.random() * 0.5;
      p.mesh.visible = true;
      p.mesh.position.set(x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4);
      var a = Math.random() * Math.PI * 2;
      var v = festive ? 3.4 : 2.4;
      p.vel.set(Math.cos(a) * v * (0.4 + Math.random() * 0.6),
                2.2 + Math.random() * 2.4,
                Math.sin(a) * v * (0.4 + Math.random() * 0.6));
      p.spin.set(Math.random() * 8, Math.random() * 8, Math.random() * 8);
      p.mesh.material.opacity = 1;
    }
  };

  Game.prototype._updateParticles = function (dt) {
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      p.vel.y -= 5.4 * dt;                      // light gravity: paper floats
      p.vel.multiplyScalar(1 - 1.4 * dt);       // air drag
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.spin.x * dt;
      p.mesh.rotation.y += p.spin.y * dt;
      p.mesh.rotation.z += p.spin.z * dt;
      p.mesh.material.opacity = Math.min(1, p.life * 1.6);
      if (p.life <= 0 || p.mesh.position.y < -0.4) {
        p.life = 0;
        p.mesh.visible = false;
      }
    }
  };

  // ---------------- test hooks ----------------

  // Used by the automated Playwright checks; harmless in normal play.
  Game.prototype.debugSetPosition = function (col, row) {
    var L = this.lawyer;
    L.hop = null;
    L.queued = null;
    L.riding = null;
    L.x = colToX(col);
    L.row = row;
    L.maxRow = Math.max(L.maxRow, row);
    L.mesh.position.set(L.x, 0, rowToZ(row));
  };

  Game.prototype.getLawyerGrid = function () {
    return {
      col: Math.round(this.lawyer.x / TILE + (COLS - 1) / 2),
      row: this.lawyer.row,
      hopping: !!this.lawyer.hop
    };
  };

  Game.CONST = { TILE: TILE, COLS: COLS, ROWS: ROWS, HALF_W: HALF_W };
  LF.Game = Game;
})();
