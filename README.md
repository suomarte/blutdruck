# Blutdruckmessung

Die reine Frontend-Anwendung führt durch drei Blutdruckmessungen mit einem vorhandenen Oberarm-Blutdruckmessgerät. Die Messwerte können manuell oder optional per lokaler Spracheingabe eingegeben werden. Die Anwendung stellt keine Diagnose und ersetzt keine ärztliche Beratung.

## Status

Eine erste ausführbare Version ist umgesetzt. Sie läuft vollständig im Browser, verarbeitet Messwerte nur im Arbeitsspeicher und benötigt kein Backend.

Die Landingpage und die Anwendung werden nach jedem Push auf `main` gemeinsam über GitHub Pages veröffentlicht. Die Startadresse öffnet direkt die Anwendung:

- Anwendung: <https://suomarte.github.io/blutdruck/>
- App: <https://suomarte.github.io/blutdruck/app/>
- Landingpage: <https://suomarte.github.io/blutdruck/landing/>

Auf dem iPhone kann die Anwendung über das Teilen-Symbol in der Safari-Browserleiste und anschließend „Zum Home-Bildschirm“ für den Start ohne Safari-Leiste eingerichtet werden. Das Teilen-Menü innerhalb der Anwendung ist dafür nicht geeignet. Safari zeigt anschließend das eigene Blutdruck-Icon an.

## Entwicklung

```bash
npm install
npm run dev
```

Für einen Produktions-Build:

```bash
npm run build
```

Für die automatisierten Ablauftests:

```bash
npm test
```

Der Produktions-Build liegt anschließend im Verzeichnis `dist/`. Die GitHub-Actions-Konfiguration für den automatischen Pages-Deploy befindet sich unter `.github/workflows/deploy-pages.yml`.

## Geplanter Ablauf

1. Allgemeine Hinweise zur Vorbereitung lesen.
2. Auf der Startseite optional die Ruhezeit, Pausenzeit, Anzahl der Messungen und die für das Ergebnis verwendeten Messungen konfigurieren.
3. Die Ruhephase starten und die Manschette anlegen. Standardmäßig dauert sie fünf Minuten.
4. Eine bis drei Messungen durchführen und die Werte eingeben oder über „Werte sprechen“ lokal erkennen lassen; zwischen den Messungen gilt die konfigurierte Pause. Standardmäßig dauert sie eine Minute.
5. Alle Messwerte und den Durchschnitt der ausgewählten Messungen ansehen.

## Dokumentation

- [Messablauf](docs/ablauf.md)
- [Technisches Konzept](docs/technik.md)
- [Datenschutz](docs/datenschutz.md)
- [Hinweise für KI-Assistenten](AGENTS.md)

Der Anwendungscode liegt unter `app/src/`, die Landingpage unter `landing/`.
