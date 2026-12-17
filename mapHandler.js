// mapHandler.js

// globale Variablen für die Marker einer Karte
let map = null;
let markerLayer = null;
let requestID = null;
let debounceTimeout = null;

const MAX_MARKERS = 300; // maximale Anzahl an Markern, die angezeigt werden sollen

const SEVERITY = {
"1": {label: "Unfall mit Getöteten", color: "#7b0000"},
    "2": {label: "Unfall mit Schwerverletzten", color: "#e8590c"},
    "3": {label: "Unfall mit Leichtverletzten", color: "#ffd43b"}
};
const UNKNOWN = {label: "Unbekannt", color: "#868e96"};
// richtet eine Leaflet-Karte ein und gibt sie zurück
function initMap() {
    map = L.map('mymap', {
        center: [49.98, 8.3],
        zoom: 11
    });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    referrerPolicy: 'strict-origin-when-cross-origin',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map);

    // Layer für Marker erstellen und zur Karte hinzufügen
    markerLayer = L.layerGroup().addTo(map);
    addLegend();
    map.on('moveend', () => {
        clearTimeout(debounceTimeout);
        debounceTimeout = setTimeout(loadAccidents, 300);
    });
    loadAccidents(); // initiale Ladung der Unfälle
    return map;
}
// Lädt die Unfälle im sichtbaren Kartenausschnitt seitenweise per AJAX
async function loadAccidents() {
    const current = ++requestID;
    clearAllMarkers();

    if (map.getZoom() < 11) {
        setStatus("Bitte näher heranzoomen, um Unfälle zu sehen.");
        return;
    }

    const bounds = map.getBounds();
    const filters = {
        XGCSWGS84: {min: bounds.getWest(), max: bounds.getEast()},
        YGCSWGS84: {min: bounds.getSouth(), max: bounds.getNorth()}
    };

    let after = 0;
    let count = 0;
    setStatus("Lade Unfälle …");
    try {
        do {
            const page = await getAccidents({limit: 1000, after, filters});
            if (current !== requestID) return; // Karte wurde inzwischen bewegt
            page.results.forEach(addMarker);
            count += page.results.length;
            after = page.next_after;
        } while (after !== null && count < MAX_MARKERS);

        setStatus(after !== null
            ? `Nur die ersten ${count} Unfälle angezeigt. Bitte näher heranzoomen.`
            : `${count} Unfälle im Ausschnitt`);
    } catch (error) {
        if (current === requestID) setStatus("Fehler beim Laden: " + error.message);
    }
}

// Fügt einen farbigen Marker für einen Datensatz ein
function addMarker(record) {
    const data = record.data;
    // Koordinaten haben in der CSV ein Dezimalkomma
    const lat = parseFloat(String(data.YGCSWGS84).replace(",", "."));
    const lng = parseFloat(String(data.XGCSWGS84).replace(",", "."));
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    const severity = SEVERITY[data.UKATEGORIE] || UNKNOWN;
    L.circleMarker([lat, lng], {
        radius: 6,
        color: "#333",
        weight: 1,
        fillColor: severity.color,
        fillOpacity: 0.85
    })
        .bindPopup(`<strong>${severity.label}</strong><br>` +
            `Jahr: ${Number(data.UJAHR)}, Monat: ${Number(data.UMONAT)}, Stunde: ${Number(data.USTUNDE)}`)
        .addTo(markerLayer);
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

// Funktion zum Entfernen aller Marker
function clearAllMarkers() {
    markerLayer.clearLayers(); // alle Marker aus dem Layer entfernen
}