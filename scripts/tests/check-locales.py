"""Catalog completeness, safe HTML and public-packaging checks."""
from html.parser import HTMLParser
from pathlib import Path
import json
import re
import sys
from datetime import date
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'deploy'))
from receive import public_path
languages = ['en','zh-Hans','zh-Hant','ja','ko','de','fr','pt']
english=json.loads((ROOT/'assets/locales/en.json').read_text())
notes=json.loads((ROOT/'assets/data/notes-index.json').read_text())['development']
versions=[n['version'] for n in notes]
dates=[date.fromisoformat(n['date']) for n in notes]
assert len(versions)==len(set(versions)) and versions
assert dates==sorted(dates,reverse=True)
for n in notes:
    assert set(n)=={'version','date','status'} and n['status']=='published'
    assert re.fullmatch(r'\d+\.\d+(?:\.\d+)?',n['version'])
class Markup(HTMLParser):
    def __init__(self):super().__init__(); self.links=[]
    def handle_starttag(self,tag,attrs):
        assert tag in {'a','br','em','span','strong'},tag
        for k,v in attrs:
            assert k in {'href','rel','aria-hidden'},k
            if k=='href':
                assert v.startswith(('https://','mailto:')),v
                self.links.append(v)
for code in languages:
    archive=f'assets/data/development/{code}.json'
    posts=json.loads((ROOT/archive).read_text())
    assert public_path(archive) and list(posts)==versions,archive
    for version,post in posts.items():
        assert set(post)=={'title','body'},(code,version)
        for text in post.values():
            assert isinstance(text,str) and text.strip() and '<' not in text,(code,version)
    path=ROOT/f'assets/locales/{code}.json'
    data=json.loads(path.read_text())
    assert data.keys()==english.keys(),f'{code}: missing or extra keys'
    assert public_path(str(path.relative_to(ROOT)))
    for key,value in data.items():
        assert isinstance(value,str) and value.strip(),(code,key)
        source=Markup();source.feed(key)
        target=Markup();target.feed(value)
        assert sorted(source.links)==sorted(target.links),(code,key,'links changed')
for page in ['index','privacy','support','planner','notes']:
    text=(ROOT/f'{page}.html').read_text()
    assert 'scripts/i18n.js' in text and 'assets/styles/i18n.css' in text,page
    assert text.index('scripts/i18n.js')<text.index('scripts/site.js'),page
print(f'PASS: {len(languages)} catalogs × {len(english)} entries and {len(versions)} development notes; safe markup, links and deployment allowlist')
