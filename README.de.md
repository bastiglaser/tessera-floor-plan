# Grundriss

[English](README.md) | **Deutsch**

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

## Einrichten

[![Video: Grundriss einrichten und bedienen](docs/grundriss-video.jpg)](https://bastiglaser.github.io/tessera-floor-plan/grundriss-video.mp4)

[Video ansehen](<https://bastiglaser.github.io/tessera-floor-plan/grundriss-video.mp4>) (2:40 Minuten, mit Ton): Einrichtung im Editor und Bedienung. Das Display im Video ist eine Simulation, die Wohnung ein Beispiel.

Alles geht mit Maus oder Finger: keine Datei bearbeiten, kein YAML. Zwei Teile gehören zusammen: Die Integration in Home Assistant hält Räume und
Bild, das Plugin in Tessera zeigt sie.

1. **Integration laden.** [Dieses Repository im Marketplace von Home Assistant öffnen](https://my.home-assistant.io/redirect/hacs_repository/?owner=bastiglaser&repository=tessera-floor-plan&category=integration),
   **Herunterladen** wählen und Home Assistant neu starten, wenn es darum bittet. (Von Hand: Einstellungen > **Marketplace** > **Über Link hinzufügen**,
   `bastiglaser/tessera-floor-plan`.) Vor Home Assistant 2026.11 öffnet derselbe Link [HACS](https://hacs.xyz), das der Marketplace abgelöst hat.
2. **Hinzufügen.** [Tessera Floor Plan hinzufügen](https://my.home-assistant.io/redirect/config_flow_start/?domain=tessera_floor_plan) oder Einstellungen > Geräte & Dienste > Integration hinzufügen. Dem Grundriss einen Namen geben.
3. **Räume.** In der Seitenleiste **Grundriss** öffnen (sichtbar für Administratoren). Deine Bereiche sind mit Lampen, Thermostaten, Sensoren und
   Steckdosen schon da. An ihren Platz ziehen, antippen, um auszuwählen, was ein Raum zeigt und welche Form er hat (L, T, U oder eigene), und **Speichern**. Das 3D-Bild zeichnet die Seite, oder
   du nimmst ein eigenes.
4. **Kachel.** In Tessera unter **Plugins** „Grundriss“ zum Display hinzufügen; es baut einmal neu. Dann im **Layout** **Grundriss** auf eine eigene
   Seite legen, als Größe die ganze Seite einstellen und den Sensor wählen, den die Einrichtungsseite nennt, etwa `sensor.grundriss`.

Spätere Änderungen machst du auf derselben Seite: Speichern genügt, das Display folgt ohne neuen Bau. Für eine weitere Etage fügst du die Integration
noch einmal hinzu. Pläne und Bilder sind in den Backups von Home Assistant enthalten. Nötig ist Home Assistant 2026.2 oder neuer.

**Sprache:** Die Einrichtungsseite folgt der Sprache von Home Assistant und schaltet mit dem Knopf oben rechts zwischen Deutsch und Englisch um. Die Texte am
Display folgen der Sprache, mit der Tessera es baut.

**Lampensignal:** In den Einstellungen der Kachel die Entität „Geschaltet“ deines Plans wählen (per Hand: `binary_sensor.tessera_floor_plan_switched`). Tessera sendet einen Sensor höchstens alle 5 Sekunden; mit dem Signal erscheint eine geschaltete Lampe sofort.

## Einrichten von Hand

Nur für alle, die lieber YAML schreiben oder den Marketplace nicht nutzen können. Die [Einrichtungsseite im Web](https://bastiglaser.github.io/tessera-floor-plan/) schreibt
die Datei und zeichnet das Bild im Browser; die Schritte hier machen alles von Hand.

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

**4. Sensor.** Tessera kann `/local/` nicht direkt lesen, darum macht das Beispiel aus deiner Datei eine Bild-Entität, die der Sensor nennt.
[`examples/floor_plan.yaml`](examples/floor_plan.yaml) in die `configuration.yaml` übernehmen, eigene Räume eintragen (siehe unten),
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
| `more` | Weitere Teile eines Raums, der kein Rechteck ist, jeweils wie `at`, ohne Überlappung | `[[40, 30, 10, 25]]` |
| `plate_at` | Mitte des Schilds, wenn es nicht in der Raummitte stehen soll | `[35, 58]` |
| `plate` | `'name'`: Name neben der Temperatur. `'none'`: kein Schild | `'name'` |
| `sockets` | Dasselbe für alles, was keine Lampe ist. Zählt nicht für den dunklen Raum | `{'Kaffeemaschine': 'switch.kaffee'}` |

Alles unter `lights` und `sockets` schaltet ein einziger Tipp, ohne Rückfrage. Lass weg, was anbleiben muss, etwa Gefrierschrank oder Router.

## Die Werte über dem Bild

Bis zu sechs, je ein Block in `values`.

| Schlüssel | Was |
|---|---|
| `label`, `value` | Der kleine und der große Text, je bis 16 Zeichen. Für `value` geht jede Vorlage |
| `icon` | `home`, `power`, `energy`, `grid`, `temperature`, `waste`, `plant`, `solar`, `battery`, `lamp`, `air`, `window`, `heating` oder `plug` |
| `tone` | Die Farbe des Icons: `0` ruhig, `1` Akzentfarbe des Displays, `2` aktiv, `3` Warnung, `4` gut |

## Fußzeile und Personen

`plan(rooms=[...], values=[...], foot=[...], people=[...])` nimmt zwei weitere Listen.

| Liste | Je Block | Was |
|---|---|---|
| `foot` | `icon`, `tone`, `value` | Bis zu vier kurze Werte unter dem Bild. Ein Tipp auf einen mit dem Icon `lamp` öffnet alle Lampen |
| `people` | `letter`, `entity` | Bis zu vier runde Schilder neben den Werten, grün bei `home`: `{'letter': 'A', 'entity': 'person.anna'}` |

## Einstellungen der Kachel

| Einstellung | Was |
|---|---|
| Form des Bildes | Höhe im Verhältnis zur Breite: 70 bei 1000 x 700. Stimmt sie nicht, fehlt ein Rand und die Räume liegen daneben |
| Schatten über dunklen Räumen | Wie dunkel ein Raum ohne Licht wird; 0 für keinen Schatten |
| Temperatur und Icons zeigen | Aus: nur das Bild, Antippen geht weiter |
| Raster zeigen | Die Linien für Schritt 6 |
| Timer bei Berührung starten | Ein Timer-Helfer, der bei jeder Berührung neu startet (höchstens alle 3 Sekunden), auf jeder Seite. Für eine Automation, die Seiten wechselt: Sie läuft nur, solange der Timer ruht |
| Takeover (von Tessera, unter Ganze Seite) | An: Das Bild geht bis an alle Ränder. Aus: Der Plan steht in einer Karte |

## Gut zu wissen

- **Grenzen.** 12 Räume, 32 Lampen und Steckdosen, 24 Tasten je Raumkarte, 6 Werte. Eine Kachel bekommt rund 2,6 KB, lange Entitätsnamen füllen sie
  schneller; was nicht passt, fehlt am Ende der Liste. Eine Entität darf bis zu 47 Zeichen lang sein;
  Lampen, Steckdosen und Thermostate mit längerer ID werden angezeigt, lassen sich aber nicht schalten.
- **Eigenes Bild mit echtem Licht.** Mit der Integration: Lade ein Bild mit allen Lampen an und mit „Bild mit Lampen aus“ dieselbe Ansicht
  mit allen Lampen aus. Jeder Raum kommt dann aus dem passenden Bild, hell ab der ersten Lampe. Zieh die Ecken der Räume auf die Wände und stell
  den Schatten auf 0. Licht, das durch eine offene Tür fällt, endet an der Raumgrenze; am besten sind die Türen im Bild zu.
- **Licht je Lampe.** Das Plugin zeigt das Bild, das der Sensor nennt. Home Assistant darf es also selbst zeichnen: Ein Template-Sensor mit den Lampen
  als Auslöser startet einen `shell_command`, der das Bild schreibt, und hängt den Zustand der Lampen an die `url` des Bildes (`?v=...`). Den Schatten dann auf 0.
- **Anderes Bild bei Nacht.** die `url` des Bildes darf eine Vorlage sein:
  `url: "{{ 'http://127.0.0.1:8123/local/floorplan_night.png' if is_state('sun.sun', 'below_horizon') else 'http://127.0.0.1:8123/local/floorplan.png' }}"`.
- **Geändertes Bild mit gleichem Namen** erscheint manchmal erst später. Hänge `?v=2` an die `url` des Bildes oder nimm einen neuen Namen.
- **Mehrere Etagen.** Ein zweiter Sensor mit eigenem Bild und eine zweite Kachel, bis zu vier je Display.
- **Datenbank.** Das Beispiel nimmt den Sensor aus dem Recorder. Hast du schon einen Block `recorder:`, ergänze ihn dort unter `exclude`.

## Wenn es nicht geht

| Du siehst | Mach das |
|---|---|
| „Wähle den Sensor des Grundrisses“ | Sensor in den Einstellungen der Kachel wählen |
| „Der Sensor hat noch keine Räume“ | `sensor.tessera_floor_plan` unter Entwicklerwerkzeuge > Zustände ansehen: `plan` muss eine Liste sein. Fehler zu `tessera_floor_plan.jinja`: Schritt 3 |
| Grauer Block statt Bild | `http://<dein Home Assistant>:8123/local/floorplan.png` im Browser öffnen. Kommt nichts: Schritt 2. Sonst muss `picture` im Sensor mit `/api/image_proxy/` beginnen, nicht mit `/local/`, und darf höchstens 48 Zeichen lang sein; bei HTTPS siehe Kommentar im Beispiel |
| Ein Raum öffnet neben seiner Stelle | Erst die Form des Bildes einstellen, dann die Räume neu am Raster ablesen |
| Eine Lampe schaltet nicht | Entität falsch geschrieben oder nicht erreichbar: Die Taste ist grau |

## Displays

Für alle Displays mit PSRAM; das CYD hat zu wenig Speicher. Läuft auf einem Guition 4 Zoll und wurde auf Tesseras Prüfstand
geprüft, der die echte Firmware am Computer ausführt: Guition 4 Zoll (480 x 480) und Waveshare 7 Zoll (800 x 480).

## Datenschutz

**Was die Einrichtung ausliest und wohin es geht:** deine Bereiche mit Namen und Entitäts-IDs ihrer Lampen, Steckdosen, Thermostate, Temperatur-, Fenster- und
Türsensoren sowie deine Leistungs-, Energie-, Temperatur- und Batteriesensoren (die Seite der Integration bietet auch deine übrigen Entitäten zur Auswahl an).
Auf der Webseite kopierst du diese Antwort selbst hinein und sie bleibt in deinem Browser; die Integration speichert Plan und Bild in Home Assistant. Die Seite
schickt nichts davon irgendwohin. (GitHub, wo die Webseite liegt, sieht deinen Aufruf.)

Alles bleibt zwischen Home Assistant und deinem Display, ohne Dienst im Internet. Das Bild der Integration gibt nur Home
Assistant selbst heraus. Bei der Einrichtung von Hand gilt: Dateien in `/config/www/` kann jeder ohne Anmeldung öffnen, der dein
Home Assistant erreicht und den Namen kennt. Zeig im Bild also nur, was auch ein Gast sehen darf.

## Gemacht von

[bastiglaser](https://github.com/bastiglaser), mit Hilfe von KI. MIT-Lizenz. Die Einrichtungsseite zeichnet mit [three.js](https://threejs.org) (MIT, `docs/three.LICENSE.txt`).
