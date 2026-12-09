

// Fahrzeugtyp Filterung

// Einrichten der Fahrzeugtypenfilter
const vehicleTypeCheckboxes = document.querySelectorAll("#vehicleTypes input");
// Erstmal zum Debuggen, hier später anpassen
const outputPort = document.getElementById("vehicleFilterDebug");

fillInputElements(vehicleTypeCheckboxes, outputPort);

// Einrichten des Lichtverhältnisfilters
const lightConditionCheckboxes = document.querySelectorAll("#lightFilter input");

// Einrichten des Unfallartfilters
const accidentTypeCheckboxes = document.querySelectorAll("#accidentTypeFilter input");

// Funktion zum Füllen der Input-Elemente und Aktualisieren der Filterliste
function fillInputElements(inputElements, outputElement){
    // Für jedes Inputelement
    inputElements.forEach(item => {
        // Fügt einen EventListener hinzu, der
        item.addEventListener("change", function() {

            // bei Update von einem Filterelement die Filterliste updated
            const selectedItems = [];

            inputElements.forEach(item => {
                if (item.checked) {
                    selectedItems.push(item.value);
                }
            });

            // Erstmal zum Debuggen, hier später anpassen
            outputElement.textContent = selectedItems.join(", ");
        });

    });
}