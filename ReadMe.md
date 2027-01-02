Dies ist das Projekt der Gruppe A13 von WiSe 2026/27.

Mitglieder sind Gabriel Höpfner, Nils Kronfeld und Franz Horatio Ingo Hirsch

### XAMPP Setup

1. Copy the project folder into `C:\xampp\htdocs` and start Apache and MySQL from the XAMPP Control Panel.
2. In phpMyAdmin (`http://localhost/phpmyadmin`), import `set_up_files/database.sql`. This creates the `accidentdb` database and its tables.
3. From the project folder, import all CSV data using XAMPP's PHP CLI:

```powershell
C:\xampp\php\php.exe set_up_files\import.php
```

4. Build the data for the district view (repeat this after every import):

```powershell
C:\xampp\php\php.exe set_up_files\build_districts.php
```

5. Open `http://localhost/Projektmanagement_Web_Tech/` (adjust the folder name if needed).

The PHP API uses PDO MySQL and defaults to XAMPP's `root` account with no password. Change the defaults in `config.php`, or set `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` environment variables for a different MySQL/MariaDB account. Re-run the import command whenever source CSV files change. The importer replaces the records in one transaction and can only be run from the command line.

Before importing, the CLI importer detects physical RAM (Windows PowerShell or `/proc/meminfo`) and sets MariaDB's global InnoDB buffer pool to 20% of RAM, between 64 MiB and 4 GiB. This setting is automatic, applies until the database server restarts, and requires a database account allowed to change global system variables.

### Database and API

The API endpoint is `api/accidents.php`. It returns `{ "results": [{ "id": 1, "source": "...", "data": { ... } }], "next_after": 1 }`. All CSV columns are available under uppercase names, with absent columns set to `null`. Values remain strings, preserving leading zeroes and comma-decimal coordinates. Equivalent names are normalized: `OBJECTID_1` to `OBJECTID`, `UIDENTSTLA` to `UIDENTSTLAE`, `LICHT` to `ULICHTVERH`, `ISTSONSTIG` to `ISTSONSTIGE`, and `ISTSTRASSE`, `STRZUSTAND`, and `ISTSTRASSENZUSTAND` to `USTRZUSTAND`. `FID` remains separate. Reimport existing databases after updating the backend. The source data contains year, month, weekday and hour, but not a day of the month, so it cannot support exact date filtering.

Optional pagination parameters are `limit` (1–1000, default 100) and `after` (the last returned ID, default 0). Pass `next_after` as `after` to fetch the next page; `null` means there are no more records.

Filter any normalized column using `filter.COLUMN`, including year as `filter.UJAHR`; the existing `year` parameter is also supported. Each filter accepts one exact value, a set (repeat its parameter, OR within the set), or an inclusive numeric range using `.min` and/or `.max`. Different filters are combined with AND. Exact column values are strings and must match leading zeroes and decimal commas; ranges compare numbers, accepting decimal commas or dots. Missing or nonnumeric values do not match ranges. Year values must be integers from 1 to 9999. A set and range cannot be combined for the same filter; sets contain at most 500 values.

For example, `api/accidents.php?year.min=2018&year.max=2022&filter.ULAND=01&filter.ULAND=02`. Browser code can call `await getAccidents({year: {min: 2018, max: 2022}, filters: {ULAND: ['01', '02'], USTUNDE: {min: 8, max: 17}}})`; errors reject the promise. Filter controls are not yet connected to the data.


### Map and Accident Table

`mapHandler.js` controls the accident map: it loads the accidents in the visible area, draws them as markers, lists them in the table below the map and provides the legend and the place search. `main.html` starts it by calling `initMap()` once the page has loaded.

Requirements

 | Needed                                                  | Used for                                          | 
 | ------------------------------------------------------- | ------------------------------------------------- |
 | Leaflet 1.9.4                                           | map, markers, popups                              |
 | `accidentApi.js`                                        | `getAccidents()` loads the accident data          |
 | `regionNames.js`                                        | names of districts and municipalities             |
 | `style.css`                                             | appearance of legend, search bar, popup and table |
 | `#mymap`, `#mapStatus`, `#accidentTable` in `main.html` | containers for map, status text and table         |
 
 The map tiles (OpenStreetMap) and the place search (Photon) need an internet connection.

How accidents are loaded

 1. `initMap()` creates the map and calls `updateView()`. After that, `updateView()` runs 300 ms after every pan or zoom.
 2. Below zoom level 11, one circle per district is shown instead of single accidents (see District view).
 3. Accidents that are already loaded are shown immediately. `loadAccidents()` only requests data if the visible area is not fully covered.
 4. Data is requested in pages of 1000 accidents and for an area larger than the visible one, so that small movements need no new request.
 5. Loading stops at 4000 accidents. The status text then says that there are more, and zooming in loads them.
 6. If the map is moved while data is loading, the outdated request is ignored (`requestID`).

 The filters in the side panel are not connected to the map yet. They would have to be added to the `filters` object in `loadAccidents()`.

Features

 - **Markers:** The color shows the severity (`SEVERITY`). A click opens a popup with all details.
 - **Table:** Lists the accidents in the visible area. A click on a row moves the map to the accident and highlights it. The list stays unchanged until the map is moved.
 - **Place search:** Finds places and streets in Germany, including incomplete names. A single exact match is opened directly, otherwise up to six suggestions are shown. The selected place is marked with a sign, which disappears when the search field is cleared.
 - **District and municipality:** `formatRegion()` translates the official codes into names. Codes that are not in the list (as of 2019) are shown as a number, for example `Nr. 105`.

Settings

 These constants are at the top of the file:

 | Constant            | Value | Meaning                                                                      |
 | ------------------- | ----- | ---------------------------------------------------------------------------- |
 | `PAGE_SIZE`         | 1000  | accidents per request (the API allows at most 1000)                          |
 | `MAX_MARKERS`       | 4000  | maximum number of loaded accidents                                           |
 | `PRELOAD_MARGIN`    | 0.5   | additional area loaded on each side, as a share of the visible area          |
 | `FOCUS_ZOOM`        | 16    | minimum zoom after a click on a table row, maximum zoom after a place search |
 | `MIN_ACCIDENT_ZOOM` | 11    | minimum zoom for single accidents and after a place search                   |

 `MIN_ACCIDENT_ZOOM` is also the zoom level from which single accidents are shown instead of districts.

Changing the displayed fields

 `POPUP_SECTIONS` defines the groups, columns and labels of the popup and the table. Each field has the form `["COLUMN", "Label", format]`. `format` is optional and is either a lookup table such as `LICHT` or a function such as `formatHour`. The table uses the same fields, except for those listed in `COORDINATE_COLUMNS`.

District view

 Below zoom level 11, `districtLayer.js` shows one circle per district (Landkreis or kreisfreie Stadt). No district borders are needed: the circle is placed at the average position of all accidents of the district. Its area is proportional to the average number of accidents per year. Hovering shows the details, a click zooms in to the single accidents. The table below the map lists the visible districts. All filters of the side panel are applied.

 - `build_districts.php` creates the tables `accident_stats` (one short row per accident) and `districts` (positions) from the imported accidents. It does not change the existing tables. To remove the feature's data, drop these two tables.
 - `api/districts.php` returns `{ "results": [{ "code": "07315", "lat": ..., "lng": ..., "years": 6, "total": ..., "killed": ..., "severe": ..., "light": ... }] }`. It accepts the `filter.COLUMN` parameters of `api/accidents.php` for the columns used by the side panel, with whole numbers only. Browser code can call `await getDistricts(filters)`.
 - The states have data from different years on, so only years with data count for the average. `years: 0` means that there is no data for the selected period; these districts are shown in grey. For the truck filter (`ISTGKFZ`), 2016 and 2017 are left out because they have no separate value for trucks.
 - Berlin is counted as one district, Eisenach as part of the Wartburgkreis and Osterode am Harz as part of Göttingen in all years.

Data sources

 - Map: © OpenStreetMap contributors
 - Place search: [Photon](https://photon.komoot.io) by komoot, based on OpenStreetMap data. The service is free, so avoid sending many requests in a short time.
 - District and municipality names: [Statistische Ämter des Bundes und der Länder](https://www.statistikportal.de/de/statistische-aemter), prepared by [Datenguide](https://github.com/datenguide/metadata), names shortened, [Datenlizenz Deutschland – Namensnennung – Version 2.0](https://www.govdata.de/dl-de/by-2-0)



### AI USAGE
Franz Horatio Ingo Hirsch
 Claude AI (Anthropic)
 - Optimising of the Markers (from Markers with unique Layers to a single canvas)
 - Formatting of the Data for the regionNames.js file
 - Zoom in logic for highlighted places and markers
 - Seperation of main.html and style.css
 - Fixing errors in the heatmap

 Gemini (Google)
 - Research for libraries/datasets listed in Map and Accident Table in Data Sources
