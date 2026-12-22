# Linux-Kernel im Vergleich

*Bachelorarbeit · TU Berlin · in Arbeit*

Arch Linux bietet mehrere Kernel an. Drei davon vergleiche ich: `stable`, den Standard, `zen` für flüssiges Arbeiten am Desktop und `realtime` für kurze, begrenzte Wartezeiten.

**Die Frage:** Wie stark verändern sich Laufzeit und Latenz einer Anwendung, wenn nur der Kernel wechselt?

## So messe ich

- Eine virtuelle Maschine, eine Anwendung (die Datenbank InfluxDB), nur der Kernel ändert sich.
- 3 Kernel × 4 Lastprofile × 3 Wiederholungen = 36 Messläufe.
- Ein Bash-Skript startet den passenden Kernel, misst und macht nach jedem Neustart von allein weiter.

Die Ergebnisse folgen nach der Abgabe.

**Werkzeuge:** Bash · Arch Linux · Docker · InfluxDB · Grafana · rtla
