// Read accident records asynchronously without exposing the database to the browser.
// Example (inside an async function): const page = await getAccidents({limit: 10, year: {min: 2020, max: 2022}, filters: {ULAND: ['01', '02'], UJAHR: {min: 2020, max: 2022}, ISTRAD: '1'}});
async function getAccidents({limit = 100, after = 0, year, filters = {}} = {}) {
    const params = new URLSearchParams({limit, after});
    function appendFilter(key, value) {
        function appendScalar(name, scalar) {
            if ((typeof scalar !== "string" && typeof scalar !== "number") ||
                (typeof scalar === "number" && !Number.isFinite(scalar))) {
                throw new TypeError(`${name} must be a string or finite number`);
            }
            params.append(name, scalar);
        }
        if (Array.isArray(value)) {
            if (!value.length) throw new TypeError(`${key} set must not be empty`);
            for (const item of value) appendScalar(key, item);
        } else if (value !== null && typeof value === "object") {
            const keys = Object.keys(value);
            if (!keys.length || keys.some(bound => bound !== "min" && bound !== "max")) {
                throw new TypeError(`${key} range must contain min and/or max`);
            }
            for (const bound of keys) appendScalar(`${key}.${bound}`, value[bound]);
        } else {
            appendScalar(key, value);
        }
    }
    if (year !== undefined) appendFilter("year", year);
    if (filters === null || typeof filters !== "object" || Array.isArray(filters)) {
        throw new TypeError("filters must be an object");
    }
    for (const [column, value] of Object.entries(filters)) appendFilter(`filter.${column}`, value);
    const response = await fetch(`/api/accidents?${params}`);
    if (!response.ok) {
        const body = await response.json();
        throw new Error(body.error || `Request failed: ${response.status}`);
    }
    return response.json();
}