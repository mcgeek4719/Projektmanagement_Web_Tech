// mapHandler.js

// globale Variablen für die Marker einer Karte
let map = null;
let markerLayer = null;
let requestID = null;
let debounceTimeout = null;
const loadedAccidents = new Map(); 
let loadedArea = null; 
let focusedAccident = null;   
let placeMarker = null;
let keepTable = false;    
let appliedFilters = {}; // wird erst durch "Filter anwenden" oder Zurücksetzen geändert
const PAGE_SIZE = 1000; 
const MAX_MARKERS = 4000; 
const PRELOAD_MARGIN = 0.5;
const FOCUS_ZOOM = 16; 
const MIN_ACCIDENT_ZOOM = 11;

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
        ["UKREIS", "Kreis"],
        ["UGEMEINDE", "Gemeinde"],
        ["YGCSWGS84", "Breitengrad"],
        ["XGCSWGS84", "Längengrad"],
        ["LINREFX", "UTM X (Zone 32N)"],
        ["LINREFY", "UTM Y (Zone 32N)"]
    ]]
];

// The table shows the same columns as the popup, except for the coordinates
const COORDINATE_COLUMNS = ["YGCSWGS84", "XGCSWGS84", "LINREFX", "LINREFY"];
const TABLE_SECTIONS = POPUP_SECTIONS.map(([heading, fields]) =>
    [heading, fields.filter(([column]) => !COORDINATE_COLUMNS.includes(column))]);

const TECHNICAL_FIELDS = [
    ["PLST", "Plausibilisierung", PLAUSIBILISIERUNG],
    ["UIDENTSTLAE", "Unfall-ID"],
    ["OBJECTID", "Objekt-ID"]
];

// Initializes the map and sets up event listeners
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

    // Adds a layer group to hold the markers for accidents
    markerLayer = L.layerGroup().addTo(map);
    addLegend();
    addSearchBar();
    createAccidentTable();
    initDistrictView();
    map.on('moveend', () => {
        clearTimeout(debounceTimeout);
        debounceTimeout = setTimeout(updateView, 300);
    });
    //Loads all accidents when the map is first loaded
    updateView(); 
    return map;
}

// Updates the view based on the current map bounds and zoom level
function updateView() {
    if (keepTable && isShowingFocusedAccident()) return;
    keepTable = false;

    requestID++; 
    if (map.getZoom() < MIN_ACCIDENT_ZOOM) {
        clearAllMarkers();
        showDistricts();
        return;
    }
    hideDistricts();
    showVisibleAccidents(); 
    if (!isViewLoaded()) loadAccidents();
}

// Checks if the current view is already loaded with accidents
function isViewLoaded() {
    if (!loadedArea || !loadedArea.bounds.contains(map.getBounds())) return false;
    return loadedArea.complete || map.getZoom() <= loadedArea.zoom;
}

// Loads accidents from the server based on the current map bounds and zoom level
async function loadAccidents() {
    const current = ++requestID;
    const zoom = map.getZoom();
    const bounds = map.getBounds().pad(PRELOAD_MARGIN);
    const ids = new Set();
    let after = 0;
    setStatus("Lade Unfälle …");
    // Fetches accident data in pages until all relevant accidents are loaded or the maximum number of markers is reached
    try {
        const filters = {
            XGCSWGS84: {min: bounds.getWest(), max: bounds.getEast()},
            YGCSWGS84: {min: bounds.getSouth(), max: bounds.getNorth()},
            ...appliedFilters,
        };
        do {
            const page = await getAccidents({limit: PAGE_SIZE, after, filters});
            // If the request ID has changed, it means a new request has been made, so we stop processing this one
            if (current !== requestID) return; 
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

// Shows the accidents that are currently visible in the map bounds
function showVisibleAccidents() {
    const bounds = map.getBounds();
    const visible = [...loadedAccidents.entries()]
        .filter(([, accident]) => bounds.contains(accident.marker.getLatLng()))
        .sort(([a], [b]) => a - b);
    document.querySelector("#accidentTable tbody")
        .replaceChildren(...visible.map(([id, accident]) => accident.row ??= createTableRow(id, accident.data)));
    showLoadedStatus(visible.length);
    // Statistics
    updateStatistics(visible.map(([, accident]) => accident.data));
}

// Updates the status message based on the number of accidents currently displayed and whether there are more accidents in the loaded area
function showLoadedStatus(count) {
    setStatus(loadedArea && !loadedArea.complete
        ? `Nur ${count} Unfälle im Ausschnitt angezeigt, es gibt weitere. Bitte näher heranzoomen.`
        : `${count} Unfälle im Ausschnitt`);
}

// Adds a marker for an accident on the map and sets up a click event to show a popup with details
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
        // The padding keeps the popup clear of the search bar, its height is set in style.css
        L.popup({maxWidth: 320, minWidth: 320, autoPanPaddingTopLeft: [5, 75], className: "accident-popup"})
            .setLatLng([lat, lng])
            .setContent(createPopupContent(record))
            .openOn(map);
    });
}

// Utility function to check if a value is missing (null, undefined, or empty string)
function isMissing(value) {
    return value === null || value === undefined || String(value).trim() === "";
}

// Formats an hour code (e.g., "9") into a human-readable string (e.g., "09:00–09:59 Uhr")
function formatHour(code) {
    const hour = code.padStart(2, "0");
    return `${hour}:00–${hour}:59 Uhr`;
}

// Formats a value based on the provided format mapping or function
function formatValue(value, format) {
    if (isMissing(value)) return "keine Angabe";
    const text = String(value).trim();
    if (!format) return text;
    const code = text.replace(/^0+(?=\d)/, ""); 
    const formatted = typeof format === "function" ? format(code) : format[code];
    return formatted ?? text;
}

// Formats a field value for display in the popup or table, with special handling for certain cases
function formatField(data, [column, , format]) {
    if (column === "ISTGKFZ" && isMissing(data[column]) && Number(data.UJAHR) <= 2017) {
        return "in „Sonstige“ enthalten";
    }
    if (column === "UKREIS" || column === "UGEMEINDE") return formatRegion(data, column);
    return formatValue(data[column], format);
}

// Looks up the name of the district or municipality, unknown ones are shown with their number
function formatRegion(data, column) {
    if (isMissing(data[column])) return "keine Angabe";
    const part = (name, length) => String(data[name] ?? "").trim().padStart(length, "0");
    const [district, municipalities] =
        REGION_NAMES[part("ULAND", 2) + part("UREGBEZ", 1) + part("UKREIS", 2)] ?? [];
    const name = column === "UKREIS" ? district : municipalities?.[part("UGEMEINDE", 3)];
    return name ?? `Nr. ${String(data[column]).trim()}`;
}

// Short description of the place for the popup, for example "Bischofsheim, Landkreis Groß-Gerau"
function describePlace(data) {
    const isKnown = name => name !== "keine Angabe" && !name.startsWith("Nr. ");
    const municipality = formatRegion(data, "UGEMEINDE");
    const district = formatRegion(data, "UKREIS");
    // Cities without a district would otherwise be listed twice: "Mainz, Mainz (Stadt)"
    if (isKnown(municipality) && [municipality, `${municipality} (Stadt)`].includes(district)) return municipality;
    return [municipality, district].filter(isKnown).join(", ");
}

// Short description of the time for the popup, for example "Dienstag, Mai 2022, 08:00–08:59 Uhr"
function describeTime(data) {
    const value = (column, format) => isMissing(data[column]) ? "" : formatValue(data[column], format);
    const month = [value("UMONAT", MONAT), value("UJAHR")].filter(Boolean).join(" ");
    return [value("UWOCHENTAG", WOCHENTAG), month, value("USTUNDE", formatHour)].filter(Boolean).join(", ");
}

// Creates the content for the popup that appears when a marker is clicked, displaying detailed information about the accident
function createPopupContent(record) {
    const data = record.data;
    const severity = SEVERITY[data.UKATEGORIE] || UNKNOWN;
    const root = document.createElement("div");

    const header = document.createElement("div");
    header.className = "popup-header";
    const title = document.createElement("h3");
    const dot = document.createElement("i");
    dot.className = "severity-dot";
    dot.style.background = severity.color;
    title.append(dot, severity.label);
    header.append(title);
    [describePlace(data), describeTime(data)].filter(Boolean).forEach(text => {
        const line = document.createElement("p");
        line.textContent = text;
        header.append(line);
    });

    const sections = document.createElement("div");
    sections.className = "popup-sections";
    root.append(header, sections);

    // Looks like the filter categories because of the class filter-group
    function addSection(heading, rows) {
        const section = document.createElement("details");
        section.className = "filter-group";
        section.open = heading === "Unfallhergang";
        const summary = document.createElement("summary");
        summary.textContent = heading;
        const table = document.createElement("table");
        rows.forEach(([label, value]) => {
            const row = table.insertRow();
            const th = document.createElement("th");
            th.scope = "row";
            th.textContent = label;
            row.append(th);
            row.insertCell().textContent = value;
        });
        section.append(summary, table);
        sections.append(section);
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

// Creates the table structure for displaying accidents, with headers for each section and column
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

// Creates a table row for an accident, with cells for each field and a click event to focus on the accident on the map
function createTableRow(id, data) {
    const row = document.createElement("tr");
    TABLE_SECTIONS.forEach(([, fields]) => fields.forEach(field => {
        row.insertCell().textContent = formatField(data, field);
    }));
    row.addEventListener("click", () => focusAccident(id));
    return row;
}

// Focuses on a specific accident by highlighting its marker and scrolling to its row in the table
function focusAccident(id) {
    clearFocus();
    const {marker, row} = loadedAccidents.get(id);
    const {radius, color, weight} = marker.options;
    const zoom = Math.max(map.getZoom(), FOCUS_ZOOM); 
    focusedAccident = {id, style: {radius, color, weight}, zoom};
    marker.setStyle({radius: 11, color: "#1c7ed6", weight: 4}).bringToFront();
    row.classList.add("selected");
    requestID++; 
    showLoadedStatus(row.parentElement.rows.length);
    map.closePopup();
    map.getContainer().scrollIntoView({behavior: "smooth", block: "nearest"});
    map.flyTo(marker.getLatLng(), zoom, {duration: 1});
    clearTimeout(debounceTimeout);
    keepTable = true;
}

// Clears the focus from the currently focused accident, resetting its marker style and removing the selection from the table row
function clearFocus() {
    if (!focusedAccident) return;
    const {marker, row} = loadedAccidents.get(focusedAccident.id);
    marker.setStyle(focusedAccident.style);
    row.classList.remove("selected");
    focusedAccident = null;
}

// Checks if the currently focused accident is still visible and centered in the map view
function isShowingFocusedAccident() {
    if (!focusedAccident || map.getZoom() !== focusedAccident.zoom) return false;
    const {marker} = loadedAccidents.get(focusedAccident.id);
    const position = map.latLngToContainerPoint(marker.getLatLng());
    return position.distanceTo(map.getSize().divideBy(2)) < 3;
}

// Adds a legend to the map, displaying the severity levels of accidents with corresponding colors and labels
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

function addSearchBar() {
    const searchBar = L.control({position: "topright"});
    searchBar.onAdd = () => {
        const form = L.DomUtil.create("form", "place-search");
        form.innerHTML = `
            <div class="place-search-row">
                <input type="search" placeholder="Ort suchen …" aria-label="Ort suchen" required>
                <button type="submit">Suchen</button>
            </div>
            <div class="place-search-message" role="status"></div>
            <ul class="place-search-results"></ul>`;
        // Clicks and scrolling in the search bar should not move the map
        L.DomEvent.disableClickPropagation(form);
        L.DomEvent.disableScrollPropagation(form);

        const input = form.querySelector("input");
        const button = form.querySelector("button");
        const message = form.querySelector(".place-search-message");
        const results = form.querySelector(".place-search-results");

        function clearResults() {
            message.textContent = "";
            results.replaceChildren();
        }

        function selectPlace(place) {
            clearResults();
            input.value = place.name;
            showPlace(place);
        }

        input.addEventListener("input", () => {
            clearResults();
            if (input.value === "") clearPlaceMarker();
        });
        form.addEventListener("submit", async event => {
            event.preventDefault(); 
            const query = input.value.trim();
            if (!query) return;
            clearResults();
            message.textContent = "Suche …";
            button.disabled = true;
            try {
                const places = await searchPlaces(query);
                if (input.value.trim() !== query) {
                    clearResults();
                } else if (places.length === 0) {
                    message.textContent = "Ort nicht gefunden";
                } else if (places.length === 1 && places[0].name.toLowerCase() === query.toLowerCase()) {
                    // Only a single exact match is opened directly, everything else is offered as a suggestion
                    selectPlace(places[0]);
                } else {
                    message.textContent = "";
                    results.replaceChildren(...places.map(place => {
                        const item = document.createElement("li");
                        const choice = document.createElement("button");
                        choice.type = "button";
                        choice.textContent = place.label;
                        choice.addEventListener("click", () => selectPlace(place));
                        item.append(choice);
                        return item;
                    }));
                }
            } catch (error) {
                console.error(error); 
                message.textContent = "Ortssuche ist gerade nicht erreichbar";
            } finally {
                // Photon is a free service, so we avoid sending many requests in a row
                setTimeout(() => button.disabled = false, 1000);
            }
        });
        return form;
    };
    searchBar.addTo(map);
}

// Looks up places in Germany with Photon (OpenStreetMap data), which also finds incomplete names
async function searchPlaces(query) {
    const params = new URLSearchParams({
        q: query, lang: "de", limit: 20,
        bbox: "5.8,47.2,15.1,55.1"
    });
    ["city", "district", "locality", "county", "state", "street"].forEach(layer => params.append("layer", layer));
    const response = await fetch(`https://photon.komoot.io/api/?${params}`);
    if (!response.ok) throw new Error(`Request failed: ${response.status}`);
    const {features} = await response.json();

    const places = new Map(); // by label, so that the same place is not listed twice
    features.forEach(({properties, geometry}) => {
        const {name, city, county, state, countrycode, extent} = properties;
        if (!name || countrycode?.toUpperCase() !== "DE") return;
        const label = [...new Set([name, city, county, state].filter(Boolean))].join(", ");
        if (places.has(label)) return;
        const [lng, lat] = geometry.coordinates;
        const bounds = extent ? L.latLngBounds([extent[1], extent[0]], [extent[3], extent[2]]) : null;
        places.set(label, {name, label, lat, lng, bounds});
    });
    return [...places.values()].slice(0, 6);
}

// Moves the map to a place, but always close enough that accidents are loaded
function showPlace({name, lat, lng, bounds}) {
    const fittingZoom = bounds ? map.getBoundsZoom(bounds) : 14;
    const zoom = Math.min(Math.max(fittingZoom, MIN_ACCIDENT_ZOOM), FOCUS_ZOOM);
    map.closePopup();
    map.setView([lat, lng], zoom);

    clearPlaceMarker();
    const sign = document.createElement("span");
    sign.textContent = name;
    placeMarker = L.marker([lat, lng], {
        icon: L.divIcon({className: "place-marker", html: sign, iconSize: [0, 0]}),
        interactive: false,
        keyboard: false
    }).addTo(map);
}

// Removes the sign of the last searched place
function clearPlaceMarker() {
    placeMarker?.remove();
    placeMarker = null;
}

// Updates the status message displayed on the page, indicating the current state of accident loading or viewing
function setStatus(text) {
    document.getElementById("mapStatus").textContent = text;
}

// Removes accidents from the map and table that are not in the provided set of IDs, keeping only the specified accidents loaded
function removeAccidentsExcept(ids) {
    if (focusedAccident && !ids.has(focusedAccident.id)) clearFocus();
    loadedAccidents.forEach(({marker}, id) => {
        if (ids.has(id)) return;
        markerLayer.removeLayer(marker);
        loadedAccidents.delete(id);
    });
}

// Clears all markers from the map and resets the loaded area and accident table, effectively removing all accident data from the view
function clearAllMarkers() {
    removeAccidentsExcept(new Set());
    loadedArea = null;
    document.querySelector("#accidentTable tbody").replaceChildren();
}