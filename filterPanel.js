// Anzeige der Filter-Seitenleiste: zeigt je Kategorie, wie viele Filter gesetzt sind.
// Liest nur den Zustand der Eingabefelder, die Filterlogik liegt in filterHandler.js.

const filterGroups = document.querySelectorAll("#filterPanel .filter-group");

function updateFilterCounts() {
    filterGroups.forEach(group => {
        const count = [...group.querySelectorAll("input")]
            .filter(input => input.type === "checkbox" ? input.checked : input.value !== "")
            .length;
        const badge = group.querySelector(".filter-count");
        badge.textContent = count;
        badge.title = `${count} ausgewählt`;
        badge.hidden = count === 0;
    });
}

document.addEventListener("change", updateFilterCounts);
// "Filter zurücksetzen" und "Aktueller Zeitraum" ändern Felder ohne change-Event
document.addEventListener("click", updateFilterCounts);
// Browser stellen Eingaben nach Neuladen oder "Zurück" teilweise wieder her
window.addEventListener("pageshow", updateFilterCounts);
