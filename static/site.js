document.querySelectorAll('.player').forEach(function (box) {
  var audio = box.querySelector('audio'), button = box.querySelector('button');
  var bar = box.querySelector('input'), now = box.querySelector('.now'), end = box.querySelector('.end'), label = box.querySelector('b');
  var name = button.getAttribute('aria-label').replace(/^Play /, ''), dragging = false;
  function clock(s) {
    s = Math.floor(s || 0);
    var h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0');
    return h ? h + ':' + String(m).padStart(2, '0') + ':' + x : m + ':' + x;
  }
  function state(on) {
    box.classList.toggle('playing', on);
    button.setAttribute('aria-label', (on ? 'Pause ' : 'Play ') + name);
  }
  function play() { var p = audio.play(); if (p) p.catch(function () { state(false); }); }
  button.addEventListener('click', function () { if (audio.paused) play(); else audio.pause(); });
  audio.addEventListener('play', function () { state(true); label.textContent = 'Playing'; });
  audio.addEventListener('pause', function () { state(false); label.textContent = 'Paused'; });
  audio.addEventListener('error', function () { state(false); label.textContent = "That didn't load. Try one of the apps below."; });
  audio.addEventListener('loadedmetadata', function () {
    if (!isFinite(audio.duration)) return;
    bar.max = Math.floor(audio.duration); end.textContent = clock(audio.duration);
    if (Number(bar.value)) audio.currentTime = Number(bar.value);
  });
  audio.addEventListener('timeupdate', function () {
    if (!dragging) { bar.value = audio.currentTime; now.textContent = clock(audio.currentTime); }
  });
  bar.addEventListener('input', function () { dragging = true; now.textContent = clock(bar.value); });
  bar.addEventListener('change', function () { dragging = false; if (audio.readyState) audio.currentTime = Number(bar.value); });
});
document.querySelectorAll('.follow button').forEach(function (b) {
  b.addEventListener('click', function () {
    var open = document.getElementById('apps').classList.toggle('open');
    b.setAttribute('aria-expanded', open); b.textContent = open ? 'Fewer apps' : 'More apps';
  });
});
