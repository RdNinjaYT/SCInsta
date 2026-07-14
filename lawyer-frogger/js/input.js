/* Legal Rush — input handling.
   Desktop: arrow keys only (one hop per press, no auto-repeat).
   Mobile/tablet: swipe anywhere in any of the four directions;
   a short tap counts as a forward hop. */
(function () {
  'use strict';

  var LF = (window.LF = window.LF || {});

  var KEY_DIRS = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    // legacy keyCode fallbacks (older mobile browsers / webviews)
    38: 'up', 40: 'down', 37: 'left', 39: 'right'
  };

  var SWIPE_MIN_PX = 22;      // minimum travel to count as a swipe
  var SWIPE_MAX_MS = 900;     // ignore very slow drags

  function Input(opts) {
    // opts.onMove(dir), opts.onAnyInput() — onAnyInput fires first on every
    // gesture so the game can unlock audio / dismiss menus.
    this.onMove = opts.onMove || function () {};
    this.onAnyInput = opts.onAnyInput || function () {};
    this._touch = null;
    this._bind();
  }

  Input.prototype._bind = function () {
    var self = this;

    window.addEventListener('keydown', function (e) {
      var dir = KEY_DIRS[e.key] || KEY_DIRS[e.keyCode];
      if (!dir) return;
      e.preventDefault();          // stop the page scrolling on arrows
      if (e.repeat) return;        // one hop per physical press
      self.onAnyInput();
      self.onMove(dir);
    }, { passive: false });

    // Swipes — listen on the whole window so overlays don't eat gestures,
    // but ignore touches that start on buttons/links.
    window.addEventListener('touchstart', function (e) {
      if (e.target.closest && e.target.closest('button, a')) return;
      var t = e.changedTouches[0];
      self._touch = { id: t.identifier, x: t.clientX, y: t.clientY, time: Date.now() };
      self.onAnyInput();
    }, { passive: true });

    window.addEventListener('touchmove', function (e) {
      // prevent pull-to-refresh / scroll while playing
      if (self._touch) e.preventDefault();
    }, { passive: false });

    window.addEventListener('touchend', function (e) {
      if (!self._touch) return;
      var t = null;
      for (var i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === self._touch.id) { t = e.changedTouches[i]; break; }
      }
      if (!t) return;
      var start = self._touch;
      self._touch = null;
      if (Date.now() - start.time > SWIPE_MAX_MS) return;

      var dx = t.clientX - start.x;
      var dy = t.clientY - start.y;
      var adx = Math.abs(dx), ady = Math.abs(dy);

      var dir;
      if (Math.max(adx, ady) < SWIPE_MIN_PX) {
        dir = 'up'; // tap = hop forward (handy for little kids)
      } else if (adx > ady) {
        dir = dx > 0 ? 'right' : 'left';
      } else {
        dir = dy > 0 ? 'down' : 'up';
      }
      self.onMove(dir);
    }, { passive: true });

    window.addEventListener('touchcancel', function () { self._touch = null; }, { passive: true });
  };

  LF.Input = Input;
})();
