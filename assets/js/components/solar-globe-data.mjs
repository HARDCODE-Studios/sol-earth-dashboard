/**
 * Curated selenographic & planetographic surface atlas for the Interactive 3D Globe Explorer.
 * Coordinates use IAU planetocentric East-positive longitude (-180..+180) and latitude (-90..+90),
 * aligned directly with assets/images/solar-system/maps/{id}.jpg.
 */

export const FEATURE_CATEGORY_META = {
    mare:    { label: 'Mare / Basin',  color: '#60a5fa', fill: 'rgba(96, 165, 250, 0.13)' },
    crater:  { label: 'Crater / Peak', color: '#e29f2d', fill: 'rgba(226, 159, 45, 0.12)' },
    mission: { label: 'Landing Site',  color: '#34d399', fill: 'rgba(52, 211, 153, 0.14)' },
    storm:   { label: 'Storm / Zone',  color: '#fb923c', fill: 'rgba(251, 146, 60, 0.12)' },
    ring:    { label: 'Ring System',   color: '#c084fc', fill: 'rgba(192, 132, 252, 0.12)' },
    polar:   { label: 'Polar Region',  color: '#93c5fd', fill: 'rgba(147, 197, 253, 0.13)' },
};

export const SOLAR_GLOBE_BODIES = {
    moon: {
        id: 'moon',
        name: 'Moon',
        subtitle: 'Earth\'s Natural Satellite',
        diameterKm: 3475,
        mapUrl: 'assets/images/solar-system/maps/moon.jpg',
        defaultView: { lon: -6, lat: 8, dist: 3.7 },
        lighting: 'lunar',
        atmoColor: [0.62, 0.74, 0.92],
        atmoStrength: 0.14,
        bumpStrength: 1.15,
        features: [
            // Major Lunar Maria & Impact Basins (with accurate selenographic boundary outlines)
            {
                id: 'procellarum', name: 'Oceanus Procellarum', cat: 'mare', lat: 18.4, lon: -57.4, size: '2,568 km',
                desc: 'The Ocean of Storms is the largest lunar mare, a vast western basalt plain formed by ancient flood volcanism.',
                poly: [[44,-55],[38,-72],[22,-76],[4,-68],[-10,-58],[-16,-40],[-4,-26],[10,-28],[26,-34],[42,-42]],
            },
            {
                id: 'imbrium', name: 'Mare Imbrium', cat: 'mare', lat: 34.7, lon: -14.9, size: '1,145 km',
                desc: 'Sea of Showers, one of the largest multi-ring impact basins in the Solar System, rimmed by the Apennine and Alps mountains.',
                circleDeg: 18.5,
            },
            {
                id: 'serenitatis', name: 'Mare Serenitatis', cat: 'mare', lat: 27.3, lon: 18.4, size: '674 km',
                desc: 'Sea of Serenity, a dark circular lava-filled basin east of Mare Imbrium and north of Mare Tranquillitatis.',
                circleDeg: 11.2,
            },
            {
                id: 'tranquillitatis', name: 'Mare Tranquillitatis', cat: 'mare', lat: 8.4, lon: 30.8, size: '876 km',
                desc: 'Sea of Tranquility, a bluish titanium-rich basalt plain and landing region of Apollo 11.',
                poly: [[20,24],[18,41],[7,45],[-2,36],[-1,20],[10,16]],
            },
            {
                id: 'crisium', name: 'Mare Crisium', cat: 'mare', lat: 16.2, lon: 59.1, size: '556 km',
                desc: 'Sea of Crises, an isolated oval basin near the eastern limb and one of the first maria lit during waxing crescent phases.',
                circleDeg: 8.8,
            },
            {
                id: 'fecunditatis', name: 'Mare Fecunditatis', cat: 'mare', lat: -7.8, lon: 53.7, size: '840 km',
                desc: 'Sea of Fertility, a dark southeastern mare explored by Soviet Luna 16 and 20 sample-return missions.',
                poly: [[2,46],[0,60],[-15,61],[-18,46],[-7,42]],
            },
            {
                id: 'nectaris', name: 'Mare Nectaris', cat: 'mare', lat: -15.2, lon: 34.6, size: '339 km',
                desc: 'Sea of Nectar, a compact impact basin bounded by the Rupes Altai scarp and crater Theophilus.',
                circleDeg: 6.2,
            },
            {
                id: 'nubium', name: 'Mare Nubium', cat: 'mare', lat: -20.6, lon: -17.3, size: '715 km',
                desc: 'Sea of Clouds, a southern near-side mare home to the famous Straight Wall (Rupes Recta) fault scarp.',
                poly: [[-11,-24],[-11,-8],[-28,-10],[-30,-26],[-20,-29]],
            },
            {
                id: 'humorum', name: 'Mare Humorum', cat: 'mare', lat: -24.5, lon: -38.6, size: '420 km',
                desc: 'Sea of Moisture, a distinct circular southwestern basin bordered by crater Gassendi on its northern rim.',
                circleDeg: 7.2,
            },
            {
                id: 'frigoris', name: 'Mare Frigoris', cat: 'mare', lat: 57.6, lon: 0.0, size: '1,446 km',
                desc: 'Sea of Cold, a long narrow band of dark basalt wrapping across the far northern near side above Mare Imbrium.',
                poly: [[62,-32],[64,34],[54,36],[52,-30]],
            },
            {
                id: 'orientale', name: 'Mare Orientale', cat: 'mare', lat: -19.4, lon: -92.8, size: '930 km',
                desc: 'The Eastern Sea, a textbook concentric bullseye multi-ring impact basin straddling the Moon\'s western limb.',
                circleDeg: 13.5,
            },
            {
                id: 'spa-basin', name: 'South Pole-Aitken Basin', cat: 'mare', lat: -53.0, lon: -169.0, size: '2,500 km',
                desc: 'The oldest, deepest, and largest known impact basin on the Moon, spanning the southern lunar far side.',
                circleDeg: 32.0,
            },

            // Major Craters & Mountain Ranges
            {
                id: 'tycho', name: 'Tycho', cat: 'crater', lat: -43.3, lon: -11.4, size: '85 km',
                desc: 'A young (~108 Myr) southern highland crater famous for its dazzling bright ejecta ray system stretching over 1,500 km.',
                circleDeg: 3.1,
            },
            {
                id: 'copernicus', name: 'Copernicus', cat: 'crater', lat: 9.6, lon: -20.1, size: '93 km',
                desc: 'Called the Monarch of the Moon, a terraced rayed crater in eastern Oceanus Procellarum with central peaks.',
                circleDeg: 3.3,
            },
            {
                id: 'kepler', name: 'Kepler', cat: 'crater', lat: 8.1, lon: -38.0, size: '31 km',
                desc: 'Bright ray crater west of Copernicus whose ejecta rays intersect Copernicus\'s across Oceanus Procellarum.',
                circleDeg: 2.0,
            },
            {
                id: 'aristarchus', name: 'Aristarchus', cat: 'crater', lat: 23.7, lon: -47.5, size: '40 km',
                desc: 'The brightest large crater on the Moon, visible even in Earthshine with binoculars, bordering Vallis Schröteri.',
                circleDeg: 2.2,
            },
            {
                id: 'plato', name: 'Plato', cat: 'crater', lat: 51.6, lon: -9.3, size: '101 km',
                desc: 'A smooth, dark lava-flooded walled plain perched on the northeastern rim of Mare Imbrium.',
                circleDeg: 3.4,
            },
            {
                id: 'clavius', name: 'Clavius', cat: 'crater', lat: -58.6, lon: -14.7, size: '231 km',
                desc: 'One of the largest craters on the lunar near side, distinguished by an arc of progressively smaller craters across its floor.',
                circleDeg: 5.0,
            },
            {
                id: 'grimaldi', name: 'Grimaldi', cat: 'crater', lat: -5.4, lon: -68.4, size: '173 km',
                desc: 'A very dark basalt-flooded basin near the western limb, one of the darkest spots on the Moon.',
                circleDeg: 3.6,
            },
            {
                id: 'apenninus', name: 'Montes Apenninus', cat: 'crater', lat: 19.8, lon: -3.7, size: '600 km',
                desc: 'Towering mountain range along the southeastern rim of Mare Imbrium, with peaks rising over 5 km.',
                line: [[26,2],[22,-1],[18,-4],[15,-9]],
            },
            {
                id: 'tsiolkovskiy', name: 'Tsiolkovskiy', cat: 'crater', lat: -20.4, lon: 129.0, size: '184 km',
                desc: 'A striking far-side crater with an unusually dark lava floor and gleaming white central mountain peak.',
                circleDeg: 4.2,
            },

            // Historic Landing Sites
            {
                id: 'apollo11', name: 'Apollo 11', cat: 'mission', lat: 0.67, lon: 23.47, size: 'Jul 1969',
                desc: 'Tranquility Base in southwestern Mare Tranquillitatis: first crewed landing on the Moon (Armstrong, Aldrin, Collins).',
            },
            {
                id: 'apollo12', name: 'Apollo 12', cat: 'mission', lat: -3.01, lon: -23.42, size: 'Nov 1969',
                desc: 'Pinpoint landing in Oceanus Procellarum just 163 m from the Surveyor 3 probe.',
            },
            {
                id: 'apollo15', name: 'Apollo 15', cat: 'mission', lat: 26.13, lon: 3.63, size: 'Jul 1971',
                desc: 'Hadley-Apennine site at the base of Montes Apenninus; first mission with the Lunar Roving Vehicle.',
            },
            {
                id: 'apollo17', name: 'Apollo 17', cat: 'mission', lat: 20.19, lon: 30.77, size: 'Dec 1972',
                desc: 'Taurus-Littrow valley on the eastern rim of Mare Serenitatis; final Apollo crewed lunar mission.',
            },
            {
                id: 'change4', name: 'Chang\'e 4', cat: 'mission', lat: -45.46, lon: 177.59, size: 'Jan 2019',
                desc: 'First soft landing on the lunar far side, inside Von Kármán crater within the South Pole-Aitken Basin.',
            },
            {
                id: 'chandrayaan3', name: 'Chandrayaan-3', cat: 'mission', lat: -69.37, lon: 32.35, size: 'Aug 2023',
                desc: 'Shiv Shakti Point: first soft landing in the lunar south polar highlands.',
            },
        ],
    },

    mars: {
        id: 'mars',
        name: 'Mars',
        subtitle: 'The Red Planet',
        diameterKm: 6779,
        mapUrl: 'assets/images/solar-system/maps/mars.jpg',
        defaultView: { lon: -65, lat: 6, dist: 3.7 },
        lighting: 'planet',
        atmoColor: [0.95, 0.56, 0.34],
        atmoStrength: 0.34,
        bumpStrength: 0.95,
        features: [
            {
                id: 'olympus-mons', name: 'Olympus Mons', cat: 'crater', lat: 18.65, lon: -133.8, size: '600 km · 21.9 km tall',
                desc: 'The largest volcano and tallest planetary mountain in the Solar System, nearly three times the height of Mount Everest.',
                circleDeg: 7.0,
            },
            {
                id: 'tharsis', name: 'Tharsis Montes', cat: 'crater', lat: 1.5, lon: -112.5, size: '1,500 km chain',
                desc: 'Three giant shield volcanoes (Ascraeus, Pavonis, and Arsia Mons) aligned along the elevated Tharsis volcanic bulge.',
                line: [[11.9,-104.1],[1.5,-112.9],[-8.3,-120.1]],
            },
            {
                id: 'valles-marineris', name: 'Valles Marineris', cat: 'storm', lat: -13.9, lon: -59.2, size: '4,000 km long',
                desc: 'A colossal tectonic canyon system up to 7 km deep and 200 km wide, stretching nearly a fifth of Mars\'s circumference.',
                line: [[-6,-96],[-10,-78],[-14,-60],[-15,-42],[-12,-30]],
            },
            {
                id: 'hellas', name: 'Hellas Planitia', cat: 'mare', lat: -42.4, lon: 70.5, size: '2,300 km',
                desc: 'An immense southern impact basin over 7 km deep, with the highest surface atmospheric pressure on Mars.',
                circleDeg: 19.0,
            },
            {
                id: 'argyre', name: 'Argyre Planitia', cat: 'mare', lat: -49.7, lon: -43.9, size: '1,800 km',
                desc: 'Mars\'s second-deepest impact basin, ringed by rugged mountain chains and frequently brightened by frost.',
                circleDeg: 12.0,
            },
            {
                id: 'syrtis-major', name: 'Syrtis Major', cat: 'mare', lat: 8.4, lon: 69.5, size: '1,350 km',
                desc: 'A prominent dark basaltic shield volcano region and the first Martian surface feature mapped by Earth telescopes in 1659.',
                poly: [[19,65],[12,78],[-2,76],[-2,61],[11,59]],
            },
            {
                id: 'elysium', name: 'Elysium Mons', cat: 'crater', lat: 25.0, lon: 147.2, size: '240 km · 12.6 km tall',
                desc: 'The dominant volcanic edifice of the Elysium province in Mars\'s eastern hemisphere.',
                circleDeg: 5.5,
            },
            {
                id: 'acidalia', name: 'Acidalia Planitia', cat: 'mare', lat: 49.8, lon: -20.7, size: '3,300 km',
                desc: 'A vast dark northern lowland plain north of Valles Marineris.',
                poly: [[60,-42],[60,2],[36,0],[36,-38]],
            },
            {
                id: 'utopia', name: 'Utopia Planitia', cat: 'mare', lat: 46.7, lon: 117.5, size: '3,300 km',
                desc: 'The largest recognized impact basin on Mars, hiding vast deposits of buried subsurface water ice.',
                circleDeg: 22.0,
            },
            {
                id: 'north-cap', name: 'Planum Boreum', cat: 'polar', lat: 85.0, lon: 0.0, size: '1,100 km',
                desc: 'Mars\'s North Polar ice cap made of layered water ice topped by seasonal frozen CO2.',
                circleDeg: 10.5,
            },
            {
                id: 'south-cap', name: 'Planum Australe', cat: 'polar', lat: -85.0, lon: 0.0, size: '420 km',
                desc: 'Mars\'s permanent South Polar layered ice cap of water and dry ice.',
                circleDeg: 8.5,
            },
            {
                id: 'jezero', name: 'Jezero Crater (Perseverance)', cat: 'mission', lat: 18.38, lon: 77.58, size: '45 km · Feb 2021',
                desc: 'Ancient river delta lakebed being explored by NASA\'s Perseverance rover and Ingenuity helicopter.',
            },
            {
                id: 'gale', name: 'Gale Crater (Curiosity)', cat: 'mission', lat: -5.4, lon: 137.8, size: '154 km · Aug 2012',
                desc: 'Impact crater housing Mount Sharp (Aeolis Mons), explored by NASA\'s Curiosity rover.',
            },
        ],
    },

    mercury: {
        id: 'mercury',
        name: 'Mercury',
        subtitle: 'Innermost Rocky Planet',
        diameterKm: 4879,
        mapUrl: 'assets/images/solar-system/maps/mercury.jpg',
        defaultView: { lon: 165, lat: 18, dist: 3.7 },
        lighting: 'lunar',
        atmoColor: [0.75, 0.79, 0.85],
        atmoStrength: 0.12,
        bumpStrength: 1.1,
        features: [
            {
                id: 'caloris', name: 'Caloris Planitia', cat: 'mare', lat: 30.5, lon: 170.2, size: '1,550 km',
                desc: 'One of the largest impact basins in the Solar System, filled with smooth volcanic plains and ringed by 2 km mountains.',
                circleDeg: 18.0,
            },
            {
                id: 'rembrandt', name: 'Rembrandt Basin', cat: 'mare', lat: -33.2, lon: 87.9, size: '715 km',
                desc: 'Mercury\'s second-largest well-preserved impact basin, crossed by a giant 1,000 km lobate thrust fault.',
                circleDeg: 9.5,
            },
            {
                id: 'borealis', name: 'Borealis Planitia', cat: 'mare', lat: 73.4, lon: -79.5, size: '2,200 km',
                desc: 'Vast northern smooth volcanic plains covering about 6% of Mercury\'s surface.',
                circleDeg: 18.0,
            },
            {
                id: 'discovery-rupes', name: 'Discovery Rupes', cat: 'crater', lat: -56.3, lon: -38.3, size: '650 km scarp',
                desc: 'A 2 km-high curved thrust cliff formed as Mercury\'s iron core cooled and the entire planet shrank.',
                line: [[-52,-32],[-56,-38],[-60,-45]],
            },
            {
                id: 'kuiper', name: 'Kuiper Crater', cat: 'crater', lat: -11.3, lon: -31.1, size: '62 km',
                desc: 'A bright young crater with prominent rays and the highest albedo of any mapped region on Mercury.',
                circleDeg: 3.0,
            },
            {
                id: 'rachmaninoff', name: 'Rachmaninoff Basin', cat: 'crater', lat: 27.6, lon: 57.6, size: '305 km',
                desc: 'A fresh double-ring peak-ring basin containing the lowest-elevation point measured on Mercury.',
                circleDeg: 5.2,
            },
            {
                id: 'beethoven', name: 'Beethoven Basin', cat: 'mare', lat: -20.8, lon: -123.6, size: '630 km',
                desc: 'A heavily degraded ancient multi-ring basin on Mercury\'s southern hemisphere.',
                circleDeg: 8.5,
            },
            {
                id: 'debussy', name: 'Debussy Crater', cat: 'crater', lat: -33.9, lon: 12.5, size: '81 km',
                desc: 'Spectacular young ray crater whose bright ejecta streaks span hundreds of kilometers across the southern plains.',
                circleDeg: 3.5,
            },
        ],
    },

    venus: {
        id: 'venus',
        name: 'Venus',
        subtitle: 'Magellan Radar Surface Globe',
        diameterKm: 12104,
        mapUrl: 'assets/images/solar-system/maps/venus.jpg',
        defaultView: { lon: 20, lat: 22, dist: 3.7 },
        lighting: 'planet',
        atmoColor: [0.98, 0.85, 0.56],
        atmoStrength: 0.48,
        bumpStrength: 0.8,
        features: [
            {
                id: 'ishtar-terra', name: 'Ishtar Terra', cat: 'mare', lat: 68.0, lon: 15.0, size: '5,600 km',
                desc: 'Venus\'s northern highland continent, roughly the size of Australia, bounded by steep mountain belts.',
                poly: [[76,-15],[76,48],[60,52],[58,-12]],
            },
            {
                id: 'maxwell-montes', name: 'Maxwell Montes', cat: 'crater', lat: 65.2, lon: 3.3, size: '11 km tall',
                desc: 'The highest mountain massif on Venus, towering 11 km above mean planetary radius on eastern Ishtar Terra.',
                circleDeg: 6.5,
            },
            {
                id: 'aphrodite-terra', name: 'Aphrodite Terra', cat: 'mare', lat: -5.8, lon: 104.8, size: '10,000 km',
                desc: 'A sprawling equatorial highland continent stretching nearly halfway around Venus with deep rift chasms.',
                poly: [[6,62],[4,152],[-16,148],[-14,66]],
            },
            {
                id: 'beta-regio', name: 'Beta Regio', cat: 'crater', lat: 25.3, lon: -77.2, size: '2,500 km',
                desc: 'A major volcanic rise cut by Devana Chasma and crowned by the large shield volcano Theia Mons.',
                circleDeg: 11.0,
            },
            {
                id: 'atla-regio', name: 'Atla Regio', cat: 'crater', lat: 9.2, lon: -159.9, size: '3,200 km',
                desc: 'A geologically young volcanic rift junction hosting Maat Mons, Venus\'s tallest shield volcano.',
                circleDeg: 11.5,
            },
            {
                id: 'lakshmi-planum', name: 'Lakshmi Planum', cat: 'mare', lat: 68.6, lon: -20.7, size: '2,345 km',
                desc: 'A lofty volcanic plateau rising 3.5-4 km above the surrounding Venusian plains inside western Ishtar Terra.',
                circleDeg: 8.5,
            },
            {
                id: 'mead', name: 'Mead Crater', cat: 'crater', lat: 12.5, lon: 57.2, size: '270 km',
                desc: 'The largest impact crater on Venus, a shallow multi-ring basin with a bright radar-rough floor.',
                circleDeg: 4.5,
            },
            {
                id: 'venera13', name: 'Venera 13', cat: 'mission', lat: -7.5, lon: -57.0, size: 'Mar 1982',
                desc: 'Soviet lander in Phoebe Regio that survived 127 minutes at 457°C and sent back the first color panoramas of Venus.',
            },
        ],
    },

    jupiter: {
        id: 'jupiter',
        name: 'Jupiter',
        subtitle: 'Gas Giant · Cloud Belts & Storms',
        diameterKm: 139820,
        mapUrl: 'assets/images/solar-system/maps/jupiter.jpg',
        defaultView: { lon: -45, lat: -8, dist: 3.7 },
        lighting: 'planet',
        atmoColor: [0.95, 0.84, 0.66],
        atmoStrength: 0.34,
        bumpStrength: 0.25,
        features: [
            {
                id: 'grs', name: 'Great Red Spot', cat: 'storm', lat: -21.5, lon: -49.0, size: '~16,350 km wide',
                desc: 'A persistent high-pressure anticyclonic superstorm wider than Earth with winds exceeding 430 km/h.',
                poly: [[-16,-60],[-16,-38],[-27,-38],[-27,-60]],
            },
            {
                id: 'oval-ba', name: 'Oval BA (Red Spot Jr.)', cat: 'storm', lat: -32.0, lon: -26.0, size: '~8,000 km',
                desc: 'A major southern anticyclonic storm formed in 2000 from the merger of three white oval storms.',
                circleDeg: 5.5,
            },
            {
                id: 'ez', name: 'Equatorial Zone', cat: 'storm', lat: 0.0, lon: 15.0, size: '-7° to +7° lat',
                desc: 'Bright cream ammonia-cloud band circling Jupiter\'s equator, driven by fast eastward super-rotating jets.',
                latBand: [-7, 7],
            },
            {
                id: 'neb', name: 'North Equatorial Belt', cat: 'storm', lat: 12.5, lon: -25.0, size: '+7° to +18° lat',
                desc: 'A dark reddish-brown sinking cloud belt famous for turbulent plumes and hot spots.',
                latBand: [7, 18],
            },
            {
                id: 'seb', name: 'South Equatorial Belt', cat: 'storm', lat: -14.0, lon: 25.0, size: '-7° to -20° lat',
                desc: 'Broad ochre cloud belt that carves around the Great Red Spot and periodically fades and revives.',
                latBand: [-20, -7],
            },
            {
                id: 'ntb', name: 'North Temperate Belt', cat: 'storm', lat: 28.0, lon: -60.0, size: '+24° to +32° lat',
                desc: 'Host to Jupiter\'s fastest jet stream, blasting eastward at more than 540 km/h.',
                latBand: [24, 32],
            },
            {
                id: 'n-polar', name: 'North Polar Cyclones', cat: 'polar', lat: 84.0, lon: 0.0, size: '8-cyclone octagon',
                desc: 'Discovered by NASA\'s Juno spacecraft: a central polar cyclone surrounded by eight tightly packed circumpolar storms.',
                circleDeg: 14.0,
            },
        ],
    },

    saturn: {
        id: 'saturn',
        name: 'Saturn',
        subtitle: 'Ringed Gas Giant',
        diameterKm: 116460,
        mapUrl: 'assets/images/solar-system/maps/saturn.jpg',
        defaultView: { lon: 15, lat: 20, dist: 4.9 },
        lighting: 'planet',
        atmoColor: [0.95, 0.85, 0.62],
        atmoStrength: 0.30,
        bumpStrength: 0.15,
        ring: { inner: 1.24, outer: 2.34, tiltDeg: 0, kind: 'saturn' },
        features: [
            {
                id: 'hexagon', name: 'North Polar Hexagon', cat: 'polar', lat: 78.0, lon: 0.0, size: '29,000 km wide',
                desc: 'A persistent six-sided jet stream encircling Saturn\'s north pole, large enough to fit two Earths across.',
                circleDeg: 14.0,
            },
            {
                id: 'sat-eq', name: 'Equatorial Band', cat: 'storm', lat: 2.0, lon: 10.0, size: '1,800 km/h winds',
                desc: 'Bright golden ammonia haze belt sweeping around Saturn\'s equator with some of the fastest winds in the Solar System.',
                latBand: [-10, 10],
            },
            {
                id: 'sat-ntb', name: 'North Temperate Belt', cat: 'storm', lat: 34.0, lon: -20.0, size: '+28° to +42° lat',
                desc: 'Banded mid-latitude region where giant planet-encircling Great White Spot storms erupt roughly once per Saturnian year.',
                latBand: [28, 42],
            },
            {
                id: 'c-ring', name: 'C Ring (Crepe Ring)', cat: 'ring', ringR: 1.38, ringLon: -48, size: '17,500 km wide',
                desc: 'Faint, semi-transparent inner ring composed of darker, dirtier icy particles.',
            },
            {
                id: 'b-ring', name: 'B Ring', cat: 'ring', ringR: 1.72, ringLon: 52, size: '25,500 km wide',
                desc: 'The largest, brightest, and most massive of Saturn\'s rings, packed with water-ice boulders and dust.',
            },
            {
                id: 'cassini-div', name: 'Cassini Division', cat: 'ring', ringR: 1.98, ringLon: -65, size: '4,800 km gap',
                desc: 'Prominent dark gap between the A and B rings sculpted by a 2:1 orbital resonance with Saturn\'s moon Mimas.',
            },
            {
                id: 'a-ring', name: 'A Ring & Encke Gap', cat: 'ring', ringR: 2.18, ringLon: 72, size: '14,600 km wide',
                desc: 'Bright outermost main ring containing the 325 km Encke Gap cleared by the shepherd moon Pan.',
            },
        ],
    },

    uranus: {
        id: 'uranus',
        name: 'Uranus',
        subtitle: 'Ice Giant · 97.8° Axial Tilt',
        diameterKm: 50724,
        mapUrl: 'assets/images/solar-system/maps/uranus.jpg',
        defaultView: { lon: 10, lat: 18, dist: 4.5 },
        lighting: 'planet',
        atmoColor: [0.58, 0.90, 0.96],
        atmoStrength: 0.42,
        bumpStrength: 0.08,
        ring: { inner: 1.56, outer: 1.95, tiltDeg: 0, kind: 'uranus' },
        features: [
            {
                id: 'ur-hood', name: 'North Polar Hood', cat: 'polar', lat: 76.0, lon: 0.0, size: 'Seasonal bright cap',
                desc: 'Bright photochemical methane-ice haze cap that develops over Uranus\'s sunlit pole during its 21-year summer.',
                circleDeg: 18.0,
            },
            {
                id: 'ur-collar', name: 'South Polar Collar', cat: 'polar', lat: -48.0, lon: 15.0, size: '-45° to -52° lat',
                desc: 'A bright high-altitude methane cloud band encircling the southern mid-latitudes.',
                latBand: [-52, -45],
            },
            {
                id: 'ur-eq', name: 'Methane Cloud Deck', cat: 'storm', lat: 0.0, lon: -10.0, size: '900 km/h winds',
                desc: 'Upper methane atmosphere absorbs red sunlight, giving Uranus its serene cyan-aquamarine hue.',
                latBand: [-12, 12],
            },
            {
                id: 'ur-epsilon', name: 'Epsilon Ring', cat: 'ring', ringR: 1.88, ringLon: 62, size: '20-96 km wide',
                desc: 'Brightest and densest of Uranus\'s 13 dark narrow rings, shepherded by moons Cordelia and Ophelia.',
            },
        ],
    },

    neptune: {
        id: 'neptune',
        name: 'Neptune',
        subtitle: 'Outermost Ice Giant',
        diameterKm: 49244,
        mapUrl: 'assets/images/solar-system/maps/neptune.jpg',
        defaultView: { lon: -20, lat: -10, dist: 3.7 },
        lighting: 'planet',
        atmoColor: [0.34, 0.58, 0.98],
        atmoStrength: 0.44,
        bumpStrength: 0.12,
        features: [
            {
                id: 'gds', name: 'Great Dark Spot Region', cat: 'storm', lat: -22.0, lon: -30.0, size: '~13,000 km',
                desc: 'Anticyclonic vortex zone first spotted by Voyager 2, flanked by bright white high-altitude methane cirrus clouds.',
                circleDeg: 10.0,
            },
            {
                id: 'scooter', name: 'Scooter Cloud Zone', cat: 'storm', lat: -42.0, lon: 10.0, size: 'Fast white plume',
                desc: 'Fast-moving bright methane cloud group racing around Neptune faster than the Great Dark Spot.',
                circleDeg: 7.0,
            },
            {
                id: 'nep-eq', name: 'Supersonic Equatorial Jet', cat: 'storm', lat: 0.0, lon: 20.0, size: '2,100 km/h winds',
                desc: 'Fastest sustained winds in the Solar System, blowing westward across Neptune\'s equatorial cloud tops.',
                latBand: [-14, 14],
            },
            {
                id: 'nep-spole', name: 'South Polar Vortex', cat: 'polar', lat: -80.0, lon: 0.0, size: 'Warm polar spot',
                desc: 'A warm polar vortex ~10°C warmer than the rest of Neptune where methane gas escapes into the stratosphere.',
                circleDeg: 14.0,
            },
        ],
    },

    sun: {
        id: 'sun',
        name: 'Sun',
        subtitle: 'G2V Main-Sequence Star',
        diameterKm: 1392700,
        mapUrl: 'assets/images/solar-system/maps/sun.jpg',
        defaultView: { lon: 0, lat: 8, dist: 3.85 },
        lighting: 'emissive',
        atmoColor: [1.0, 0.56, 0.14],
        atmoStrength: 0.58,
        bumpStrength: 0.0,
        features: [
            {
                id: 'sun-eq', name: 'Solar Equator', cat: 'storm', lat: 0.0, lon: 0.0, size: '25.05-day rotation',
                desc: 'The Sun rotates differentially: plasma at the equator completes a full spin in ~25 days vs ~35 days near the poles.',
                latBand: [-5, 5],
            },
            {
                id: 'sun-nbelt', name: 'Northern Sunspot Belt', cat: 'storm', lat: 18.0, lon: -22.0, size: '+8° to +32° lat',
                desc: 'Primary active latitude band where magnetic flux tubes emerge as sunspot groups, solar flares, and CMEs.',
                latBand: [8, 32],
            },
            {
                id: 'sun-sbelt', name: 'Southern Sunspot Belt', cat: 'storm', lat: -18.0, lon: 28.0, size: '-8° to -32° lat',
                desc: 'Southern counterpart active zone that drifts equatorward over the 11-year solar cycle (Spörer\'s Law).',
                latBand: [-32, -8],
            },
            {
                id: 'sun-nch', name: 'North Polar Coronal Hole', cat: 'polar', lat: 80.0, lon: 0.0, size: 'Open magnetic field',
                desc: 'Cooler, lower-density polar corona where open magnetic field lines launch fast solar wind streams into space.',
                circleDeg: 18.0,
            },
            {
                id: 'sun-sch', name: 'South Polar Coronal Hole', cat: 'polar', lat: -80.0, lon: 0.0, size: 'Open magnetic field',
                desc: 'Southern polar open-field source region of high-speed solar wind.',
                circleDeg: 18.0,
            },
            {
                id: 'sun-ar', name: 'Photospheric Granulation', cat: 'crater', lat: 6.0, lon: 42.0, size: '~1,000 km cells',
                desc: 'Boiling convection cells covering the 5,778 K photosphere, each bubbling up and fading over ~10 minutes.',
                circleDeg: 7.0,
            },
        ],
    },
};
