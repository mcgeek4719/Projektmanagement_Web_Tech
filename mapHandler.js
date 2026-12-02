// mapHandler.js

// globale Variablen für die Marker einer Karte
let markerLayer = null;

// richtet eine Leaflet-Karte ein und gibt sie zurück
function initMap() {
    map = L.map('mymap', {
        center: [50, 8],
        zoom: 14
    });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map); 

    // Layer für Marker erstellen und zur Karte hinzufügen
    markerLayer = L.layerGroup().addTo(map); 

    return map;
}

// Funktion zum Entfernen aller Marker
function clearAllMarkers() {
    markerLayer.clearLayers(); // alle Marker aus dem Layer entfernen
    features = [];
}