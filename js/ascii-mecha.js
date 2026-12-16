// Reaktiver ASCII-Hintergrund: der eigene Mecha KRANICH-07 (img/kranich-07.svg) als Zeichenraster.
// Maus/Touch: Parallaxe, Glühen und Flackern um den Cursor, Augen folgen dem Cursor.
(() => {
  const RAMPE = ' .:-=+*#%@';
  const zeichen = (l) => RAMPE[Math.max(0, Math.min(RAMPE.length - 1, Math.round(l * (RAMPE.length - 1))))];
  console.assert(zeichen(0) === ' ' && zeichen(0.5) === '+' && zeichen(1) === '@' && zeichen(2) === '@' && zeichen(-1) === ' ', 'ASCII-Rampe kaputt');

  const CW = 9, CH = 15;                      // Zellgröße in px
  const FARBEN = ['#0f4a22', '#1f8a40', '#3dff70', '#d8ffe0'];
  const R = 11;                                // Glühradius in Zellen
  const canvas = document.getElementById('hintergrund');
  const ctx = canvas.getContext('2d');
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let cols, rows, hell, auge, augeMin, augeMax, stufe, zeichenListe;
  let tx = 0, ty = 0, zielX = 0, zielY = 0, mx = -999, my = -999, letzte = 0;

  const bild = new Image();
  bild.src = 'img/kranich-07.svg';
  bild.onload = () => { baueRaster(); ruhig ? zeichne(0) : requestAnimationFrame(schleife); };

  function baueRaster() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = `${CH - 2}px ui-monospace, Menlo, Consolas, monospace`;
    ctx.textBaseline = 'top';
    cols = Math.ceil(innerWidth / CW); rows = Math.ceil(innerHeight / CH);

    // Mecha pro Zelle einmal abtasten: ein Pixel = eine Zelle, der Browser mittelt beim Verkleinern
    const hPx = innerHeight * 0.96, wPx = hPx * 400 / 480;
    const mitte = innerWidth > 900 ? innerWidth * 0.68 : innerWidth / 2;
    const probe = document.createElement('canvas');
    probe.width = cols; probe.height = rows;
    const p = probe.getContext('2d', { willReadFrequently: true });
    p.drawImage(bild, mitte / CW - wPx / CW / 2, rows - hPx / CH, wPx / CW, hPx / CH);
    const d = p.getImageData(0, 0, cols, rows).data;

    hell = new Float32Array(cols * rows); auge = new Uint8Array(cols * rows);
    augeMin = cols; augeMax = 0;
    for (let i = 0; i < cols * rows; i++) {
      const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], a = d[i * 4 + 3] / 255;
      if (r - g > 100 && a > 0.3) { auge[i] = 1; augeMin = Math.min(augeMin, i % cols); augeMax = Math.max(augeMax, i % cols); }
      else hell[i] = ((r + g + b) / 765) * a;
    }
    stufe = new Uint8Array(cols * rows); zeichenListe = new Array(cols * rows);
  }

  function zeichne(t) {
    tx += (zielX - tx) * 0.08; ty += (zielY - ty) * 0.08;
    const band = ((t * 0.012) % (rows + 20)) - 10;   // langsam laufende Scanlinie
    const blick = augeMin + (augeMax - augeMin) * (tx + 1) / 2;

    for (let r = 0; r < rows; r++) {
      const ox = Math.round(tx * (2 + 5 * (1 - r / rows)));   // oben stärker verschoben: wirkt wie Drehung
      const sy = r - Math.round(ty * 2);
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c, sx = c - ox;
        const q = sy >= 0 && sy < rows && sx >= 0 && sx < cols ? sy * cols + sx : -1;
        let l = q >= 0 ? hell[q] : 0, s = 0, z = '';

        if (q >= 0 && auge[q]) { stufe[i] = 3; zeichenListe[i] = Math.abs(sx - blick) < 2 ? '@' : '='; continue; }
        if (l > 0 && Math.abs(r - band) < 1.5) l *= 1.35;

        const dx = c - mx, dy = (r - my) * CH / CW, dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < R) {
          const k = 1 - dist / R;
          if (l > 0.02) l += k * 0.5;
          else if (Math.random() < k * 0.12) l = 0.15;
          if (Math.random() < k * 0.3) z = RAMPE[1 + (Math.random() * (RAMPE.length - 1)) | 0];
          if (k > 0.6 && l > 0.3) s = 3;
        }
        if (l === 0 && Math.random() < 0.0015) { l = 0.1; z = RAMPE[1 + (Math.random() * 4) | 0]; }

        if (!s) s = l < 0.35 ? 0 : l < 0.7 ? 1 : 2;
        stufe[i] = s; zeichenListe[i] = z || zeichen(l);
      }
    }

    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (let s = 0; s < 4; s++) {               // pro Farbe ein Durchgang: nur 4 fillStyle-Wechsel
      ctx.fillStyle = FARBEN[s];
      for (let i = 0; i < cols * rows; i++) {
        if (stufe[i] === s && zeichenListe[i] !== ' ') ctx.fillText(zeichenListe[i], (i % cols) * CW, ((i / cols) | 0) * CH);
      }
    }
  }

  function schleife(t) {
    if (t - letzte > 33) { letzte = t; zeichne(t); }   // ~30 fps reichen und schonen den Akku
    requestAnimationFrame(schleife);
  }

  addEventListener('pointermove', (e) => {
    mx = e.clientX / CW; my = e.clientY / CH;
    zielX = e.clientX / innerWidth * 2 - 1; zielY = e.clientY / innerHeight * 2 - 1;
  });
  document.documentElement.addEventListener('pointerleave', () => { mx = my = -999; });
  // shortcut: iOS braucht für deviceorientation eine Erlaubnis-Abfrage, dort gibt es nur Touch-Glühen
  if (matchMedia('(pointer: coarse)').matches) {
    addEventListener('deviceorientation', (e) => {
      if (e.gamma == null) return;
      zielX = Math.max(-1, Math.min(1, e.gamma / 30)); zielY = Math.max(-1, Math.min(1, (e.beta - 45) / 30));
    });
  }
  let warte;
  addEventListener('resize', () => {
    cancelAnimationFrame(warte);
    warte = requestAnimationFrame(() => { if (bild.complete) { baueRaster(); if (ruhig) zeichne(0); } });
  });
})();
