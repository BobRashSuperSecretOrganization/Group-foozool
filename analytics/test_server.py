import sqlite3
import tempfile
import unittest
from pathlib import Path
import server

class Playback(unittest.TestCase):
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
