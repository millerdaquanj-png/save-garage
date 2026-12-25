# Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
"""Unit tests for the 5 new power features: Snapshot Vault UI, Playstyle Profiles, Favorite Teleport Spots,
Apple Spotlight Command Palette (Cmd+K), and upstream sync script syntax."""
import json
import shutil
import subprocess
import unittest
from pathlib import Path
import nodescript  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
UI = ROOT / 'ui'
NODE = shutil.which('node')


def run_node(script):
    r = nodescript.run([NODE, '--input-type=module', '-e', script], capture_output=True, text=True, timeout=60)
    if r.returncode != 0:
        raise AssertionError(r.stderr)
    return json.loads(r.stdout.strip().splitlines()[-1])


@unittest.skipUnless(NODE, 'Node.js is not installed')
class NewPowerFeaturesTests(unittest.TestCase):
    def test_snapshots_playstyles_teleport_and_cmdpalette(self):
        script = f'''
import {{createRequire}} from 'node:module';
const require = createRequire(import.meta.url);
const SV = require({json.dumps(str(UI / 'snapshots.js'))});
const PS = require({json.dumps(str(UI / 'playstyles.js'))});
const TPF = require({json.dumps(str(UI / 'teleportfavs.js'))});
const CMD = require({json.dumps(str(UI / 'cmdpalette.js'))});

// 1. Snapshot Vault formatting and rendering
const snapHtml = SV.renderListHtml([{{
  id: '20261225-abc123',
  label: 'Clean before edit',
  fileCount: 6,
  totalBytes: 2097152,
  createdAt: '2026-12-25T22:00:00Z',
}}], {{'20261225-abc123': {{valid: true, checkedFiles: 6}}}});

// 2. Playstyle Profile planning with safe field clamping
const mockSlot = {{
  money: [{{inv: 0, idx: 0, value: 1000, min: 0, max: 50000000}}, {{inv: 1, idx: 0, value: 500, min: 0, max: 10000000}}],
  ammo: [{{inv: 0, idx: 3, value: 12, max: 999}}],
  stats: [{{group: 'g1', row: 1, value: 20, min: 0, max: 100}}],
}};
const heist = PS.planProfile('heist-ready', mockSlot);
const bill = PS.planProfile('billionaire', mockSlot);

// 3. Teleport Favorites CRUD & JSON round-trip
const mem = new Map();
const local = {{ getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) }};
const s1 = TPF.save(local, {{name: 'Vice Pier', tag: 'beach', x: 123.456, y: -456.789, z: 12.3}});
const s2 = TPF.save(local, {{name: 'Safehouse Roof', tag: 'safehouse', x: 10, y: 20, z: 30}});
const beachOnly = TPF.list(local, {{tag: 'beach'}});
const exp = TPF.exportText(local);
const mem2 = new Map();
const local2 = {{ getItem: k => mem2.get(k) ?? null, setItem: (k, v) => mem2.set(k, String(v)) }};
const imp = TPF.importText(local2, exp);
const tpHtml = TPF.renderHtml(local, 'all', n => `<i-${{n}}>`);
const delOk = TPF.remove(local, s2.id);

// 4. Command Palette fuzzy/token filtering
const commands = [
  {{title: 'Apply Body Preset (Jason): Shredded Heavy Bulk', group: 'Body', keywords: 'jason sgbody1'}},
  {{title: 'Open Snapshot Vault', group: 'Safety', keywords: 'backup restore'}},
  {{title: 'Teleport to: Vice Pier', group: 'Teleport', keywords: 'beach'}},
];
const mShred = CMD.filterCommands(commands, 'jason shred');
const mSnap = CMD.filterCommands(commands, 'backup');

console.log(JSON.stringify({{
  snapOk: snapHtml.includes('SHA-256 OK (6)') && snapHtml.includes('Clean before edit'),
  heistMoney: heist.moneyEdits.map(m => m.newValue),
  heistHasBodies: Boolean(heist.bodyPresets?.jason && heist.bodyPresets?.lucia),
  billMoney: bill.moneyEdits.map(m => m.newValue),
  beachCount: beachOnly.length,
  s1X: s1.x,
  tpImpAdded: imp.added,
  tpHasJump: tpHtml.includes('data-act="tpf-jump"') && tpHtml.includes('Vice Pier'),
  delOk,
  mShredTitle: mShred[0]?.title,
  mSnapTitle: mSnap[0]?.title,
}}));
'''
        out = run_node(script)
        self.assertTrue(out['snapOk'])
        # $25M clamped to slot 2's max of $10M!
        self.assertEqual(out['heistMoney'], [25000000, 10000000])
        self.assertTrue(out['heistHasBodies'])
        self.assertEqual(out['billMoney'], [50000000, 10000000])
        self.assertEqual(out['beachCount'], 1)
        self.assertEqual(out['s1X'], 123.46)
        self.assertEqual(out['tpImpAdded'], 2)
        self.assertTrue(out['tpHasJump'])
        self.assertTrue(out['delOk'])
        self.assertEqual(out['mShredTitle'], 'Apply Body Preset (Jason): Shredded Heavy Bulk')
        self.assertEqual(out['mSnapTitle'], 'Open Snapshot Vault')

    def test_sync_script_syntax(self):
        script = ROOT / 'scripts' / 'update_and_install_mac.sh'
        self.assertTrue(script.is_file())
        r = subprocess.run(['bash', '-n', str(script)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)


if __name__ == '__main__':
    unittest.main()
