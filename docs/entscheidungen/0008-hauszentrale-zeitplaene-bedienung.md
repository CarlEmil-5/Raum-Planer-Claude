# 0008 Hauszentrale, Zeitpläne und Bedienung per Tippen

- Status: angenommen, 15. Dezember 2026
- Kontext: Geräte sollen sich im Plan und in 3D wie echte Schalter bedienen lassen, mit Optionen (Name, Timer, Zeitplan). Steckdosen und ein Wandtablet (Hauspanel) kommen dazu, und eine zentrale Übersicht soll alle Geräte steuern.
- Entscheidung:
  - Bedienung gleich in Plan und 3D (`app/gestures.ts`): einmal tippen schaltet, doppelt tippen oder lange drücken (0,5 s) öffnet die Optionen, Ziehen verschiebt. Ein einzelnes Tippen wartet 0,26 s auf ein zweites, damit ein Doppeltippen nicht zweimal schaltet.
  - Steckdose (`socket`) ist ein Gerät der Art `outlet` (an/aus). Das Hauspanel (`panel`, Schema 5) ist kein Gerät, es öffnet die Hauszentrale.
  - Zeitpläne sind Teil des Plans (`schedule` an Schalter und Möbel, Schema 5), weil sie zur Einrichtung gehören und mit dem Haus gespeichert und später synchronisiert werden. Timer sind flüchtig und leben nur im Browser.
  - Timer und Zeitpläne der Demo laufen in der App (`app/automation.ts`), solange sie offen ist. Mit echten Geräten übernimmt das die Zentrale (z. B. Automationen in Home Assistant), damit es ohne offene App läuft.
  - Ein Rollladenschalter steuert das Fenster seines Raums, das ihm am nächsten liegt; weitere Fenster lassen sich im Inspector zuordnen.
  - Die Beispielwohnung trägt eine Vorlagen-Kennung (`template`). Ist eine gespeicherte Beispielwohnung älter als die aktuelle Vorlage, wird sie beim Öffnen neu aufgebaut (Kennung, Name und Anlagedatum bleiben). Eigene Häuser werden nie verändert.
- Folgen: Neue Gerätearten brauchen nur eine Zustandsart in `core/devices.ts` und erscheinen automatisch in Hauszentrale und Optionen. Änderungen an der Beispielwohnung als Vorlage überschreiben dort gemachte Änderungen; das ist gewollt, weil sie zum Ausprobieren dient.
