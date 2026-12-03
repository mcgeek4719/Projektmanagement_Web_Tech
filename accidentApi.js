// Read accident records asynchronously without exposing the database to the browser.
// Example (inside an async function): const page = await getAccidents({limit: 10, after: 0, year: 2022, filters: {ULAND: '01', ISTRAD: '1'}});
async function getAccidents({limit = 100, after = 0, year, filters = {}} = {}) {
    const params = new URLSearchParams({limit, after});
    if (year !== undefined) params.set("year", year);
    for (const [column, value] of Object.entries(filters)) params.set(`filter.${column}`, value);
    const response = await fetch(`/api/accidents?${params}`);
    if (!response.ok) {
        const body = await response.json();
        throw new Error(body.error || `Request failed: ${response.status}`);
    }
    return response.json();
}