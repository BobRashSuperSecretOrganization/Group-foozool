import sqlite3
import tempfile
import unittest
from pathlib import Path
import server

class Playback(unittest.TestCase):
    def test_daily_counts_stay_separate_from_timed_plays(self):
        with tempfile.TemporaryDirectory() as directory:
            server.STATE = Path(directory)
            server.DB = server.STATE / "test.db"
            server.init()
            db = server.connect()
            labels = {"edition": {"group": "Compusic", "listener-001": "Example"}}
            packet = dict(kind="count", edition="edition", subject="listener-001")
            midnight = 86400 - 12600
            with db:
                for now in (midnight-1, midnight, midnight+1):
                    server.ingest(db, packet, labels, now)
                server.ingest(db, dict(packet, subject="group"), labels, midnight)
                for invalid in (dict(packet, id="a"*32), dict(packet, subject="other")):
                    with self.assertRaises(ValueError):
                        server.ingest(db, invalid, labels, midnight)
            self.assertEqual(db.execute("SELECT count(*) FROM recap_counts").fetchone()[0], 3)
            for table in ("plays", "visits", "views"):
                self.assertEqual(db.execute("SELECT count(*) FROM " + table).fetchone()[0], 0)
            db.close()
            server.init()
            db = server.connect()
            def summary(days, scope):
                return server.summary(db, labels, days, scope, midnight+5)
            self.assertEqual(summary(1,"all")["total"]["plays"], 3)
            self.assertEqual(summary(1,"personal")["total"]["plays"], 2)
            self.assertEqual(summary(0,"edition/listener-001")["total"]["plays"], 3)
            self.assertEqual(summary(0,"group")["total"]["group"], 1)
            self.assertEqual(summary(0,"all")["choices"], [("edition/listener-001", "Example")])
            self.assertFalse(summary(0,"all")["slides"])
            with db:
                server.ingest(db, dict(packet, kind="play", id="b"*32, device="mobile",
                    deck=["recap"], views=[[0,"recap",3000,0,0]]), labels, midnight)
            report = summary(1,"personal")
            self.assertEqual(report["total"]["plays"], 3)
            self.assertEqual(report["total"]["measured"], 1)
            self.assertEqual(report["total"]["done"], 1)
            self.assertEqual(report["slides"][0]["eligible"], 1)
            self.assertEqual(report["slides"][0]["mean"], 3000)
            db.close()

    def test_retries_order_and_eligibility(self):
        with tempfile.TemporaryDirectory() as directory:
            server.STATE = Path(directory)
            server.DB = server.STATE / "test.db"
            server.init()
            db = server.connect()
            labels = {"edition": {"group":"Compusic", "listener-001":"Example"}}
            def send(**values):
                with db:
                    server.ingest(db, {"device":"mobile", **values}, labels, 1000)
            for _ in range(2):
                send(kind="visit",id="a"*32)
            packet = dict(id="b"*32,kind="play",subject="group",edition="edition",
                          deck=["welcome","genres","recap"])
            full = [[0,"welcome",1000,0,0],[1,"genres",4000,1,1],[2,"welcome",3000,0,0],[3,"recap",2800,0,0]]
            send(**packet, views=full)
            send(**packet, views=full)
            send(**packet, views=[[0,"welcome",500,0,0]])
            send(id="c"*32,kind="play",subject="listener-001",edition="edition",
                 deck=["welcome","recap"],views=[[0,"welcome",1800,0,0]])
            with self.assertRaises(ValueError):
                send(**packet, views=[[4,"other",120,0,0]])
            db.close()
            server.init()
            db=server.connect()
            result=server.summary(db,labels,0,"all",3000)
            self.assertEqual(result["visits"],1)
            self.assertEqual(result["total"]["plays"],2)
            self.assertEqual(result["total"]["opens"],1)
            self.assertEqual(result["total"]["done"],1)
            self.assertEqual(result["slides"][0]["replays"],1)
            self.assertEqual(result["slides"][0]["median"],2900)
            self.assertEqual(result["slides"][0]["exits"],1)
            self.assertEqual(result["slides"][1]["eligible"],1)
            self.assertEqual(server.summary(db,labels,0,"edition/listener-001",3000)["total"]["plays"],1)
            db.close()

if __name__ == "__main__":
    unittest.main()
