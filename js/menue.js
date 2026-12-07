// Hauptmenü: Auswahl (Hover/Pfeiltasten) wechselt Farbe, Figur, Stern und Info;
// Enter/Klick öffnet die Inhaltsseite, Esc führt zurück.
(() => {
  const MENUE = {
    'ueber-mich': { farbe: '#e5191c', hell: '#ff7b6b', dunkel: '#5e0507', stern: 'ÜBER<br>MICH', wort: 'ÜBER MICH', frage: 'Wer ist das?',        antwort: 'Pavel Gagay' },
    'projekte':   { farbe: '#2fbf1f', hell: '#a6ff4d', dunkel: '#0b3f05', stern: 'MEINE<br>WERKE', wort: 'PROJEKTE', frage: 'Woran arbeite ich?', antwort: 'Ausgewählte Arbeiten' },
    'skills':     { farbe: '#f5b800', hell: '#fff27a', dunkel: '#5a4200', stern: 'SKILL<br>CHECK', wort: 'SKILLS',  frage: 'Was kann ich?',       antwort: 'Meine Statuswerte' },
    'lebenslauf': { farbe: '#1663f5', hell: '#8ab8ff', dunkel: '#04225f', stern: 'MEIN<br>WEG',    wort: 'LEBENSLAUF', frage: 'Wo war ich?',     antwort: 'Stationen & PDF' },
    'kontakt':    { farbe: '#f0287f', hell: '#ff9fcd', dunkel: '#5c0430', stern: 'SAG<br>HALLO!',  wort: 'KONTAKT', frage: 'Interesse geweckt?', antwort: 'Schreib mir' },
  };

  const wurzel = document.documentElement;
  const knoepfe = [...document.querySelectorAll('.menue button')];
  const figuren = Object.fromEntries([...document.querySelectorAll('.figur')].map(f => [f.dataset.id, f]));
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

    // Figuren: alte schiebt raus, neue federt rein
    Object.entries(figuren).forEach(([fid, f]) => {
      f.classList.toggle('aktiv', fid === id);
      f.classList.toggle('raus', fid === vorher);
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
      panel.querySelector('.zurueck').focus();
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

  waehle('ueber-mich', true);
})();
