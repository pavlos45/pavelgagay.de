// Hauptmenü: Auswahl (Hover/Pfeiltasten) wechselt Farbe, Figur, Stern und Info;
// Enter/Klick öffnet die Inhaltsseite, Esc führt zurück.
(() => {
  const MENUE = {
    'ueber-mich': { farbe: '#e5191c', hell: '#ff7b6b', dunkel: '#5e0507', stern: 'ÜBER<br>MICH', wort: 'ÜBER MICH', frage: 'Wer ist das?',        antwort: 'Pavel Gagay' },
    'projekte':   { farbe: '#2fbf1f', hell: '#a6ff4d', dunkel: '#0b3f05', stern: 'MEINE<br>WERKE', wort: 'PROJEKTE', frage: 'Woran arbeite ich?', antwort: 'Ausgewählte Arbeiten' },
    'skills':     { farbe: '#f5b800', hell: '#fff27a', dunkel: '#5a4200', stern: 'SKILL<br>CHECK', wort: 'SKILLS',  frage: 'Was kann ich?',       antwort: 'Mein Werkzeugkasten' },
    'lebenslauf': { farbe: '#0fa3c4', hell: '#8ff0ff', dunkel: '#033a48', stern: 'MEIN<br>WEG',    wort: 'LEBENSLAUF', frage: 'Wo war ich?',     antwort: 'Stationen & PDF' },
    'kontakt':    { farbe: '#f0287f', hell: '#ff9fcd', dunkel: '#5c0430', stern: 'SAG<br>HALLO!',  wort: 'KONTAKT', frage: 'Interesse geweckt?', antwort: 'Schreib mir' },
  };

  const wurzel = document.documentElement;
  const knoepfe = [...document.querySelectorAll('.menue button')];

  // ---------- Menüeinträge als Erpresserbrief: jeder Buchstabe eigene Schrift, Größe, Lage ----------
  const BRIEF_SCHRIFTEN = ['"Playfair Display"', '"Alfa Slab One"', '"Archivo Black"', '"Abril Fatface"', 'Anton', '"Bebas Neue"'];
  let briefSaat = 7;
  const briefZufall = () => (briefSaat = (briefSaat * 9301 + 49297) % 233280) / 233280;  // immer gleich
  // Baut aus einem Text ausgeschnittene Buchstaben; der echte Text bleibt für Screenreader erhalten
  function erpresserbrief(text) {
    const woerter = document.createElement('span');
    woerter.className = 'woerter';
    woerter.setAttribute('aria-hidden', 'true');
    [...text].forEach((z, i) => {
      const b = document.createElement('span');
      if (z === ' ') { b.style.width = '.28em'; b.style.display = 'inline-block'; woerter.append(b); return; }
      b.className = 'bs';
      // klein nur bei gut lesbaren Buchstaben (kleines l, i, b … wirkt in schmalen Schriften wie I)
      const gross = i === 0 || !'aceorstnmuk'.includes(z.toLowerCase()) || briefZufall() < 0.45;
      b.textContent = gross ? z.toLocaleUpperCase('de') : z.toLocaleLowerCase('de');
      const schrift = BRIEF_SCHRIFTEN[Math.floor(briefZufall() * BRIEF_SCHRIFTEN.length)];
      b.style.fontFamily = schrift;
      if (schrift === '"Playfair Display"') b.style.fontWeight = 900;
      if (briefZufall() < 0.22 && i > 0) b.classList.add('kasten');
      b.style.setProperty('--ds', (0.84 + briefZufall() * 0.34).toFixed(2));
      b.style.setProperty('--dr', (briefZufall() * 16 - 8).toFixed(1) + 'deg');
      b.style.setProperty('--dy', (briefZufall() * 0.12 - 0.06).toFixed(2) + 'em');
      b.style.setProperty('--i', i);
      woerter.append(b);
    });
    return woerter;
  }
  knoepfe.forEach(k => {
    const text = k.querySelector('.text').textContent;
    k.setAttribute('aria-label', text);
    k.style.setProperty('--neig', (briefZufall() * 6 - 3).toFixed(1) + 'deg');
    k.append(erpresserbrief(text));
  });
  // Seitentitel und Abschnittsüberschriften der Inhaltsseiten im selben Stil
  document.querySelectorAll('.karte > h2, .karte > h3').forEach(h => {
    const knoten = [...h.childNodes].find(n => n.nodeType === 3 && n.textContent.trim());
    if (!knoten) return;
    const text = knoten.textContent.trim();
    const echt = document.createElement('span');
    echt.className = 'unsichtbar'; echt.textContent = text;
    h.classList.add('brief');
    h.insertBefore(echt, knoten);
    h.insertBefore(erpresserbrief(text), knoten);
    knoten.remove();
  });
  const figur = document.querySelector('.figur');
  const collage = document.querySelector('.collage');
  const wisch = document.querySelector('.wisch');
  const blitz = document.querySelector('.blitz');
  const wort = document.querySelector('.riesenwort');
  const stern = document.querySelector('.stern');
  const sternText = document.querySelector('.stern-text');
  const info = document.querySelector('.info');
  const frage = document.querySelector('.frage');
  const antwort = document.querySelector('.antwort');
  const uebergang = document.querySelector('.uebergang');
  const wenigBewegung = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let aktuell = null;
  let offen = null;
  let farbTimer = 0;
  let ruckTimer = 0;

  // Animation neu starten, auch wenn die Klasse schon gesetzt war
  const neuStarten = (el, klasse) => { el.classList.remove(klasse); void el.offsetWidth; el.classList.add(klasse); };

  const setzeFarben = id => {
    const m = MENUE[id];
    wurzel.style.setProperty('--farbe', m.farbe);
    wurzel.style.setProperty('--hell', m.hell);
    wurzel.style.setProperty('--dunkel', m.dunkel);
  };

  function waehle(id, sofort = false) {
    if (id === aktuell) return;
    const vorher = aktuell;
    aktuell = id;
    const m = MENUE[id];

    knoepfe.forEach(k => {
      const ja = k.dataset.id === id;
      k.classList.toggle('aktiv', ja);
      if (ja) k.setAttribute('aria-current', 'true'); else k.removeAttribute('aria-current');
    });

    wort.textContent = m.wort;
    sternText.innerHTML = m.stern;
    frage.textContent = m.frage;
    antwort.textContent = m.antwort;

    clearTimeout(farbTimer);
    if (sofort || wenigBewegung) { setzeFarben(id); return; }

    neuStarten(wort, 'neu');
    neuStarten(stern, 'neu');
    neuStarten(info, 'neu');
    neuStarten(blitz, 'laeuft');
    if (vorher) {
      neuStarten(figur, 'hops');
      // Collage ruckt kurz, danach laufen Schweben/Drehen/Funkeln weiter
      neuStarten(collage, 'ruck');
      clearTimeout(ruckTimer);
      ruckTimer = setTimeout(() => collage.classList.remove('ruck'), 750);
    }
    wisch.style.setProperty('--neu', m.farbe);
    neuStarten(wisch, 'laeuft');
    farbTimer = setTimeout(() => { setzeFarben(id); wisch.classList.remove('laeuft'); }, 280);
  }

  function oeffne(id) {
    const panel = document.getElementById('panel-' + id);
    const knopf = knoepfe.find(k => k.dataset.id === id);
    waehle(id, true);
    offen = id;
    neuStarten(knopf, 'gewaehlt');

    const zeigen = () => {
      panel.hidden = false;
      panel.scrollTop = 0;
      panel.querySelector('.zurueck').focus({ preventScroll: true });
    };
    if (wenigBewegung) { zeigen(); return; }

    // schwarzer Stern wächst vom gewählten Menüpunkt aus über den Bildschirm
    const r = knopf.getBoundingClientRect();
    uebergang.style.left = (r.left + r.width / 2 - 100) + 'px';
    uebergang.style.top = (r.top + r.height / 2 - 100) + 'px';
    uebergang.classList.remove('zu');
    setTimeout(() => neuStarten(uebergang, 'laeuft'), 140);
    setTimeout(() => { zeigen(); uebergang.classList.remove('laeuft'); }, 600);
  }

  function schliesse() {
    if (!offen) return;
    const panel = document.getElementById('panel-' + offen);
    const knopf = knoepfe.find(k => k.dataset.id === offen);
    offen = null;
    panel.hidden = true;
    knopf.focus();
    if (!wenigBewegung) neuStarten(uebergang, 'zu');
  }

  knoepfe.forEach((k, i) => {
    k.addEventListener('mouseenter', () => waehle(k.dataset.id));
    k.addEventListener('focus', () => waehle(k.dataset.id));
    k.addEventListener('click', () => oeffne(k.dataset.id));
    k.addEventListener('keydown', e => {
      const schritt = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (!schritt) return;
      e.preventDefault();
      knoepfe[(i + schritt + knoepfe.length) % knoepfe.length].focus();
    });
  });

  document.querySelectorAll('.zurueck').forEach(z => z.addEventListener('click', schliesse));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') schliesse();
    // Pfeiltasten funktionieren auch, wenn noch nichts fokussiert ist
    if (!offen && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && !knoepfe.includes(document.activeElement)) {
      e.preventDefault();
      knoepfe.find(k => k.dataset.id === aktuell).focus();
    }
  });

  // ---------- Collage im Hintergrund ----------
  // Feste Komposition (nicht zufällig), damit sie bei jedem Besuch gleich gut aussieht.
  // x/y in % des Bildschirms, g = Größe, r = Drehung, d = Dauer, v = Verzögerung
  const TEILE = [
    { art: 'kranz dreht', x: 50, y: -12, g: '62vh', r: 0,   d: '90s' },
    { art: 'kranz', x: 74, y: 44, g: '46vh', r: 12, f: 'var(--schwarz)' },
    { art: 'kranz dreht', x: 36, y: 58, g: '30vh', r: 0, f: 'var(--hell)', d: '50s' },
    { art: 'raster schweben', x: 66, y: 18, g: '44vh', d: '9s' },
    { art: 'raster schweben', x: 88, y: 64, g: '26vh', d: '7s', v: '-3s' },
    { art: 'band streifen', x: 44, y: -2, b: '64vw', h: '7vh', r: -9 },
    { art: 'band schach', x: 58, y: 91, b: '52vw', h: '5vh', r: 6 },
    { art: 'band farbe', x: 84, y: 6, b: '30vw', h: '4vh', r: 72 },
    { art: 'splitter schweben', x: 40, y: 34, g: '9vh', r: 20, d: '6s' },
    { art: 'splitter schweben', x: 93, y: 34, g: '12vh', r: 200, f: 'var(--schwarz)', d: '8s', v: '-2s' },
    { art: 'splitter schweben', x: 55, y: 80, g: '7vh', r: 120, f: 'var(--hell)', d: '5s' },
    { art: 'schnipsel schweben', x: 52, y: 6, g: 'clamp(18px, 2.4vw, 40px)', r: -8, text: 'SIEH HIN!', d: '8s' },
    { art: 'schnipsel dunkel schweben', x: 88, y: 26, g: 'clamp(16px, 2vw, 34px)', r: 9, text: 'HIRE ME', d: '6s', v: '-2s' },
    { art: 'schnipsel schweben', x: 42, y: 15, g: 'clamp(14px, 1.7vw, 28px)', r: -5, text: 'PORTFOLIO 2026', d: '7s', v: '-4s' },
    { art: 'schnipsel dunkel schweben', x: 24, y: 7, g: 'clamp(14px, 1.6vw, 26px)', r: 7, text: 'NEUGIERIG?', d: '9s' },
    { art: 'schnipsel schweben', x: 31, y: 95, g: 'clamp(14px, 1.6vw, 26px)', r: -14, text: '★ PAVEL ★', d: '6s', v: '-1s' },
    { art: 'stern5 funkelt', x: 44, y: 46, g: '6vh', r: 10 },
    { art: 'stern5 funkelt', x: 63, y: 4, g: '4vh', r: -12, f: 'var(--hell)', v: '-.6s' },
    { art: 'stern5 funkelt', x: 95, y: 10, g: '7vh', r: 14, v: '-1.2s' },
    { art: 'stern5 funkelt', x: 71, y: 70, g: '3.5vh', r: 0, f: 'var(--schwarz)', v: '-.3s' },
    { art: 'stern5 funkelt', x: 49, y: 88, g: '5vh', r: -20, f: 'var(--hell)', v: '-1.8s' },
    { art: 'stern5 funkelt', x: 86, y: 92, g: '4.5vh', r: 8, v: '-.9s' },
    { art: 'stern5 funkelt', x: 58, y: 30, g: '3vh', r: 25, f: 'var(--schwarz)', v: '-1.4s' },
    { art: 'stern5 funkelt', x: 98, y: 76, g: '5vh', r: -6, f: 'var(--hell)', v: '-.2s' },
  ];
  const SCHRIFTEN = ['Anton', '"Archivo Black"', '"Playfair Display"', '"Special Elite"', '"Bebas Neue"', 'Inter'];
  const STILE = [['#0b0b0b', '#f7f4ee'], ['#f7f4ee', '#0b0b0b'], ['var(--farbe)', '#f7f4ee'], ['#f7f4ee', 'var(--farbe)']];
  let saat = 11;
  const zufall = () => (saat = (saat * 9301 + 49297) % 233280) / 233280;  // immer gleiche Folge

  TEILE.forEach((t, i) => {
    const el = document.createElement('div');
    el.className = t.art;
    const s = el.style;
    s.setProperty('--x', t.x + '%'); s.setProperty('--y', t.y + '%');
    s.setProperty('--r', (t.r || 0) + 'deg'); s.setProperty('--s', (i * 0.015).toFixed(3) + 's');
    if (t.g) s.setProperty('--g', t.g);
    if (t.b) s.setProperty('--b', t.b);
    if (t.h) s.setProperty('--h', t.h);
    if (t.f) s.setProperty('--f', t.f);
    if (t.d) s.setProperty('--d', t.d);
    if (t.v) s.setProperty('--v', t.v);
    if (t.text) {
      for (const z of t.text) {
        const b = document.createElement('span');
        if (z === ' ') { b.innerHTML = '&nbsp;'; el.append(b); continue; }
        const [hg, vg] = STILE[Math.floor(zufall() * STILE.length)];
        b.className = 'buchstabe';
        b.textContent = z;
        b.style.fontFamily = SCHRIFTEN[Math.floor(zufall() * SCHRIFTEN.length)];
        b.style.background = hg; b.style.color = vg;
        b.style.transform = `rotate(${(zufall() * 12 - 6).toFixed(1)}deg)`;
        el.append(b);
      }
    }
    collage.append(el);
  });



  waehle('ueber-mich', true);
})();
