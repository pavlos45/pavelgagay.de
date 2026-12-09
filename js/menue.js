// Ebene 1: Sterne-Schleife und Zähler 01–05 (Werte aus design/stil-regeln.md).
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  gsap.fromTo('.sterne img', { scale: 1 / 1.2544 }, { scale: 1, duration: 3.003, ease: 'none', repeat: -1 });
}

const ziffern = document.querySelectorAll('.zaehler img');
const zeige = (n) => {
  const s = String(Math.min(n, 5)).padStart(2, '0');
  // harter Schnitt wie im Video: kein Übergang
  ziffern.forEach((img, i) => { img.src = `img/zaehler/${s[i]}.png`; });
};

// Ebene 2 (js/ebene2.js) meldet jede Auswahl; der Zähler springt mit.
document.addEventListener('menue-auswahl', (e) => zeige(e.detail));

// Abschnitt in der Bildschirmmitte wählt den passenden Menüpunkt aus (und damit die Zahl).
const abschnitte = [...document.querySelectorAll('main > section')];
const io = new IntersectionObserver((eintraege) => {
  eintraege.forEach((e) => {
    if (e.isIntersecting) document.dispatchEvent(new CustomEvent('menue-waehle', { detail: abschnitte.indexOf(e.target) + 1 }));
  });
}, { rootMargin: '-50% 0px -50% 0px' });
abschnitte.forEach((a) => io.observe(a));
