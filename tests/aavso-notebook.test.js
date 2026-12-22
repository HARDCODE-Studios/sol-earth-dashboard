'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const nb = require('../assets/js/components/aavso-notebook.js');

let passed = 0;

function test(name, fn) {
    fn();
    passed += 1;
    console.log('ok ' + name);
}

function memory(initial) {
    const data = Object.assign({}, initial || {});
    return {
        getItem(key) { return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null; },
        setItem(key, value) { data[key] = String(value); },
        dump() { return data; }
    };
}

function completeInput(overrides) {
    return Object.assign({
        star: 'SS Cyg',
        starValidated: true,
        status: 'real',
        observedLocal: '2000-01-01T12:00:00',
        offsetMinutes: 0,
        magnitude: '10.0',
        fainterThan: false,
        observerCode: 'TST01',
        comp1: '110',
        comp2: '113',
        chartId: '070613',
        chartUrl: '',
        commentCodes: ['Z'],
        notes: 'uncertain',
        equipment: { preset: '', eyepiece: '25 mm', conditions: 'clear' },
        photoId: ''
    }, overrides || {});
}

test('Meeus JD anchors and six decimal places', function () {
    assert.strictEqual(nb.formatJd(nb.julianDate(2000, 1, 1, 12, 0, 0)), '2451545.000000');
    assert.strictEqual(nb.formatJd(nb.julianDate(1987, 4, 10, 0, 0, 0)), '2446895.500000');
    assert.strictEqual(nb.formatJd(nb.julianDate(1970, 1, 1, 0, 0, 0)), '2440587.500000');
    assert.strictEqual(nb.formatJd(nb.julianDate(1957, 10, 4, 19, 26, 24)), '2436116.310000');
    const unix = Date.UTC(1957, 9, 4, 19, 26, 24) / 86400000 + 2440587.5;
    assert.ok(Math.abs(unix - nb.julianDate(1957, 10, 4, 19, 26, 24)) < 5e-7);
});

test('SAST crosses midnight and the year boundary', function () {
    const year = nb.zonedToUtc(2026, 1, 1, 0, 30, 0, 120);
    assert.deepStrictEqual([year.year, year.month, year.day, year.hour, year.minute], [2025, 12, 31, 22, 30]);
    const night = nb.zonedToUtc(2026, 10, 31, 0, 30, 0, 120);
    assert.deepStrictEqual([night.year, night.month, night.day, night.hour, night.minute], [2026, 10, 30, 22, 30]);
    const leap = nb.zonedToUtc(2024, 3, 1, 0, 15, 0, 120);
    assert.deepStrictEqual([leap.year, leap.month, leap.day, leap.hour, leap.minute], [2024, 2, 29, 22, 15]);
    const observed = nb.observeFromParts('2026-01-01T00:30:00', 120);
    assert.strictEqual(observed.utc, '2025-12-31T22:30:00Z');
    assert.strictEqual(observed.jd, nb.formatJd(nb.julianDate(2025, 12, 31, 22, 30, 0)));
    assert.strictEqual(observed.jd.length <= 16, true);
});

test('magnitudes, fainter-than, and uncertainty code', function () {
    assert.strictEqual(nb.formatMagnitude('10', false), '10.0');
    assert.strictEqual(nb.formatMagnitude('11.10', false), '11.10');
    assert.strictEqual(nb.formatMagnitude('11.1', true), '<11.1');
    assert.strictEqual(nb.formatMagnitude('<11.1', false), '<11.1');
    assert.strictEqual(nb.formatMagnitude('11.1234567', false), null);
    assert.strictEqual(nb.formatMagnitude('11,1', false), null);
    assert.strictEqual(nb.commentString(['Z', 'U', 'B']), 'BUZ');
    assert.strictEqual(nb.commentString([]), '');
});

test('visual file header, one comparison, missing chart, and no error column', function () {
    const saved = nb.commitRecord({ schema: 2, records: [] }, completeInput({
        comp2: '',
        chartId: '',
        notes: 'uncertain, see log',
        commentCodes: ['Z']
    }), { nowIso: '2026-10-31T00:00:00Z' });
    const file = nb.buildVisualFile([saved.record]);
    const lines = file.text.trim().split('\n');
    assert.deepStrictEqual(lines.slice(0, 6), [
        '#TYPE=VISUAL',
        '#OBSCODE=TST01',
        '#SOFTWARE=Sol Earth Dashboard visual notebook 1.0',
        '#DELIM=,',
        '#DATE=JD',
        '#OBSTYPE=Visual'
    ]);
    const data = lines[lines.length - 1];
    assert.strictEqual(data, 'SS Cyg,2451545.000000,10.0,Z,110,na,na,uncertain; see log');
    assert.strictEqual(data.endsWith(','), false);
    assert.strictEqual(data.split(',').length, 8);
    assert.ok(!file.text.includes('MAGERR'));
    assert.ok(!file.text.includes('submitted to AAVSO'));
    assert.ok(file.warnings.some(function (warning) { return warning.indexOf('comma') !== -1; }));
});

test('practice, incomplete, and legacy records are excluded with reasons', function () {
    const practice = nb.commitRecord({ schema: 2, records: [] }, completeInput({ status: 'practice' }), { nowIso: '2026-10-31T00:00:00Z' }).record;
    const incomplete = nb.commitRecord({ schema: 2, records: [] }, completeInput({ comp1: '', observerCode: '' }), { nowIso: '2026-10-31T00:00:00Z' }).record;
    const legacy = nb.migrate([{ star: 'V0336 Aps', when: '2026-10-22 20:00 UTC', mag: '11.2', eye: '25 mm', note: 'old', photoId: 'p1' }]).records[0];
    const file = nb.buildVisualFile([practice, incomplete, legacy]);
    assert.strictEqual(file.included.length, 0);
    assert.strictEqual(file.text, '');
    const byStar = {};
    file.excluded.forEach(function (row) { byStar[row.star] = row.reasons.join(' | '); });
    assert.ok(byStar['SS Cyg'].indexOf('Practice records are excluded') !== -1 || file.excluded[0].reasons.indexOf('Practice records are excluded') !== -1);
    assert.ok(file.excluded.some(function (row) { return row.reasons.indexOf('Comparison star 1 is missing') !== -1; }));
    assert.ok(file.excluded.some(function (row) { return row.reasons.indexOf('Record still needs review') !== -1; }));
    assert.strictEqual(legacy.observed, null);
    assert.strictEqual(legacy.comp1, '');
    assert.strictEqual(legacy.chartId, '');
    assert.strictEqual(legacy.status, 'practice');
    assert.strictEqual(legacy.legacy.when, '2026-10-22 20:00 UTC');
    assert.strictEqual(legacy.magnitude, '11.2');
});

test('K drops the chart id in the file and keeps it on the record', function () {
    const saved = nb.commitRecord({ schema: 2, records: [] }, completeInput({ commentCodes: ['K'], chartId: 'mine' }), { nowIso: '2026-10-31T00:00:00Z' }).record;
    const file = nb.buildVisualFile([saved]);
    assert.ok(file.text.indexOf(',K,110,113,na,') !== -1);
    assert.strictEqual(saved.chartId, 'mine');
});

test('migration is non-destructive and a later complete save can clear review', function () {
    const storage = memory({ 'aavso-visual-log': JSON.stringify([{ star: 'RU Peg', when: '2026-10-01 18:00 UTC', mag: '10.4', eye: '10 mm', note: 'first', photoId: '' }]) });
    const notebook = nb.persistMigration(storage);
    const stored = JSON.parse(storage.dump()['aavso-visual-log']);
    assert.strictEqual(stored.schema, 2);
    assert.strictEqual(stored.records[0].legacy.when, '2026-10-01 18:00 UTC');
    assert.strictEqual(stored.records[0].observed, null);
    const fixed = nb.commitRecord(notebook, completeInput({
        id: notebook.records[0].id,
        star: 'RU Peg',
        magnitude: '10.4'
    }), { nowIso: '2026-10-31T01:00:00Z' });
    assert.strictEqual(fixed.record.needsReview, false);
    assert.strictEqual(fixed.record.legacy.when, '2026-10-01 18:00 UTC');
    assert.strictEqual(fixed.record.amendments.length, 1);
    assert.strictEqual(fixed.record.amendments[0].previous.magnitude, '10.4');
    const again = nb.commitRecord(fixed.notebook, completeInput({
        id: fixed.record.id,
        star: 'RU Peg',
        magnitude: '10.4'
    }), { nowIso: '2026-10-31T02:00:00Z' });
    assert.strictEqual(again.record.amendments.length, 1);
    assert.strictEqual(again.record.updatedAt, '2026-10-31T01:00:00Z');
});

test('backup keeps practice records and import will not overwrite without confirmation', function () {
    const practice = nb.commitRecord({ schema: 2, records: [] }, completeInput({ status: 'practice', magnitude: '9.5' }), { nowIso: '2026-10-31T00:00:00Z' });
    const backup = nb.buildBackup(practice.notebook, { scope70: false }, [{ id: 'p1', mime: 'image/jpeg', base64: 'abc' }], '2026-10-31T03:00:00Z');
    assert.strictEqual(backup.records.length, 1);
    assert.strictEqual(backup.photos[0].base64, 'abc');
    const visual = nb.buildVisualFile(backup.records);
    assert.strictEqual(visual.included.length, 0);
    assert.ok(!visual.text.includes('abc'));
    const parsed = nb.parseBackup(JSON.stringify(backup));
    const conflict = cloneRecord(parsed.notebook.records[0], { magnitude: '8.0' });
    const blocked = nb.applyImport(practice.notebook, { records: [conflict] }, { confirmed: false, replaceIds: [conflict.id] });
    assert.strictEqual(blocked.applied, false);
    assert.strictEqual(blocked.notebook.records[0].magnitude, '9.5');
    const replaced = nb.applyImport(practice.notebook, { records: [conflict] }, { confirmed: true, replaceIds: [conflict.id] });
    assert.strictEqual(replaced.notebook.records[0].magnitude, '8.0');
    const same = nb.applyImport(replaced.notebook, { records: [conflict] }, { confirmed: true, replaceIds: [] });
    assert.ok(same.plan.identical.indexOf(conflict.id) !== -1);
    const fresh = cloneRecord(conflict, { id: 'rec-new', magnitude: '7.0' });
    const added = nb.applyImport(replaced.notebook, { records: [fresh] }, { confirmed: true, replaceIds: [] });
    assert.strictEqual(added.notebook.records.length, 2);
    const legacyExport = nb.parseBackup(JSON.stringify([{ star: 'ZZ Psc', when: '2020-01-01 00:00 UTC', mag: '12', eye: '', note: '', photoId: '' }]));
    assert.strictEqual(legacyExport.notebook.records[0].status, 'practice');
    assert.strictEqual(legacyExport.notebook.records[0].observed, null);
});

test('re-export does not mark a record submitted', function () {
    const saved = nb.commitRecord({ schema: 2, records: [] }, completeInput(), { nowIso: '2026-10-31T00:00:00Z' });
    const once = nb.markExported(saved.notebook, [saved.record.id], '2026-10-31T04:00:00Z');
    const twice = nb.markExported(once, [saved.record.id], '2026-10-31T05:00:00Z');
    assert.strictEqual(twice.records[0].submittedAt, null);
    assert.strictEqual(twice.records[0].exports.length, 2);
    const submitted = nb.markSubmitted(twice, saved.record.id, '2026-10-31T06:00:00Z');
    const third = nb.markExported(submitted, [saved.record.id], '2026-10-31T07:00:00Z');
    assert.strictEqual(third.records[0].submittedAt, '2026-10-31T06:00:00Z');
    assert.strictEqual(third.records[0].exports.length, 3);
});

test('special characters, duplicate warning, and corrupt storage', function () {
    const saved = nb.commitRecord({ schema: 2, records: [] }, completeInput({
        notes: 'line\n# hash | pipe "quote" café'
    }), { nowIso: '2026-10-31T00:00:00Z' });
    const copy = nb.commitRecord(saved.notebook, completeInput({ notes: 'line\n# hash | pipe "quote" café' }), { nowIso: '2026-10-31T00:01:00Z' });
    const file = nb.buildVisualFile(copy.notebook.records);
    assert.strictEqual(file.included.length, 2);
    assert.ok(file.text.indexOf('line # hash | pipe "quote" café') !== -1);
    assert.ok(file.duplicateWarnings.length >= 1);
    assert.ok(!file.text.includes('aavso_api_token'));
    const storage = memory({ 'aavso-visual-log': '{oops' });
    const loaded = nb.persistMigration(storage);
    assert.strictEqual(loaded.corrupt, true);
    assert.strictEqual(storage.dump()['aavso-visual-log'], '{oops');
});

test('70 mm choice is a setting, not a default, and no token is in the page code', function () {
    const storage = memory();
    const settings = nb.loadSettings(storage);
    assert.strictEqual(settings.scope70, false);
    settings.scope70 = true;
    nb.saveSettings(storage, settings);
    assert.strictEqual(nb.loadSettings(storage).scope70, true);
    const root = path.join(__dirname, '..');
    const files = [
        'assets/js/components/aavso-observer.js',
        'assets/js/components/aavso-notebook.js',
        'aavso-observer.php',
        'api/aavso.php'
    ];
    files.forEach(function (file) {
        const text = fs.readFileSync(path.join(root, file), 'utf8');
        assert.ok(!/aavso_api_token\s*=\s*['\"]/.test(text), file);
        assert.ok(text.indexOf('Authorization: Token ') === -1 || file === 'api/aavso.php');
    });
    const page = fs.readFileSync(path.join(root, 'assets/js/components/aavso-observer.js'), 'utf8');
    assert.ok(page.indexOf('magnitudeFromText') === -1);
    assert.ok(page.indexOf('Filled ') === -1);
});

function cloneRecord(record, overrides) {
    const next = JSON.parse(JSON.stringify(record));
    Object.keys(overrides).forEach(function (key) { next[key] = overrides[key]; });
    return next;
}

console.log(passed + ' tests passed');
