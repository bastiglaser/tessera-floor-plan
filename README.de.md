# Grundriss

Dein Zuhause als Bild auf einem [Tessera](https://github.com/MaxGramser/homeassistant_espscreen)-Display, in 3D oder flach. Jeder Raum zeigt
seine Temperatur und als Icons, ob er heizt, ob Lüften hilft und ob ein Fenster offen ist. Sind alle Lampen eines Raums aus, wird er dunkler.
Ein Tipp auf einen Raum öffnet Thermostat, Lampen und Steckdosen.

![Der Grundriss, ein Raum und das Raster auf einem 4-Zoll-Display](docs/guition.png)

| Im Grundriss | Bedeutung |
|---|---|
| Flamme, orange / grau | Der Raum heizt / die Heizung ruht |
| Wind, blau / grau | Lüften hilft / hilft nicht |
| Fenster, orange | Ein Fenster ist offen |
| Dunkler Raum | Alle Lampen dort sind aus |

Das Bild ist ein festes Bild: Es lässt sich nicht drehen oder zoomen.

## Einrichten in drei Schritten

Die **[Einrichtungsseite](https://bastiglaser.github.io/tessera-floor-plan/)** erledigt die Arbeit im Browser, auch am Handy. Sie zeichnet dir das 3D-Bild, du brauchst also kein eigenes.

1. **Räume holen.** Die Abfrage von der Seite in den Vorlagen-Editor von Home Assistant kopieren und die Antwort zurück. Deine Bereiche kommen mit
   Lampen, Thermostaten, Sensoren und Steckdosen.
2. **Räume zurechtschieben.** An ihren Platz ziehen. Antippen, um auszuwählen, was ein Raum zeigt.
3. **Herunterladen.** Du bekommst Bild und Sensor, und die Seite sagt, wohin die beiden Dateien gehören.

Danach in Tessera das Plugin hinzufügen, **Grundriss** auf eine eigene Seite legen und `sensor.tessera_floor_plan` wählen. Was du auf der Seite
einträgst, verlässt deinen Browser nicht. Die Seite liegt auch in diesem Repository: herunterladen und `docs/index.html` öffnen.

## Einrichten von Hand

Du brauchst vier Dinge: das Plugin, ein Bild, eine Datei und einen Sensor. Zum Ausprobieren nimm zuerst das Beispielbild
[`examples/floorplan.png`](examples/floorplan.png).

**1. Plugin.** In Tessera unter **Plugins** „Grundriss“ zu deinem Display hinzufügen. Das Display baut einmal neu.

**2. Bild.** Ein PNG oder JPEG als `/config/www/floorplan.png` speichern (den Ordner `www` bei Bedarf anlegen und Home Assistant danach einmal
neu starten). Etwa 1000 x 700 reicht. Nimm ein Bild mit eingeschalteten Lampen, dunkel macht das Plugin die Räume selbst. Woher:

- [Sweet Home 3D](https://www.sweethome3d.com) (kostenlos): Räume zeichnen, in der 3D-Ansicht von oben schauen, **3D-Ansicht > Foto erstellen**.
- Ein Bildschirmfoto eines vorhandenen 3D-Dashboards oder Grundrisses.
- Ein Foto einer Zeichnung.

**3. Makro.** [`examples/tessera_floor_plan.jinja`](examples/tessera_floor_plan.jinja) nach `/config/custom_templates/` kopieren. Danach die Aktion
`homeassistant.reload_custom_templates` ausführen oder Home Assistant neu starten.

**4. Sensor.** [`examples/floor_plan.yaml`](examples/floor_plan.yaml) in die `configuration.yaml` übernehmen, eigene Räume eintragen (siehe unten),
Konfiguration prüfen, neu starten. Danach gibt es `sensor.tessera_floor_plan`.

**5. Kachel.** In Tesseras **Layout** aus der Gruppe Plugins **Grundriss** auf eine eigene Seite legen, den Sensor wählen und als Größe die ganze
Seite einstellen.

**6. Lage der Räume.** In den Einstellungen der Kachel **Raster zeigen** einschalten. Die Linien stehen alle 10 Prozent. Je Raum linke Kante, obere
Kante, Breite und Höhe ablesen, im Sensor als `at` eintragen und das Raster wieder ausschalten.

## Die Räume

Ein Raum ist ein Block in `rooms`. Nur `name` und `at` sind nötig; was ein Raum nicht hat, lässt du weg.

| Schlüssel | Was | Beispiel |
|---|---|---|
| `name` | Titel der Raumkarte | `'Küche'` |
| `at` | Links, oben, Breite, Höhe in Prozent des Bildes | `[12, 19, 25, 28]` |
| `temperature` | Temperatursensor. Ohne ihn gilt die Temperatur des Thermostats | `'sensor.kueche_temperatur'` |
| `climate` | Thermostat: Flamme sowie - und + auf der Karte | `'climate.kueche'` |
| `heater` | Schalter oder Sensor, der `on` ist, solange eine Heizung ohne Thermostat läuft: nur die Flamme | `'switch.heizung_flur'` |
| `window` | Fensterkontakt oder eine Liste davon | `['binary_sensor.fenster_links', 'binary_sensor.fenster_rechts']` |
| `air` | Sagt, ob Lüften hilft: `on` oder ein Text, in dem `air_when` vorkommt | `'sensor.lueftungsempfehlung'` |
| `air_when` | Das Wort im Text, das Ja bedeutet. Groß und klein zählen | `'Lüften'` |
| `lights` | Name und Entität jeder Lampe: `light`, `switch`, `input_boolean` oder `fan` | `{'Decke': 'light.kueche'}` |
| `sockets` | Dasselbe für alles, was keine Lampe ist. Zählt nicht für den dunklen Raum | `{'Kaffeemaschine': 'switch.kaffee'}` |

Alles unter `lights` und `sockets` schaltet ein einziger Tipp, ohne Rückfrage. Lass weg, was anbleiben muss, etwa Gefrierschrank oder Router.

## Die Werte über dem Bild

Bis zu sechs, je ein Block in `values`: `label` und `value` (je bis 16 Zeichen), `icon` (`home`, `power`, `energy`, `grid`, `temperature`, `waste`,
`plant`, `solar`, `battery`, `lamp`, `air`, `window`, `heating`, `plug`) und `tone` für die Farbe des Icons (`0` ruhig, `1` Akzent, `2` aktiv,
`3` Warnung, `4` gut).

## Einstellungen der Kachel

| Einstellung | Was |
|---|---|
| Form des Bildes | Höhe im Verhältnis zur Breite: 70 bei 1000 x 700. Stimmt sie nicht, fehlt ein Rand und die Räume liegen daneben |
| Schatten über dunklen Räumen | Wie dunkel ein Raum ohne Licht wird; 0 für keinen Schatten |
| Temperatur und Icons zeigen | Aus: nur das Bild, Antippen geht weiter |
| Raster zeigen | Die Linien für Schritt 6 |

## Gut zu wissen

- **Grenzen.** 12 Räume, 32 Lampen und Steckdosen, 14 Tasten je Raumkarte, 6 Werte. Eine Kachel bekommt rund 2,6 KB, lange Entitätsnamen füllen sie
  schneller; was nicht passt, fehlt am Ende der Liste. Eine Entität darf bis zu 47 Zeichen lang sein.
- **Anderes Bild bei Nacht.** `picture` im Sensor darf eine Vorlage sein:
  `picture: "{{ '/local/floorplan_night.png' if is_state('sun.sun', 'below_horizon') else '/local/floorplan.png' }}"`.
- **Geändertes Bild mit gleichem Namen** erscheint manchmal erst später. Hänge `?v=2` an die Adresse oder nimm einen neuen Namen.
- **Mehrere Etagen.** Ein zweiter Sensor mit eigenem Bild und eine zweite Kachel, bis zu vier je Display.
- **Datenbank.** Das Beispiel nimmt den Sensor aus dem Recorder. Hast du schon einen Block `recorder:`, ergänze ihn dort unter `exclude`.

## Wenn es nicht geht

| Du siehst | Mach das |
|---|---|
| „Wähle den Sensor des Grundrisses“ | Sensor in den Einstellungen der Kachel wählen |
| „Der Sensor hat noch keine Räume“ | `sensor.tessera_floor_plan` unter Entwicklerwerkzeuge > Zustände ansehen: `plan` muss eine Liste sein. Fehler zu `tessera_floor_plan.jinja`: Schritt 3 |
| Grauer Block statt Bild | `http://<dein Home Assistant>:8123/local/floorplan.png` im Browser öffnen. Kommt nichts: Schritt 2 |
| Ein Raum öffnet neben seiner Stelle | Erst die Form des Bildes einstellen, dann die Räume neu am Raster ablesen |
| Eine Lampe schaltet nicht | Entität falsch geschrieben oder nicht erreichbar: Die Taste ist grau |

## Displays

Für alle Displays mit PSRAM; das CYD hat zu wenig Speicher. Geprüft auf Tesseras Prüfstand, der die echte Firmware am Computer ausführt: Guition
4 Zoll (480 x 480) und Waveshare 7 Zoll (800 x 480).

## Datenschutz

Alles bleibt zwischen Home Assistant und deinem Display, ohne Dienst im Internet. Dateien in `/config/www/` kann jeder ohne Anmeldung öffnen, der dein
Home Assistant erreicht und den Namen kennt. Zeig im Bild also nur, was auch ein Gast sehen darf.
