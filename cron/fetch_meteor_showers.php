<?php
/**
 * Fetch and update meteor shower data
 * Updates database with current year's meteor shower information
 */

require_once __DIR__ . '/../includes/functions.php';

$db = getDB();
$currentYear = date('Y');

// Major meteor showers data (updated annually)
$meteorShowers = [
    [
        'name' => 'Quadrantids',
        'code' => 'QUA',
        'peak_date' => "$currentYear-01-04",
        'start_date' => ($currentYear - 1) . '-12-28',
        'end_date' => "$currentYear-01-12",
        'zhr' => 120,
        'velocity' => 41,
        'parent_body' => '2003 EH1',
        'constellation' => 'Boötes',
        'radiant' => '15h 20m, +49°',
        'best_viewing' => 'Northern Hemisphere',
        'description' => 'One of the best annual meteor showers, known for bright fireballs.',
        'viewing_tips' => json_encode([
            'Peak is very narrow (6-8 hours)',
            'Best viewed after midnight',
            'Look toward the northeast',
            'Moon phase can significantly affect visibility',
            'Use wide-field telescope or binoculars for best results'
        ]),
        'year' => $currentYear
    ],
    [
        'name' => 'Lyrids',
        'code' => 'LYR',
        'peak_date' => "$currentYear-04-22",
        'start_date' => "$currentYear-04-16",
        'end_date' => "$currentYear-04-25",
        'zhr' => 18,
        'velocity' => 49,
        'parent_body' => 'C/1861 G1 (Thatcher)',
        'constellation' => 'Lyra',
        'radiant' => '18h 08m, +34°',
        'best_viewing' => 'Both Hemispheres',
        'description' => 'One of the oldest recorded meteor showers, known for bright meteors.',
        'viewing_tips' => json_encode([
            'Peak around April 22-23',
            'Best after midnight',
            'Look toward the constellation Lyra',
            'Can produce fireballs',
            'Moderate moon interference expected'
        ]),
        'year' => $currentYear
    ],
    [
        'name' => 'Eta Aquariids',
        'code' => 'ETA',
        'peak_date' => "$currentYear-05-06",
        'start_date' => "$currentYear-04-19",
        'end_date' => "$currentYear-05-28",
        'zhr' => 50,
        'velocity' => 66,
        'parent_body' => '1P/Halley',
        'constellation' => 'Aquarius',
        'radiant' => '22h 32m, -1°',
        'best_viewing' => 'Southern Hemisphere',
        'description' => 'Fast meteors from Halley\'s Comet, best viewed in Southern Hemisphere.',
        'viewing_tips' => json_encode([
            'Better visibility in Southern Hemisphere',
            'Best before dawn',
            'Look toward the eastern horizon',
            'Fast-moving meteors',
            'Long duration shower'
        ]),
        'year' => $currentYear
    ],
    [
        'name' => 'Perseids',
        'code' => 'PER',
        'peak_date' => "$currentYear-08-12",
        'start_date' => "$currentYear-07-17",
        'end_date' => "$currentYear-08-24",
        'zhr' => 100,
        'velocity' => 59,
        'parent_body' => '109P/Swift-Tuttle',
        'constellation' => 'Perseus',
        'radiant' => '03h 04m, +58°',
        'best_viewing' => 'Northern Hemisphere',
        'description' => 'The most popular meteor shower, known for bright meteors and fireballs.',
        'viewing_tips' => json_encode([
            'Peak around August 12-13',
            'Best after midnight',
            'Look toward Perseus constellation',
            'Favorable moon conditions expected',
            'Great for beginners and experienced observers',
            'Can see 50-100 meteors per hour at peak'
        ]),
        'year' => $currentYear
    ],
    [
        'name' => 'Orionids',
        'code' => 'ORI',
        'peak_date' => "$currentYear-10-21",
        'start_date' => "$currentYear-10-02",
        'end_date' => "$currentYear-11-07",
        'zhr' => 20,
        'velocity' => 66,
        'parent_body' => '1P/Halley',
        'constellation' => 'Orion',
        'radiant' => '06h 20m, +15°',
        'best_viewing' => 'Both Hemispheres',
        'description' => 'Fast meteors from Halley\'s Comet, appearing to radiate from Orion.',
        'viewing_tips' => json_encode([
            'Peak around October 21-22',
            'Best after midnight',
            'Look toward Orion constellation',
            'Fast-moving meteors',
            'Moon phase may interfere'
        ]),
        'year' => $currentYear
    ],
    [
        'name' => 'Leonids',
        'code' => 'LEO',
        'peak_date' => "$currentYear-11-17",
        'start_date' => "$currentYear-11-06",
        'end_date' => "$currentYear-11-30",
        'zhr' => 15,
        'velocity' => 71,
        'parent_body' => '55P/Tempel-Tuttle',
        'constellation' => 'Leo',
        'radiant' => '10h 08m, +22°',
        'best_viewing' => 'Both Hemispheres',
        'description' => 'Famous for producing meteor storms, though regular years show moderate activity.',
        'viewing_tips' => json_encode([
            'Peak around November 17-18',
            'Best after midnight',
            'Look toward Leo constellation',
            'Can produce meteor storms every 33 years',
            'Fast-moving meteors'
        ]),
        'year' => $currentYear
    ],
    [
        'name' => 'Geminids',
        'code' => 'GEM',
        'peak_date' => "$currentYear-12-14",
        'start_date' => "$currentYear-12-04",
        'end_date' => "$currentYear-12-17",
        'zhr' => 120,
        'velocity' => 35,
        'parent_body' => '3200 Phaethon',
        'constellation' => 'Gemini',
        'radiant' => '07h 28m, +32°',
        'best_viewing' => 'Both Hemispheres',
        'description' => 'One of the best and most reliable meteor showers, producing bright, colorful meteors.',
        'viewing_tips' => json_encode([
            'Peak around December 13-14',
            'Best after 10 PM',
            'Look toward Gemini constellation',
            'Slow-moving meteors, easy to observe',
            'Great for photography',
            'Favorable conditions expected'
        ]),
        'year' => $currentYear
    ],
    [
        'name' => 'Ursids',
        'code' => 'URS',
        'peak_date' => "$currentYear-12-22",
        'start_date' => "$currentYear-12-17",
        'end_date' => "$currentYear-12-26",
        'zhr' => 10,
        'velocity' => 33,
        'parent_body' => '8P/Tuttle',
        'constellation' => 'Ursa Minor',
        'radiant' => '14h 28m, +78°',
        'best_viewing' => 'Northern Hemisphere',
        'description' => 'Minor shower visible in the Northern Hemisphere, radiating from Ursa Minor.',
        'viewing_tips' => json_encode([
            'Peak around December 22-23',
            'Best after midnight',
            'Look toward the Little Dipper',
            'Low activity but consistent',
            'Moon phase may affect visibility'
        ]),
        'year' => $currentYear
    ]
];

try {
    $inserted = 0;
    $updated = 0;
    
    foreach ($meteorShowers as $shower) {
        // One row per shower code. The table unique key is `code`, not (code, year).
        $stmt = $db->prepare("SELECT id FROM meteor_showers WHERE code = ?");
        $stmt->execute([$shower['code']]);
        $existing = $stmt->fetch();
        
        if ($existing) {
            $stmt = $db->prepare("
                UPDATE meteor_showers SET
                    name = ?, peak_date = ?, start_date = ?, end_date = ?,
                    zhr = ?, velocity = ?, parent_body = ?, constellation = ?,
                    radiant = ?, best_viewing = ?, description = ?, viewing_tips = ?,
                    year = ?
                WHERE code = ?
            ");
            $stmt->execute([
                $shower['name'], $shower['peak_date'], $shower['start_date'], $shower['end_date'],
                $shower['zhr'], $shower['velocity'], $shower['parent_body'], $shower['constellation'],
                $shower['radiant'], $shower['best_viewing'], $shower['description'], $shower['viewing_tips'],
                $shower['year'],
                $shower['code']
            ]);
            $updated++;
        } else {
            // Insert new
            $stmt = $db->prepare("
                INSERT INTO meteor_showers (
                    name, code, peak_date, start_date, end_date,
                    zhr, velocity, parent_body, constellation, radiant,
                    best_viewing, description, viewing_tips, year
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ");
            $stmt->execute([
                $shower['name'], $shower['code'], $shower['peak_date'], $shower['start_date'], $shower['end_date'],
                $shower['zhr'], $shower['velocity'], $shower['parent_body'], $shower['constellation'],
                $shower['radiant'], $shower['best_viewing'], $shower['description'], $shower['viewing_tips'],
                $shower['year']
            ]);
            $inserted++;
        }
    }
    
    logMessage("Meteor showers updated: $inserted inserted, $updated updated", 'INFO');
    echo "Meteor showers updated: $inserted inserted, $updated updated\n";
    
} catch (Exception $e) {
    logMessage("Error updating meteor showers: " . $e->getMessage(), 'ERROR');
    echo "Error: " . $e->getMessage() . "\n";
    exit(1);
}

