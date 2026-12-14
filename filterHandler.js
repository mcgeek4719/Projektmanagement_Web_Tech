const filterButton = document.getElementById("filterButton");

// Einrichten der Fahrzeugtypenfilter
const vehicleTypeCheckboxes = document.querySelectorAll("#vehicleTypes input");
let checkedVehicleTypes = [];

// Einrichten des Lichtverhältnisfilters
const lightConditionCheckboxes = document.querySelectorAll("#lightFilter input");
let checkedLightConditions = [];

// Einrichten des Unfallartfilters
const accidentTypeCheckboxes = document.querySelectorAll("#accidentTypeFilter input");
let checkedAccidentTypes = [];

fillInputElements(vehicleTypeCheckboxes, checkedVehicleTypes);
fillInputElements(lightConditionCheckboxes, checkedLightConditions);
fillInputElements(accidentTypeCheckboxes, checkedAccidentTypes);



// Funktion zum Füllen der Input-Elemente und Aktualisieren der Filterliste
function fillInputElements(inputElements, selectArray){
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


filterButton.addEventListener("click", () => {
    filterPackage = [...new Set([
    ...checkedVehicleTypes,
    ...checkedLightConditions,
    ...checkedAccidentTypes
    ])];

    document.getElementById("filterDebug").textContent = filterPackage.join(", ");
});