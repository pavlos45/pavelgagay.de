# Plan: Bewerbungs-Website pavelgagay.de im Persona-5-Royal-Stil

Ziel: Eine statische Portfolio-Website (HTML/CSS/JS, kein Framework) im Stil der
Persona-5-Royal-Menüs, gehostet auf GitHub Pages unter https://pavelgagay.de.

Stil-Regel: Wir übernehmen die *Formensprache* (Rot/Schwarz/Weiß, schräge Kanten,
Halbton-Raster, Collage-Typografie, schnelle Übergänge), aber **keine Original-Assets**
von Atlus/Sega (keine Logos, Spielgrafiken, Musik, Charaktere, gerippte Schriften).
Alles wird selbst gezeichnet oder kommt aus freien Quellen. Das schützt auch rechtlich,
weil die Seite für Bewerbungen öffentlich ist.

---

## Step 1 — Inhalte sammeln (Aufgabe für Pavel)
Lebenslauf-Daten, 3–6 Projekte mit Bild und Kurztext, Skills, Kontakt (E-Mail/LinkedIn/GitHub),
ein Porträtfoto, Impressum-Daten (in Deutschland Pflicht: Name, Anschrift, E-Mail).

## Step 2 — Create eigenes Git-Repository und GitHub-Repo
Der Ordner `Persona` liegt aktuell im Git-Repo des ganzen Desktops. Er braucht ein eigenes
Repo (`git init` im Ordner), sonst landen beim Push private Desktop-Dateien auf GitHub.
Neues öffentliches Repo `pavelgagay.de` unter dem Account `pavlos45` anlegen.

## Step 3 — Design-Richtung festlegen (design)
Moodboard und Design-Tokens: Farben (Rot #E5191C, Schwarz, Weiß), Schriften (freie
Google Fonts, z. B. Anton / Bebas Neue für Titel, Inter für Fließtext), Menü-Layout,
Animationsstil, Sound ja/nein. Ergebnis: eine freigegebene Skizze des Hauptmenüs.

## Step 4 — Implement das Hauptmenü im P5R-Stil
Startseite = Hauptmenü mit schrägen, versetzten Menüpunkten (Über mich, Projekte, Skills,
Lebenslauf, Kontakt). Hover/Fokus: Punkt springt heraus, roter Balken, Schriftwechsel.
Bedienbar mit Maus, Tastatur (Pfeiltasten + Enter) und Touch. Seitenwechsel mit
schrägem Wisch-Übergang.

## Step 5 — Create die Inhaltsseiten
Je eine Seite/Sektion pro Menüpunkt im gleichen Stil (Projekte als "Karten", Skills als
Statusbalken wie Social Stats, Lebenslauf als Zeitleiste, Kontakt, Impressum, Datenschutz).
Lebenslauf zusätzlich als PDF-Download.

## Step 6 — Audit Barrierefreiheit, Mobil-Ansicht und Ladezeit (review)
Lesbare Kontraste, `prefers-reduced-motion` (Animationen abschaltbar), Handy-Layout,
Bilder komprimiert, Seitentitel und Vorschaubild für LinkedIn (Open Graph).

## Step 7 — GitHub Pages und Domain einrichten
1. In GitHub: Repo → Settings → Pages → Source "Deploy from branch", Branch `main`, `/ (root)`.
2. Datei `CNAME` mit Inhalt `pavelgagay.de` ins Repo.
3. Bei INWX (DNS-Verwaltung von pavelgagay.de) eintragen:
   - A `@` → 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153
   - AAAA `@` → 2606:50c0:8000::153, 2606:50c0:8001::153, 2606:50c0:8002::153, 2606:50c0:8003::153
   - CNAME `www` → `pavlos45.github.io`
   - Vorhandene INWX-Standard-Einträge für `@`/`www` (Parking) vorher löschen.
4. GitHub → Profil-Settings → Pages → Domain verifizieren (TXT-Eintrag bei INWX), schützt vor Domain-Übernahme.
5. Nach DNS-Propagation (Minuten bis 24 h): "Enforce HTTPS" anhaken.

## Step 8 — Review und Livegang
Gesamte Seite im Browser durchklicken (Desktop + Handy), Links prüfen, dann veröffentlichen.
