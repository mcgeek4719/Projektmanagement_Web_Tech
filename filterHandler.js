const filterButton = document.getElementById("filterButton");

// Einrichten der Fahrzeugtypenfilter
const vehicleTypeCheckboxes = document.querySelectorAll("#vehicleTypes input");
let checkedVehicleTypes = [];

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

function formatDateTime(timestamp) {
    const date = new Date(timestamp);

    return date.getFullYear() + "-" +
        String(date.getMonth() + 1).padStart(2, "0") + "-" +
        String(date.getDate()).padStart(2, "0") + "T" +
        String(date.getHours()).padStart(2, "0") + ":" +
        String(date.getMinutes()).padStart(2, "0");
}
function debugFilters(){
    filterPackage = [...new Set([
        ...checkedVehicleTypes,
        ...selectedTimeStamps,
        ...checkedLightConditions,
        ...checkedAccidentSeverities,
        ...checkedAccidentKinds,
        ...checkedAccidentTypes
    ])];

   document.getElementById("filterDebug").textContent = filterPackage.join(", ");
}



fillCheckboxElements(vehicleTypeCheckboxes, checkedVehicleTypes);
fillTimestampElements(timeStamps, selectedTimeStamps);
currentTimeButton.addEventListener("click", () => {
    const now = Date.now();

    selectedTimeStamps = [
        formatDateTime(now - 60 * 60 * 1000),
        formatDateTime(now)
    ];

    timeStamps[0].value = selectedTimeStamps[0];
    timeStamps[1].value = selectedTimeStamps[1];
})

fillCheckboxElements(lightConditionCheckboxes, checkedLightConditions);
fillCheckboxElements(accidentSeverityCheckboxes, checkedAccidentSeverities);
fillCheckboxElements(accidentKindCheckboxes, checkedAccidentKinds);
fillCheckboxElements(accidentTypeCheckboxes, checkedAccidentTypes);

filterButton.addEventListener("click", debugFilters);