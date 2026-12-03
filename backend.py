"""Import accident CSVs and serve a read-only JSON API and the frontend."""

import argparse
import csv
import json
import sqlite3
from contextlib import closing
from decimal import Decimal, InvalidOperation
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parent
DATABASE = ROOT / "accidents.sqlite3"
STATIC = {"/": "main.html", "/main.html": "main.html",
          "/mapHandler.js": "mapHandler.js", "/filterHandler.js": "filterHandler.js",
          "/accidentApi.js": "accidentApi.js"}

# Canonical names preserve identifiers and exact source values as strings.
ALIASES = {"OBJECTID_1": "OBJECTID", "UIDENTSTLA": "UIDENTSTLAE",
           "LICHT": "ULICHTVERH", "ISTSONSTIG": "ISTSONSTIGE",
           "ISTSTRASSE": "USTRZUSTAND", "STRZUSTAND": "USTRZUSTAND",
           "ISTSTRASSENZUSTAND": "USTRZUSTAND"}


def canonical(name):
    name = name.strip().upper()
    return ALIASES.get(name, name)


def import_data(database=DATABASE, data_dir=ROOT / "raw_data"):
    files = sorted(Path(data_dir).glob("*.csv"))
    if not files:
        raise ValueError("No CSV files found in " + str(data_dir))
    with closing(sqlite3.connect(database)) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS accidents (id INTEGER PRIMARY KEY, source TEXT NOT NULL, year INTEGER NOT NULL, data TEXT NOT NULL)")
        db.execute("CREATE INDEX IF NOT EXISTS accidents_year_id ON accidents(year, id)")
        db.execute("CREATE TABLE IF NOT EXISTS accident_columns (name TEXT PRIMARY KEY)")
        # A failed import rolls back the deletion as well as the new records.
        db.execute("DELETE FROM accidents")
        db.execute("DELETE FROM accident_columns")
        for path in files:
            with path.open(encoding="utf-8-sig", newline="") as source:
                reader = csv.DictReader(source, delimiter=";")
                names = [canonical(name) for name in reader.fieldnames or []]
                if not names or "UJAHR" not in names:
                    raise ValueError(f"Missing UJAHR column in {path.name}")
                if any(not name or not name.replace('_', '').isalnum() for name in names) or len(set(names)) != len(names):
                    raise ValueError(f"Invalid or duplicate column in {path.name}")
                db.executemany("INSERT OR IGNORE INTO accident_columns(name) VALUES (?)", ((name,) for name in names))
                def rows():
                    for row in reader:
                        if None in row or any(value is None for value in row.values()):
                            raise ValueError(f"Malformed row in {path.name} at line {reader.line_num}")
                        normalized = dict(zip(names, row.values()))
                        yield (path.name, int(normalized["UJAHR"]), json.dumps(normalized, ensure_ascii=False))
                db.executemany("INSERT INTO accidents(source, year, data) VALUES (?, ?, ?)", rows())
            print(f"Imported {path.name}", flush=True)


def number(value):
    try:
        result = Decimal(value.replace(",", "."))
        if not result.is_finite():
            raise ValueError("Number must be finite")
        return result
    except InvalidOperation:
        raise ValueError("Invalid numeric range value")


def in_range(value, minimum, maximum):
    if value is None:
        return False
    try:
        value = number(value)
        return (minimum is None or value >= number(minimum)) and (maximum is None or value <= number(maximum))
    except (ValueError, AttributeError):
        return False


def get_accidents(database, query):
    if any(len(query[key]) != 1 for key in ("limit", "after") if key in query):
        raise ValueError("Repeated pagination parameter")
    try:
        limit = int(query.get("limit", ["100"])[0])
        after = int(query.get("after", ["0"])[0])
    except (ValueError, IndexError):
        raise ValueError("limit and after must be integers")
    if not 1 <= limit <= 1000 or not 0 <= after <= 9223372036854775807:
        raise ValueError("limit must be 1..1000 and after non-negative")
    sql = "SELECT id, source, data FROM accidents WHERE id > ?"
    params = [after]
    with closing(sqlite3.connect(f"{Path(database).resolve().as_uri()}?mode=ro", uri=True)) as db:
        db.create_function("in_numeric_range", 3, in_range)
        columns = [row[0] for row in db.execute("SELECT name FROM accident_columns ORDER BY name")]
        filters = {}
        for key, values in query.items():
            if key in {"limit", "after"}:
                continue
            base, separator, suffix = key.rpartition(".")
            if separator and suffix in {"min", "max"}:
                name, kind = base, suffix
            else:
                name, kind = key, "values"
            if name != "year" and (not name.startswith("filter.") or name[7:] not in columns):
                raise ValueError("Unknown query parameter: " + key)
            if not values or len(values) > 500 or (kind != "values" and len(values) != 1):
                raise ValueError("Invalid filter values: " + key)
            filters.setdefault(name, {})[kind] = values
        for name, spec in filters.items():
            if "values" in spec and len(spec) != 1:
                raise ValueError("Cannot combine a set and range for " + name)
            is_year = name == "year"
            expression = "year" if is_year else "json_extract(data, ?)"
            path = [] if is_year else ['$."' + name[7:] + '"']
            if "values" in spec:
                values = spec["values"]
                if is_year:
                    try:
                        values = [int(value) for value in values]
                    except ValueError:
                        raise ValueError("year must be an integer")
                    if any(not 1 <= value <= 9999 for value in values):
                        raise ValueError("year must be 1..9999")
                sql += " AND " + expression + " IN (" + ",".join("?" for _ in values) + ")"
                params.extend(path + values)
            else:
                minimum = spec.get("min", [None])[0]
                maximum = spec.get("max", [None])[0]
                bounds = [number(value) for value in (minimum, maximum) if value is not None]
                if len(bounds) == 2 and bounds[0] > bounds[1]:
                    raise ValueError("Range minimum exceeds maximum")
                if is_year:
                    if any(value != value.to_integral_value() or not 1 <= value <= 9999 for value in bounds):
                        raise ValueError("year must be an integer in 1..9999")
                    for operator, value in ((">=", minimum), ("<=", maximum)):
                        if value is not None:
                            sql += " AND year " + operator + " ?"
                            params.append(int(number(value)))
                else:
                    sql += " AND in_numeric_range(" + expression + ", ?, ?)"
                    params.extend(path + [minimum, maximum])
        sql += " ORDER BY id LIMIT ?"
        params.append(limit + 1)
        rows = db.execute(sql, params).fetchall()
    results = [{"id": row[0], "source": row[1], "data": {**dict.fromkeys(columns), **json.loads(row[2])}} for row in rows[:limit]]
    return {"results": results, "next_after": results[-1]["id"] if len(rows) > limit else None}


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        url = urlsplit(self.path)
        if url.path == "/api/accidents":
            try:
                payload = get_accidents(self.server.database, parse_qs(url.query, keep_blank_values=True))
                self.respond(200, json.dumps(payload, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8")
            except ValueError as error:
                self.respond(400, json.dumps({"error": str(error)}).encode(), "application/json; charset=utf-8")
            except sqlite3.Error:
                self.respond(503, b'{"error":"Database unavailable; run the import first"}', "application/json; charset=utf-8")
        elif url.path in STATIC:
            path = ROOT / STATIC[url.path]
            content_type = "text/html" if path.suffix == ".html" else "text/javascript"
            self.respond(200, path.read_bytes(), content_type + "; charset=utf-8")
        else:
            self.send_error(404)

    def respond(self, status, body, content_type):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("import", "serve"))
    parser.add_argument("--database", type=Path, default=DATABASE)
    parser.add_argument("--data-dir", type=Path, default=ROOT / "raw_data")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    if args.command == "import":
        import_data(args.database, args.data_dir)
    else:
        server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
        server.database = args.database
        print(f"Serving http://127.0.0.1:{server.server_port}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            server.server_close()


if __name__ == "__main__":
    main()