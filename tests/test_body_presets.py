# Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
"""Unit tests for ui/bodypresets.js: validates every built-in SGBODY1- preset against engine/bodysliders.json,
custom preset CRUD, JSON export/import round-trip, and HTML shelf rendering."""
import json
import shutil
import unittest
from pathlib import Path
import nodescript  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
UI = ROOT / 'ui'
SLIDERS = json.loads((ROOT / 'engine' / 'bodysliders.json').read_text('utf-8'))['sliders']
NODE = shutil.which('node')


def run_node(script):
    r = nodescript.run([NODE, '--input-type=module', '-e', script], capture_output=True, text=True, timeout=60)
    if r.returncode != 0:
        raise AssertionError(r.stderr)
    return json.loads(r.stdout.strip().splitlines()[-1])


@unittest.skipUnless(NODE, 'Node.js is not installed')
class BodyPresetsTests(unittest.TestCase):
    def test_every_builtin_matches_bodysliders_json(self):
        script = f'''
import {{createRequire}} from 'node:module';
const require = createRequire(import.meta.url);
const BP = require({json.dumps(str(UI / 'bodypresets.js'))});
console.log(JSON.stringify(BP.BUILTINS));
'''
        builtins = run_node(script)
        self.assertGreaterEqual(len(builtins), 8)

        kit_to_layer = {}
        for sl in SLIDERS:
            for amt, kit in sl['opts']:
                self.assertTrue(-1.0 <= amt <= 1.0)
                kit_to_layer[kit] = sl['id']

        for p in builtins:
            self.assertIn(p['who'], ('jason', 'lucia'))
            self.assertTrue(p['code'].startswith('SGBODY1-'), p['id'])
            kits = p['code'][len('SGBODY1-'):].split('.')
            seen_layers = set()
            for k in kits:
                self.assertIn(k, kit_to_layer, f"{p['id']} has unknown kit {k}")
                layer = kit_to_layer[k]
                self.assertNotIn(layer, seen_layers, f"{p['id']} sets layer {layer} twice")
                seen_layers.add(layer)

    def test_crud_export_import_and_render(self):
        script = f'''
import {{createRequire}} from 'node:module';
const require = createRequire(import.meta.url);
const BP = require({json.dumps(str(UI / 'bodypresets.js'))});
const mem = new Map();
const local = {{
  getItem: k => mem.get(k) ?? null,
  setItem: (k, v) => mem.set(k, String(v)),
}};

const jasonCode = BP.BUILTINS.find(p => p.who === 'jason').code;
const saved = BP.save(local, {{who: 'jason', name: 'My Custom Jacked', code: jasonCode, note: 'Test build'}});
const invalid = BP.save(local, {{who: 'jason', name: 'Bad', code: 'NOT-A-CODE'}});
const listBefore = BP.list(local, 'jason');
const exported = BP.exportText(local);

const mem2 = new Map();
const local2 = {{ getItem: k => mem2.get(k) ?? null, setItem: (k, v) => mem2.set(k, String(v)) }};
const imp1 = BP.importText(local2, exported);
const impDup = BP.importText(local2, exported);

const html = BP.renderShelfHtml(local, 'jason', true, n => `<i-${{n}}>`);
const removedBuiltin = BP.remove(local, 'builtin:jason-shredded');
const removedCustom = BP.remove(local, saved.id);
const listAfter = BP.list(local, 'jason');

console.log(JSON.stringify({{
  savedId: saved?.id,
  invalidWasNull: invalid === null,
  countBefore: listBefore.length,
  countAfter: listAfter.length,
  imp1,
  impDup,
  removedBuiltin,
  removedCustom,
  hasCard: html.includes('My Custom Jacked') && html.includes('Shredded Heavy Bulk') && html.includes('data-act="bp-apply"'),
}}));
'''
        out = run_node(script)
        self.assertTrue(out['savedId'])
        self.assertTrue(out['invalidWasNull'])
        self.assertEqual(out['countBefore'], out['countAfter'] + 1)
        self.assertEqual(out['imp1'], {'ok': True, 'added': 1})
        self.assertEqual(out['impDup'], {'ok': True, 'added': 0})
        self.assertFalse(out['removedBuiltin'])
        self.assertTrue(out['removedCustom'])
        self.assertTrue(out['hasCard'])


if __name__ == '__main__':
    unittest.main()
