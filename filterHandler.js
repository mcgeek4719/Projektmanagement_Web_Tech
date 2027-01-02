const MIN_DATE = "2016-01-01";
const MAX_DATE = "2022-12-31";

const [dateFrom, dateTo] = document.querySelectorAll("#timestampFilter input");
const hourFrom = document.getElementById("hourFrom");
const hourTo = document.getElementById("hourTo");

// Container-ID -> Datenbankspalte
const columns = {
    federalStates: "ULAND",
    lightFilter: "ULICHTVERH",
    accidentSeverityFilter: "UKATEGORIE",
    accidentKindFilter: "UART",
    accidentTypeFilter: "UTYP1",
    roadConditionFilter: "USTRZUSTAND",
    weekdayFilter: "UWOCHENTAG"
};

const checkedValues = id =>
    [...document.querySelectorAll(`#${id} input:checked`)].map(box => box.value);

function buildAccidentFilters() {
    const filters = {};

    for (const [id, column] of Object.entries(columns)) {
        const selected = checkedValues(id);
        if (selected.length) filters[column] = selected;
    }

    // ULAND kommt als "8" und "08" vor
    if (filters.ULAND) {
        filters.ULAND = filters.ULAND.flatMap(
            code => [...new Set([code, code.padStart(2, "0")])]);
    }

    // jeder Fahrzeugtyp ist eine eigene Spalte
    for (const column of checkedValues("vehicleTypes")) {
        filters[column] = ["1"];
    }

    return filters;
}

function getTimestampFilters() {
    const from = dateFrom.value;   // "YYYY-MM-DD" oder ""
    const to = dateTo.value;
    if (!from && !to) return {};

    if (from && to && from > to) {
        throw new Error("Zeitraum: 'Von' muss vor 'Bis' liegen");
    }

    const year = date => Number(date.slice(0, 4));
    const month = date => Number(date.slice(5, 7));

    const filters = { UJAHR: {} };
    if (from) filters.UJAHR.min = year(from);
    if (to) filters.UJAHR.max = year(to);

    // Monate nur, wenn der Zeitraum innerhalb eines Jahres liegt
    if (from && to && year(from) === year(to)) {
        filters.UMONAT = { min: month(from), max: month(to) };
    }

    return filters;
}

function getHourFilter() {
    if (!hourFrom.value && !hourTo.value) return {};

    // Wertebereich und Ganzzahlen stellt clampInput sicher
    const from = Number(hourFrom.value || 0);
    const to = Number(hourTo.value || 24);
    if (from >= to) {
        throw new Error("Uhrzeit: 'von' muss vor 'bis' liegen");
    }

    // "14 bis 15" ist nur Stunde 14
    return { USTUNDE: { min: from, max: to - 1 } };
}

function applyFilters() {
    try {
        // wirft bei ungültiger Eingabe, bevor Marker entfernt werden
        appliedFilters = {...buildAccidentFilters(), ...getTimestampFilters(), ...getHourFilter()};
        document.getElementById("filterDebug").textContent = JSON.stringify(appliedFilters);
        clearAllMarkers();
        loadedArea = null;   // Neuladen erzwingen
        updateView();
    } catch (error) {
        alert("Filterfehler: " + error.message);
    }
}

function resetFilters() {
    const groups = [...Object.keys(columns), "vehicleTypes"];
    const selector = groups.map(id => `#${id} input`).join(", ");
    document.querySelectorAll(selector).forEach(box => box.checked = false);
    [dateFrom, dateTo, hourFrom, hourTo].forEach(input => input.value = "");
    applyFilters();
}

function clampInput(input, min, max) {
    input.addEventListener("change", () => {
        if (input.value === "") return;
        input.value = Math.min(Math.max(Math.trunc(Number(input.value)), min), max);
    });
}

clampInput(hourFrom, 0, 23);
clampInput(hourTo, 1, 24);

[dateFrom, dateTo].forEach(input => {
    input.min = MIN_DATE;
    input.max = MAX_DATE;
    input.addEventListener("blur", () => {
        if (!input.value) return;
        if (input.value < MIN_DATE) input.value = MIN_DATE;
        if (input.value > MAX_DATE) input.value = MAX_DATE;
    });
});

document.getElementById("currentTime").addEventListener("click", () => {
    const hour = new Date().getHours();
    hourFrom.value = hour;
    hourTo.value = hour + 1;
});

document.getElementById("filterButton").addEventListener("click", applyFilters);
document.getElementById("filterResetButton").addEventListener("click", resetFilters);