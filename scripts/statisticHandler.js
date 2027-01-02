const SEVERITY_LABELS = { 1: "Mit Getöteten", 2: "Mit Schwerverletzten", 3: "Mit Leichtverletzten" };
const VEHICLE_LABELS = {
    ISTFUSS: "Fußgänger", ISTRAD: "Fahrrad", ISTPKW: "Pkw",
    ISTKRAD: "Kraftrad", ISTGKFZ: "Güterkraftfahrzeug", ISTSONSTIGE: "Sonstiges"
};

const WEEKDAYS = [[2, "Montag"], [3, "Dienstag"], [4, "Mittwoch"], [5, "Donnerstag"], [6, "Freitag"], [7, "Samstag"], [1, "Sonntag"]];

// Zählt, wie oft jeder Wert eines Feldes vorkommt
function countBy(records, field) {
    const counts = {};
    for (const record of records) {
        const key = Number(record[field]);
        counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
}

// Baut die Balken aus [Name, Anzahl]-Paaren, der längste Balken füllt die ganze Breite
function barRows(rows) {
    const max = Math.max(1, ...rows.map(([, count]) => count));
    return rows.map(([label, count]) => `
        <div class="stat-row">
            <span>${label}</span><span>${formatNumber(count)}</span>
            <div class="stat-bar" style="--anteil: ${count / max}"></div>
        </div>`
    ).join("") || "<p>Keine Unfälle im Ausschnitt</p>";
}

function formatNumber(value) {
    return value.toLocaleString("de-DE");
}

// Alle Einträge mit der höchsten Anzahl (bei Gleichstand mehrere)
function mostFrequent(rows) {
    const max = Math.max(0, ...rows.map(([, count]) => count));
    if (max === 0) return "–";
    return rows.filter(([, count]) => count === max).map(([label]) => label).join(", ");
}

// 1 = Getötete, 2 = Schwerverletzte, 3 = Leichtverletzte: kleiner = schwerer
function averageSeverity(records) {
    if (!records.length) return "–";
    const sum = records.reduce((total, record) => total + Number(record.UKATEGORIE), 0);
    return (sum / records.length).toFixed(2).replace(".", ",");
}

// Kreisförmiger Mittelwert, damit 23 Uhr und 1 Uhr Mitternacht ergeben
function averageTime(records) {
    let x = 0, y = 0;
    for (const record of records) {
        // Stunde 14 steht für 14:00-14:59, daher die Mitte
        const angle = (Number(record.USTUNDE) + 0.5) / 24 * 2 * Math.PI;
        x += Math.cos(angle);
        y += Math.sin(angle);
    }
    if (Math.hypot(x, y) < 1e-6) return "–";
    const minutes = (Math.round(Math.atan2(y, x) / (2 * Math.PI) * 1440) + 1440) % 1440;
    return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")} Uhr`;
}

// Ausklappbarer Bereich, sieht durch .filter-group genauso aus wie die Filterkategorien
function statSection(id, title, open = false) {
    return `
        <details class="filter-group" ${open ? "open" : ""}>
            <summary>${title}</summary>
            <div class="stat-content" id="${id}"></div>
        </details>`;
}

// Das Gerüst entsteht nur einmal. Danach ändern sich nur die Inhalte, damit
// aufgeklappte Bereiche beim Bewegen der Karte offen bleiben.
function createStatistics() {
    document.getElementById("statistics").innerHTML = `
        <div class="stat-summary" id="statSummary"></div>
        ${statSection("statHours", "Uhrzeit", true)}
        ${statSection("statSeverity", "Unfallkategorie")}
        ${statSection("statVehicles", "Beteiligte")}
        ${statSection("statWeekdays", "Wochentag")}`;

    const hours = document.getElementById("statHours");
    hours.innerHTML = `
        <p class="hour-info"></p>
        <div class="hour-chart" role="img"></div>
        <div class="hour-axis" aria-hidden="true">
            <span>0</span><span>6</span><span>12</span><span>18</span><span>24 Uhr</span>
        </div>`;
    const chart = hours.querySelector(".hour-chart");
    const info = hours.querySelector(".hour-info");
    chart.addEventListener("pointerover", event => {
        const column = event.target.closest(".hour-column");
        if (column) info.textContent = column.dataset.info;
    });
    chart.addEventListener("pointerleave", () => info.textContent = chart.dataset.info);
}

// Säulendiagramm mit einer Säule pro Stunde
function updateHourChart(counts) {
    const total = counts.reduce((sum, count) => sum + count, 0);
    const max = Math.max(...counts);
    const top = axisMaximum(max);
    const range = hour => `${hour}–${hour + 1} Uhr`;

    const chart = document.querySelector("#statHours .hour-chart");
    chart.innerHTML = `
        <span class="hour-line" style="--hoehe: 1">${formatNumber(top)}</span>
        <span class="hour-line" style="--hoehe: 0.5">${formatNumber(top / 2)}</span>`
        + counts.map((count, hour) => {
            const share = total ? (count / total * 100).toFixed(1).replace(".", ",") : 0;
            const info = `${range(hour)}: ${formatNumber(count)} ${count === 1 ? "Unfall" : "Unfälle"} (${share} %)`;
            return `<div class="hour-column${max > 0 && count === max ? " peak" : ""}" data-info="${info}">
                <div style="--hoehe: ${count / top}"></div></div>`;
        }).join("");

    const peaks = mostFrequent(counts.map((count, hour) => [range(hour), count]));
    chart.dataset.info = max > 0
        ? `Am häufigsten: ${peaks} (${formatNumber(max)})`
        : "Keine Unfälle im Ausschnitt";
    chart.setAttribute("aria-label", `Unfälle nach Uhrzeit. ${chart.dataset.info}`);
    document.querySelector("#statHours .hour-info").textContent = chart.dataset.info;
}

// Nächster runder Wert für die Achse, dessen Hälfte auch eine ganze Zahl ist: 87 -> 100, 130 -> 160
function axisMaximum(value) {
    if (value <= 2) return 2;
    const power = 10 ** Math.floor(Math.log10(value));
    return [1, 1.6, 2, 3, 4, 5, 6, 8, 10].map(step => step * power)
        .find(candidate => candidate >= value && candidate % 2 === 0);
}

function updateStatistics(records) {
    if (!document.getElementById("statSummary")) createStatistics();

    const severity = countBy(records, "UKATEGORIE");
    const weekdays = countBy(records, "UWOCHENTAG");
    const hours = countBy(records, "USTUNDE");

    const vehicleRows = Object.entries(VEHICLE_LABELS).map(([field, label]) =>
        [label, records.filter(record => Number(record[field]) === 1).length]);
    const weekdayRows = WEEKDAYS.map(([code, label]) => [label, weekdays[code] ?? 0]);
    const severityRows = Object.entries(SEVERITY_LABELS).map(([code, label]) =>
        [`<i class="severity-dot" style="background:${SEVERITY[code].color}"></i>${label}`, severity[code] ?? 0]);

    document.getElementById("statSummary").innerHTML = `
        <p><strong>${formatNumber(records.length)}</strong> ${records.length === 1 ? "Unfall" : "Unfälle"} im Kartenausschnitt</p>
        <dl>
            <dt>Durchschnittliche Schwere<small>1 = tödlich, 3 = leicht</small></dt><dd>${averageSeverity(records)}</dd>
            <dt>Durchschnittliche Uhrzeit</dt><dd>${averageTime(records)}</dd>
            <dt>Häufigste Beteiligte</dt><dd>${mostFrequent(vehicleRows)}</dd>
            <dt>Häufigster Wochentag</dt><dd>${mostFrequent(weekdayRows)}</dd>
        </dl>`;

    updateHourChart(Array.from({ length: 24 }, (_, hour) => hours[hour] ?? 0));
    document.getElementById("statSeverity").innerHTML = barRows(severityRows);
    document.getElementById("statVehicles").innerHTML = barRows(vehicleRows.filter(([, count]) => count > 0));
    document.getElementById("statWeekdays").innerHTML = barRows(weekdayRows);
}