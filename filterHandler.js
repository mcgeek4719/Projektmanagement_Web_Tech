const filterButton = document.getElementById("filterButton");
const filterResetButton = document.getElementById("filterResetButton");

// Einrichten des Bundeslandfilters
const federalStateCheckboxes = document.querySelectorAll("#federalStates input");
let checkedFederalStates = [];

// Einrichten des Fahrzeugtypenfilters
const vehicleTypeCheckboxes = document.querySelectorAll("#vehicleTypes input");
let checkedVehicleTypes = new Map();
checkedVehicleTypes.set("ByFoot", false);
checkedVehicleTypes.set("Bike", false);
checkedVehicleTypes.set("PKW", false);
checkedVehicleTypes.set("Krad", false);
checkedVehicleTypes.set("Gkfz", false);
checkedVehicleTypes.set("vehicleOther", false);

// Einrichten des Zeitraumfilters
const timeStamps = document.querySelectorAll("#timestampFilter input");
let selectedTimeStamps = [];
const currentTimeButton = document.getElementById("currentTime");

// Einrichten des Lichtverhältnisfilters
const lightConditionCheckboxes = document.querySelectorAll("#lightFilter input");
let checkedLightConditions = [];

// Einrichten des Unfallkategorienfilters
const accidentSeverityCheckboxes = document.querySelectorAll("#accidentSeverityFilter input");
let checkedAccidentSeverities = [];

// Einrichten des Unfallartenfilters
const accidentKindCheckboxes = document.querySelectorAll("#accidentKindFilter input");
let checkedAccidentKinds = [];

// Einrichten des Unfalltypenfilters
const accidentTypeCheckboxes = document.querySelectorAll("#accidentTypeFilter input");
let checkedAccidentTypes = [];

// Einrichten des Straßenzustandfilters
const roadConditionCheckboxes = document.querySelectorAll("#roadConditionFilter input");
let checkedRoadConditions = [];

// Funktion zum Füllen der Input-Elemente und Aktualisieren der Filterliste
function fillCheckboxElements(inputElements, selectArray){
    // Für jedes Inputelement
    inputElements.forEach(item => {
        // Fügt einen EventListener hinzu, der
        item.addEventListener("change", function() {


            selectArray.length = 0;

            // bei Update von einem Filterelement die Filterliste updated
            inputElements.forEach(item => {
                if (item.checked) {
                    selectArray.push(item.value);
                }
            });
        });

    });
}

function fillTimestampElements(inputElements, selectArray) {
    inputElements.forEach(item => {
        item.addEventListener("change", function() {

            selectArray.length = 0;

            inputElements.forEach(item => {
                if (item.value !== "") {
                    selectArray.push(item.value);
                }
            });
        });
    });
}

function fillVehicleTypeElements(inputElements, selectMap) {
    inputElements.forEach(item => {
        item.addEventListener("change", function() {

            selectMap.forEach((value, key) => {
                selectMap.set(key, false);
            })

            inputElements.forEach(item => {
                if (item.checked) {
                    selectMap.set(item.value, true);
                }
            })
        })
    })
}

function formatDateTime(timestamp) {
    const date = new Date(timestamp);

    return date.getFullYear() + "-" +
        String(date.getMonth() + 1).padStart(2, "0") + "-" +
        String(date.getDate()).padStart(2, "0") + "T" +
        String(date.getHours()).padStart(2, "0") + ":" +
        String(date.getMinutes()).padStart(2, "0");
}


function getTimestampFilters() {
    const [start, end] = timeStamps;
    const filters = {};
    if (!start.value && !end.value) return filters;

    const from = start.value ? new Date(start.value) : null;
    const to   = end.value   ? new Date(end.value)   : null;

    if (from && to && from > to) {
        throw new Error("Zeitraum: 'Von' muss vor 'Bis' liegen");
    }

    // Year range (from the picked dates)
    if (from) filters.UJAHR = { ...(filters.UJAHR ?? {}), min: from.getFullYear() };
    if (to)   filters.UJAHR = { ...(filters.UJAHR ?? {}), max: to.getFullYear() };

    // Month range — only meaningful if the whole range is within one year
    if (from && to && from.getFullYear() === to.getFullYear()) {
        filters.UMONAT = { min: from.getMonth() + 1, max: to.getMonth() + 1 };
    }

    // Hour range — only meaningful if the whole range is within one day
    const sameDay = from && to &&
        from.toDateString() === to.toDateString();
    if (sameDay) {
        filters.USTUNDE = { min: from.getHours(), max: to.getHours() };
    }

    return filters;
}

// Debug Function
function getFilterResult(){
    let filterPackage = [
        ...checkedFederalStates,
        ...[...checkedVehicleTypes.keys()].filter(key => checkedVehicleTypes.get(key)),
        ...selectedTimeStamps,
        ...checkedLightConditions,
        ...checkedAccidentSeverities,
        ...checkedAccidentKinds,
        ...checkedAccidentTypes,
        ...checkedRoadConditions
    ];

    // Debug
   document.getElementById("filterDebug").textContent = filterPackage.join(", ");
   getFilterPackage();

   return filterPackage;
}


filterResetButton.addEventListener("click", () => {

    // Reset all checkboxes
    const allCheckboxes = document.querySelectorAll(
        "#federalStates input, #vehicleTypes input, #lightFilter input, #accidentSeverityFilter input, #accidentKindFilter input, #accidentTypeFilter input, #roadConditionFilter input"
    );

    allCheckboxes.forEach(item => {
        item.checked = false;
    });

    // Reset timestamps
    timeStamps.forEach(item => {
        item.value = "";
    });

    // Empty all filter arrays
    checkedFederalStates.length = 0;

    checkedVehicleTypes.forEach((value, key) => {
    checkedVehicleTypes.set(key, false);
    });

    selectedTimeStamps.length = 0;
    checkedLightConditions.length = 0;
    checkedAccidentSeverities.length = 0;
    checkedAccidentKinds.length = 0;
    checkedAccidentTypes.length = 0;
    checkedRoadConditions.length = 0;

    // Update debug output and reload the map without filters
    applyFilters();
});


fillCheckboxElements(federalStateCheckboxes, checkedFederalStates);
fillVehicleTypeElements(vehicleTypeCheckboxes, checkedVehicleTypes);
fillTimestampElements(timeStamps, selectedTimeStamps);
currentTimeButton.addEventListener("click", () => {
    const now = Date.now();

    selectedTimeStamps.splice(0, selectedTimeStamps.length,
        formatDateTime(now - 60 * 60 * 1000),
        formatDateTime(now)
    );

    timeStamps[0].value = selectedTimeStamps[0];
    timeStamps[1].value = selectedTimeStamps[1];
})

fillCheckboxElements(lightConditionCheckboxes, checkedLightConditions);
fillCheckboxElements(accidentSeverityCheckboxes, checkedAccidentSeverities);
fillCheckboxElements(accidentKindCheckboxes, checkedAccidentKinds);
fillCheckboxElements(accidentTypeCheckboxes, checkedAccidentTypes);
fillCheckboxElements(roadConditionCheckboxes, checkedRoadConditions);

filterButton.addEventListener("click", applyFilters);

function applyFilters() {
    try {
        // throws on invalid input, before any markers are dropped
        const filters = {...buildAccidentFilters(), ...getTimestampFilters()};
        appliedFilters = filters;
        getFilterResult();                 // still updates debug output
        clearAllMarkers();                 // drop old markers
        loadedArea = null;                 // force a fresh load
        updateView();                      // triggers loadAccidents with new filters
    } catch (error) {
        alert("Filterfehler: " + error.message);
    }
}