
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
document.addEventListener("click", updateFilterCounts);
window.addEventListener("pageshow", updateFilterCounts);
