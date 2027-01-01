
const statisticsPanel = document.getElementById("statisticsPanel");
const statisticsToggle = document.getElementById("statisticsToggle");

statisticsToggle.addEventListener("click", () => {
    const open = statisticsPanel.classList.toggle("open");
    statisticsToggle.setAttribute("aria-expanded", open);
});

new ResizeObserver(() => map?.invalidateSize()).observe(document.getElementById("mymap"));
