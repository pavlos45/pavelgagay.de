// Mini-Desktop: Fenster öffnen, verschieben, minimieren, schließen; Taskleiste und Uhr.
(() => {
  const mobil = matchMedia('(max-width: 700px)');
  const aufgaben = document.getElementById('aufgaben');
  const offen = [];            // offene Fenster in Öffnungsreihenfolge (auch minimierte)
  let z = 10, versatz = 0;

  const aktives = () => document.querySelector('.fenster.aktiv:not([hidden])');

  function fokus(f) {
    f.style.zIndex = ++z;
    document.querySelectorAll('.fenster').forEach((x) => x.classList.toggle('aktiv', x === f));
    leiste();
  }

  function oeffnen(id) {
    const f = document.getElementById(id);
    if (!offen.includes(f)) {
      offen.push(f);
      if (!mobil.matches) {
        f.style.left = Math.min(150 + versatz * 30, innerWidth - 320) + 'px';
        f.style.top = 50 + versatz * 30 + 'px';
        versatz = (versatz + 1) % 6;
      }
    }
    f.hidden = false;
    fokus(f);
    f.querySelector('h2').focus();
  }

  function schliessen(f) {
    f.hidden = true; f.classList.remove('aktiv');
    offen.splice(offen.indexOf(f), 1);
    leiste();
    document.querySelector(`[data-oeffne="${f.id}"]`).focus();
  }

  function minimieren(f) {
    f.hidden = true; f.classList.remove('aktiv');
    leiste();
    aufgaben.querySelector(`[data-fenster="${f.id}"]`)?.focus();
  }

  function leiste() {
    aufgaben.replaceChildren(...offen.map((f) => {
      const b = document.createElement('button');
      b.textContent = f.querySelector('h2').textContent;
      b.dataset.fenster = f.id;
      b.setAttribute('aria-pressed', String(!f.hidden && f.classList.contains('aktiv')));
      b.onclick = () => (!f.hidden && f.classList.contains('aktiv') ? minimieren(f) : oeffnen(f.id));
      return b;
    }));
  }

  document.querySelectorAll('[data-oeffne]').forEach((b) => (b.onclick = () => oeffnen(b.dataset.oeffne)));

  document.querySelectorAll('.fenster').forEach((f) => {
    f.querySelector('.zu').onclick = () => schliessen(f);
    f.querySelector('.min').onclick = () => minimieren(f);
    f.addEventListener('pointerdown', () => fokus(f));

    const kopf = f.querySelector('.kopf');
    kopf.addEventListener('pointerdown', (e) => {
      if (mobil.matches || e.target.closest('button')) return;
      const ox = e.clientX - f.offsetLeft, oy = e.clientY - f.offsetTop;
      kopf.setPointerCapture(e.pointerId);
      kopf.onpointermove = (m) => {
        // im Bildschirm halten, damit die Titelleiste immer greifbar bleibt
        f.style.left = Math.max(-f.offsetWidth + 80, Math.min(innerWidth - 80, m.clientX - ox)) + 'px';
        f.style.top = Math.max(0, Math.min(innerHeight - 80, m.clientY - oy)) + 'px';
      };
      kopf.onpointerup = () => (kopf.onpointermove = kopf.onpointerup = null);
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const f = document.activeElement.closest('.fenster') || aktives();
    if (f) schliessen(f);
  });

  const uhr = document.getElementById('uhr');
  const tick = () => {
    const d = new Date();
    uhr.textContent = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    uhr.dateTime = d.toISOString();
  };
  tick(); setInterval(tick, 10000);

  if (!mobil.matches) oeffnen('ueber-mich');
})();
