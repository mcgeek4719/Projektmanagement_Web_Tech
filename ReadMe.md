Dies ist das Projekt der Gruppe A13 von WiSe 2026/27.

Mitglieder sind Gabriel Höpfner, Nils Kronfeld und Franz Horatio Ingo Hirsch

### XAMPP Setup

1. Copy the project folder into `C:\xampp\htdocs` and start Apache and MySQL from the XAMPP Control Panel.
2. In phpMyAdmin (`http://localhost/phpmyadmin`), import `database.sql`. This creates the `accidentdb` database and its tables.
3. From the project folder, import all CSV data using XAMPP's PHP CLI:

```powershell
C:\xampp\php\php.exe import.php
```

4. Open `http://localhost/Projektmanagement_Web_Tech/` (adjust the folder name if needed).

The PHP API uses PDO MySQL and defaults to XAMPP's `root` account with no password. Change the defaults in `config.php`, or set `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` environment variables for a different MySQL/MariaDB account. Re-run the import command whenever source CSV files change. The importer replaces the records in one transaction and can only be run from the command line.

Before importing, the CLI importer detects physical RAM (Windows PowerShell or `/proc/meminfo`) and sets MariaDB's global InnoDB buffer pool to 20% of RAM, between 64 MiB and 4 GiB. This setting is automatic, applies until the database server restarts, and requires a database account allowed to change global system variables.

### Database and API

The API endpoint is `api/accidents.php`. It returns `{ "results": [{ "id": 1, "source": "...", "data": { ... } }], "next_after": 1 }`. All CSV columns are available under uppercase names, with absent columns set to `null`. Values remain strings, preserving leading zeroes and comma-decimal coordinates. Equivalent names are normalized: `OBJECTID_1` to `OBJECTID`, `UIDENTSTLA` to `UIDENTSTLAE`, `LICHT` to `ULICHTVERH`, `ISTSONSTIG` to `ISTSONSTIGE`, and `ISTSTRASSE`, `STRZUSTAND`, and `ISTSTRASSENZUSTAND` to `USTRZUSTAND`. `FID` remains separate. Reimport existing databases after updating the backend. The source data contains year, month, weekday and hour, but not a day of the month, so it cannot support exact date filtering.

Optional pagination parameters are `limit` (1–1000, default 100) and `after` (the last returned ID, default 0). Pass `next_after` as `after` to fetch the next page; `null` means there are no more records.

Filter any normalized column using `filter.COLUMN`, including year as `filter.UJAHR`; the existing `year` parameter is also supported. Each filter accepts one exact value, a set (repeat its parameter, OR within the set), or an inclusive numeric range using `.min` and/or `.max`. Different filters are combined with AND. Exact column values are strings and must match leading zeroes and decimal commas; ranges compare numbers, accepting decimal commas or dots. Missing or nonnumeric values do not match ranges. Year values must be integers from 1 to 9999. A set and range cannot be combined for the same filter; sets contain at most 500 values.

For example, `api/accidents.php?year.min=2018&year.max=2022&filter.ULAND=01&filter.ULAND=02`. Browser code can call `await getAccidents({year: {min: 2018, max: 2022}, filters: {ULAND: ['01', '02'], USTUNDE: {min: 8, max: 17}}})`; errors reject the promise. Existing map and filter controls are not yet connected to the data.