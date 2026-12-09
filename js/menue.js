// Ebene 1: Sterne-Schleife und Zähler 01–05 (Werte aus design/stil-regeln.md).
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  gsap.fromTo('.sterne img', { scale: 1 }, { scale: 1.2544, duration: 3.003, ease: 'none', repeat: -1 });
}

const ziffern = document.querySelectorAll('.zaehler img');
const zeige = (n) => {
  const s = String(Math.min(n, 5)).padStart(2, '0');
  // harter Schnitt wie im Video: kein Übergang
  ziffern.forEach((img, i) => { img.src = `img/zaehler/${s[i]}.png`; });
};

// Abschnitt in der Bildschirmmitte bestimmt die Zahl.
const abschnitte = [...document.querySelectorAll('main > section')];
const io = new IntersectionObserver((eintraege) => {
  eintraege.forEach((e) => { if (e.isIntersecting) zeige(abschnitte.indexOf(e.target) + 1); });
}, { rootMargin: '-50% 0px -50% 0px' });
abschnitte.forEach((a) => io.observe(a));
