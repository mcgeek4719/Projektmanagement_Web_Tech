import json
import sqlite3
import tempfile
import threading
import unittest
from contextlib import closing
from http.server import ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import urlopen

import backend


class BackendTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.database = self.root / "test.sqlite3"
        self.data = self.root / "data"
        self.data.mkdir()
        (self.data / "first.csv").write_text(
            "UJAHR;ULAND;XGCSWGS84\n2016;01;10,5\n2016;02;11,5\n", encoding="utf-8"
        )
        (self.data / "second.csv").write_text(
            "UJAHR;IstSonstige\n2022;1\n", encoding="utf-8"
        )
        backend.import_data(self.database, self.data)

    def tearDown(self):
        self.temp.cleanup()

    def test_import_pagination_and_year(self):
        first = backend.get_accidents(self.database, {"limit": ["1"]})
        self.assertEqual(first["results"][0]["data"]["ULAND"], "01")
        self.assertEqual(first["results"][0]["data"]["XGCSWGS84"], "10,5")
        second = backend.get_accidents(self.database, {"after": [str(first["next_after"])], "year": ["2022"]})
        self.assertEqual(second["results"][0]["source"], "second.csv")
        self.assertIsNone(second["next_after"])
        backend.import_data(self.database, self.data)
        with closing(sqlite3.connect(self.database)) as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM accidents").fetchone()[0], 3)

    def test_failed_import_rolls_back(self):
        (self.data / "second.csv").write_text("UJAHR;field\ninvalid;1\n", encoding="utf-8")
        with self.assertRaises(ValueError):
            backend.import_data(self.database, self.data)
        with closing(sqlite3.connect(self.database)) as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM accidents").fetchone()[0], 3)

    def test_http_api_and_validation(self):
        server = ThreadingHTTPServer(("127.0.0.1", 0), backend.Handler)
        server.database = self.database
        thread = threading.Thread(target=server.serve_forever)
        thread.start()
        try:
            base = f"http://127.0.0.1:{server.server_port}"
            with urlopen(base + "/api/accidents?year=2022") as response:
                self.assertEqual(json.load(response)["results"][0]["data"]["ISTSONSTIGE"], "1")
            with urlopen(base + "/api/accidents?filter.ULAND=01&filter.XGCSWGS84=10%2C5") as response:
                self.assertEqual(len(json.load(response)["results"]), 1)
            for query in ("limit=0", "after=-1", "year=oops", "year=2022&year=2016", "unknown=1", "filter.UNKNOWN=1", "filter.ULAND=01&filter.ULAND=02"):
                with self.assertRaises(HTTPError) as error:
                    urlopen(base + "/api/accidents?" + query)
                self.assertEqual(error.exception.code, 400)
            with self.assertRaises(HTTPError) as error:
                urlopen(base + "/raw_data/first.csv")
            self.assertEqual(error.exception.code, 404)
        finally:
            server.shutdown()
            thread.join()
            server.server_close()

    def test_normalization_and_every_column_filter(self):
        (self.data / "first.csv").write_text(
            "UJAHR;OBJECTID_1;UIDENTSTLA;LICHT;IstSonstig;STRZUSTAND;ULAND;XGCSWGS84;FID\n"
            "2018;7;00123;2;1;0;01;10,5;0\n", encoding="utf-8"
        )
        (self.data / "second.csv").write_text(
            "UJAHR;OBJECTID;UIDENTSTLAE;ULICHTVERH;IstSonstige;IstStrassenzustand;ULAND;XGCSWGS84\n"
            "2022;7;00123;2;1;0;01;10,5\n", encoding="utf-8"
        )
        backend.import_data(self.database, self.data)
        result = backend.get_accidents(self.database, {})["results"]
        self.assertEqual(len(result), 2)
        self.assertIsNone(result[1]["data"]["FID"])
        for column, value in result[0]["data"].items():
            with self.subTest(column=column):
                filtered = backend.get_accidents(self.database, {"filter." + column: [value]})
                self.assertEqual(len(filtered["results"]), 1 if column in {"UJAHR", "FID"} else 2)
        combined = backend.get_accidents(self.database, {"filter.ULAND": ["01"], "filter.USTRZUSTAND": ["0"], "limit": ["1"]})
        self.assertIsNotNone(combined["next_after"])
        page = backend.get_accidents(self.database, {"filter.ULAND": ["01"], "after": [str(combined["next_after"])]})
        self.assertEqual(len(page["results"]), 1)
        self.assertEqual(backend.get_accidents(self.database, {"filter.ULAND": ["1"]})["results"], [])
        with self.assertRaises(ValueError):
            backend.get_accidents(self.database, {"filter.ULAND\") OR 1=1 --": ["01"]})

    def test_alias_collision_rolls_back(self):
        (self.data / "second.csv").write_text("UJAHR;LICHT;ULICHTVERH\n2022;1;2\n", encoding="utf-8")
        with self.assertRaises(ValueError):
            backend.import_data(self.database, self.data)
        self.assertEqual(len(backend.get_accidents(self.database, {})["results"]), 3)


if __name__ == "__main__":
    unittest.main()