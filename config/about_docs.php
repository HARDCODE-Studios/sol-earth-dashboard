<?php
/**
 * About & Documentation Catalog for Sol-Earth Dashboard and all sub-tools.
 * Single source of truth for about.php pages, JSON-LD, sitemap, and llms.txt.
 */

return [
    'groups' => [
        'overview' => [
            'label' => 'Platform',
            'accent' => '#e29f2d',
        ],
        'apps' => [
            'label' => 'Interactive Apps',
            'accent' => '#38bdf8',
        ],
        'sol' => [
            'label' => 'Sol & Space Weather',
            'accent' => '#e29f2d',
        ],
        'earth' => [
            'label' => 'Earth & Seismic',
            'accent' => '#10b981',
        ],
        'news' => [
            'label' => 'News & Feeds',
            'accent' => '#a78bfa',
        ],
    ],

    'docs' => [
        'overview' => [
            'slug' => 'overview',
            'group' => 'overview',
            'name' => 'Sol-Earth Dashboard',
            'short_label' => 'Platform Overview',
            'icon' => 'fa-sun',
            'tool_url' => 'index.php',
            'cta_label' => 'Open Live Dashboard',
            'seo_title' => 'About Sol-Earth Dashboard | Free Astronomy, Space Weather & Earth Tools',
            'seo_description' => 'Learn how Sol-Earth Dashboard combines live NOAA SWPC space weather, SOHO/HMI solar images, USGS earthquakes, and 4 interactive astronomy and Earth web apps.',
            'keywords' => 'Sol-Earth Dashboard, free astronomy web tools, space weather dashboard, interactive sky map, USGS earthquake monitor, amateur astronomy tools',
            'og_image' => 'assets/images/seo/og-default.png',
            'lead' => 'Sol-Earth Dashboard is a free browser toolkit for amateur astronomers, space weather watchers, and Earth science enthusiasts. No account, no install, and no paywall.',
            'highlights' => [
                'Monitor live solar flares, CMEs, SOHO and SDO/HMI imagery, and NOAA SWPC alerts in one customizable dashboard.',
                'Track global USGS earthquakes on tables and 2D/3D maps, including sun-facing alignment analysis.',
                'Launch four full-screen interactive apps: Sky Chart, 2D/3D World Atlas, Radio Galaxy Explorer, and AAVSO Observer.',
                'Show, hide, reorder, and resize dashboard cards in your browser with dark and light theme support.',
            ],
            'examples' => [
                [
                    'title' => 'Plan a clear night session',
                    'body' => 'Check Local Weather and NOAA Headline Alerts for aurora or clear skies, aim the Sky Chart to preview targets at 21:00, then log variable star estimates in AAVSO Observer.',
                ],
                [
                    'title' => 'Track a major solar storm',
                    'body' => 'Open Recent Solar Events to inspect X-class or M-class flares, view live SOHO LASCO C2/C3 coronagraphs in SOHO & HMI Images, and read the Latest Situation Summary.',
                ],
                [
                    'title' => 'Explore deep-sky research data in your browser',
                    'body' => 'Open Radio Galaxy Explorer to compare optical DSS2, 2MASS, WISE, PanSTARRS, and Roman WFI footprints side-by-side with NVSS, VLASS, and SUMSS radio surveys.',
                ],
            ],
            'features_schema' => [
                'Customizable drag-and-drop space weather and geophysics dashboard',
                '4 full-screen interactive web applications for sky, geography, radio astronomy, and variable stars',
                '10 focused standalone card views for solar imagery, flares, earthquakes, weather, and astronomical alerts',
                'Built-in astronomy and space weather glossary with live term search',
                'Dark and light mode stored locally with no account required',
            ],
            'reference_sections' => [
                [
                    'heading' => 'Platform Architecture & Navigation',
                    'items' => [
                        ['term' => 'Main Dashboard (index.php)', 'desc' => 'Modular grid displaying enabled cards with drag-to-reorder handles, collapsible headers, half/full width toggles, and a Card Visibility panel (Options button).'],
                        ['term' => 'All Tools Directory (cards-index.php)', 'desc' => 'Categorized index of all 14 tools (News, Sol, Deep Sky, Earth) with live switches to enable or hide each card on the main dashboard.'],
                        ['term' => 'Focused Single-Card Views (card-view.php?card=...)', 'desc' => 'Direct standalone URL for each of the 10 dashboard feeds so individual monitors can be bookmarked or shared.'],
                        ['term' => 'External Quick-Links Bar', 'desc' => 'One-click links to 3D Solar System, Asteroid Tracker, Stellarium Web, NASA Eyes, Helioviewer, Cruiser SDO Viewer, USGS Earthquake Map, and COBS.'],
                        ['term' => 'Built-in Glossary Modal', 'desc' => 'Searchable astronomy, solar physics, and seismology reference accessible from the top navbar and interactive highlighted terms.'],
                        ['term' => 'Data Status (status.php)', 'desc' => 'Public page showing how recently each dashboard feed was stored, including USGS earthquakes, NOAA space weather, solar events, and sky imagery.'],
                    ],
                ],
                [
                    'heading' => 'Authoritative Public Data Sources',
                    'items' => [
                        ['term' => 'Solar & Space Weather', 'desc' => 'NOAA Space Weather Prediction Center (SWPC), NASA DONKI, SOHO (LASCO C2/C3, EIT 171/195/284/304), Stanford JSOC SDO/HMI, and NOAA Synoptic Maps.'],
                        ['term' => 'Earth & Seismic', 'desc' => 'USGS Earthquake Hazards Program API and Natural Earth public-domain geographic datasets.'],
                        ['term' => 'Astronomy & Deep Sky', 'desc' => 'AAVSO (VSP, VSX, campaigns, alert notices), The Astronomer\'s Telegram, NASA SkyView, STScI DSS2, 2MASS, WISE, PanSTARRS, NVSS, VLASS, SUMSS, TGSS, VLA FIRST, NED, SIMBAD, ESA Gaia DR4, and NASA Roman WFI (MAST).'],
                    ],
                ],
            ],
            'faqs' => [
                [
                    'q' => 'Is Sol-Earth Dashboard free to use?',
                    'a' => 'Yes. All interactive apps and live space weather, solar, and earthquake tools are completely free to use in any modern desktop or mobile browser with no login required.',
                ],
                [
                    'q' => 'Where does Sol-Earth Dashboard get its data?',
                    'a' => 'Feeds come directly from public scientific providers including NOAA SWPC, NASA DONKI, SOHO, Stanford SDO/HMI, USGS, AAVSO, The Astronomer\'s Telegram, NASA SkyView, MAST Roman WFI, and ESA Gaia DR4.',
                ],
            ],
        ],

        'constellation-map' => [
            'slug' => 'constellation-map',
            'group' => 'apps',
            'name' => 'Sky Chart',
            'short_label' => 'Sky Chart',
            'icon' => 'fa-compass',
            'tool_url' => 'constellation-map.php',
            'cta_label' => 'Launch Sky Chart',
            'seo_title' => 'About Sky Chart: Live Night Sky, Gyro Aim & AR Camera | Sol-Earth Dashboard',
            'seo_description' => 'Guide to the free browser Sky Chart: all 88 IAU constellations, planets, comets, Messier objects, live gyro and camera AR aiming, Bortle magnitude filter, and quiz mode.',
            'keywords' => 'constellation map guide, browser planetarium, live night sky app, gyroscope star finder, 88 IAU constellations, Bortle magnitude filter, AR sky camera, constellation quiz',
            'og_image' => 'assets/images/seo/og-constellation-map.png',
            'lead' => 'Point your phone at the night sky or pan on desktop to identify stars, planets, dwarf planets, comets, deep-sky objects, and all 88 IAU constellations from your exact location and time.',
            'highlights' => [
                'Toggle 17 sky layers including live phone camera AR overlay, real optical/infrared sky surveys, constellation artwork, Milky Way, and coordinate grids.',
                'Match your real backyard light pollution with the Bortle 1-9 limiting magnitude slider (magnitude 0.0 to 6.0+).',
                'Aim naturally using your phone gyroscope with manual compass trim calibration, or animate the sky through the night or across all 12 months.',
                'Practice recognizing all 88 constellations with the built-in Find and Identify mastery quiz.',
            ],
            'examples' => [
                [
                    'title' => 'Identify a bright star above your backyard',
                    'body' => 'Open Observer Location and tap Use My Live GPS Location, turn on Gyro aiming (or Camera layer for live AR overlay), and tap any star to see its name, azimuth, altitude, coordinates, and photo.',
                ],
                [
                    'title' => 'Match suburban light pollution before going outside',
                    'body' => 'Open the Mag gauge and tap 4 (City Bortle 7-8) or 5 (Suburban Bortle 5-6) to hide faint stars you will not see naked-eye.',
                ],
                [
                    'title' => 'Preview winter or summer constellations in advance',
                    'body' => 'Click the bottom Time pill, pick any month or date, set the time to 21:00, or press Year to animate the seasonal sky cycle.',
                ],
                [
                    'title' => 'Learn all visible constellations',
                    'body' => 'Press Learn, choose Visible Sky (or All 88), and practice either Find mode (tap the named constellation in the sky) or Identify mode (multiple-choice recognition).',
                ],
            ],
            'features_schema' => [
                'All 88 IAU constellations with stick figures, artwork, boundaries, and Name/+Meaning/Code labels',
                '17 independent sky overlay layers including live Camera AR feed and 5 photo sky surveys',
                'Mobile gyroscope live sky aiming with -90 to +90 degree compass heading trim',
                'Sky limiting magnitude filter from 0.0 to 6.0 with Bortle light pollution presets',
                'Interactive Find and Identify constellation quiz with mastery tracking',
                'Draggable sky search supporting constellation names, star names, Bayer codes, Messier, comets, dwarf planets, and live catalog names',
                'Night-vision red mode, Hide UI clean sky mode, and culmination best-time calculator',
            ],
            'reference_sections' => [
                [
                    'heading' => 'All 17 Sky Layers (Layers Popover)',
                    'items' => [
                        ['term' => 'Photos (Sky Survey Overlay)', 'desc' => 'Blends real all-sky photographic imagery behind the star chart with 5 selectable surveys: Optical (Mellinger), DSS2 Color, DSS2 Red, 2MASS (infrared), and WISE (mid-infrared), plus a 20%-100% Brightness slider.'],
                        ['term' => 'Camera (Live AR Sky Feed)', 'desc' => 'Streams your device rear or front camera behind the sky overlays with a 20%-100% Camera Feed opacity slider and rear/front camera flip button.'],
                        ['term' => 'Const. Lines', 'desc' => 'Draws stick-figure connecting lines for all 88 IAU constellations (on by default).'],
                        ['term' => 'Const. Art', 'desc' => 'Displays mythological constellation artwork overlays with an adjustable 10%-85% Art Opacity slider.'],
                        ['term' => 'Const. Labels', 'desc' => 'Shows constellation names, meanings, or 3-letter IAU codes (on by default).'],
                        ['term' => 'Star Points & Bg Stars', 'desc' => 'Independent toggles for primary constellation stars and fainter background field stars.'],
                        ['term' => 'Star Labels', 'desc' => 'Displays proper star names and key Bayer labels on bright stars.'],
                        ['term' => 'Planets', 'desc' => 'Live ephemeris positions for the Sun, Moon, major planets, dwarf planets, and dashboard comets.'],
                        ['term' => 'Deep Sky', 'desc' => 'Plots the full Messier catalog plus notable southern deep-sky nebulae, galaxies, and star clusters.'],
                        ['term' => 'Milky Way', 'desc' => 'Renders the galactic plane band across the sky dome.'],
                        ['term' => 'Alt-Az Grid & RA/Dec Grid', 'desc' => 'Toggle local horizon altitude/azimuth coordinate lines and equatorial Right Ascension / Declination grid lines.'],
                        ['term' => 'Ecliptic', 'desc' => 'Draws the apparent annual path of the Sun and planetary plane.'],
                        ['term' => 'Boundaries', 'desc' => 'Displays official IAU constellation boundary polygons.'],
                        ['term' => 'Horizon & Day Sky', 'desc' => 'Shows the local ground horizon mask with cardinal directions and optional realistic daytime sky lighting.'],
                        ['term' => 'None / Default Quick Actions', 'desc' => 'Instantly clear all layers or restore the standard default layer set.'],
                    ],
                ],
                [
                    'heading' => 'Sky Magnitude Filter & Bortle Scale Presets (Mag Popover)',
                    'items' => [
                        ['term' => 'Continuous Limiting Magnitude Slider', 'desc' => 'Adjust visible star threshold from magnitude 0.0 to 6.0 in 0.1-magnitude steps with live Bortle badge readout and one-click reset.'],
                        ['term' => 'Quick Magnitude Ticks', 'desc' => 'Preset buttons for 0 (brightest beacons), 1, 2, 3 (Inner City, Bortle 9), 4 (City, Bortle 7-8), 5 (Suburban, Bortle 5-6), and 6+ (Dark Sky, Bortle 1-3, all stars).'],
                    ],
                ],
                [
                    'heading' => 'Constellation Styling Controls (Style Popover)',
                    'items' => [
                        ['term' => 'Line Colour, Width & Opacity', 'desc' => '6 colour swatches (Sky Blue, Brand Yellow, Emerald, White, Violet, Rose) plus custom hex colour picker; Line Width 0.5px-4.0px; Line Opacity 15%-100%.'],
                        ['term' => 'Label Colour, Size & Format', 'desc' => '6 colour swatches plus custom picker; Label Size 9px-18px; Label Format switch between Name (e.g. Orion), + Meaning (e.g. Orion / The Hunter), or 3-letter IAU Code (e.g. Ori).'],
                        ['term' => 'Star Size & Const. Stars Only', 'desc' => 'Scale star dot sizes from 0.6x to 2.0x, and toggle Const. Stars Only to isolate constellation figure stars from field stars, plus Reset defaults.'],
                    ],
                ],
                [
                    'heading' => 'Toolbar, Navigation, Gyro, Time & Search Controls',
                    'items' => [
                        ['term' => 'Live Telemetry Readout & Compass Ribbon', 'desc' => 'Continuous Azimuth (degrees + cardinal direction), Altitude, and Local Sidereal Time (LST) readout paired with a top compass tape.'],
                        ['term' => 'Gyroscope Sky Aim & Compass Trim', 'desc' => 'Switches between Manual panning and live device orientation aiming, with a Compass Trim calibration bar (-90 to +90 degrees, -5/+5/0 quick steps).'],
                        ['term' => 'Zoom, FOV Badge & Aim Zenith', 'desc' => 'Zoom in/out buttons, pinch/scroll zoom, live Field of View (FOV) degree readout, and one-tap Look Straight Up (Zenith) button.'],
                        ['term' => 'Night Vision, Hide UI & Fullscreen', 'desc' => 'Red dark-adaptation Night Vision filter, Hide UI mode (double-tap sky to restore controls), and fullscreen stage mode.'],
                        ['term' => 'Date, Time & Animation Controls', 'desc' => 'Bottom floating live clock pill opening Month stepper (Jan-Dec), Date/Year picker with year steppers, 24-hour local time slider (5-minute steps), 21:00 and Live shortcuts, plus Night and Year animation playback.'],
                        ['term' => 'Draggable Sky Search Palette', 'desc' => 'Search by common name, Bayer code (e.g. eps Vol, Epsilon Eridani), Messier ID (M42), comet, dwarf planet, or catalog name such as J1407 B. Filterable by All, Visible, Constellations, Stars, Planets, Comets, and Deep Sky. Unmatched names are resolved live through SIMBAD.'],
                        ['term' => 'Observer Location Drawer', 'desc' => 'Live GPS location lookup, city/town search, manual Latitude/Longitude entry, and 8 quick presets (Johannesburg, Cape Town, Durban, Sydney, London, New York, Tokyo, Equator).'],
                        ['term' => 'Quick Popup, Target Guide & Full Object Inspector', 'desc' => 'Clicking any object opens a preview card with DSS/sky image, coordinates, camera Find guide, and Full Info drawer showing Azimuth, Altitude, RA, Dec, key stars, observational notes, Guide to Object crosshair banner, and Best Time Today culmination jump.'],
                        ['term' => 'Learn / Quiz Mastery Board', 'desc' => 'Two interactive quiz modes (Find on sky and Identify multiple choice), switchable between Visible Sky or All 88 constellations, with Hints, object inspector link, mastered score counter, and board reset.'],
                    ],
                ],
            ],
            'faqs' => [
                [
                    'q' => 'Does the Sky Chart work on mobile phones with gyroscope aiming?',
                    'a' => 'Yes. Tap Manual/Gyro to enable live device orientation tracking, use Compass Trim (-90 to +90 degrees) if your phone magnetometer needs offset correction, and optionally turn on the Camera layer for an AR sky overlay.',
                ],
                [
                    'q' => 'Can I filter stars by my city light pollution level?',
                    'a' => 'Yes. Open the Mag button to set a limiting magnitude from 0.0 to 6.0 or tap quick Bortle presets for Inner City (Bortle 9), City (Bortle 7-8), Suburban (Bortle 5-6), or Dark Sky (Bortle 1-3).',
                ],
                [
                    'q' => 'Which sky photography surveys are available in Sky Chart?',
                    'a' => 'Enable the Photos layer to switch between Optical (Mellinger), DSS2 Color, DSS2 Red, 2MASS infrared, and WISE mid-infrared all-sky surveys with an adjustable brightness slider.',
                ],
            ],
        ],

        'world-map' => [
            'slug' => 'world-map',
            'group' => 'apps',
            'name' => 'World Atlas',
            'short_label' => 'World Atlas',
            'icon' => 'fa-globe-africa',
            'tool_url' => 'world-map.php',
            'cta_label' => 'Launch World Atlas',
            'seo_title' => 'About World Atlas: 2D & 3D Interactive Earth Map & Quiz | Sol-Earth Dashboard',
            'seo_description' => 'Guide to the interactive 2D and 3D World Atlas: countries, flags, capitals, nationalities, languages, oceans, rivers, mountains, volcanoes, and quiz modes.',
            'keywords' => 'interactive 3D globe, 2D world atlas, geography quiz app, countries flags capitals, rivers mountains volcanoes map, world geography tool',
            'og_image' => 'assets/images/seo/og-world-atlas.png',
            'lead' => 'Spin a 3D globe or flatten into a 2D map to explore countries, flags, capitals, cities, languages, nationalities, oceans, rivers, lakes, mountains, and volcanoes.',
            'highlights' => [
                'Switch seamlessly between an interactive 3D Earth globe and a 2D flat map with 10 toggleable geography layers.',
                'Click any country, city, river, peak, or volcano for structured facts, flags, borders, and Wikimedia photos.',
                'Use 1-click focus presets (All, Political, Water, Terrain) and colour schemes (Continents, Population, Minimal).',
                'Test your knowledge with 7 quiz topics across Find and Identify modes, filtered by whole world or continent.',
            ],
            'examples' => [
                [
                    'title' => 'Drill country flags or capitals for a single continent',
                    'body' => 'Click Learn, pick Flags or Capitals & Cities, filter the region dropdown to Africa or Europe, and play Find (click on the globe) or Identify (multiple choice).',
                ],
                [
                    'title' => 'Study physical geography without political clutter',
                    'body' => 'Click the Water preset to highlight oceans, seas, rivers, and lakes, or Terrain to isolate mountain ranges and volcanoes.',
                ],
                [
                    'title' => 'Look up nationalities, languages, and bordering states',
                    'body' => 'Open Search, type a country, city, language, or nationality (e.g. Japanese, Swahili, Andes), and click a result to fly straight to it and open its fact drawer.',
                ],
            ],
            'features_schema' => [
                'Switchable 3D interactive globe and 2D flat world map projection',
                '10 toggleable geography layers including capitals-only, oceans, rivers, lakes, mountains, and volcanoes',
                '4 instant map focus presets: All, Political, Water, and Terrain',
                '3 country fill colour schemes: Continents, Population, and Minimal',
                '7-topic geography quiz in Find and Identify modes with continent filters',
                'Full search drawer and Wikimedia photo/fact inspector',
            ],
            'reference_sections' => [
                [
                    'heading' => 'View Modes, Presets & Navigation',
                    'items' => [
                        ['term' => '3D Globe / 2D Flat Map Toggle', 'desc' => 'Instant switching between orthographic 3D Earth globe and flat 2D world map while keeping selection and layers synced.'],
                        ['term' => '1-Click Map Focus Presets', 'desc' => 'All (balanced atlas), Political (countries, borders, capitals, cities), Water (oceans, seas, major rivers, lakes), and Terrain (mountains, ranges, volcanoes).'],
                        ['term' => 'Top HUD Readout & Right Zoom Strip', 'desc' => 'Live hover indicator showing feature name, category badge, and latitude/longitude coordinates; plus Zoom In, Zoom Out, zoom factor badge, Reset View, and Fullscreen buttons.'],
                    ],
                ],
                [
                    'heading' => 'All 10 Geography Layers (Layers Popover)',
                    'items' => [
                        ['term' => 'Political & Settlement Layers', 'desc' => 'Country Names, Continents, Cities, and Capitals Only toggle.'],
                        ['term' => 'Hydrology Layers', 'desc' => 'Oceans & Seas, Rivers, and Lakes.'],
                        ['term' => 'Physical Terrain & Grid Layers', 'desc' => 'Mountains, Volcanoes, and Lat / Lon Grid.'],
                    ],
                ],
                [
                    'heading' => 'Style, Regions, Search, Inspector & Quiz Modes',
                    'items' => [
                        ['term' => 'Country Fill Modes & Region Jump', 'desc' => 'Colour countries by Continents, Population density/scale, or Minimal uniform style; 1-click camera jump chips for Africa, Europe, Asia, N. America, S. America, and Oceania.'],
                        ['term' => 'Explore Earth Search Drawer', 'desc' => 'Searches countries, cities, nationalities, languages, rivers, lakes, mountains, and volcanoes with category filter tabs.'],
                        ['term' => 'Location Inspector & Photo Lightbox', 'desc' => 'Displays country flag, key facts grid, summary blurb, Wikimedia photo with attribution and fullscreen lightbox, clickable Key Cities tags, Bordering Countries tags, and external reference links.'],
                        ['term' => 'Learn / Geography Quiz Board', 'desc' => 'Find mode (locate target on globe/map) and Identify mode (multiple choice) across 7 topics: Countries, Flags, Nationalities, Capitals & Cities, Continents & Oceans, Rivers & Lakes, and Mountains & Volcanoes. Filterable by Whole World, Africa, Europe, Asia, North America, South America, or Oceania, with Hints, inspector shortcut, mastery counter, and reset.'],
                    ],
                ],
            ],
            'faqs' => [
                [
                    'q' => 'What geography quizzes are included in World Atlas?',
                    'a' => 'You can practice 7 topics (Countries, Flags, Nationalities, Capitals & Cities, Continents & Oceans, Rivers & Lakes, and Mountains & Volcanoes) in both Find-on-map and Identify multiple-choice modes, filtered by the whole world or any continent.',
                ],
                [
                    'q' => 'What map datasets power the World Atlas?',
                    'a' => 'Coastlines, borders, populated places, rivers, and lakes come from Natural Earth public-domain datasets, paired with live Wikimedia photos and summaries in the inspector.',
                ],
            ],
        ],

        'radio-galaxy-explorer' => [
            'slug' => 'radio-galaxy-explorer',
            'group' => 'apps',
            'name' => 'Radio Galaxy Explorer',
            'short_label' => 'Radio Galaxy Explorer',
            'icon' => 'fa-satellite-dish',
            'tool_url' => 'radio-galaxy-explorer.php',
            'cta_label' => 'Launch Radio Galaxy Explorer',
            'seo_title' => 'About Radio Galaxy Explorer: Roman WFI, Gaia DR4, NVSS & VLASS | Sol-Earth Dashboard',
            'seo_description' => 'Guide to Radio Galaxy Explorer: compare 9 optical/IR surveys (including Roman WFI) side-by-side with 5 radio surveys, Gaia DR4 stars, and candidate host logs.',
            'keywords' => 'radio galaxy explorer, Roman WFI viewer, Gaia DR4 overlay, NVSS VLASS comparison, MGCLS catalogue, Fornax A, optical radio astronomy tool',
            'og_image' => 'assets/images/seo/og-radio-galaxy.png',
            'lead' => 'Compare optical/infrared sky images directly beside radio surveys at the exact same sky coordinates to locate host galaxies, inspect jets, and record evidence.',
            'highlights' => [
                'Pan and zoom two locked split-screen panes: 9 optical/IR surveys (including Roman WFI) on the left and 5 radio surveys on the right.',
                'Blend radio emission directly over optical imagery with a 0%-100% opacity slider and draggable vertical split divider.',
                'Overlay Gaia DR4 stars, NED object names, Roman WFI detector footprints, and custom image gamma/clarity presets.',
                'Browse curated radio galaxies including Fornax A and the MGCLS catalogue, mark candidate hosts, write notes, and export JSON.',
            ],
            'examples' => [
                [
                    'title' => 'Inspect Fornax A across optical and radio bands',
                    'body' => 'Open the Galaxies search dialog, filter coverage by Roman or pick Fornax A from Examples, switch the optical pane to Roman WFI or DSS2 Red, and raise the Blend slider to align the radio lobes.',
                ],
                [
                    'title' => 'Log a candidate host galaxy and export evidence',
                    'body' => 'Center the purple crosshair on the optical host between two radio lobes, open Evidence, click + to add a mark, add notes, and click JSON or Copy link to share the exact coordinates and survey state.',
                ],
            ],
            'features_schema' => [
                'Synchronized dual-pane optical and radio sky viewers powered by Aladin Lite',
                '9 optical/IR surveys: DSS2 Red, DSS2 Blue, DSS2 IR, 2MASS J/H/K, WISE 3.4, PanSTARRS g, and Roman WFI',
                '5 radio surveys: NVSS, VLASS, SUMSS, TGSS, and VLA FIRST',
                '0-100% radio-on-optical Blend slider and resizable split pane',
                'Per-pane SVG image effects (gamma, clarity, sharpening) with savable named presets',
                'Gaia DR4 star overlays, NED lookup, Legacy DR10 and SIMBAD links, candidate host marks, notes, and JSON export',
            ],
            'reference_sections' => [
                [
                    'heading' => 'Optical & Radio Sky Surveys',
                    'items' => [
                        ['term' => '9 Optical / Infrared Surveys (Left Pane)', 'desc' => 'DSS2 Red, DSS2 Blue, DSS2 IR, 2MASS J, 2MASS H, 2MASS K, WISE 3.4 micron, PanSTARRS g, and NASA Nancy Grace Roman Space Telescope Wide Field Instrument (Roman WFI) mosaics with DSS2 Red underlay.'],
                        ['term' => '5 Radio Surveys (Right Pane)', 'desc' => 'NVSS (1.4 GHz), VLASS (3 GHz), SUMSS (843 MHz southern sky), TGSS (150 MHz), and VLA FIRST (1.4 GHz).'],
                        ['term' => 'Split Divider & Radio Blend', 'desc' => 'Draggable vertical separator (18%-82% split with Reset button) plus a 0%-100% Blend slider to composite radio contours directly over the optical pane.'],
                    ],
                ],
                [
                    'heading' => 'HUD Toolbar, Image Effects, Catalogue & Evidence Controls',
                    'items' => [
                        ['term' => 'Movable & Collapsible HUD Dock', 'desc' => 'Drag handle to reposition toolbar, collapse toggle, Fullscreen mode, Previous/Next source buttons, Width (FOV) slider from 0.08 to 120 arcminutes, and live RA/Dec coordinate readout.'],
                        ['term' => 'Overlay Toggles', 'desc' => 'Purple crosshair cursor toggle, Names toggle (object labels, Gaia DR4 stars, and Roman WFI footprint outlines), and celestial Grid toggle.'],
                        ['term' => 'Per-Pane Image Effects & Presets', 'desc' => 'Independent optical and radio SVG filter panels with gamma/clarity adjustments, Save Preset with custom name, Presets picker, and Reset.'],
                        ['term' => 'Galaxy Picker & Coverage Filters', 'desc' => 'Searchable catalogue with 11 coverage filter chips: All, Roman, Gaia, NVSS, VLASS, SUMSS, FIRST, TGSS, 2MASS, WISE, and PanSTARRS, plus curated Examples list.'],
                        ['term' => 'Object Inspector & Evidence Drawer', 'desc' => 'Click sky objects for Gaia/NED/Wikimedia facts and lightbox; open Evidence drawer to record candidate host marks at center, write up to 10,000-char notes, copy permalink, export JSON, inspect nearby objects and downloads, and jump to Legacy DR10 or SIMBAD.'],
                    ],
                ],
            ],
            'faqs' => [
                [
                    'q' => 'Which radio and optical surveys can I compare in Radio Galaxy Explorer?',
                    'a' => 'You can compare 9 optical/IR surveys (DSS2 Red/Blue/IR, 2MASS J/H/K, WISE 3.4, PanSTARRS g, and Roman WFI) alongside 5 radio surveys (NVSS, VLASS, SUMSS, TGSS, and VLA FIRST) at synchronized sky coordinates.',
                ],
                [
                    'q' => 'Does Radio Galaxy Explorer include Roman WFI and Gaia DR4 data?',
                    'a' => 'Yes. It displays Roman WFI footprints and imagery where coverage exists alongside Gaia DR4 star overlays, NED lookups, and curated MGCLS and Fornax A targets.',
                ],
            ],
        ],

        'aavso-observer' => [
            'slug' => 'aavso-observer',
            'group' => 'apps',
            'name' => 'AAVSO Observer',
            'short_label' => 'AAVSO Observer',
            'icon' => 'fa-binoculars',
            'tool_url' => 'aavso-observer.php',
            'cta_label' => 'Launch AAVSO Observer',
            'seo_title' => 'About AAVSO Observer: Variable Star Finder Charts & Photometry Notebook | Sol-Earth Dashboard',
            'seo_description' => 'Guide to AAVSO Observer: interactive DSS2/2MASS finder charts, VSP comparison stars, blind visual magnitude notebook, phone photo overlay, and local export.',
            'keywords' => 'AAVSO visual observing tool, variable star photometry notebook, VSP comparison stars, blind magnitude estimate, amateur variable star astronomy',
            'og_image' => 'assets/images/seo/og-aavso-observer.png',
            'lead' => 'A blind visual observing notebook for variable-star astronomers. Look up stars, load official AAVSO comparison sequences over interactive finder charts, and log unbiased estimates.',
            'highlights' => [
                'Other observers\' recent data stays hidden by default so your visual magnitude estimate remains scientifically unbiased.',
                'Explore interactive DSS2 Red/Blue/IR and 2MASS J finder charts with live AAVSO VSP comparison stars and nearby variables.',
                'Overlay or compare your own phone or telescope photo directly alongside the sky chart with a 0%-100% blend slider.',
                'Log Practice or Real estimates with UTC timestamps, comparison star labels, chart IDs, equipment presets, and local export.',
            ],
            'examples' => [
                [
                    'title' => 'Make a blind visual estimate on SS Cyg or Mira',
                    'body' => 'Open Targets, type SS Cyg, inspect the AAVSO comparison stars on the DSS2 Red chart (or click Suggest comps), record your bracketed magnitude in Add observation, and only unlock Research history afterward.',
                ],
                [
                    'title' => 'Verify a star field using a phone eyepiece photo',
                    'body' => 'Click Add comparison photo, pick your phone photo, and drag the Blend slider (0%-100%) to match your field stars against the DSS2 chart and comparison labels.',
                ],
            ],
            'features_schema' => [
                'Interactive DSS2 Red, DSS2 Blue, DSS2 IR, and 2MASS J variable-star finder charts',
                'Official AAVSO Variable Star Plotter (VSP) comparison star overlays and chart ID autofill',
                'Bias-free blind observing workflow keeping other observers hidden until explicitly requested',
                'Phone/telescope photo comparison side-by-side or blended overlay (0-100%)',
                'Full visual estimate notebook with Practice/Real modes, UTC conversion, equipment presets, and local review/export',
                '70 mm small-telescope reach filter, altitude gauge, and Tonight checklist',
            ],
            'reference_sections' => [
                [
                    'heading' => 'Interactive Sky Chart & Photo Comparison Controls',
                    'items' => [
                        ['term' => 'Background Surveys & Field Width', 'desc' => 'Switch between DSS2 Red (classic chart look), DSS2 Blue, DSS2 IR, and 2MASS J; adjust Field Width (FOV) smoothly from 5 to 120 arcminutes.'],
                        ['term' => 'Chart Overlays', 'desc' => 'Independent toggles for Comps (AAVSO comparison stars), Variables (other named variable stars in field), Labels, RA/Dec Grid, Mark Point tool, and Image brightness/contrast/colour settings.'],
                        ['term' => 'Add Comparison Photo & Blend', 'desc' => 'Load a local camera or phone photo to display side-by-side or overlay directly on the sky canvas with a 0%-100% Blend slider.'],
                    ],
                ],
                [
                    'heading' => 'Targets Drawer, Star Info, Notebook & Review',
                    'items' => [
                        ['term' => 'Targets Drawer & 70 mm Filter', 'desc' => 'Search any star by name (VSX lookup), browse active AAVSO campaigns and beginner First Targets, and apply a 70 mm small-telescope reach filter with Hide Faint option.'],
                        ['term' => 'Star Tab (Blind Workflow)', 'desc' => 'Shows VSX metadata, active campaign notes, live altitude arc gauge, Suggest Comps helper, clickable comparison list, official VSP chart image, historical wide/narrow DSS snapshots, and gated Research History light curve (hidden until you confirm).'],
                        ['term' => 'Add Observation Form', 'desc' => 'Practice vs Real mode switch, local datetime + UTC offset with Use Clock Now button, Magnitude + Fainter Than checkbox, Observer Code, Brighter & Fainter comparison star labels, Chart ID & URL (autofilled from VSP), AAVSO comment codes, Notes (3,000 chars), Equipment presets (70AZ, binoculars, naked eye, refractor, reflector, 150 mm+, custom), Eyepiece, Sky Conditions, and Photo Note.'],
                        ['term' => 'Review, Guide & Tonight Checklist', 'desc' => 'Local browser storage with exportable records (nothing auto-submitted to AAVSO), step-by-step visual Guide tab with exoplanet photometry links, and collapsible Tonight observing checklist.'],
                    ],
                ],
            ],
            'faqs' => [
                [
                    'q' => 'Does AAVSO Observer automatically submit my observations to AAVSO?',
                    'a' => 'No. All Practice and Real estimates stay locally in your browser until you export them, giving you full control before submitting through official AAVSO WebObs tools.',
                ],
                [
                    'q' => 'Why are other observers\' magnitude estimates hidden by default?',
                    'a' => 'Following AAVSO visual observing best practices, hiding recent estimates prevents confirmation bias while you estimate a variable star\'s brightness yourself.',
                ],
            ],
        ],

        'solar-events' => [
            'slug' => 'solar-events',
            'group' => 'sol',
            'name' => 'Recent Solar Events',
            'short_label' => 'Recent Solar Events',
            'icon' => 'fa-sun',
            'tool_url' => 'card-view.php?card=solar-events',
            'cta_label' => 'Open Recent Solar Events',
            'seo_title' => 'About Recent Solar Events: Live Solar Flares & CME Tracker | Sol-Earth Dashboard',
            'seo_description' => 'Track live X-class, M-class, and C-class solar flares and coronal mass ejections (CMEs) with NOAA SWPC and NASA DONKI data plus an interactive intensity guide.',
            'keywords' => 'solar flare tracker, live CME log, X-class flare monitor, NASA DONKI flares, NOAA SWPC solar events',
            'og_image' => 'assets/images/seo/og-default.png',
            'lead' => 'Live table of recent solar flares and coronal mass ejections (CMEs), colour-coded by intensity class so strong eruptions stand out immediately.',
            'highlights' => [
                'Combines NASA DONKI and NOAA SWPC solar flare and CME records in one chronological feed.',
                'Colour-coded flare classes (A, B, C, M, X) with timestamps, active region numbers, and event details.',
                'Built-in Intensity Guide modal explaining solar flare classification and radio blackout scales.',
            ],
            'examples' => [
                [
                    'title' => 'Check if an X-class flare just erupted',
                    'body' => 'Open Recent Solar Events and scan the top rows for red X-class or amber M-class badges, then click an event to inspect start, peak, and end UTC times.',
                ],
            ],
            'features_schema' => [
                'Live solar flare table (C, M, and X classes) with UTC peak times',
                'Coronal mass ejection (CME) log with speeds and event metadata',
                'Interactive Solar Flare Intensity Guide modal',
            ],
            'reference_sections' => [
                [
                    'heading' => 'Controls & Data Details',
                    'items' => [
                        ['term' => 'Event Classification', 'desc' => 'Displays GOES X-ray flare classes (C, M, X) and coronal mass ejections (CMEs) with colour-coded intensity badges.'],
                        ['term' => 'Header Actions', 'desc' => 'Intensity Guide modal button, direct Data Status link, and dashboard card width toggle.'],
                        ['term' => 'Data Providers', 'desc' => 'Scheduled ingestion from NOAA SWPC JSON feeds and NASA DONKI space weather endpoints.'],
                    ],
                ],
            ],
            'faqs' => [
                [
                    'q' => 'What solar events are tracked in Recent Solar Events?',
                    'a' => 'It logs recent solar flares across C, M, and X classes along with coronal mass ejections (CMEs) gathered from NOAA SWPC and NASA DONKI.',
                ],
            ],
        ],

        'soho-hmi' => [
            'slug' => 'soho-hmi',
            'group' => 'sol',
            'name' => 'SOHO & HMI Images',
            'short_label' => 'SOHO & HMI Images',
            'icon' => 'fa-satellite',
            'tool_url' => 'card-view.php?card=soho-hmi',
            'cta_label' => 'Open SOHO & HMI Images',
            'seo_title' => 'About SOHO & HMI Images: Live Solar Coronagraph & Magnetogram Viewer | Sol-Earth Dashboard',
            'seo_description' => 'View near-real-time SOHO LASCO C2/C3 coronagraphs, SOHO EIT EUV solar channels, and Stanford SDO/HMI magnetograms and intensitygrams in Preview or Grid mode.',
            'keywords' => 'SOHO LASCO C2 C3 live, SOHO EIT 171 195 284 304, SDO HMI magnetogram, sunspot intensitygram, live sun images',
            'og_image' => 'assets/images/seo/og-default.png',
            'lead' => 'Browse the latest solar spacecraft frames from SOHO and Stanford SDO/HMI, cached locally so you always see the newest published image without broken upstream feeds.',
            'highlights' => [
                'Inspect SOHO LASCO C2 and C3 coronagraphs to spot Earth-directed halo CMEs.',
                'Compare SOHO EIT extreme-ultraviolet channels (171, 195, 284, 304 Angstroms) and NOAA synoptic maps.',
                'Examine active sunspot polarity with Stanford SDO/HMI magnetograms and white-light intensitygrams.',
                'Switch between full Preview mode, multi-frame Grid mode, instant search, and zoomable lightbox.',
            ],
            'examples' => [
                [
                    'title' => 'Inspect sunspot groups before a flare',
                    'body' => 'Select HMI Intensitygram to see dark sunspot umbrae, then switch to HMI Magnetogram to inspect mixed magnetic polarities in active regions.',
                ],
            ],
            'features_schema' => [
                'SOHO LASCO C2 and C3 coronagraph imagery',
                'SOHO EIT 171, 195, 284, and 304 Angstrom EUV solar frames',
                'Stanford SDO/HMI magnetograms and intensitygrams',
                'Preview mode, Grid mode, sidebar search, and zoomable lightbox',
            ],
            'reference_sections' => [
                [
                    'heading' => 'Instruments, Views & Controls',
                    'items' => [
                        ['term' => 'SOHO Instruments', 'desc' => 'LASCO C2 and C3 coronagraphs (outer solar corona and CMEs) plus EIT 171, 195, 284, and 304 Angstrom ultraviolet solar disk images.'],
                        ['term' => 'Stanford SDO/HMI & NOAA Synoptic', 'desc' => 'HMI Magnetogram (solar magnetic field polarity), HMI Intensitygram (visible sunspots), and NOAA SWPC Synoptic Maps.'],
                        ['term' => 'Viewer Controls', 'desc' => 'Searchable left sidebar, Preview vs Grid view toggle, frame count indicator, and interactive fullscreen image lightbox.'],
                    ],
                ],
            ],
            'faqs' => [
                [
                    'q' => 'Which solar wavelengths and spacecraft are shown in SOHO & HMI Images?',
                    'a' => 'It displays SOHO LASCO C2/C3 coronagraphs, SOHO EIT 171/195/284/304 EUV channels, Stanford SDO/HMI magnetograms and intensitygrams, and NOAA solar synoptic maps.',
                ],
            ],
        ],

        'sun-daily' => [
            'slug' => 'sun-daily',
            'group' => 'sol',
            'name' => 'The Sun Daily',
            'short_label' => 'The Sun Daily',
            'icon' => 'fa-sun',
            'tool_url' => 'card-view.php?card=sun-daily',
            'cta_label' => 'Open The Sun Daily',
            'seo_title' => 'About The Sun Daily: Daily Solar Synoptic Video & Date Archive | Sol-Earth Dashboard',
            'seo_description' => 'Watch daily solar synoptic videos with variable playback speed alongside flare, CME, Kp index, and solar wind data for any selected date.',
            'keywords' => 'daily sun video, solar synoptic archive, historical solar flares by date, Kp index daily archive',
            'og_image' => 'assets/images/seo/og-default.png',
            'lead' => 'Pick any date to watch a daily solar synoptic video paired with that day\'s flares, CMEs, planetary Kp index, and solar wind readings.',
            'highlights' => [
                'Split-screen layout: daily solar video player on the left and structured solar activity summary on the right.',
                'Jump to any date (Year / Month / Day selector from 2020 onward) to review past solar storms.',
                'Adjust video playback speed and click flare or CME entries to inspect details.',
            ],
            'examples' => [
                [
                    'title' => 'Review a historical geomagnetic storm date',
                    'body' => 'Enter a past storm date in the Year/Month/Day fields to play that day\'s solar disk movie beside its recorded flares, CME speeds, and peak Kp index.',
                ],
            ],
            'features_schema' => [
                'Daily solar synoptic video player with speed controls',
                'Year/Month/Day historical date selector',
                'Paired daily log of solar flares, CME speeds, Kp index, and solar wind metrics',
            ],
            'reference_sections' => [
                [
                    'heading' => 'Controls & Metrics',
                    'items' => [
                        ['term' => 'Video Player & Speed Bar', 'desc' => 'Full-height daily synoptic solar video with hover/tap playback speed buttons.'],
                        ['term' => 'Date Selector', 'desc' => 'Separate Year, Month, and Day numeric inputs supporting dates from 2020 onward.'],
                        ['term' => 'Daily Solar Metrics Panel', 'desc' => 'Displays clickable flare badges with UTC times, CME speeds and timestamps, Kp geomagnetic index badge, and solar wind values.'],
                    ],
                ],
            ],
            'faqs' => [
                [
                    'q' => 'Can I look up past dates in The Sun Daily?',
                    'a' => 'Yes. Enter any Year, Month, and Day from 2020 onward to load that day\'s synoptic solar video alongside its flare, CME, Kp index, and solar wind summary.',
                ],
            ],
        ],

        'earthquakes' => [
            'slug' => 'earthquakes',
            'group' => 'earth',
            'name' => 'Recent Earthquakes',
            'short_label' => 'Recent Earthquakes',
            'icon' => 'fa-globe',
            'tool_url' => 'card-view.php?card=earthquakes',
            'cta_label' => 'Open Recent Earthquakes',
            'seo_title' => 'About Recent Earthquakes: Live USGS Feed & Sun-Facing Analysis | Sol-Earth Dashboard',
            'seo_description' => 'Monitor live global USGS earthquakes with minimum magnitude and maximum depth filters, Richter/Moment magnitude scale guide, and sun-facing calculations.',
            'keywords' => 'USGS earthquake feed, live seismic monitor, earthquake depth filter, sun-facing earthquakes, magnitude scale guide',
            'og_image' => 'assets/images/seo/og-default.png',
            'lead' => 'Live global USGS earthquake table with inline magnitude and depth filters, colour-coded severity rows, and sun-facing alignment status for every quake.',
            'highlights' => [
                'Filter instantly by minimum magnitude (0.1 to 9.9) and maximum depth in km (0 to 700 km).',
                'See whether each earthquake occurred on the sun-facing side of Earth (daylight and subsolar point calculation).',
                'Open the built-in Magnitude Scales guide or jump straight to the official USGS interactive map.',
            ],
            'examples' => [
                [
                    'title' => 'Isolate shallow strong earthquakes (M5.0+)',
                    'body' => 'Click the magnitude readout and set 5.0, then click the depth readout and enter 70 to show only shallow M5.0+ quakes worldwide.',
                ],
            ],
            'features_schema' => [
                'Live USGS global earthquake feed updated on schedule',
                'Inline minimum magnitude (0.1-9.9) and maximum depth (0-700 km) filters',
                'Sun-facing daylight and subsolar-distance calculation per earthquake',
                'Interactive Richter and Moment Magnitude (Mw) reference modal',
            ],
            'reference_sections' => [
                [
                    'heading' => 'Filters, Calculations & Controls',
                    'items' => [
                        ['term' => 'Magnitude Filter', 'desc' => 'Click-to-edit minimum magnitude threshold (0.1 to 9.9 in 0.1 steps; default 1.0).'],
                        ['term' => 'Depth Filter', 'desc' => 'Click-to-edit maximum hypocentre depth in kilometres (0 to 700 km; default unlimited).'],
                        ['term' => 'Sun-Facing Analysis', 'desc' => 'Computes whether each epicentre was in daylight (sun above horizon) and within 20 degrees of Earth\'s subsolar point at event time.'],
                        ['term' => 'Header Actions', 'desc' => 'Magnitude Scales modal (Richter/Mw energy table and impact categories), USGS Map shortcut, Reload Data button, and card width toggle.'],
                    ],
                ],
            ],
            'faqs' => [
                [
                    'q' => 'What does sun-facing mean in the Recent Earthquakes tool?',
                    'a' => 'Each earthquake epicentre is checked at its UTC event time for daylight (sun above the local horizon) and proximity within 20 degrees of the subsolar point.',
                ],
            ],
        ],

        'earthquake-map' => [
            'slug' => 'earthquake-map',
            'group' => 'earth',
            'name' => 'Earthquake Map',
            'short_label' => 'Earthquake Map',
            'icon' => 'fa-map-marked-alt',
            'tool_url' => 'card-view.php?card=earthquake-map',
            'cta_label' => 'Open Earthquake Map',
            'seo_title' => 'About Earthquake Map: Interactive 2D & 3D Global Seismic Map | Sol-Earth Dashboard',
            'seo_description' => 'Plot global USGS earthquakes on a 2D Leaflet map or 3D Earth globe with custom start/end date filters and magnitude-coded markers.',
            'keywords' => 'interactive earthquake map, 3D earthquake globe, USGS seismic map, global earthquakes by date',
            'og_image' => 'assets/images/seo/og-default.png',
            'lead' => 'Visualize recent global USGS earthquakes on an interactive 2D map or 3D globe with custom date ranges and colour-coded magnitude markers.',
            'highlights' => [
                'Switch between a detailed 2D Leaflet world map and 3D globe view with one click.',
                'Filter plotted earthquakes across any custom Start Date to End Date window.',
                'Click markers to inspect magnitude, depth, location name, UTC timestamp, and USGS details.',
            ],
            'examples' => [
                [
                    'title' => 'Inspect a weekly seismic swarm along the Ring of Fire',
                    'body' => 'Set the Start and End date pickers to the last 7 days, click Refresh, and toggle 3D Globe view to inspect Pacific Rim plate boundaries.',
                ],
            ],
            'features_schema' => [
                'Interactive 2D Leaflet seismic map with magnitude-coded markers',
                'Toggleable 3D globe view of global earthquakes',
                'Start Date and End Date range filtering',
            ],
            'reference_sections' => [
                [
                    'heading' => 'Map Views & Controls',
                    'items' => [
                        ['term' => 'Date Range Pickers', 'desc' => 'Start Date and End Date inputs controlling which USGS earthquakes are plotted.'],
                        ['term' => '2D / 3D Globe Toggle', 'desc' => 'Switch between flat Leaflet map tiles and 3D Earth globe rendering.'],
                        ['term' => 'Refresh & Width Controls', 'desc' => 'Manual map refresh button and full/half width layout toggle on the dashboard.'],
                    ],
                ],
            ],
            'faqs' => [
                [
                    'q' => 'Can I view earthquakes in 3D on the Earthquake Map?',
                    'a' => 'Yes. Click the globe icon in the Earthquake Map header to switch between the 2D Leaflet map and the 3D globe visualization.',
                ],
            ],
        ],

        'weather-integration' => [
            'slug' => 'weather-integration',
            'group' => 'earth',
            'name' => 'Local Weather',
            'short_label' => 'Local Weather',
            'icon' => 'fa-cloud-sun',
            'tool_url' => 'card-view.php?card=weather-integration',
            'cta_label' => 'Open Local Weather',
            'seo_title' => 'About Local Weather: Live Sky Visibility & Observing Conditions | Sol-Earth Dashboard',
            'seo_description' => 'Check current local temperature, feels-like, humidity, wind speed, visibility, and atmospheric pressure for outdoor stargazing and observing sessions.',
            'keywords' => 'local weather for astronomy, sky visibility, atmospheric pressure, humidity wind observing conditions',
            'og_image' => 'assets/images/seo/og-default.png',
            'lead' => 'Quick local weather snapshot showing temperature, humidity, wind speed, visibility, and atmospheric pressure based on your device location.',
            'highlights' => [
                'Automatic geolocation fetch with manual Location refresh.',
                'Displays temperature, feels-like temperature, condition icon, humidity, wind speed, visibility, and barometric pressure.',
                'Interactive glossary links on every weather metric for quick reference.',
            ],
            'examples' => [
                [
                    'title' => 'Check dew and wind risk before setting up a telescope',
                    'body' => 'Open Local Weather to check humidity (dew risk), wind speed (mount stability), and atmospheric visibility before heading outside.',
                ],
            ],
            'features_schema' => [
                'Device-location local weather readout',
                'Temperature, feels-like, humidity, wind speed, visibility, and atmospheric pressure cards',
                'Glossary tooltips on meteorological terms',
            ],
            'reference_sections' => [
                [
                    'heading' => 'Displayed Metrics & Controls',
                    'items' => [
                        ['term' => 'Primary Conditions', 'desc' => 'Location name, condition icon, current temperature, weather description, and feels-like temperature.'],
                        ['term' => 'Observing Grid', 'desc' => 'Humidity percentage, wind speed, visibility distance, atmospheric pressure, and last-updated timestamp.'],
                        ['term' => 'Location Refresh & Retry', 'desc' => 'Re-fetch coordinates from your device location or retry on transient network errors.'],
                    ],
                ],
            ],
            'faqs' => [
                [
                    'q' => 'Which weather metrics are shown in Local Weather?',
                    'a' => 'It shows current temperature, feels-like temperature, condition summary, humidity, wind speed, visibility, atmospheric pressure, and update time.',
                ],
            ],
        ],

        'summary' => [
            'slug' => 'summary',
            'group' => 'news',
            'name' => 'Latest Situation Summary',
            'short_label' => 'Situation Summary',
            'icon' => 'fa-bullhorn',
            'tool_url' => 'card-view.php?card=summary',
            'cta_label' => 'Open Situation Summary',
            'seo_title' => 'About Latest Situation Summary: Plain-English Space Weather & Quake Brief | Sol-Earth Dashboard',
            'seo_description' => 'Read a concise, plain-English live briefing combining current NOAA SWPC space weather activity and recent notable global USGS earthquakes.',
            'keywords' => 'space weather summary, daily solar earthquake brief, NOAA SWPC USGS overview',
            'og_image' => 'assets/images/seo/og-default.png',
            'lead' => 'A fast, plain-English briefing that pulls together current solar activity and recent notable global earthquakes so you know what is happening in ten seconds.',
            'highlights' => [
                'Auto-generated bullet sentences summarizing recent solar flares, alerts, and seismic activity.',
                'Shows exact last-updated timestamp and upstream sources (NOAA SWPC and USGS).',
                'Ideal first check before drilling into full solar imagery or earthquake tables.',
            ],
            'examples' => [
                [
                    'title' => 'Morning 10-second space weather check',
                    'body' => 'Open the Latest Situation Summary to scan the top bullet points and see immediately whether solar or seismic activity is quiet or elevated.',
                ],
            ],
            'features_schema' => [
                'Auto-built plain-English space weather and seismic situation summary',
                'Combined NOAA SWPC and USGS live timestamped briefing',
            ],
            'reference_sections' => [
                [
                    'heading' => 'How It Works',
                    'items' => [
                        ['term' => 'Summary Builder', 'desc' => 'Server-side summary engine combining stored NOAA SWPC solar events, advisories, and USGS earthquake highlights into concise bullet sentences.'],
                        ['term' => 'Source Attribution', 'desc' => 'Displays live updated timestamp alongside NOAA SWPC and USGS source credits.'],
                    ],
                ],
            ],
            'faqs' => [
                [
                    'q' => 'What data is included in the Latest Situation Summary?',
                    'a' => 'It combines recent NOAA SWPC solar/space weather conditions with notable USGS global earthquake activity into a short bulleted overview.',
                ],
            ],
        ],

        'noaa-headlines' => [
            'slug' => 'noaa-headlines',
            'group' => 'news',
            'name' => 'NOAA Headline Alerts',
            'short_label' => 'NOAA Headline Alerts',
            'icon' => 'fa-newspaper',
            'tool_url' => 'card-view.php?card=noaa-headlines',
            'cta_label' => 'Open NOAA Headline Alerts',
            'seo_title' => 'About NOAA Headline Alerts: Official SWPC Advisories & Watches | Sol-Earth Dashboard',
            'seo_description' => 'Read the latest featured advisories, geomagnetic storm watches, and solar activity headlines from NOAA Space Weather Prediction Center (SWPC).',
            'keywords' => 'NOAA SWPC headlines, geomagnetic storm watch, official space weather alerts, SWPC advisories',
            'og_image' => 'assets/images/seo/og-default.png',
            'lead' => 'Featured space weather headlines, geomagnetic storm watches, and official announcements pulled directly from NOAA\'s Space Weather Prediction Center (SWPC).',
            'highlights' => [
                'Displays official SWPC featured alerts with locally cached images and publication dates.',
                'Links directly to full NOAA SWPC bulletins when you want technical forecast text.',
                'Updated automatically on schedule so major G3-G5 geomagnetic watches are easy to spot.',
            ],
            'examples' => [
                [
                    'title' => 'Check for upcoming aurora or geomagnetic storm watches',
                    'body' => 'Open NOAA Headline Alerts to view the latest featured SWPC storm watches and operational updates in card format.',
                ],
            ],
            'features_schema' => [
                'Official NOAA SWPC featured space weather headlines and advisories',
                'Cached headline imagery with publication timestamps and source links',
            ],
            'reference_sections' => [
                [
                    'heading' => 'Feed Details',
                    'items' => [
                        ['term' => 'Data Source', 'desc' => 'Fetched on schedule from NOAA Space Weather Prediction Center (swpc.noaa.gov) featured headlines and stored locally with thumbnails.'],
                        ['term' => 'Display Layout', 'desc' => 'Responsive multi-column card grid showing headline image, title, summary excerpt, publish date, and link to the original NOAA bulletin.'],
                    ],
                ],
            ],
            'faqs' => [
                [
                    'q' => 'Where do NOAA Headline Alerts come from?',
                    'a' => 'They are synced directly from the official NOAA Space Weather Prediction Center (SWPC) featured headlines feed.',
                ],
            ],
        ],

        'aavso' => [
            'slug' => 'aavso',
            'group' => 'news',
            'name' => 'AAVSO Feed',
            'short_label' => 'AAVSO Campaigns',
            'icon' => 'fa-star',
            'tool_url' => 'card-view.php?card=aavso',
            'cta_label' => 'Open AAVSO Feed',
            'seo_title' => 'About AAVSO Campaigns & Alert Notices Feed | Sol-Earth Dashboard',
            'seo_description' => 'Browse active AAVSO variable-star observing campaigns, alert notices, and quick star lookup linked directly into the interactive AAVSO Observer notebook.',
            'keywords' => 'AAVSO alert notices, variable star observing campaigns, AAVSO photometry feed, variable star lookup',
            'og_image' => 'assets/images/seo/og-aavso-observer.png',
            'lead' => 'Track active AAVSO variable-star observing campaigns and alert notices, or type any variable star name to inspect it and jump straight into the AAVSO Observer tool.',
            'highlights' => [
                'Filter observing campaigns between Active campaigns and Recent history.',
                'Read recent AAVSO Alert Notices highlighting urgent outbursts and professional-amateur collaborations.',
                'Quick star lookup input (e.g. SS Cyg) with one-click launch into the full AAVSO Observer chart tool.',
            ],
            'examples' => [
                [
                    'title' => 'Find a variable star campaign to contribute to tonight',
                    'body' => 'Filter by Active campaigns, read the target summary, then click Observer tool to load its finder chart and comparison stars.',
                ],
            ],
            'features_schema' => [
                'Active and Recent AAVSO variable-star campaign filters',
                'AAVSO Alert Notices feed',
                'Direct variable star lookup form and link to AAVSO Observer tool',
            ],
            'reference_sections' => [
                [
                    'heading' => 'Controls & Workflow',
                    'items' => [
                        ['term' => 'Campaign Filters', 'desc' => 'Toggle between Active and Recent AAVSO campaigns alongside latest Alert Notices.'],
                        ['term' => 'Quick Star Lookup', 'desc' => 'Enter any variable star designation (up to 40 chars, e.g. SS Cyg) to fetch details or launch AAVSO Observer directly.'],
                    ],
                ],
            ],
            'faqs' => [
                [
                    'q' => 'How is the AAVSO Feed different from AAVSO Observer?',
                    'a' => 'The AAVSO Feed card summarizes active campaigns, alert notices, and quick star lookups, while AAVSO Observer is the full-screen interactive finder chart and blind visual photometry notebook.',
                ],
            ],
        ],

        'astronomers-telegram' => [
            'slug' => 'astronomers-telegram',
            'group' => 'news',
            'name' => "Astronomer's Telegram",
            'short_label' => "Astronomer's Telegram",
            'icon' => 'fa-satellite',
            'tool_url' => 'card-view.php?card=astronomers-telegram',
            'cta_label' => "Open Astronomer's Telegram",
            'seo_title' => "About Astronomer's Telegram Feed: Live Astronomical Transients | Sol-Earth Dashboard",
            'seo_description' => "Browse recent rapid astronomy reports, supernovae, novae, comets, and high-energy transient discoveries from The Astronomer's Telegram (ATel).",
            'keywords' => 'Astronomers Telegram feed, ATel alerts, supernovae discoveries, astronomical transients, novae reports',
            'og_image' => 'assets/images/seo/og-default.png',
            'lead' => "Follow rapid-response professional astronomy bulletins from The Astronomer's Telegram (ATel), covering newly discovered supernovae, novae, comets, fast radio bursts, and X-ray transients.",
            'highlights' => [
                'Clean card grid of the latest ATel bulletins with titles, telegram numbers, subjects, and direct links.',
                'Load More pagination button to browse further back through recent discoveries.',
                'Ideal companion for amateur astronomers hunting bright new novae or comets.',
            ],
            'examples' => [
                [
                    'title' => 'Spot newly announced bright novae or comets',
                    'body' => "Scan the latest Astronomer's Telegram cards for optical transient or comet outburst reports, then look up the target coordinates in Sky Chart or AAVSO Observer.",
                ],
            ],
            'features_schema' => [
                "Live card feed of The Astronomer's Telegram (ATel) bulletins",
                'Load More pagination for browsing recent astronomical discoveries',
                'Direct links to full ATel telegrams on astronomerstelegram.org',
            ],
            'reference_sections' => [
                [
                    'heading' => 'Feed & Controls',
                    'items' => [
                        ['term' => 'Source', 'desc' => "Scheduled feed sourced from The Astronomer's Telegram (astronomerstelegram.org)."],
                        ['term' => 'Browsing Controls', 'desc' => 'Responsive article grid with Load More Articles button to page through older telegrams.'],
                    ],
                ],
            ],
            'faqs' => [
                [
                    'q' => "What kind of discoveries appear in The Astronomer's Telegram feed?",
                    'a' => 'ATel publishes rapid professional astronomy alerts on supernovae, galactic novae, cataclysmic variables, comets, gamma-ray bursts, fast radio bursts, and gravitational-wave counterparts.',
                ],
            ],
        ],
    ],
];
