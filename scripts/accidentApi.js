/**
 * Fetches a page of accident records from the accident API.
 *
 * @param {object} [options={}] Options for pagination and filtering.
 * @param {number} [options.limit=100] Maximum number of records to return.
 * @param {number} [options.after=0] Record offset used for pagination.
 * @param {string|number|object} [options.year] Accident year or year range.
 * @param {object} [options.filters={}] Column filters, including value lists and ranges.
 * @returns {Promise<object[]>} A promise that resolves to the accident records.
 * @throws {TypeError} If a pagination or filter value is invalid.
 * @throws {Error} If the API request fails.
 */
async function getAccidents({limit = 100, after = 0, year, filters = {}} = {}) {
    return requestApi("api/accidents.php", new URLSearchParams({limit, after}), year, filters);
}

/**
 * Fetches the number of accidents per district.
 *
 * @param {object} [filters={}] Column filters as in getAccidents, whole numbers only.
 * @returns {Promise<object>} A promise that resolves to {results: [{code, lat, lng, years, total, killed, severe, light}]}.
 */
async function getDistricts(filters = {}) {
    return requestApi("api/districts.php", new URLSearchParams(), undefined, filters);
}

// Adds the filters to the parameters and sends the request
async function requestApi(url, params, year, filters) {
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
    const response = await fetch(`${url}?${params}`);
    if (!response.ok) {
        const body = await response.json();
        throw new Error(body.error || `Request failed: ${response.status}`);
    }
    return response.json();
}