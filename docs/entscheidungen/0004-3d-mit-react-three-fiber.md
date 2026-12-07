# 0004: 3D mit Three.js und React Three Fiber

Status: angenommen (Dezember 2026)

## Kontext

Der Raumplaner braucht eine 3D-Ansicht, die auf Mac, iPad und iPhone im Browser flüssig läuft, sich mit dem React-Zustand verträgt und später anklickbare Schalter (Licht, Rollläden) im Raum tragen kann.

## Entscheidung

- Three.js mit React Three Fiber (deklarativ, gleicher Datenfluss wie der Rest der App) und drei (OrbitControls, Kanten, HTML-Beschriftungen).
- Ton-Modell-Stil: matte Materialien ohne Texturen, feine Kanten, eine Schatten werfende Lichtquelle. Keine Lichtumgebung aus dem Netz, damit die App offline und ohne fremde Server läuft.
- Geometrie wird aus dem Datenmodell abgeleitet (siehe Architektur), es gibt keine zweite Datenhaltung für 3D.
- Das 3D-Modul wird erst beim Umschalten nachgeladen.

## Verworfen

- Babylon.js: gut, aber größer und weniger nah an React.
- Boolesche Operationen (CSG) für Wandöffnungen: langsamer und fehleranfälliger als die Zerlegung in Quader.
- Fotorealistische Darstellung: widerspricht dem gewünschten Stil und kostet Leistung auf dem iPhone.
