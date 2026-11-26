// The OBS browser source. A TS string rather than page.html, since tsc doesn't
// copy .html files to dist/ (the same reason the migrations are in TS).
// Every URL is relative, so it works behind nginx's /paraclete/ prefix too.
export const PAGE = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>Paraclete overlay</title>
<style>
  html, body { margin: 0; width: 100%; height: 100%; background: transparent; overflow: hidden; }
  img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; display: none; }
</style>
</head>
<body>
<img alt="">
<script>
(function () {
  var q = '?key=' + encodeURIComponent(new URLSearchParams(location.search).get('key') || '');
  var img = document.querySelector('img');
  var queue = [];
  var playing = false;
  var MAX_MS = 60000; // a stuck sound never holds up the queue longer than this

  function media(name) { return 'overlay/media/' + encodeURIComponent(name) + q; }

  // Alerts play one at a time: the image shows while the sound plays, or for
  // durationMs when there's no sound (or it fails to play).
  function playNext() {
    var a = queue.shift();
    if (!a) { playing = false; return; }
    playing = true;
    var done = false;
    var timer;
    var audio = null;

    function finish() {
      if (done) return;
      done = true;
      clearTimeout(timer);
      img.style.display = 'none';
      img.removeAttribute('src');
      if (audio) { audio.onended = audio.onerror = null; audio.pause(); }
      setTimeout(playNext, 250);
    }
    function soundFailed() { clearTimeout(timer); timer = setTimeout(finish, a.durationMs); }

    if (a.image) {
      img.onload = function () { if (!done) img.style.display = 'block'; };
      img.src = media(a.image);
    }
    if (a.sound) {
      audio = new Audio(media(a.sound));
      audio.volume = a.volume / 100;
      audio.onended = finish;
      audio.onerror = soundFailed;
      timer = setTimeout(finish, MAX_MS);
      audio.play().catch(soundFailed);
    } else {
      timer = setTimeout(finish, a.durationMs);
    }
  }

  // EventSource retries dropped connections itself, but gives up for good on a
  // non-200 answer (e.g. nginx's 502 while the bot restarts), so start over.
  function connect() {
    var events = new EventSource('overlay/events' + q);
    events.onmessage = function (e) {
      queue.push(JSON.parse(e.data));
      if (!playing) playNext();
    };
    events.onerror = function () {
      if (events.readyState === EventSource.CLOSED) setTimeout(connect, 5000);
    };
  }
  connect();
})();
</script>
</body>
</html>
`;
