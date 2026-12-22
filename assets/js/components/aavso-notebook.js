(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.AavsoNotebook = factory();
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    var SCHEMA = 2;
    var KEYS = {
        log: 'aavso-visual-log',
        settings: 'aavso-observer-settings',
        draft: 'aavso-observer-draft',
        reach: 'aavso-reach-cache'
    };
    var SOFTWARE = 'Sol Earth Dashboard visual notebook 1.0';
    var CODE_ORDER = ['B', 'D', 'I', 'K', 'L', 'S', 'U', 'V', 'W', 'Y', 'Z'];
    var COMMENT_CODES = {
        B: 'Sky is bright, moon, twilight, light pollution, aurorae',
        D: 'Unusual activity: fading, flare, or bizarre behavior',
        I: 'Identification of the star is uncertain',
        K: 'Non-AAVSO chart',
        L: 'Low in the sky, near the horizon, in trees, or obstructed',
        S: 'Comparison sequence problem',
        U: 'Clouds, dust, smoke, haze',
        V: 'Faint star, near the observing limit, only glimpsed',
        W: 'Poor seeing',
        Y: 'Outburst',
        Z: 'Magnitude is uncertain'
    };
    var SCOPE_70AZ = {
        id: '70az',
        label: 'Celestron StarSense Explorer LT 70AZ',
        apertureMm: 70,
        focalMm: 700,
        mount: 'manual alt-azimuth'
    };
    var EQUIPMENT_GEAR = [
        { id: '70az', label: SCOPE_70AZ.label, eyepieces: ['25 mm', '10 mm'] },
        { id: 'binoculars', label: 'Binoculars', eyepieces: ['Naked eye'] },
        { id: 'naked', label: 'Naked eye', eyepieces: ['Naked eye'] },
        { id: 'small-refractor', label: 'Small refractor (80–102 mm)', eyepieces: ['25 mm', '10 mm', '32 mm'] },
        { id: 'small-reflector', label: 'Small reflector (114–130 mm)', eyepieces: ['25 mm', '10 mm', '32 mm'] },
        { id: 'medium-scope', label: 'Medium telescope (150 mm+)', eyepieces: ['25 mm', '10 mm', '32 mm', 'Barlow'] },
        { id: 'other', label: 'Other (type your own)', eyepieces: ['25 mm', '10 mm', 'Naked eye'] }
    ];
    var FIRST_TARGETS = {
        source: 'https://aavso.org/your-first-observing-target/',
        note: 'AAVSO visual examples (DCEP, CW, EA, EB). Listed here does not mean the star is up tonight.',
        north: ['bet Lyr', 'bet Per', 'del Cep', 'eta Aql'],
        south: ['W Sgr', 'eta Aql', 'kap Pav', 'bet Dor', 'V Pup'],
        visual: [
            { name: 'bet Lyr', type: 'EB', season: 'Summer', mag: '3.30 – 4.35', period: '12.9 d', hemisphere: 'north' },
            { name: 'bet Per', type: 'EA', season: 'Winter', mag: '2.09 – 3.30', period: '2.8 d', hemisphere: 'north' },
            { name: 'del Cep', type: 'DCEP', season: 'Anytime', mag: '3.49 – 4.36', period: '5.3 d', hemisphere: 'north' },
            { name: 'eta Aql', type: 'DCEP', season: 'Summer / Winter', mag: '3.49 – 4.30', period: '7.17 d', hemisphere: 'both' },
            { name: 'W Sgr', type: 'DCEP', season: 'Fall, Winter', mag: '4.28 – 5.10', period: '7.59 d', hemisphere: 'south' },
            { name: 'kap Pav', type: 'CW', season: 'Winter', mag: '3.91 – 4.78', period: '9.08 d', hemisphere: 'south' },
            { name: 'bet Dor', type: 'DCEP', season: 'Spring, Summer', mag: '3.41 – 4.08', period: '9.84 d', hemisphere: 'south' },
            { name: 'V Pup', type: 'EB', season: 'Summer', mag: '4.35 – 4.92', period: '1.45 d', hemisphere: 'south', aliases: ['V Puppis'] }
        ]
    };
    var SPEC = {
        name: 'AAVSO AID visual file',
        version: '2.0',
        pdfDate: '2025-07-30',
        exportDate: 'JD',
        fields: ['STARID', 'DATE', 'MAGNITUDE', 'COMMENTCODE', 'COMP1', 'COMP2', 'CHART', 'NOTES'],
        missing: 'na',
        notesLimit: 3000,
        manualNotesLimit: 100,
        uploadTested: false
    };

    function clone(value) {
        return JSON.parse(JSON.stringify(value));
    }

    function createId() {
        return 'rec-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
    }

    function julianDate(year, month, day, hour, minute, second) {
        var y = year;
        var m = month;
        if (m <= 2) {
            y -= 1;
            m += 12;
        }
        var A = Math.floor(y / 100);
        var B = 2 - A + Math.floor(A / 4);
        var midnight = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + B - 1524.5;
        var seconds = (hour || 0) * 3600 + (minute || 0) * 60 + (second || 0);
        return midnight + seconds / 86400;
    }

    function formatJd(jd) {
        if (!isFinite(jd)) return '';
        var negative = jd < 0;
        var abs = Math.abs(jd);
        var whole = Math.floor(abs + 1e-10);
        var frac = Math.round((abs - whole) * 1e6);
        if (frac === 1000000) {
            whole += 1;
            frac = 0;
        }
        var text = String(whole) + '.' + String(frac).padStart(6, '0');
        return negative ? '-' + text : text;
    }

    function zonedToUtc(year, month, day, hour, minute, second, offsetMinutes) {
        var utcMs = Date.UTC(year, month - 1, day, hour, minute, second) - offsetMinutes * 60000;
        var date = new Date(utcMs);
        return {
            year: date.getUTCFullYear(),
            month: date.getUTCMonth() + 1,
            day: date.getUTCDate(),
            hour: date.getUTCHours(),
            minute: date.getUTCMinutes(),
            second: date.getUTCSeconds(),
            iso: date.toISOString().replace('.000Z', 'Z')
        };
    }

    function parseOffset(text) {
        var match = /^([+-])(\d{2}):(\d{2})$/.exec(String(text || '').trim());
        if (!match) return null;
        var minutes = (match[1] === '-' ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3]));
        if (Math.abs(minutes) > 14 * 60) return null;
        return minutes;
    }

    function formatOffset(minutes) {
        var sign = minutes < 0 ? '-' : '+';
        var abs = Math.abs(minutes);
        var hour = String(Math.floor(abs / 60)).padStart(2, '0');
        var minute = String(abs % 60).padStart(2, '0');
        return sign + hour + ':' + minute;
    }

    function browserOffsetMinutes(date) {
        return -(date || new Date()).getTimezoneOffset();
    }

    function parseLocal(value) {
        var match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(value || ''));
        if (!match) return null;
        return {
            year: Number(match[1]),
            month: Number(match[2]),
            day: Number(match[3]),
            hour: Number(match[4]),
            minute: Number(match[5]),
            second: Number(match[6] || 0)
        };
    }

    function observeFromParts(localValue, offsetMinutes) {
        var local = parseLocal(localValue);
        if (!local || offsetMinutes == null || !isFinite(offsetMinutes)) return null;
        var utc = zonedToUtc(local.year, local.month, local.day, local.hour, local.minute, local.second, offsetMinutes);
        var jd = julianDate(utc.year, utc.month, utc.day, utc.hour, utc.minute, utc.second);
        return {
            local: localValue,
            offsetMinutes: offsetMinutes,
            utc: utc.iso,
            jd: formatJd(jd)
        };
    }

    function sanitizeField(value) {
        var text = value == null ? '' : String(value);
        var changed = /[,\r\n]/.test(text) || text !== text.trim();
        text = text.replace(/\r\n|\r|\n/g, ' ').replace(/,/g, ';').trim();
        return { value: text, changed: changed };
    }

    function isBlank(value) {
        var text = String(value == null ? '' : value).trim();
        return text === '' || text.toLowerCase() === 'na';
    }

    function formatMagnitude(value, fainterThan) {
        var text = String(value == null ? '' : value).trim();
        var fainter = !!fainterThan;
        if (text.charAt(0) === '<') {
            fainter = true;
            text = text.slice(1).trim();
        }
        if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
        if (text.indexOf('.') === -1) text += '.0';
        var out = (fainter ? '<' : '') + text;
        if (out.length > 8) return null;
        return out;
    }

    function commentString(codes) {
        var selected = {};
        (codes || []).forEach(function (code) { selected[code] = true; });
        return CODE_ORDER.filter(function (code) { return selected[code]; }).join('');
    }

    function unknownCodes(codes) {
        return (codes || []).filter(function (code) { return !COMMENT_CODES[code]; });
    }

    function fieldProblems(record) {
        var reasons = [];
        var star = sanitizeField(record.star || '');
        if (!star.value) reasons.push('Star designation is missing');
        else if (star.value.length > 30) reasons.push('Star designation is longer than 30 characters');
        if (!record.starValidated) reasons.push('Star was not confirmed with an AAVSO lookup');
        if (!record.observed || !record.observed.jd) reasons.push('Observation time is missing');
        var magnitude = formatMagnitude(record.magnitude, record.fainterThan);
        if (magnitude == null) reasons.push(record.magnitude ? 'Magnitude is not a valid visual value' : 'Magnitude is missing');
        var code = sanitizeField(record.observerCode || '').value;
        if (!code) reasons.push('Observer code is missing');
        else if (code.length > 20) reasons.push('Observer code is longer than 20 characters');
        var comp1 = sanitizeField(record.comp1 || '').value;
        if (isBlank(comp1)) reasons.push('Comparison star 1 is missing');
        else if (comp1.length > 20) reasons.push('Comparison star 1 is longer than 20 characters');
        var comp2 = sanitizeField(record.comp2 || '').value;
        if (!isBlank(comp2) && comp2.length > 20) reasons.push('Comparison star 2 is longer than 20 characters');
        var chart = sanitizeField(record.chartId || '').value;
        if (!isBlank(chart) && chart.length > 20) reasons.push('Chart ID is longer than 20 characters');
        if (unknownCodes(record.commentCodes).length) reasons.push('Comment code is not in the visual list');
        if (String(record.notes || '').length > SPEC.notesLimit) reasons.push('Notes are longer than 3000 characters');
        return reasons;
    }

    function exclusionReasons(record) {
        var reasons = [];
        if (record.status === 'practice') reasons.push('Practice records are excluded');
        else if (record.status !== 'real') reasons.push('Status is not Real');
        if (record.needsReview) reasons.push('Record still needs review');
        return reasons.concat(fieldProblems(record));
    }

    function blankRecord(id) {
        return {
            id: id,
            schema: SCHEMA,
            star: '',
            starValidated: false,
            status: 'practice',
            needsReview: true,
            observed: null,
            magnitude: '',
            fainterThan: false,
            observerCode: '',
            comp1: '',
            comp2: '',
            chartId: '',
            chartUrl: '',
            commentCodes: [],
            notes: '',
            equipment: { preset: '', label: '', eyepiece: '', conditions: '' },
            photoId: '',
            createdAt: null,
            updatedAt: null,
            amendments: [],
            exports: [],
            submittedAt: null,
            legacy: null
        };
    }

    function migrateLegacy(row, id) {
        var record = blankRecord(id || createId());
        var source = row && typeof row === 'object' ? row : {};
        record.star = source.star == null ? '' : String(source.star);
        record.magnitude = source.mag == null ? '' : String(source.mag);
        record.notes = source.note == null ? '' : String(source.note);
        record.photoId = source.photoId == null ? '' : String(source.photoId);
        record.equipment.eyepiece = source.eye == null ? '' : String(source.eye);
        record.status = 'practice';
        record.needsReview = true;
        record.observed = null;
        record.starValidated = false;
        record.legacy = {
            star: source.star == null ? '' : String(source.star),
            when: source.when == null ? '' : String(source.when),
            mag: source.mag == null ? '' : String(source.mag),
            eye: source.eye == null ? '' : String(source.eye),
            note: source.note == null ? '' : String(source.note),
            photoId: source.photoId == null ? '' : String(source.photoId)
        };
        return record;
    }

    function migrate(parsed) {
        if (parsed && parsed.schema === SCHEMA && Array.isArray(parsed.records)) {
            return { schema: SCHEMA, records: parsed.records.map(function (row) { return clone(row); }), migrated: false };
        }
        var rows = Array.isArray(parsed) ? parsed : [];
        return {
            schema: SCHEMA,
            records: rows.map(function (row) { return migrateLegacy(row); }),
            migrated: rows.length > 0
        };
    }

    function loadNotebook(storage) {
        var raw = storage.getItem(KEYS.log);
        if (!raw) return { schema: SCHEMA, records: [], migrated: false, corrupt: false };
        try {
            return migrate(JSON.parse(raw));
        } catch (error) {
            return { schema: SCHEMA, records: [], migrated: false, corrupt: true };
        }
    }

    function saveNotebook(storage, notebook) {
        storage.setItem(KEYS.log, JSON.stringify({ schema: SCHEMA, records: notebook.records }));
    }

    function persistMigration(storage) {
        var raw = storage.getItem(KEYS.log);
        if (!raw) return loadNotebook(storage);
        var parsed;
        try { parsed = JSON.parse(raw); } catch (error) { return loadNotebook(storage); }
        var notebook = migrate(parsed);
        if (notebook.migrated || Array.isArray(parsed)) saveNotebook(storage, notebook);
        return notebook;
    }

    function scienceSnapshot(record) {
        return {
            status: record.status,
            observed: record.observed,
            magnitude: record.magnitude,
            fainterThan: !!record.fainterThan,
            observerCode: record.observerCode,
            comp1: record.comp1,
            comp2: record.comp2,
            chartId: record.chartId,
            chartUrl: record.chartUrl,
            commentCodes: (record.commentCodes || []).slice(),
            notes: record.notes,
            equipment: record.equipment,
            photoId: record.photoId,
            star: record.star,
            starValidated: !!record.starValidated
        };
    }

    function commitRecord(notebook, input, meta) {
        meta = meta || {};
        var nowIso = meta.nowIso || new Date().toISOString();
        var status = input.status || 'practice';
        if (status !== 'practice' && status !== 'real') {
            return { notebook: notebook, record: null, errors: ['Status must be Practice or Real'] };
        }
        var star = sanitizeField(input.star || '').value;
        if (!star) return { notebook: notebook, record: null, errors: ['Enter a star name'] };
        if (unknownCodes(input.commentCodes).length) {
            return { notebook: notebook, record: null, errors: ['Unknown comment code'] };
        }
        var observed = null;
        if (input.observedLocal) {
            observed = observeFromParts(input.observedLocal, input.offsetMinutes);
            if (!observed) return { notebook: notebook, record: null, errors: ['Observation time or timezone offset is not valid'] };
        }
        var magnitudeText = input.magnitude == null ? '' : String(input.magnitude).trim();
        var fainter = !!input.fainterThan || magnitudeText.charAt(0) === '<';
        if (magnitudeText.charAt(0) === '<') magnitudeText = magnitudeText.slice(1).trim();
        var existing = null;
        if (input.id) {
            existing = notebook.records.find(function (row) { return row.id === input.id; }) || null;
        }
        var record = existing ? clone(existing) : blankRecord(input.id || createId());
        var previous = existing ? scienceSnapshot(existing) : null;
        record.star = star;
        record.starValidated = !!input.starValidated;
        record.status = status;
        record.observed = observed;
        record.magnitude = magnitudeText;
        record.fainterThan = fainter && magnitudeText !== '';
        record.observerCode = sanitizeField(input.observerCode || '').value;
        record.comp1 = sanitizeField(input.comp1 || '').value;
        record.comp2 = sanitizeField(input.comp2 || '').value;
        record.chartId = sanitizeField(input.chartId || '').value;
        record.chartUrl = input.chartUrl || '';
        record.commentCodes = CODE_ORDER.filter(function (code) {
            return (input.commentCodes || []).indexOf(code) !== -1;
        });
        record.notes = input.notes == null ? '' : String(input.notes);
        record.equipment = {
            preset: input.equipment && input.equipment.preset || '',
            label: input.equipment && input.equipment.label || '',
            eyepiece: input.equipment && input.equipment.eyepiece || '',
            conditions: input.equipment && input.equipment.conditions || ''
        };
        if (record.equipment.preset === '70az') {
            record.equipment.label = SCOPE_70AZ.label;
            record.equipment.apertureMm = SCOPE_70AZ.apertureMm;
            record.equipment.focalMm = SCOPE_70AZ.focalMm;
            record.equipment.mount = SCOPE_70AZ.mount;
        } else if (record.equipment.preset && record.equipment.preset !== 'other') {
            var gearRow = EQUIPMENT_GEAR.find(function (row) { return row.id === record.equipment.preset; });
            if (gearRow && !record.equipment.label) record.equipment.label = gearRow.label;
        }
        record.photoId = input.photoId || record.photoId || '';
        record.needsReview = fieldProblems(record).length > 0;
        if (!existing) record.createdAt = nowIso;
        var changed = !existing || JSON.stringify(previous) !== JSON.stringify(scienceSnapshot(record));
        if (changed) {
            if (existing) {
                record.amendments = (record.amendments || []).concat([{ at: nowIso, previous: previous }]);
            }
            record.updatedAt = nowIso;
        }
        var records = notebook.records.filter(function (row) { return row.id !== record.id; });
        records.unshift(record);
        return { notebook: { schema: SCHEMA, records: records }, record: record, errors: [] };
    }

    function formatRow(record) {
        var warnings = [];
        var star = sanitizeField(record.star);
        var comp1 = sanitizeField(record.comp1);
        var comp2 = sanitizeField(record.comp2);
        var chart = sanitizeField(record.chartId);
        var notes = sanitizeField(record.notes);
        [star, comp1, comp2, chart, notes].forEach(function (field) {
            if (field.changed) warnings.push('A comma, line break, or outer space was adjusted so the row stays one visual-file line');
        });
        if (notes.value.length > SPEC.manualNotesLimit) {
            warnings.push('Notes are longer than the 2013 manual limit of 100 characters. The 2025 spec allows 3000, so they are included');
        }
        var codes = commentString(record.commentCodes);
        var chartValue = chart.value;
        if (codes.indexOf('K') !== -1 && !isBlank(chartValue)) {
            chartValue = '';
            warnings.push('Comment code K is set, so the chart ID is na in the file. The notebook still keeps it');
        }
        var parts = [
            star.value,
            record.observed.jd,
            formatMagnitude(record.magnitude, record.fainterThan),
            codes || 'na',
            comp1.value,
            isBlank(comp2.value) ? 'na' : comp2.value,
            isBlank(chartValue) ? 'na' : chartValue,
            isBlank(notes.value) ? 'na' : notes.value
        ];
        return { line: parts.join(','), warnings: warnings };
    }

    function duplicateKey(record) {
        return [
            String(record.star || '').trim().toLowerCase(),
            record.observed && record.observed.jd || '',
            formatMagnitude(record.magnitude, record.fainterThan) || '',
            String(record.observerCode || '').trim().toLowerCase()
        ].join('|');
    }

    function findDuplicates(records) {
        var seen = {};
        var warnings = [];
        records.forEach(function (record) {
            var key = duplicateKey(record);
            if (seen[key]) warnings.push('Possible duplicate of ' + seen[key] + ': ' + record.star + ' at JD ' + record.observed.jd);
            else seen[key] = record.id;
        });
        return warnings;
    }

    function buildVisualFile(records) {
        var included = [];
        var excluded = [];
        (records || []).forEach(function (record) {
            var reasons = exclusionReasons(record);
            if (reasons.length) excluded.push({ id: record.id, star: record.star, status: record.status, reasons: reasons });
            else included.push(record);
        });
        if (!included.length) {
            return { text: '', included: [], excluded: excluded, warnings: [], duplicateWarnings: [] };
        }
        var lines = [
            '#TYPE=VISUAL',
            '#OBSCODE=' + included[0].observerCode,
            '#SOFTWARE=' + SOFTWARE,
            '#DELIM=,',
            '#DATE=JD',
            '#OBSTYPE=Visual',
            '# Exported from a local notebook. This file has not been submitted.',
            '#STARID,DATE,MAG,COMMENTCODE,COMP1,COMP2,CHART,NOTES'
        ];
        var warnings = [];
        var current = included[0].observerCode;
        included.forEach(function (record) {
            if (record.observerCode !== current) {
                lines.push('#OBSCODE=' + record.observerCode);
                current = record.observerCode;
            }
            var row = formatRow(record);
            row.warnings.forEach(function (warning) { warnings.push(record.id + ': ' + warning); });
            lines.push(row.line);
        });
        return {
            text: lines.join('\n') + '\n',
            included: included,
            excluded: excluded,
            warnings: warnings,
            duplicateWarnings: findDuplicates(included)
        };
    }

    function buildBackup(notebook, settings, photos, exportedAt) {
        return {
            kind: 'sol-earth-aavso-notebook',
            schema: SCHEMA,
            exportedAt: exportedAt || new Date().toISOString(),
            settings: settings || null,
            records: clone(notebook.records || []),
            photos: photos || [],
            note: 'Browser storage only. Photos are separate from AAVSO report rows. This backup is not an AAVSO submission.'
        };
    }

    function parseBackup(text) {
        var parsed = JSON.parse(text);
        if (Array.isArray(parsed)) {
            return { notebook: migrate(parsed), settings: null, photos: [] };
        }
        if (parsed && (parsed.kind === 'sol-earth-aavso-notebook' || parsed.schema === SCHEMA)) {
            var notebook = migrate(parsed.records ? { schema: parsed.schema, records: parsed.records } : parsed);
            return { notebook: notebook, settings: parsed.settings || null, photos: Array.isArray(parsed.photos) ? parsed.photos : [] };
        }
        throw new Error('Unrecognised backup');
    }

    function sameRecord(a, b) {
        return JSON.stringify(a) === JSON.stringify(b);
    }

    function planImport(current, incoming) {
        var add = [];
        var identical = [];
        var conflict = [];
        var duplicateObs = [];
        var have = {};
        (current.records || []).forEach(function (row) { have[duplicateKey(row)] = row.id; });
        (incoming.records || []).forEach(function (row) {
            var existing = (current.records || []).find(function (item) { return item.id === row.id; });
            if (!existing) add.push(row.id);
            else if (sameRecord(existing, row)) identical.push(row.id);
            else conflict.push(row.id);
            var key = duplicateKey(row);
            if (have[key] && have[key] !== row.id) duplicateObs.push({ id: row.id, matches: have[key] });
            have[key] = row.id;
        });
        return { add: add, identical: identical, conflict: conflict, duplicateObs: duplicateObs };
    }

    function applyImport(current, incoming, options) {
        var plan = planImport(current, incoming);
        if (!options || !options.confirmed) {
            return { notebook: current, applied: false, plan: plan };
        }
        var replaceIds = options.replaceIds || [];
        var records = (current.records || []).slice();
        (incoming.records || []).forEach(function (row) {
            var index = records.findIndex(function (item) { return item.id === row.id; });
            if (index === -1) records.push(clone(row));
            else if (replaceIds.indexOf(row.id) !== -1) records[index] = clone(row);
        });
        return { notebook: { schema: SCHEMA, records: records }, applied: true, plan: plan };
    }

    function markExported(notebook, ids, iso) {
        return {
            schema: SCHEMA,
            records: notebook.records.map(function (record) {
                if (ids.indexOf(record.id) === -1) return record;
                var next = clone(record);
                next.exports = (next.exports || []).concat([{ at: iso }]);
                if (!Object.prototype.hasOwnProperty.call(next, 'submittedAt')) next.submittedAt = null;
                return next;
            })
        };
    }

    function markSubmitted(notebook, id, iso) {
        return {
            schema: SCHEMA,
            records: notebook.records.map(function (record) {
                if (record.id !== id) return record;
                var next = clone(record);
                next.submittedAt = iso;
                return next;
            })
        };
    }

    function defaultSettings() {
        return { schema: 1, scope70: false, hideFaint: false, observerCode: '' };
    }

    function loadSettings(storage) {
        var raw = storage.getItem(KEYS.settings);
        if (!raw) return defaultSettings();
        try {
            var parsed = JSON.parse(raw);
            return {
                schema: 1,
                scope70: !!parsed.scope70,
                hideFaint: !!parsed.hideFaint,
                observerCode: parsed.observerCode || ''
            };
        } catch (error) {
            return defaultSettings();
        }
    }

    function saveSettings(storage, settings) {
        storage.setItem(KEYS.settings, JSON.stringify({
            schema: 1,
            scope70: !!settings.scope70,
            hideFaint: !!settings.hideFaint,
            observerCode: settings.observerCode || ''
        }));
    }

    function vspUrl(name, fov, maglimit) {
        var field = fov || 30;
        var limit = maglimit || 14;
        return 'https://apps.aavso.org/vsp/chart/?star=' + encodeURIComponent(name || '')
            + '&fov=' + encodeURIComponent(field)
            + '&maglimit=' + encodeURIComponent(limit);
    }

    function safeUrl(url) {
        try {
            var parsed = new URL(url);
            if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.href;
        } catch (error) {}
        return '';
    }

    return {
        SCHEMA: SCHEMA,
        KEYS: KEYS,
        SOFTWARE: SOFTWARE,
        COMMENT_CODES: COMMENT_CODES,
        CODE_ORDER: CODE_ORDER,
        SCOPE_70AZ: SCOPE_70AZ,
        EQUIPMENT_GEAR: EQUIPMENT_GEAR,
        FIRST_TARGETS: FIRST_TARGETS,
        SPEC: SPEC,
        createId: createId,
        julianDate: julianDate,
        formatJd: formatJd,
        zonedToUtc: zonedToUtc,
        parseOffset: parseOffset,
        formatOffset: formatOffset,
        browserOffsetMinutes: browserOffsetMinutes,
        parseLocal: parseLocal,
        observeFromParts: observeFromParts,
        formatMagnitude: formatMagnitude,
        commentString: commentString,
        fieldProblems: fieldProblems,
        exclusionReasons: exclusionReasons,
        migrate: migrate,
        loadNotebook: loadNotebook,
        saveNotebook: saveNotebook,
        persistMigration: persistMigration,
        commitRecord: commitRecord,
        buildVisualFile: buildVisualFile,
        buildBackup: buildBackup,
        parseBackup: parseBackup,
        planImport: planImport,
        applyImport: applyImport,
        markExported: markExported,
        markSubmitted: markSubmitted,
        loadSettings: loadSettings,
        saveSettings: saveSettings,
        vspUrl: vspUrl,
        safeUrl: safeUrl
    };
});
