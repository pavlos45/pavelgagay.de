// Screen 2: Inhalts-Panels. Klick auf einen Menüpunkt → Wort springt (ebene2.js) → harter Schnitt ins Panel.
// Die Adresse wird #abschnitt, dadurch funktionieren direkte Links und der Zurück-Knopf des Browsers.
// Schließen: Esc, „Zurück“ oder Browser-Zurück. Ohne JavaScript bleibt alles eine normale Textseite.
(() => {
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const g = !ruhig && window.gsap; // ohne GSAP oder bei reduzierter Bewegung: harte Schnitte
  const abschnitte = [...document.querySelectorAll('main > section')];
  const draussen = [document.querySelector('header'), document.querySelector('footer')];
  document.documentElement.classList.add('panels');

  // Jeden Abschnitt zum Panel umbauen: Inhalt einwickeln, Kopf mit Nummer (Zähler-Ziffern) und Erpresserbrief-Titel, Zurück.
  abschnitte.forEach((s, i) => {
    const inhalt = document.createElement('div');
    inhalt.className = 'inhalt';
    inhalt.append(...s.childNodes);

    const h = inhalt.querySelector('h2');
    const text = h.textContent.trim();
    h.textContent = '';
    h.classList.add('titel');
    h.tabIndex = -1;
    const echt = document.createElement('span');
    echt.className = 'unsichtbar';
    echt.textContent = text;
    h.append(echt, erpresserbrief(text, zufallMitSaat(11 + i))); // eigene Saat je Titel, unabhängig vom Menü

    const nummer = document.createElement('div');
    nummer.className = 'nummer';
    nummer.setAttribute('aria-hidden', 'true');
    nummer.innerHTML = `<img src="img/zaehler/0.png" alt=""><img src="img/zaehler/${i + 1}.png" alt="">`;
    const kopf = document.createElement('div');
    kopf.className = 'kopf';
    h.replaceWith(kopf);
    kopf.append(nummer, h);

    const zurueck = document.createElement('a');
    zurueck.className = 'zurueck';
    zurueck.href = '#';
    zurueck.innerHTML = '<kbd>Esc</kbd>Zurück';
    zurueck.addEventListener('click', (e) => { e.preventDefault(); schliessen(); });

    const flaeche = document.createElement('div');
    flaeche.className = 'flaeche';
    const streifen = document.createElement('div');
    streifen.className = 'streifen';

    s.classList.add('panel');
    s.append(streifen, flaeche, inhalt, zurueck);
  });

  let offen = null;
  let ausloeser = null; // Menü-Link, der das Panel geöffnet hat (Fokus kehrt dorthin zurück)
  let perKlick = false; // Panel wurde hier geöffnet → Schließen = ein Schritt zurück im Verlauf

  // Animationen im P5-Takt: kurz, hart abgebremst, mit Überschwingen.
  let lauf = null; // laufende Timeline; ein neuer Wechsel spult sie erst ans Ende
  const teile = (s) => s.querySelectorAll('.inhalt > :not(.kopf, ol), .inhalt > ol > li');

  // Rein: roter Streifen schneidet ins Bild, schwarzes Papier knallt hinterher,
  // Nummer fällt gedreht herein, Titel poppt in harten Schritten, Inhalte werden nacheinander „hingeklatscht“.
  function rein(s) {
    const titel = s.querySelector('.titel');
    return gsap.timeline()
      .fromTo(s.querySelector('.streifen'), { xPercent: 120, skewX: -20 }, { xPercent: 0, skewX: 0, duration: .16, ease: 'power4.out' }, 0)
      .fromTo(s.querySelector('.flaeche'), { xPercent: 110, skewX: -14 }, { xPercent: 0, skewX: 0, duration: .26, ease: 'back.out(1.3)' }, .04)
      .from(s.querySelector('.nummer'), { scale: 2.4, rotation: -50, autoAlpha: 0, duration: .24, ease: 'back.out(2.2)' }, .16)
      // Pop wie die Menü-Auswahl im Video (1 Frame ≈ 33 ms): 1.3 → 1.45 → 1.15 → 1
      .set(titel, { opacity: 0 }, 0) // opacity statt autoAlpha: der Titel hat den Fokus und darf nicht unsichtbar werden
      .set(titel, { opacity: 1, scale: 1.3 }, .2)
      .set(titel, { scale: 1.45 }, .233)
      .set(titel, { scale: 1.15 }, .266)
      .set(titel, { scale: 1 }, .333)
      .from(teile(s), { x: 110, rotation: 9, autoAlpha: 0, duration: .28, ease: 'back.out(1.7)', stagger: .045 }, .24)
      .from(s.querySelector('.zurueck'), { x: 200, skewX: -25, duration: .22, ease: 'power4.out' }, .3);
  }

  // Raus: Inhalte reißen nach rechts weg, Papier und Streifen hinterher. Danach Props löschen, damit „rein“ sauber startet.
  function raus(s, fertig) {
    const alle = [...teile(s), s.querySelector('.kopf'), s.querySelector('.zurueck')];
    return gsap.timeline({ onComplete: () => { gsap.set(alle, { clearProps: 'transform,opacity,visibility' });
      gsap.set(s.querySelectorAll('.flaeche, .streifen'), { clearProps: 'transform' }); fertig(); } })
      .to(alle, { x: 140, autoAlpha: 0, duration: .14, ease: 'power2.in', stagger: .012 }, 0)
      .to(s.querySelector('.flaeche'), { xPercent: 110, skewX: -14, duration: .2, ease: 'power4.in' }, .07)
      .to(s.querySelector('.streifen'), { xPercent: 120, skewX: -20, duration: .16, ease: 'power4.in' }, .15);
  }

  // Menü springt zurück: Einträge schnappen gekippt von links herein. Echte Liste und schwarzer Schatten
  // (ul.schatten aus ebene2.js) bekommen je Zeile dieselbe Verzögerung, damit der Hintergrund mitläuft.
  function menueRein() {
    const zeile = (el) => [...el.parentNode.children].indexOf(el);
    gsap.fromTo('.menue li', { x: -160, skewX: -30, opacity: 0 }, { x: 0, skewX: 0, opacity: 1, duration: .3, ease: 'back.out(2)',
      stagger: (i, el) => zeile(el) * .05, clearProps: 'transform,opacity' }); // nur opacity: versteckte Links könnten keinen Fokus bekommen
  }

  // Zustand aus der Adresse: #abschnitt = Panel offen, sonst Menü.
  function zeige() {
    const s = abschnitte.find((a) => '#' + a.id === location.hash) || null;
    if (s === offen) return;
    if (lauf) { lauf.progress(1).kill(); lauf = null; }
    const alt = offen;
    offen = s;
    document.body.classList.toggle('panel-offen', !!s);
    draussen.forEach((el) => { if (el) el.inert = !!s; }); // Tastatur bleibt im Panel
    if (s) {
      if (alt) alt.classList.remove('offen'); // Panel → Panel (nur per Adresse): ohne Abgang
      s.classList.add('offen');
      s.scrollTop = 0;
      s.querySelector('.titel').focus({ preventScroll: true });
      if (g) lauf = rein(s);
    } else {
      perKlick = false;
      const fertig = () => {
        alt.classList.remove('offen');
        if (g) menueRein();
        if (ausloeser) ausloeser.focus({ preventScroll: true });
      };
      if (g) { gsap.set('.menue li', { opacity: 0 }); lauf = raus(alt, fertig); } else fertig(); // Menü erst nach dem Abgang zeigen
    }
  }

  function schliessen() {
    if (!offen) return;
    if (perKlick) history.back(); // löst hashchange → zeige() aus
    else { history.replaceState(null, '', location.pathname + location.search); zeige(); }
  }

  // Menü-Links: erst den Sprung des Wortes zeigen, dann hart ins Panel schneiden.
  document.querySelectorAll('.menue a').forEach((a) => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      ausloeser = a;
      setTimeout(() => { perKlick = true; location.hash = a.hash; }, ruhig ? 0 : 230);
    });
  });

  addEventListener('hashchange', zeige);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') schliessen(); });
  zeige(); // direkter Link wie /#projekte öffnet das Panel sofort

  // Auftakt beim Laden (nur ohne offenes Panel): Menü schnappt herein, Zähler fällt dazu, Name schiebt sich rein.
  // Sofort verstecken (kein Aufblitzen), losgehen erst nach den Schriften: ebene2.js misst dann die Menübreite
  // (einpassen) und darf keine verschobenen Zeilen sehen.
  if (g && !offen) {
    gsap.set('.menue li', { opacity: 0 });
    gsap.set('.zaehler, header > h1', { autoAlpha: 0 });
    document.fonts.ready.then(() => {
      menueRein();
      gsap.fromTo('.zaehler', { y: -120, rotation: 25, autoAlpha: 0 }, { y: 0, rotation: -4, autoAlpha: 1, duration: .35,
        ease: 'back.out(1.8)', delay: .2, clearProps: 'transform,opacity,visibility' });
      gsap.fromTo('header > h1', { x: -220, skewX: 20, autoAlpha: 0 }, { x: 0, skewX: 0, autoAlpha: 1, duration: .3,
        ease: 'power4.out', stagger: .06, delay: .1, clearProps: 'transform,opacity,visibility' });
    });
  }
})();
