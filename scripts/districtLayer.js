// districtLayer.js
// Shows one circle per district while the map is zoomed out too far for single accidents.
// mapHandler.js calls showDistricts() and hideDistricts() in updateView().

let districtLayer = null;
let districtLegend = null;
let districts = [];               // results of the last request
let loadedDistrictFilters = null; // filters of the last request as JSON, null before the first one
let pendingDistrictFilters = null;
let districtViewActive = false;

const DISTRICT_RADIUS = 26;       // radius of the largest circle at zoom 6
const DISTRICT_RADIUS_GROWTH = 1.6; // factor per zoom level
const DISTRICT_MAX_RADIUS = 100;
const DISTRICT_LABEL_RADIUS = 15; // smaller circles have no number, only the tooltip
const DISTRICT_STYLE = {color: "#24123f", weight: 1, fillColor: "#6a35cf", fillOpacity: 0.55};
const NO_DATA_STYLE = {color: "#555", weight: 1, dashArray: "3 3", fillColor: "#adb5bd", fillOpacity: 0.6};

const DISTRICT_COLUMNS = [
    ["Kreis", district => districtName(district)],
    ["Bundesland", district => BUNDESLAND[Number(district.code.slice(0, 2))]],
    ["Unfälle pro Jahr (Ø)", district => formatAverage(district)],
    ["Unfälle gesamt", district => formatCount(district.total)],
    ["mit Getöteten", district => formatCount(district.killed)],
    ["mit Schwerverletzten", district => formatCount(district.severe)],
    ["mit Leichtverletzten", district => formatCount(district.light)],
    ["Jahre mit Daten", district => district.years]
];

// Called once by initMap(), after the accident table was created
function initDistrictView() {
    districtLayer = L.layerGroup();

    districtLegend = L.control({position: "bottomright"});
    districtLegend.onAdd = () => L.DomUtil.create("div", "legend district-legend");
    districtLegend.addTo(map);

    // Second table next to the accident table, only one of them is visible
    const table = document.createElement("table");
    table.id = "districtTable";
    table.hidden = true;
    const headRow = table.createTHead().insertRow();
    DISTRICT_COLUMNS.forEach(([label]) => {
        const th = document.createElement("th");
        th.scope = "col";
        th.textContent = label;
        headRow.append(th);
    });
    table.createTBody();
    document.getElementById("accidentTable").append(table);
}

// Switches between the accident view and the district view
function setDistrictView(active) {
    if (districtViewActive === active) return;
    districtViewActive = active;
    map.getContainer().classList.toggle("district-view", active); // selects the legend, see style.css
    if (active) districtLayer.addTo(map);
    else districtLayer.remove();
    document.querySelectorAll("#accidentTable table").forEach(table => {
        table.hidden = (table.id === "districtTable") !== active;
    });
    document.getElementById("tableHeading").textContent =
        active ? "Kreise im Kartenausschnitt" : "Unfälle im Kartenausschnitt";
}

function hideDistricts() {
    setDistrictView(false);
}

// Draws the districts, the data is only requested again if the filters have changed
async function showDistricts() {
    setDistrictView(true);
    const filters = JSON.stringify(appliedFilters);
    if (filters === loadedDistrictFilters) {
        drawDistricts();
        return;
    }
    setStatus("Lade Kreise …");
    if (filters === pendingDistrictFilters) return;
    pendingDistrictFilters = filters;
    try {
        const {results} = await getDistricts(appliedFilters);
        if (filters !== pendingDistrictFilters) return; // the filters were changed in the meantime
        districts = results;
        loadedDistrictFilters = filters;
        if (districtViewActive) drawDistricts();
    } catch (error) {
        if (filters === pendingDistrictFilters && districtViewActive) {
            setStatus("Fehler beim Laden: " + error.message);
        }
    } finally {
        if (filters === pendingDistrictFilters) pendingDistrictFilters = null;
    }
}

// The states have data for a different number of years, so the circles show the average per year
function averagePerYear(district) {
    return district.years > 0 ? district.total / district.years : 0;
}

function drawDistricts() {
    const bounds = map.getBounds();
    const maximum = Math.max(...districts.map(averagePerYear));
    const maxRadius = Math.min(
        DISTRICT_RADIUS * DISTRICT_RADIUS_GROWTH ** (map.getZoom() - 6), DISTRICT_MAX_RADIUS);
    // The area of a circle is proportional to the number of accidents
    const toRadius = average => Math.max(maxRadius * Math.sqrt(average / maximum), 2.5);

    districtLayer.clearLayers();
    const withAccidents = districts
        .filter(district => district.total > 0)
        .sort((a, b) => averagePerYear(b) - averagePerYear(a)); // small circles are drawn on top
    const withoutData = districts.filter(district => district.years === 0);

    withoutData.forEach(district => addDistrictCircle(district, {...NO_DATA_STYLE, radius: 4}));
    withAccidents.forEach(district => {
        const radius = toRadius(averagePerYear(district));
        addDistrictCircle(district, {...DISTRICT_STYLE, radius});
        if (radius >= DISTRICT_LABEL_RADIUS) addDistrictLabel(district);
    });

    const visible = withAccidents.filter(({lat, lng}) => bounds.contains([lat, lng]));
    document.querySelector("#districtTable tbody").replaceChildren(...visible.map(createDistrictRow));
    updateDistrictLegend(maximum, maxRadius, withoutData.length > 0);
    setStatus(withAccidents.length === 0
        ? "Keine Unfälle für diese Filter"
        : `${visible.length} Kreise im Ausschnitt, Unfälle pro Jahr im Durchschnitt. Kreis anklicken, um die Unfälle zu sehen.`);
}

function addDistrictCircle(district, style) {
    L.circleMarker([district.lat, district.lng], style)
        .bindTooltip(() => createDistrictTooltip(district))
        .on("click", () => zoomToDistrict(district))
        .addTo(districtLayer);
}

// Not interactive, so that the circle below the number can be clicked
function addDistrictLabel(district) {
    L.marker([district.lat, district.lng], {
        icon: L.divIcon({className: "district-label", html: formatAverage(district), iconSize: [50, 16]}),
        interactive: false,
        keyboard: false
    }).addTo(districtLayer);
}

function createDistrictTooltip(district) {
    const lines = district.years === 0
        ? ["Keine Daten für diesen Zeitraum"]
        : [
            `${formatAverage(district)} Unfälle pro Jahr (Ø)`,
            `${formatCount(district.total)} in ${district.years} ${district.years === 1 ? "Jahr" : "Jahren"}, davon`,
            `${formatCount(district.killed)} mit Getöteten`,
            `${formatCount(district.severe)} mit Schwerverletzten`,
            `${formatCount(district.light)} mit Leichtverletzten`
        ];
    const root = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = districtName(district);
    root.append(name);
    lines.forEach(line => root.append(document.createElement("br"), line));
    return root;
}

function createDistrictRow(district) {
    const row = document.createElement("tr");
    DISTRICT_COLUMNS.forEach(([, format]) => row.insertCell().textContent = format(district));
    row.addEventListener("click", () => {
        map.getContainer().scrollIntoView({behavior: "smooth", block: "nearest"});
        zoomToDistrict(district);
    });
    return row;
}

// Zooms in just far enough for the single accidents to appear
function zoomToDistrict({lat, lng}) {
    map.flyTo([lat, lng], MIN_ACCIDENT_ZOOM, {duration: 1});
}

// Shows two or three circles with round numbers in their current size
function updateDistrictLegend(maximum, maxRadius, hasMissingData) {
    const largest = roundDown(maximum * Math.min(1, (24 / maxRadius) ** 2)); // at most 24 px radius
    const sizes = maximum > 0
        ? [...new Set([largest, roundDown(largest / 4), roundDown(largest / 20)])].filter(value => value > 0)
        : [];
    districtLegend.getContainer().innerHTML = "<strong>Unfälle pro Jahr (Ø)</strong>"
        + sizes.map(value => {
            const diameter = 2 * maxRadius * Math.sqrt(value / maximum);
            return `<div><span class="district-size"><i style="width:${diameter}px;height:${diameter}px"></i></span>`
                + `${formatCount(value)}</div>`;
        }).join("")
        + (hasMissingData ? '<div><span class="district-size"><i class="no-data"></i></span>keine Daten</div>' : "");
}

// 13500 -> 10000, 4700 -> 2000, 890 -> 500, values below 1 -> 0
function roundDown(value) {
    if (value < 1) return 0;
    const power = 10 ** Math.floor(Math.log10(value));
    return [5, 2, 1].find(step => step * power <= value) * power;
}

function districtName({code}) {
    return REGION_NAMES[code]?.[0] ?? `Kreis ${code}`;
}

function formatCount(value) {
    return value.toLocaleString("de-DE");
}

// Small averages keep one decimal place
function formatAverage(district) {
    const average = averagePerYear(district);
    return average.toLocaleString("de-DE", {maximumFractionDigits: average < 10 ? 1 : 0});
}
