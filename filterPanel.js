
const filterPanel = document.getElementById("filterPanel");
const filterToggle = document.getElementById("filterToggle");
const filterGroups = document.querySelectorAll("#filterPanel .filter-group");

// Opens or closes the filter panel and updates the aria-expanded attribute of the toggle button
filterToggle.addEventListener("click", () => {
    const open = filterPanel.classList.toggle("open");
    filterToggle.setAttribute("aria-expanded", open);
});

new ResizeObserver(() => map?.invalidateSize()).observe(document.getElementById("mymap"));

// Updates the count badges for each filter group and the total count badge
function showCount(badge, count) {
    badge.textContent = count;
    badge.title = `${count} ausgewählt`;
    badge.hidden = count === 0;
}

// Updates the count badges for each filter group and the total count badge
function updateFilterCounts() {
    let total = 0;
    filterGroups.forEach(group => {
        const count = [...group.querySelectorAll("input")]
            .filter(input => input.type === "checkbox" ? input.checked : input.value !== "")
            .length;
        showCount(group.querySelector(".filter-count"), count);
        total += count;
    });
    showCount(document.getElementById("filterTotal"), total);
}

document.addEventListener("change", updateFilterCounts);
document.addEventListener("click", updateFilterCounts);
window.addEventListener("pageshow", updateFilterCounts);
