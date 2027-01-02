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

// Baut eine Überschrift mit Balken aus [Name, Anzahl]-Paaren
function barSection(title, rows) {
    const max = Math.max(1, ...rows.map(([, count]) => count));
    const bars = rows.map(([label, count]) => `
        <div>${label}: ${count}</div>
        <div class="stat-bar" style="--anteil: ${count / max}"></div>`
    ).join("");
    return `<h3>${title}</h3>${bars}`;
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
    // keine Daten oder gleichmäßig verteilt: kein sinnvoller Mittelwert
    if (Math.hypot(x, y) < 1e-6) return "–";
    const minutes = (Math.round(Math.atan2(y, x) / (2 * Math.PI) * 1440) + 1440) % 1440;
    return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")} Uhr`;
}

function updateStatistics(records) {
    const severity = countBy(records, "UKATEGORIE");
    const weekdays = countBy(records, "UWOCHENTAG");
    const hours = countBy(records, "USTUNDE");

    const vehicleRows = Object.entries(VEHICLE_LABELS).map(([field, label]) =>
        [label, records.filter(record => Number(record[field]) === 1).length]);
    const weekdayRows = WEEKDAYS.map(([code, label]) => [label, weekdays[code] ?? 0]);

    document.getElementById("statistics").innerHTML = `
        <p>${records.length} Unfälle im Kartenausschnitt</p>
        <p>Durchschnittliche Schwere: ${averageSeverity(records)} (1 = tödlich, 3 = leicht)</p>
        <p>Häufigste Beteiligte: ${mostFrequent(vehicleRows)}</p>
        <p>Häufigster Wochentag: ${mostFrequent(weekdayRows)}</p>
        <p>Durchschnittliche Uhrzeit: ${averageTime(records)}</p>
        ${barSection("Unfallkategorie",
            Object.entries(SEVERITY_LABELS).map(([code, label]) => [label, severity[code] ?? 0]))}
        ${barSection("Beteiligte", vehicleRows.filter(([, count]) => count > 0))}
        ${barSection("Wochentag", weekdayRows)}
        ${barSection("Uhrzeit",
            Array.from({ length: 24 }, (_, hour) => [`${hour} Uhr`, hours[hour] ?? 0])
                .filter(([, count]) => count > 0))}
    `;
}