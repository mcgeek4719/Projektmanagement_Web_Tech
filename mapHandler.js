// mapHandler.js

// globale Variablen für die Marker einer Karte
let map = null;
let markerLayer = null;
let requestID = null;
let debounceTimeout = null;
const loadedAccidents = new Map(); 
let loadedArea = null; 
let focusedAccident = null; 
let keepTable = false; 
let appliedFilters = {}; // wird erst durch "Filter anwenden" oder Zurücksetzen geändert

const PAGE_SIZE = 1000; 
const MAX_MARKERS = 4000; // maximale Anzahl geladener Unfälle, inklusive Rand
const PRELOAD_MARGIN = 0.5;
const FOCUS_ZOOM = 16; // Mindestzoom nach einem Klick auf eine Tabellenzeile

const SEVERITY = {
"1": {label: "Unfall mit Getöteten", color: "#7b0000"},
    "2": {label: "Unfall mit Schwerverletzten", color: "#e8590c"},
    "3": {label: "Unfall mit Leichtverletzten", color: "#ffd43b"}
};
const UNKNOWN = {label: "Unbekannt", color: "#868e96"};
//Referenzwerte
const BUNDESLAND = {
    "1": "Schleswig-Holstein", "2": "Hamburg", "3": "Niedersachsen", "4": "Bremen",
    "5": "Nordrhein-Westfalen", "6": "Hessen", "7": "Rheinland-Pfalz", "8": "Baden-Württemberg",
    "9": "Bayern", "10": "Saarland", "11": "Berlin", "12": "Brandenburg",
    "13": "Mecklenburg-Vorpommern", "14": "Sachsen", "15": "Sachsen-Anhalt", "16": "Thüringen"
};
const MONAT = {
    "1": "Januar", "2": "Februar", "3": "März", "4": "April", "5": "Mai", "6": "Juni",
    "7": "Juli", "8": "August", "9": "September", "10": "Oktober", "11": "November", "12": "Dezember"
};
const WOCHENTAG = {
    "1": "Sonntag", "2": "Montag", "3": "Dienstag", "4": "Mittwoch",
    "5": "Donnerstag", "6": "Freitag", "7": "Samstag"
};
const UNFALLART = {
    "0": "Unfall anderer Art",
    "1": "Zusammenstoß mit anfahrendem/anhaltendem/ruhendem Fahrzeug",
    "2": "Zusammenstoß mit vorausfahrendem/wartendem Fahrzeug",
    "3": "Zusammenstoß mit seitlich in gleicher Richtung fahrendem Fahrzeug",
    "4": "Zusammenstoß mit entgegenkommendem Fahrzeug",
    "5": "Zusammenstoß mit einbiegendem/kreuzendem Fahrzeug",
    "6": "Zusammenstoß zwischen Fahrzeug und Fußgänger",
    "7": "Aufprall auf Fahrbahnhindernis",
    "8": "Abkommen von Fahrbahn nach rechts",
    "9": "Abkommen von Fahrbahn nach links"
};
const UNFALLTYP = {
    "1": "Fahrunfall", "2": "Abbiegeunfall", "3": "Einbiegen/Kreuzen-Unfall",
    "4": "Überschreiten-Unfall", "5": "Unfall durch ruhenden Verkehr",
    "6": "Unfall im Längsverkehr", "7": "Sonstiger Unfall"
};
const LICHT = {"0": "Tageslicht", "1": "Dämmerung", "2": "Dunkelheit"};
const STRASSENZUSTAND = {"0": "Trocken", "1": "Nass/feucht/schlüpfrig", "2": "Winterglatt"};
const JA_NEIN = {"0": "Nein", "1": "Ja"};
const PLAUSIBILISIERUNG = {
    "1": "1 – reguläres Verfahren",
    "2": "2 – erweitertes Verfahren (Fahrradbeteiligung)"
};
const POPUP_SECTIONS = [
    ["Zeitpunkt", [
        ["UJAHR", "Jahr"],
        ["UMONAT", "Monat", MONAT],
        ["UWOCHENTAG", "Wochentag", WOCHENTAG],
        ["USTUNDE", "Uhrzeit", formatHour]
    ]],
    ["Unfallhergang", [
        ["UKATEGORIE", "Kategorie", code => SEVERITY[code]?.label],
        ["UART", "Unfallart", UNFALLART],
        ["UTYP1", "Unfalltyp", UNFALLTYP]
    ]],
    ["Bedingungen", [
        ["ULICHTVERH", "Licht", LICHT],
        ["USTRZUSTAND", "Straße", STRASSENZUSTAND]
    ]],
    ["Beteiligte", [
        ["ISTRAD", "Fahrrad", JA_NEIN],
        ["ISTPKW", "Pkw", JA_NEIN],
        ["ISTFUSS", "Fußgänger", JA_NEIN],
        ["ISTKRAD", "Kraftrad", JA_NEIN],
        ["ISTGKFZ", "Güterkraftfahrzeug", JA_NEIN],
        ["ISTSONSTIGE", "Sonstige", JA_NEIN]
    ]],
    ["Ort", [
        ["ULAND", "Bundesland", BUNDESLAND],
        ["UREGBEZ", "Regierungsbezirk (Nr.)"],
        ["UKREIS", "Kreis (Nr.)"],
        ["UGEMEINDE", "Gemeinde (Nr.)"],
        ["YGCSWGS84", "Breitengrad"],
        ["XGCSWGS84", "Längengrad"],
        ["LINREFX", "UTM X (Zone 32N)"],
        ["LINREFY", "UTM Y (Zone 32N)"]
    ]]
];
// Die Tabelle zeigt dieselben Gruppen und Spalten wie das Popup
const TABLE_SECTIONS = POPUP_SECTIONS;
// Technische Spalten; alle übrigen Spalten werden danach automatisch angehängt
const TECHNICAL_FIELDS = [
    ["PLST", "Plausibilisierung", PLAUSIBILISIERUNG],
    ["UIDENTSTLAE", "Unfall-ID"],
    ["OBJECTID", "Objekt-ID"]
];

// richtet eine Leaflet-Karte ein und gibt sie zurück
function initMap() {
    map = L.map('mymap', {
        center: [49.98, 8.3],
        zoom: 11,
        preferCanvas: true
    });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    referrerPolicy: 'strict-origin-when-cross-origin',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map);

    // Layer für Marker erstellen und zur Karte hinzufügen
    markerLayer = L.layerGroup().addTo(map);
    addLegend();
    createAccidentTable();
    map.on('moveend', () => {
        clearTimeout(debounceTimeout);
        debounceTimeout = setTimeout(updateView, 300);
    });
    updateView(); // initiale Ladung der Unfälle
    return map;
}
// Passt Tabelle und Status an den Ausschnitt an und lädt nur nach, wenn Daten fehlen
function updateView() {
    // Nach einem Klick in der Tabelle bleibt die Liste stehen, bis die Karte bewegt wird
    if (keepTable && isShowingFocusedAccident()) return;
    keepTable = false;

    requestID++; // bricht eine noch laufende Ladung ab
    if (map.getZoom() < 11) {
        clearAllMarkers();
        setStatus("Bitte näher heranzoomen, um Unfälle zu sehen.");
        return;
    }
    showVisibleAccidents(); // bereits geladene Unfälle sofort anzeigen
    if (!isViewLoaded()) loadAccidents();
}

// Prüft, ob der Ausschnitt durch die geladenen Daten abgedeckt ist
function isViewLoaded() {
    if (!loadedArea || !loadedArea.bounds.contains(map.getBounds())) return false;
    // Wurde das Limit erreicht, liefert Heranzoomen weitere Unfälle
    return loadedArea.complete || map.getZoom() <= loadedArea.zoom;
}

// Lädt die Unfälle im sichtbaren Kartenausschnitt seitenweise per AJAX
async function loadAccidents() {
    const current = ++requestID;
    const zoom = map.getZoom();
    const bounds = map.getBounds().pad(PRELOAD_MARGIN);
    const ids = new Set();
    let after = 0;
    setStatus("Lade Unfälle …");
    try {
        const filters = {
            XGCSWGS84: {min: bounds.getWest(), max: bounds.getEast()},
            YGCSWGS84: {min: bounds.getSouth(), max: bounds.getNorth()},
            ...appliedFilters,
        };
        do {
            const page = await getAccidents({limit: PAGE_SIZE, after, filters});
            if (current !== requestID) return; // Karte wurde inzwischen bewegt
            page.results.forEach(record => {
                ids.add(record.id);
                if (!loadedAccidents.has(record.id)) addMarker(record);
            });
            after = page.next_after;
        } while (after !== null && ids.size < MAX_MARKERS);

        removeAccidentsExcept(ids);
        loadedArea = {bounds, zoom, complete: after === null};
        showVisibleAccidents();
    } catch (error) {
        if (current === requestID) setStatus("Fehler beim Laden: " + error.message);
    }
}

function showVisibleAccidents() {
    const bounds = map.getBounds();
    const visible = [...loadedAccidents.entries()]
        .filter(([, accident]) => bounds.contains(accident.marker.getLatLng()))
        .sort(([a], [b]) => a - b);
    document.querySelector("#accidentTable tbody")
        .replaceChildren(...visible.map(([id, accident]) => accident.row ??= createTableRow(id, accident.data)));
    showLoadedStatus(visible.length);
}

function showLoadedStatus(count) {
    setStatus(loadedArea && !loadedArea.complete
        ? `Nur ${count} Unfälle im Ausschnitt angezeigt, es gibt weitere. Bitte näher heranzoomen.`
        : `${count} Unfälle im Ausschnitt`);
}

// Fügt einen farbigen Marker für einen Datensatz ein
function addMarker(record) {
    const data = record.data;
    const lat = parseFloat(String(data.YGCSWGS84).replace(",", "."));
    const lng = parseFloat(String(data.XGCSWGS84).replace(",", "."));
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    const severity = SEVERITY[data.UKATEGORIE] || UNKNOWN;
    const marker = L.circleMarker([lat, lng], {
        radius: 6,
        color: "#333",
        weight: 1,
        fillColor: severity.color,
        fillOpacity: 0.85
    }).addTo(markerLayer);
    loadedAccidents.set(record.id, {data, marker, row: null});
    marker.on("click", () => {
        L.popup({maxWidth: 340, minWidth: 280, maxHeight: 320, className: "accident-popup"})
            .setLatLng([lat, lng])
            .setContent(createPopupContent(record))
            .openOn(map);
    });
}

function isMissing(value) {
    return value === null || value === undefined || String(value).trim() === "";
}

function formatHour(code) {
    const hour = code.padStart(2, "0");
    return `${hour}:00–${hour}:59 Uhr`;
}

function formatValue(value, format) {
    if (isMissing(value)) return "keine Angabe";
    const text = String(value).trim();
    if (!format) return text;
    const code = text.replace(/^0+(?=\d)/, ""); // "01" -> "1", "0" bleibt "0"
    const formatted = typeof format === "function" ? format(code) : format[code];
    return formatted ?? text;
}

// Formatiert ein Feld eines Unfalls für Popup und Tabelle
function formatField(data, [column, , format]) {
    // 2016 und 2017 wurden Güterkraftfahrzeuge unter "Sonstige" erfasst
    if (column === "ISTGKFZ" && isMissing(data[column]) && Number(data.UJAHR) <= 2017) {
        return "in „Sonstige“ enthalten";
    }
    return formatValue(data[column], format);
}

// Baut den Popup-Inhalt mit allen Daten des Unfalls auf.
function createPopupContent(record) {
    const data = record.data;
    const severity = SEVERITY[data.UKATEGORIE] || UNKNOWN;
    const root = document.createElement("div");

    const title = document.createElement("h3");
    title.textContent = severity.label;
    title.style.borderLeftColor = severity.color;
    root.append(title);

    function addSection(heading, rows) {
        const h4 = document.createElement("h4");
        h4.textContent = heading;
        const table = document.createElement("table");
        rows.forEach(([label, value]) => {
            const row = table.insertRow();
            const th = document.createElement("th");
            th.scope = "row";
            th.textContent = label;
            row.append(th);
            row.insertCell().textContent = value;
        });
        root.append(h4, table);
    }

    const shown = new Set();
    function toRows(fields) {
        return fields.map(field => {
            const [column, label] = field;
            shown.add(column);
            return [label, formatField(data, field)];
        });
    }

    POPUP_SECTIONS.forEach(([heading, fields]) => addSection(heading, toRows(fields)));

    const technical = toRows(TECHNICAL_FIELDS.filter(([column]) => !isMissing(data[column])));
    Object.entries(data).forEach(([column, value]) => {
        if (!shown.has(column) && !isMissing(value)) technical.push([column, String(value)]);
    });
    technical.push(["Quelldatei", record.source]);
    addSection("Technische Angaben", technical);

    return root;
}

// Erstellt die leere Tabelle mit Kopfzeilen: oben die Gruppen, darunter die Spalten
function createAccidentTable() {
    const table = document.createElement("table");
    const head = table.createTHead();
    const groupRow = head.insertRow();
    const columnRow = head.insertRow();

    function addHeader(row, text, scope, span = 1) {
        const th = document.createElement("th");
        th.scope = scope;
        th.colSpan = span;
        th.textContent = text;
        row.append(th);
    }
    TABLE_SECTIONS.forEach(([heading, fields]) => {
        addHeader(groupRow, heading, "colgroup", fields.length);
        fields.forEach(([, label]) => addHeader(columnRow, label, "col"));
    });

    table.createTBody();
    document.getElementById("accidentTable").replaceChildren(table);
}

// Erstellt die Tabellenzeile zu einem Unfall
function createTableRow(id, data) {
    const row = document.createElement("tr");
    TABLE_SECTIONS.forEach(([, fields]) => fields.forEach(field => {
        row.insertCell().textContent = formatField(data, field);
    }));
    row.addEventListener("click", () => focusAccident(id));
    return row;
}

// Zentriert die Karte auf den Unfall, zoomt heran und hebt Marker und Zeile hervor
function focusAccident(id) {
    clearFocus();
    const {marker, row} = loadedAccidents.get(id);
    const {radius, color, weight} = marker.options;
    const zoom = Math.max(map.getZoom(), FOCUS_ZOOM); 
    focusedAccident = {id, style: {radius, color, weight}, zoom};
    marker.setStyle({radius: 11, color: "#1c7ed6", weight: 4}).bringToFront();
    row.classList.add("selected");

    requestID++; // eine laufende Ladung würde die Liste austauschen
    showLoadedStatus(row.parentElement.rows.length);
    map.closePopup();
    map.getContainer().scrollIntoView({behavior: "smooth", block: "nearest"});
    map.flyTo(marker.getLatLng(), zoom, {duration: 1});
    clearTimeout(debounceTimeout);
    keepTable = true;
}

// Nimmt die Hervorhebung von Marker und Zeile zurück
function clearFocus() {
    if (!focusedAccident) return;
    const {marker, row} = loadedAccidents.get(focusedAccident.id);
    marker.setStyle(focusedAccident.style);
    row.classList.remove("selected");
    focusedAccident = null;
}

// Prüft, ob die Karte gerade genau auf den ausgewählten Unfall zentriert ist
function isShowingFocusedAccident() {
    if (!focusedAccident || map.getZoom() !== focusedAccident.zoom) return false;
    const {marker} = loadedAccidents.get(focusedAccident.id);
    const position = map.latLngToContainerPoint(marker.getLatLng());
    return position.distanceTo(map.getSize().divideBy(2)) < 3;
}

function addLegend() {
    const legend = L.control({position: "bottomright"});
    legend.onAdd = () => {
        const div = L.DomUtil.create("div", "legend");
        div.innerHTML = Object.values(SEVERITY)
            .map(s => `<div><span style="background:${s.color}"></span>${s.label}</div>`)
            .join("");
        return div;
    };
    legend.addTo(map);
}

function setStatus(text) {
    document.getElementById("mapStatus").textContent = text;
}

function removeAccidentsExcept(ids) {
    if (focusedAccident && !ids.has(focusedAccident.id)) clearFocus();
    loadedAccidents.forEach(({marker}, id) => {
        if (ids.has(id)) return;
        markerLayer.removeLayer(marker);
        loadedAccidents.delete(id);
    });
}

// Funktion zum Entfernen aller Marker
function clearAllMarkers() {
    removeAccidentsExcept(new Set());
    loadedArea = null;
    document.querySelector("#accidentTable tbody").replaceChildren();
}