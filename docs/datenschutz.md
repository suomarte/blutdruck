# Datenschutz

Blutdruckwerte sind sensible Gesundheitsdaten. Der geplante Standard ist eine rein lokale Verarbeitung im Browser:

- Die eingegebenen Werte bleiben nur für den aktuellen Messablauf im Arbeitsspeicher.
- Es ist keine Übertragung an einen Server und keine dauerhafte Speicherung vorgesehen.
- Beim Neuladen oder Schließen der Seite gehen die aktuellen Werte verloren.
- Tracking- und Analyse-Dienste sind nicht vorgesehen.
- Die Anwendung kann die statischen Programmdateien im Browser-Cache für die Offline-Nutzung vorhalten. Messwerte werden nicht im Cache gespeichert.
- Die optionale Spracheingabe verarbeitet die Mikrofonaufnahme lokal im Browser. Die Aufnahme wird nicht an einen Sprachdienst übertragen und nach der Auswertung nicht gespeichert. Das Sprachmodell kann beim ersten Gebrauch heruntergeladen und anschließend im Browser-Cache vorgehalten werden; dieser Modell-Download enthält keine Messwerte oder Audiodaten.

Diese Angaben beschreiben das geplante Verhalten und müssen bei der Implementierung überprüft werden. Änderungen, etwa eine Exportfunktion oder dauerhafte Speicherung, erfordern eine bewusste Entscheidung und eine Aktualisierung dieser Dokumentation.
