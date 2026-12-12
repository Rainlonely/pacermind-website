"""Verify published calendar payloads without requiring image dependencies."""
import ast
import json
from pathlib import Path
import runpy
import sqlite3
import tempfile
import unittest
from zoneinfo import ZoneInfo


class JourneyTitles(unittest.TestCase):
    def test_export_uses_ios_titles_and_preserves_note_and_classification(self):
        sync = runpy.run_path(str(Path(__file__).parents[1] / 'sync-journey-from-device.py'))
        tz = ZoneInfo('Asia/Shanghai')
        streams = json.dumps({'coordinates': [{'latitude': 31, 'longitude': 121},
                                              {'latitude': 31.1, 'longitude': 121.1}]})
        note = '天有点冷。\n还是出门了。'
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / 'workouts.sqlite'
            db = sqlite3.connect(path)
            db.execute("""CREATE TABLE ZWORKOUTENTITY (
                Z_PK INTEGER PRIMARY KEY, ZID, ZDATE DEFAULT 790000000, ZNAME, ZDISTANCE DEFAULT 9.28,
                ZDURATION DEFAULT 2896, ZAVGPACE, ZSOURCERAW DEFAULT 'healthKit', ZWORKOUTNOTE,
                ZUSEROVERRIDEWORKOUTTYPERAW DEFAULT 'easy', ZELEVATIONGAIN, ZSTREAMSDATA)""")
            db.execute("INSERT INTO ZWORKOUTENTITY(ZWORKOUTNOTE,ZSTREAMSDATA) VALUES (?,?)", (note, streams))
            db.commit()

            def exported():
                rows = sync['fetch_rows'](path, 2026, tz)
                journey = sync['build_journey'](rows, year=2026, city='Shanghai', max_points=10, tz=tz)
                return journey['runs'][0]

            self.assertEqual(exported()['title'], '9.3 km')
            for field in ['ZLINKEDPLANDATA','ZLINKEDEVENTDATA','ZCUSTOMTITLE','ZPROVIDERSPORTTYPE']:
                db.execute(f'ALTER TABLE ZWORKOUTENTITY ADD COLUMN {field}')
            plan = json.dumps({'plannedTitle': '  周四出门跑一圈  ', 'planId': 'private'}).encode()
            race = json.dumps({'eventName': '周末比赛'}).encode()
            for link, event, custom, sport, title in [
                (plan, race, '跑步去', 'Run', '周四出门跑一圈'),
                (b'bad', race, '跑步去', None, '周末比赛'),
                (b'{}', b'null', ' 跑步去 ', None, '跑步去'),
                (None, None, '  ', None, '原始名称'),
                (plan, race, '散步去', 'walking', '散步去'),
            ]:
                db.execute("""UPDATE ZWORKOUTENTITY SET ZNAME='原始名称',
                    ZLINKEDPLANDATA=?, ZLINKEDEVENTDATA=?, ZCUSTOMTITLE=?, ZPROVIDERSPORTTYPE=?""",
                    (link, event, custom, sport))
                db.commit()
                run = exported()
                self.assertEqual((run['title'], run['note'], run['type']), (title, note, 'easy'))
                self.assertNotIn('private', json.dumps(run))
            db.close()

class CalendarAssets(unittest.TestCase):
    def test_months_preserve_notes_bound_geometry_and_stay_stable(self):
        source = Path(__file__).resolve().parents[1] / 'build-web-assets.py'
        tree = ast.parse(source.read_text())
        function = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'prepare_calendar')
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            target = root / 'assets/data/journal'
            target.mkdir(parents=True)
            (target / '2025-12.json').write_text('{"version":1,"month":"2025-12","runs":[]}')
            scope = {'ROOT': root}
            exec('import json, math, hashlib', scope)
            exec(compile(ast.Module(body=[function], type_ignores=[]), str(source), 'exec'), scope)
            note = '原文\n<script>literal</script>'
            data = {'updatedAt':'first','hero':{'year':2026},'runs':[{'date':'2026-10-25','note':note,'coordinates':[[31+i/100000,121] for i in range(500)],'coordinatesGcj02':[[1,2]],'heartRate':150}]}
            scope['prepare_calendar'](data)
            raw = (target / '2026-10.json').read_bytes()
            run = json.loads(raw)['runs'][0]
            self.assertEqual(run['note'], note)
            self.assertLessEqual(len(run['coordinates']),141)
            self.assertEqual(run['coordinates'][-1], data['runs'][0]['coordinates'][-1])
            self.assertNotIn('coordinatesGcj02',run)
            self.assertNotIn('heartRate',run)
            data['updatedAt']='second'
            scope['prepare_calendar'](data)
            self.assertEqual(raw,(target/'2026-10.json').read_bytes())
            self.assertTrue((target/'2025-12.json').exists())

if __name__ == '__main__': unittest.main()
