// Hauptmenü: Auswahl (Hover/Pfeiltasten) wechselt Farbe und Figur;
// Enter/Klick öffnet die Inhaltsseite, Esc führt zurück.
(() => {
  const MENUE = {
    'ueber-mich': { farbe: '#e5191c', hell: '#ff7b6b', dunkel: '#5e0507' },
    'projekte':   { farbe: '#2fbf1f', hell: '#a6ff4d', dunkel: '#0b3f05' },
    'skills':     { farbe: '#f5b800', hell: '#fff27a', dunkel: '#5a4200' },
    'lebenslauf': { farbe: '#0fa3c4', hell: '#8ff0ff', dunkel: '#033a48' },
    'kontakt':    { farbe: '#f0287f', hell: '#ff9fcd', dunkel: '#5c0430' },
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
  const uebergang = document.querySelector('.uebergang');
  const buehne = document.getElementById('buehne');
  const fusszeile = document.querySelector('.fusszeile');
  // Offene Inhaltsseite verhält sich wie ein Dialog: alles dahinter ist für Tastatur und Screenreader gesperrt
  const sperreHintergrund = an => { buehne.inert = an; fusszeile.inert = an; };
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


    clearTimeout(farbTimer);
    if (sofort || wenigBewegung) { setzeFarben(id); return; }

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
      sperreHintergrund(true);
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
    sperreHintergrund(false);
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
  // Alle bewegten Teile liegen im rechten Segment (.lebendig); links bleibt alles ruhig.
  const TEILE = [
    { art: 'kranz dreht', x: 47, y: -14, g: '64vh', r: 0, f: 'var(--farbe)', d: '90s' },
    // großer Stern füllt die leere Ecke unten rechts, wo die Figur abgeschnitten ist
    { art: 'kranz dreht', x: 75, y: 62, g: '52vh', r: 12, f: 'var(--hell)', d: '60s' },
    { art: 'kranz dreht', x: 54, y: 70, g: '22vh', r: 0, f: 'var(--weiss)', d: '40s' },
    { art: 'raster schweben', x: 66, y: 16, g: '40vh', d: '9s' },
    { art: 'raster schweben', x: 86, y: 62, g: '26vh', d: '7s', v: '-3s' },
    { art: 'splitter schweben', x: 53, y: 36, g: '9vh', r: 20, f: 'var(--hell)', d: '6s' },
    { art: 'splitter schweben', x: 92, y: 30, g: '12vh', r: 200, f: 'var(--weiss)', d: '8s', v: '-2s' },
    { art: 'splitter schweben', x: 70, y: 84, g: '7vh', r: 120, f: 'var(--hell)', d: '5s' },
    { art: 'stern5 funkelt', x: 60, y: 5, g: '4.5vh', r: -12, f: 'var(--hell)', v: '-.6s' },
    { art: 'stern5 funkelt', x: 94, y: 9, g: '7vh', r: 14, v: '-1.2s' },
    { art: 'stern5 funkelt', x: 72, y: 72, g: '3.5vh', r: 0, f: 'var(--farbe)', v: '-.3s' },
    { art: 'stern5 funkelt', x: 66, y: 90, g: '5vh', r: -20, f: 'var(--hell)', v: '-1.8s' },
    { art: 'stern5 funkelt', x: 88, y: 91, g: '4.5vh', r: 8, v: '-.9s' },
    { art: 'stern5 funkelt', x: 56, y: 26, g: '3vh', r: 25, f: 'var(--farbe)', v: '-1.4s' },
    { art: 'stern5 funkelt', x: 97, y: 74, g: '5vh', r: -6, f: 'var(--hell)', v: '-.2s' },
    { art: 'stern5 funkelt', x: 55, y: 52, g: '5vh', r: 10, v: '-2s' },
  ];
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
    collage.append(el);
  });



  // Figur folgt der Maus ganz leicht (Parallaxe, nur mit Maus und ohne „weniger Bewegung“)
  if (!wenigBewegung && matchMedia('(pointer: fine)').matches) {
    let rahmen = 0;
    addEventListener('pointermove', e => {
      cancelAnimationFrame(rahmen);
      rahmen = requestAnimationFrame(() => {
        const x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5;
        figur.style.setProperty('--px', (x * -20).toFixed(1) + 'px');
        figur.style.setProperty('--py', (y * -12).toFixed(1) + 'px');
      });
    });
  }

  // Bei "weniger Bewegung" stehen auch die ASCII-Videos still
  if (wenigBewegung) document.querySelectorAll('video').forEach(v => { v.removeAttribute('autoplay'); v.pause(); });

  waehle('ueber-mich', true);
})();
