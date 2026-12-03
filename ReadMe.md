Dies ist das Projekt der Gruppe A13 von WiSe 2026/27.

Mitglieder sind Gabriel Höpfner, Nils Kronfeld und Franz Horatio Ingo Hirsch

### Database and API

Requires Python 3 (standard library only). From the project directory, run:

```powershell
python backend.py import
python backend.py serve
```

Open http://127.0.0.1:8000/ rather than opening `main.html` directly. Import reads every CSV in `raw_data` and atomically replaces the database contents; repeat it when the source files change. The generated `accidents.sqlite3` is not committed. `--database` and `--data-dir` select alternative paths; `serve --port 8000` changes the port.

`GET /api/accidents` returns `{ "results": [{ "id": 1, "source": "...", "data": { ... } }], "next_after": 1 }`. All CSV columns are available under uppercase names, with absent columns set to `null`. Values remain strings, preserving leading zeroes and comma-decimal coordinates. Equivalent names are normalized: `OBJECTID_1` to `OBJECTID`, `UIDENTSTLA` to `UIDENTSTLAE`, `LICHT` to `ULICHTVERH`, `ISTSONSTIG` to `ISTSONSTIGE`, and `ISTSTRASSE`, `STRZUSTAND`, and `ISTSTRASSENZUSTAND` to `USTRZUSTAND`. `FID` remains separate. Reimport existing databases after updating the backend. The source data contains year, month, weekday and hour, but not a day of the month, so it cannot support exact date filtering.

Optional query parameters: `limit` (1–1000, default 100), `after` (the last returned ID, default 0), `year` (integer), and `filter.COLUMN` for exact string equality on any normalized column. Multiple filters are combined with AND; missing values do not match. Values must match exactly, including leading zeroes and decimal commas. Pass `next_after` as `after` to fetch the next page; `null` means there are no more records. For example, `/api/accidents?year=2022&filter.ULAND=01&filter.ISTRAD=1`. Browser code can call `await getAccidents({year: 2022, filters: {ULAND: '01', ISTRAD: '1'}})`; errors reject the promise. Existing map and filter controls are not yet connected to the data.