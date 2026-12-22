/* Entscheidet vor dem ersten Bild: 3D-Raum oder ruhige Fassung. Speichert nichts. */
(function () {
  var ruhig = /[?&]ansicht=ruhig/.test(location.search) || matchMedia('(prefers-reduced-motion: reduce)').matches;
  var gl = false;
  if (!ruhig) try { gl = !!document.createElement('canvas').getContext('webgl2'); } catch (e) { gl = false; }
  if (gl) document.documentElement.classList.add('raum');
})();
