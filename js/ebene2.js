// Ebene 2: Erpresserbrief-Hauptmenü. Baut jeden Menü-Link aus Buchstaben in wechselnden Schriften auf
// (immer gleich, fester Zufall), markiert den gewählten Punkt (Hover, Fokus, Pfeiltasten) und lässt ihn beim Klick springen.
// Ereignisse: "menue-auswahl" (detail 1–5) bei jeder Auswahl, "menue-gewaehlt" (detail = href) beim Klick.
// Von außen auswählen: document.dispatchEvent(new CustomEvent('menue-waehle', { detail: 1–5 })).
// Fester Zufall: gleiche Saat → bei jedem Laden derselbe Buchstaben-Mix.
const zufallMitSaat = (saat) => () => (saat = (saat * 9301 + 49297) % 233280) / 233280;

// Baut ein Wort aus Erpresserbrief-Buchstaben (span.woerter mit span.bs). Auch für die Panel-Titel (js/panels.js).
function erpresserbrief(text, zufall) {
  const SCHRIFTEN = ['"Playfair Display"', '"Alfa Slab One"', '"Archivo Black"', '"Abril Fatface"', 'Anton', '"Bebas Neue"'];
  const woerter = document.createElement('span');
  woerter.className = 'woerter';
  woerter.setAttribute('aria-hidden', 'true');
  [...text].forEach((z, i) => {
    const b = document.createElement('span');
    if (z === ' ') { b.style.width = '.28em'; b.style.display = 'inline-block'; woerter.append(b); return; }
    b.className = 'bs';
    // klein nur bei gut lesbaren Buchstaben (kleines l, i, b … wirkt in schmalen Schriften wie I)
    const gross = i === 0 || !'aceorstnmuk'.includes(z.toLowerCase()) || zufall() < 0.45;
    b.textContent = gross ? z.toLocaleUpperCase('de') : z.toLocaleLowerCase('de');
    const schrift = SCHRIFTEN[Math.floor(zufall() * SCHRIFTEN.length)];
    b.style.fontFamily = schrift;
    if (schrift === '"Playfair Display"') b.style.fontWeight = 900;
    if (zufall() < 0.22 && i > 0) b.classList.add('kasten');
    // halb so starkes Springen wie früher (Nutzerwunsch: ruhiger)
    b.style.setProperty('--ds', (0.92 + zufall() * 0.17).toFixed(2));
    b.style.setProperty('--dr', (zufall() * 8 - 4).toFixed(1) + 'deg');
    b.style.setProperty('--dy', (zufall() * 0.06 - 0.03).toFixed(3) + 'em');
    b.style.setProperty('--i', i);
    woerter.append(b);
  });
  return woerter;
}

(() => {
  const knoepfe = [...document.querySelectorAll('.menue a')];
  const zufall = zufallMitSaat(7);

  knoepfe.forEach(k => {
    const text = k.querySelector('.text').textContent;
    k.setAttribute('aria-label', text);
    zufall(); // früher zufällige Wortneigung (jetzt gerade); Aufruf bleibt, damit der Buchstaben-Mix gleich bleibt
    k.append(erpresserbrief(text, zufall));
  });

  // Gemeinsamer schwarzer Hintergrund: stumme Kopie der Liste dahinter (Färbung per CSS, ul.schatten).
  // Ihre Buttons bekommen dieselben Klassen wie die echten, damit Hover-Sprung und Animation deckungsgleich bleiben.
  const liste = document.querySelector('.menue ul');
  const schatten = liste.cloneNode(true);
  schatten.classList.add('schatten');
  schatten.inert = true;
  schatten.setAttribute('aria-hidden', 'true');
  liste.before(schatten);
  const zwillinge = [...schatten.querySelectorAll('a')];

  // Zu schmale Fenster (Handy im Hochformat): Menü um seine Mitte verkleinern, bis es mit Rand ganz ins Bild passt.
  const menue = document.querySelector('.menue');
  menue.classList.add('bereit'); // erst jetzt den echten Linktext ausblenden
  const einpassen = () => {
    menue.style.setProperty('--zoom', 1);
    const rs = zwillinge.map(b => b.getBoundingClientRect());
    const breite = Math.max(...rs.map(r => r.right)) - Math.min(...rs.map(r => r.left));
    menue.style.setProperty('--zoom', Math.min(1, innerWidth * 0.92 / breite).toFixed(3));
  };
  document.fonts.ready.then(einpassen);
  addEventListener('resize', einpassen);

  const neuStarten = (el, klasse) => { el.classList.remove(klasse); void el.offsetWidth; el.classList.add(klasse); };
  // Meldet jede Auswahl als "menue-auswahl" (detail = 1–5), z. B. für den Zähler aus Ebene 1.
  const waehle = knopf => {
    knoepfe.forEach((k, i) => {
      k.classList.toggle('aktiv', k === knopf);
      zwillinge[i].classList.toggle('aktiv', k === knopf);
      if (k === knopf) k.setAttribute('aria-current', 'true'); else k.removeAttribute('aria-current');
    });
    knopf.dispatchEvent(new CustomEvent('menue-auswahl', { bubbles: true, detail: knoepfe.indexOf(knopf) + 1 }));
  };

  knoepfe.forEach((k, i) => {
    k.addEventListener('mouseenter', () => waehle(k));
    k.addEventListener('focus', () => waehle(k));
    k.addEventListener('click', () => {
      neuStarten(k, 'gewaehlt');
      neuStarten(zwillinge[i], 'gewaehlt');
      k.dispatchEvent(new CustomEvent('menue-gewaehlt', { bubbles: true, detail: k.getAttribute('href') }));
    });
    k.addEventListener('keydown', e => {
      const schritt = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (!schritt) return;
      e.preventDefault();
      knoepfe[(i + schritt + knoepfe.length) % knoepfe.length].focus();
    });
  });
  document.addEventListener('menue-waehle', e => { if (knoepfe[e.detail - 1]) waehle(knoepfe[e.detail - 1]); });
  if (knoepfe[0]) waehle(knoepfe[0]);
})();
