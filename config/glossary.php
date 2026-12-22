<?php
/**
 * Glossary/Definitions Data
 * Terms and definitions for solar/space weather terminology
 */

return [
    'ace' => [
        'term' => 'ACE',
        'definition' => 'Advanced Composition Explorer - A NASA spacecraft that monitors solar wind particles and provides real-time space weather data.',
        'link' => 'https://en.wikipedia.org/wiki/Advanced_Composition_Explorer',
        'category' => 'Spacecraft'
    ],
    'ulysses' => [
        'term' => 'Ulysses',
        'definition' => 'A joint ESA/NASA mission launched in 1990 that was the first spacecraft to explore the Sun\'s polar regions. Ulysses provided unique observations of the solar wind and magnetic field at high solar latitudes until 2009.',
        'link' => 'https://en.wikipedia.org/wiki/Ulysses_(spacecraft)',
        'category' => 'Spacecraft'
    ],
    'voyager' => [
        'term' => 'Voyager',
        'definition' => 'Voyager 1 and Voyager 2 - NASA missions launched in 1977 that continue to provide data on the outer heliosphere and interstellar space. The Voyagers have detected solar wind termination shock and heliopause boundaries.',
        'link' => 'https://en.wikipedia.org/wiki/Voyager_program',
        'category' => 'Spacecraft'
    ],
    'cassini' => [
        'term' => 'Cassini',
        'definition' => 'A NASA/ESA/ASI mission to Saturn (1997-2017) that also provided valuable data on solar wind conditions in the outer solar system. Cassini\'s instruments detected space weather effects during its journey.',
        'link' => 'https://en.wikipedia.org/wiki/Cassini%E2%80%93Huygens',
        'category' => 'Spacecraft'
    ],
    'new_horizons' => [
        'term' => 'New Horizons',
        'definition' => 'A NASA mission to Pluto and the Kuiper Belt launched in 2006. New Horizons carries instruments that can detect space weather conditions in the outer solar system and provides data on solar wind propagation.',
        'link' => 'https://en.wikipedia.org/wiki/New_Horizons',
        'category' => 'Spacecraft'
    ],
    'messenger' => [
        'term' => 'MESSENGER',
        'definition' => 'MErcury Surface, Space ENvironment, GEochemistry, and Ranging - A NASA mission to Mercury (2004-2015) that studied the planet\'s interaction with the solar wind and provided data on space weather conditions near the Sun.',
        'link' => 'https://en.wikipedia.org/wiki/MESSENGER',
        'category' => 'Spacecraft'
    ],
    'maven' => [
        'term' => 'MAVEN',
        'definition' => 'Mars Atmosphere and Volatile Evolution - A NASA mission to Mars launched in 2013 that studies how solar wind and space weather strip away the Martian atmosphere. MAVEN provides insights into space weather effects on planetary atmospheres.',
        'link' => 'https://en.wikipedia.org/wiki/MAVEN',
        'category' => 'Spacecraft'
    ],
    'juno' => [
        'term' => 'Juno',
        'definition' => 'A NASA mission to Jupiter launched in 2011 that also provides valuable data on solar wind conditions in the outer solar system. Juno\'s instruments can detect space weather effects during its journey.',
        'link' => 'https://en.wikipedia.org/wiki/Juno_(spacecraft)',
        'category' => 'Spacecraft'
    ],
    'bz_component' => [
        'term' => 'Bz Component',
        'definition' => 'The north-south component of the interplanetary magnetic field (IMF). Negative Bz values allow solar wind energy to enter Earth\'s magnetosphere, potentially causing geomagnetic storms. Common values: -10 to +10 nT (normal), below -10 nT (strongly negative, storm conditions), below -20 nT (very strong, severe storm risk).',
        'link' => 'https://www.swpc.noaa.gov/phenomena/solar-wind',
        'category' => 'Magnetic Field'
    ],
    'bt_component' => [
        'term' => 'Bt Total',
        'definition' => 'The total magnitude of the interplanetary magnetic field (IMF), measured in nanotesla (nT). Bt represents the overall strength of the magnetic field carried by the solar wind. Common values: 1-10 nT (normal), 10-20 nT (moderate), above 20 nT (strong). Higher Bt values, especially when combined with negative Bz, can enhance geomagnetic storm effects.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/solar-wind',
        'category' => 'Magnetic Field'
    ],
    'bx_component' => [
        'term' => 'Bx Component',
        'definition' => 'The radial (Sun-Earth) component of the interplanetary magnetic field (IMF), measured in nanoteslas (nT). Bx points toward or away from the Sun. While less critical than Bz for geomagnetic activity, Bx variations can affect magnetospheric dynamics.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/solar-wind',
        'category' => 'Magnetic Field'
    ],
    'by_component' => [
        'term' => 'By Component',
        'definition' => 'The east-west component of the interplanetary magnetic field (IMF), measured in nanoteslas (nT). By affects the orientation of the IMF and can influence magnetospheric processes, particularly in combination with Bz.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/solar-wind',
        'category' => 'Magnetic Field'
    ],
    'magnetic_reconnection' => [
        'term' => 'Magnetic Reconnection',
        'definition' => 'A fundamental process in plasma physics where magnetic field lines break and reconnect, releasing stored magnetic energy. Magnetic reconnection drives solar flares, coronal mass ejections, and magnetospheric substorms. The MMS mission studies this process in detail.',
        'link' => 'https://en.wikipedia.org/wiki/Magnetic_reconnection',
        'category' => 'Magnetic Field'
    ],
    'solar_magnetic_field' => [
        'term' => 'Solar Magnetic Field',
        'definition' => 'The magnetic field generated by the Sun, which drives all solar activity including sunspots, flares, and coronal mass ejections. The solar magnetic field reverses polarity every 11 years during the solar cycle. Instruments like HMI on SDO map the Sun\'s magnetic field.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/sunspotssolar-cycle',
        'category' => 'Magnetic Field'
    ],
    'dipole_field' => [
        'term' => 'Dipole Field',
        'definition' => 'A magnetic field configuration with two poles (north and south), similar to a bar magnet. Earth\'s magnetic field is approximately dipolar, though it has significant non-dipolar components. The solar magnetic field also has dipole components that reverse during the solar cycle.',
        'link' => 'https://en.wikipedia.org/wiki/Dipole',
        'category' => 'Magnetic Field'
    ],
    'magnetic_storm' => [
        'term' => 'Magnetic Storm',
        'definition' => 'Another term for geomagnetic storm - a disturbance of Earth\'s magnetosphere caused by solar wind and interplanetary magnetic field variations. Magnetic storms are characterized by rapid changes in the geomagnetic field and can last from hours to days.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/geomagnetic-storms',
        'category' => 'Magnetic Field'
    ],
    'magnetotail' => [
        'term' => 'Magnetotail',
        'definition' => 'The elongated region of Earth\'s magnetosphere extending away from the Sun on the nightside. The magnetotail can extend hundreds of Earth radii downstream. Magnetic reconnection in the magnetotail drives substorms and auroral activity.',
        'link' => 'https://en.wikipedia.org/wiki/Magnetotail',
        'category' => 'Magnetic Field'
    ],
    'ring_current' => [
        'term' => 'Ring Current',
        'definition' => 'A toroidal current of energetic particles (protons and electrons) that encircles Earth in the inner magnetosphere. The ring current is responsible for the Dst index - during geomagnetic storms, an enhanced ring current causes Dst to become more negative.',
        'link' => 'https://en.wikipedia.org/wiki/Ring_current',
        'category' => 'Magnetic Field'
    ],
    'magnetic_dip' => [
        'term' => 'Magnetic Dip',
        'definition' => 'The angle between the horizontal plane and the magnetic field vector at a given location. Also called magnetic inclination. The magnetic dip varies with latitude, from 0° at the magnetic equator to ±90° at the magnetic poles.',
        'link' => 'https://en.wikipedia.org/wiki/Magnetic_dip',
        'category' => 'Magnetic Field'
    ],
    'cme' => [
        'term' => 'CME',
        'definition' => 'Coronal Mass Ejection - A massive burst of solar wind and magnetic fields released from the Sun\'s corona. CMEs can cause geomagnetic storms when they reach Earth.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/coronal-mass-ejections',
        'category' => 'Solar Event',
        'image' => 'https://soho.nascom.nasa.gov/data/realtime/c3/1024/latest.html'
    ],
    'eit' => [
        'term' => 'EIT',
        'definition' => 'Extreme Ultraviolet Imaging Telescope - An instrument on SOHO that images the Sun in extreme ultraviolet wavelengths (171Å, 195Å, 284Å, 304Å) to study the solar corona.',
        'link' => 'https://en.wikipedia.org/wiki/Extreme_ultraviolet_Imaging_Telescope',
        'category' => 'Instrument'
    ],
    'geomagnetic_storm' => [
        'term' => 'Geomagnetic Storm',
        'definition' => 'A temporary disturbance of Earth\'s magnetosphere caused by solar wind shock waves and/or magnetic clouds interacting with Earth\'s magnetic field. Classified as G1 (minor, Kp=5), G2 (moderate, Kp=6), G3 (strong, Kp=7), G4 (severe, Kp=8), G5 (extreme, Kp=9). Can cause auroras, satellite disruptions, and power grid issues.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/geomagnetic-storms',
        'category' => 'Space Weather'
    ],
    'goes' => [
        'term' => 'GOES',
        'definition' => 'Geostationary Operational Environmental Satellite - A series of weather satellites that also monitor solar X-ray flux and detect solar flares.',
        'link' => 'https://en.wikipedia.org/wiki/Geostationary_Operational_Environmental_Satellite',
        'category' => 'Satellite'
    ],
    'dscovr' => [
        'term' => 'DSCOVR',
        'definition' => 'Deep Space Climate Observatory - A NOAA satellite located at the L1 Lagrange point that monitors solar wind and provides early warning of geomagnetic storms. Launched in 2015, it replaced the Advanced Composition Explorer (ACE) as the primary solar wind monitor.',
        'link' => 'https://en.wikipedia.org/wiki/Deep_Space_Climate_Observatory',
        'category' => 'Satellite'
    ],
    'stereo' => [
        'term' => 'STEREO',
        'definition' => 'Solar Terrestrial Relations Observatory - A pair of NASA spacecraft (STEREO-A and STEREO-B) launched in 2006 that provide stereoscopic views of the Sun and coronal mass ejections. STEREO-A continues to operate, providing unique side views of solar activity.',
        'link' => 'https://en.wikipedia.org/wiki/STEREO',
        'category' => 'Satellite'
    ],
    'parker_solar_probe' => [
        'term' => 'Parker Solar Probe',
        'definition' => 'A NASA mission launched in 2018 that flies closer to the Sun than any previous spacecraft, studying the solar corona and solar wind at their source. It will eventually reach within 6.2 million km (3.9 million miles) of the Sun\'s surface.',
        'link' => 'https://en.wikipedia.org/wiki/Parker_Solar_Probe',
        'category' => 'Satellite'
    ],
    'solar_orbiter' => [
        'term' => 'Solar Orbiter',
        'definition' => 'A joint ESA/NASA mission launched in 2020 that studies the Sun from a unique high-latitude orbit, providing the first images of the Sun\'s polar regions. It combines in-situ measurements with remote sensing observations.',
        'link' => 'https://en.wikipedia.org/wiki/Solar_Orbiter',
        'category' => 'Satellite'
    ],
    'wind' => [
        'term' => 'Wind',
        'definition' => 'A NASA spacecraft launched in 1994 that monitors the solar wind and interplanetary magnetic field from the L1 Lagrange point. Wind provides critical data for space weather forecasting and has been operating for over 25 years.',
        'link' => 'https://en.wikipedia.org/wiki/Wind_(spacecraft)',
        'category' => 'Satellite'
    ],
    'themis' => [
        'term' => 'THEMIS',
        'definition' => 'Time History of Events and Macroscale Interactions during Substorms - A NASA mission consisting of five satellites (now two, renamed ARTEMIS) that study magnetospheric substorms and auroral processes. Launched in 2007.',
        'link' => 'https://en.wikipedia.org/wiki/Time_History_of_Events_and_Macroscale_Interactions_during_Substorms',
        'category' => 'Satellite'
    ],
    'artemis' => [
        'term' => 'ARTEMIS',
        'definition' => 'Acceleration, Reconnection, Turbulence and Electrodynamics of the Moon\'s Interaction with the Sun - Two repurposed THEMIS satellites that study the Moon\'s interaction with the solar wind and Earth\'s magnetotail.',
        'link' => 'https://en.wikipedia.org/wiki/ARTEMIS',
        'category' => 'Satellite'
    ],
    'cluster' => [
        'term' => 'Cluster',
        'definition' => 'An ESA mission consisting of four identical satellites launched in 2000 that study Earth\'s magnetosphere in three dimensions. Cluster provides detailed measurements of magnetic fields, electric fields, and plasma particles.',
        'link' => 'https://en.wikipedia.org/wiki/Cluster_(spacecraft)',
        'category' => 'Satellite'
    ],
    'mms' => [
        'term' => 'MMS',
        'definition' => 'Magnetospheric Multiscale Mission - A NASA mission of four identical satellites launched in 2015 that study magnetic reconnection, a fundamental process in space plasmas that drives geomagnetic storms and substorms.',
        'link' => 'https://en.wikipedia.org/wiki/Magnetospheric_Multiscale_Mission',
        'category' => 'Satellite'
    ],
    'van_allen_probes' => [
        'term' => 'Van Allen Probes',
        'definition' => 'Formerly known as the Radiation Belt Storm Probes (RBSP), a NASA mission of two satellites that studied Earth\'s radiation belts from 2012 to 2019. The mission provided unprecedented data on how radiation belts respond to space weather.',
        'link' => 'https://en.wikipedia.org/wiki/Van_Allen_Probes',
        'category' => 'Satellite'
    ],
    'iris' => [
        'term' => 'IRIS',
        'definition' => 'Interface Region Imaging Spectrograph - A NASA small explorer mission launched in 2013 that studies the interface between the Sun\'s photosphere and corona, providing high-resolution observations of solar activity.',
        'link' => 'https://en.wikipedia.org/wiki/Interface_Region_Imaging_Spectrograph',
        'category' => 'Satellite'
    ],
    'hinode' => [
        'term' => 'Hinode',
        'definition' => 'A Japanese Aerospace Exploration Agency (JAXA) mission with NASA and ESA participation, launched in 2006. Hinode (formerly Solar-B) studies the Sun\'s magnetic field and how it drives solar activity.',
        'link' => 'https://en.wikipedia.org/wiki/Hinode',
        'category' => 'Satellite'
    ],
    'proba2' => [
        'term' => 'PROBA-2',
        'definition' => 'Project for On-Board Autonomy 2 - An ESA technology demonstration mission launched in 2009 that monitors solar activity and space weather using extreme ultraviolet and X-ray imagers.',
        'link' => 'https://en.wikipedia.org/wiki/PROBA-2',
        'category' => 'Satellite'
    ],
    'hmi' => [
        'term' => 'HMI',
        'definition' => 'Helioseismic and Magnetic Imager - An instrument on NASA\'s Solar Dynamics Observatory (SDO) that studies solar oscillations and magnetic fields. Provides high-resolution images of the Sun\'s surface.',
        'link' => 'https://en.wikipedia.org/wiki/Helioseismic_and_Magnetic_Imager',
        'category' => 'Instrument'
    ],
    'kp_index' => [
        'term' => 'Kp Index',
        'definition' => 'Planetary K-index - A measure of geomagnetic activity on a scale of 0-9. Common values: 0-4 (quiet to unsettled), 5 (minor storm), 6 (moderate storm), 7 (strong storm), 8-9 (severe to extreme storm). Values above 5 indicate geomagnetic storm conditions.',
        'link' => 'https://en.wikipedia.org/wiki/K-index',
        'category' => 'Space Weather'
    ],
    'lasco' => [
        'term' => 'LASCO',
        'definition' => 'Large Angle and Spectrometric Coronagraph - An instrument on SOHO that creates an artificial eclipse to observe the Sun\'s corona and detect coronal mass ejections.',
        'link' => 'https://en.wikipedia.org/wiki/Large_Angle_and_Spectrometric_Coronagraph',
        'category' => 'Instrument'
    ],
    'sdo' => [
        'term' => 'SDO',
        'definition' => 'Solar Dynamics Observatory - A NASA mission launched in 2010 that continuously observes the Sun in multiple wavelengths to study solar activity and its impact on Earth.',
        'link' => 'https://en.wikipedia.org/wiki/Solar_Dynamics_Observatory',
        'category' => 'Spacecraft'
    ],
    'soho' => [
        'term' => 'SOHO',
        'definition' => 'Solar and Heliospheric Observatory - A joint ESA/NASA mission launched in 1995 that studies the Sun\'s interior, atmosphere, and solar wind. Provides real-time solar images and data.',
        'link' => 'https://en.wikipedia.org/wiki/Solar_and_Heliospheric_Observatory',
        'category' => 'Spacecraft'
    ],
    'solar_flare' => [
        'term' => 'Solar Flare',
        'definition' => 'A sudden flash of increased brightness on the Sun, usually near sunspots. Flares are classified by intensity: A, B, C, M, and X (with X being the strongest). M and X flares can affect Earth.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/solar-flares-radio-blackouts',
        'category' => 'Solar Event'
    ],
    'solar_prominence' => [
        'term' => 'Solar Prominence',
        'definition' => 'Large, bright features extending outward from the Sun\'s surface, often in a loop shape. Prominences are cooler, denser plasma suspended by magnetic fields. When they erupt, they can become coronal mass ejections (CMEs).',
        'link' => 'https://www.swpc.noaa.gov/phenomena/prominences-and-filaments',
        'category' => 'Solar Event'
    ],
    'filament' => [
        'term' => 'Filament',
        'definition' => 'A solar prominence seen against the solar disk, appearing as a dark line. Filaments are cooler plasma suspended above the photosphere by magnetic fields. When filaments become unstable and erupt, they can produce coronal mass ejections.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/prominences-and-filaments',
        'category' => 'Solar Event'
    ],
    'solar_eruption' => [
        'term' => 'Solar Eruption',
        'definition' => 'A general term for explosive events on the Sun including flares, coronal mass ejections, and prominence eruptions. Solar eruptions release energy stored in magnetic fields and can send particles and radiation toward Earth.',
        'link' => 'https://www.swpc.noaa.gov',
        'category' => 'Solar Event'
    ],
    'x_class_flare' => [
        'term' => 'X-Class Flare',
        'definition' => 'The most intense category of solar flares, with X-ray flux ≥10⁻⁴ W/m². X-class flares can cause widespread radio blackouts (R3-R5), radiation storms, and geomagnetic disturbances. The strongest flares can reach X20 or higher.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/solar-flares-radio-blackouts',
        'category' => 'Solar Event'
    ],
    'm_class_flare' => [
        'term' => 'M-Class Flare',
        'definition' => 'Moderate-intensity solar flares with X-ray flux from 10⁻⁵ to 10⁻⁴ W/m². M-class flares can cause brief radio blackouts (R1-R2) on the sunlit side of Earth and may be associated with coronal mass ejections that can cause geomagnetic storms.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/solar-flares-radio-blackouts',
        'category' => 'Solar Event'
    ],
    'c_class_flare' => [
        'term' => 'C-Class Flare',
        'definition' => 'Minor solar flares with X-ray flux from 10⁻⁶ to 10⁻⁵ W/m². C-class flares are common and typically have minimal impacts on Earth, though they may cause weak radio blackouts in polar regions.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/solar-flares-radio-blackouts',
        'category' => 'Solar Event'
    ],
    'radio_burst' => [
        'term' => 'Radio Burst',
        'definition' => 'A sudden increase in solar radio emissions, often associated with solar flares and coronal mass ejections. Radio bursts can interfere with radio communications and are classified into types (Type I-V) based on their characteristics.',
        'link' => 'https://en.wikipedia.org/wiki/Solar_radio_burst',
        'category' => 'Solar Event'
    ],
    'solar_tsunami' => [
        'term' => 'Solar Tsunami',
        'definition' => 'A large-scale wave of plasma that propagates across the Sun\'s surface after a major solar event. Also called an EIT wave (after the EIT instrument on SOHO that first observed them). Solar tsunamis can trigger additional eruptions.',
        'link' => 'https://en.wikipedia.org/wiki/Moreton_wave',
        'category' => 'Solar Event'
    ],
    'solar_wind' => [
        'term' => 'Solar Wind',
        'definition' => 'A stream of charged particles (mostly protons and electrons) released from the Sun\'s corona. Typical speeds: 300-500 km/s (slow/normal), 500-800 km/s (moderate), above 800 km/s (high-speed, can cause geomagnetic activity). Very high speeds (>1000 km/s) often indicate CME impact.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/solar-wind',
        'category' => 'Solar Phenomenon'
    ],
    'coronal_streamer' => [
        'term' => 'Coronal Streamer',
        'definition' => 'Large, bright structures in the Sun\'s corona that extend outward from active regions. Coronal streamers are visible during total solar eclipses and in coronagraph images. They mark regions where the solar magnetic field extends into space and can be sources of slow solar wind.',
        'link' => 'https://en.wikipedia.org/wiki/Coronal_streamer',
        'category' => 'Solar Phenomenon'
    ],
    'solar_wind_density' => [
        'term' => 'Solar Wind Density',
        'definition' => 'The number of particles per unit volume in the solar wind, typically measured in particles per cubic centimeter (cm⁻³). Normal densities are 1-10 particles/cm³. High densities (>20 particles/cm³) often accompany coronal mass ejections and can enhance geomagnetic activity.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/solar-wind',
        'category' => 'Solar Phenomenon'
    ],
    'fast_solar_wind' => [
        'term' => 'Fast Solar Wind',
        'definition' => 'High-speed solar wind streams (typically >500 km/s) originating from coronal holes. Fast solar wind can cause geomagnetic activity when it interacts with Earth\'s magnetosphere, even in the absence of coronal mass ejections. Fast streams typically last 2-4 days.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/solar-wind',
        'category' => 'Solar Phenomenon'
    ],
    'slow_solar_wind' => [
        'term' => 'Slow Solar Wind',
        'definition' => 'Low-speed solar wind streams (typically 300-400 km/s) originating from the Sun\'s equatorial regions and coronal streamers. Slow solar wind is denser than fast wind and is often associated with the heliospheric current sheet.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/solar-wind',
        'category' => 'Solar Phenomenon'
    ],
    'heliospheric_current_sheet' => [
        'term' => 'Heliospheric Current Sheet',
        'definition' => 'A wavy surface in the heliosphere that separates regions of opposite magnetic polarity in the solar wind. The current sheet is tilted relative to the solar equator and rotates with the Sun. Crossing the current sheet can cause changes in the interplanetary magnetic field orientation.',
        'link' => 'https://en.wikipedia.org/wiki/Heliospheric_current_sheet',
        'category' => 'Solar Phenomenon'
    ],
    'solar_wind_sector_boundary' => [
        'term' => 'Solar Wind Sector Boundary',
        'definition' => 'The boundary between regions of opposite magnetic polarity in the solar wind. Sector boundaries are associated with the heliospheric current sheet and can cause geomagnetic activity when Earth crosses them, especially when combined with high solar wind speeds.',
        'link' => 'https://www.swpc.noaa.gov',
        'category' => 'Solar Phenomenon'
    ],
    'magnetic_cloud' => [
        'term' => 'Magnetic Cloud',
        'definition' => 'A region of enhanced magnetic field strength and smooth rotation in the interplanetary medium, typically associated with coronal mass ejections. Magnetic clouds have a characteristic structure with strong, rotating magnetic fields and can cause intense geomagnetic storms when they impact Earth.',
        'link' => 'https://en.wikipedia.org/wiki/Magnetic_cloud',
        'category' => 'Solar Phenomenon'
    ],
    'co_rotating_interaction_region' => [
        'term' => 'Co-rotating Interaction Region (CIR)',
        'definition' => 'A region where fast solar wind from coronal holes catches up with slower wind ahead, creating compression and enhanced magnetic fields. CIRs can cause geomagnetic activity and are particularly effective when the fast wind stream is long-lasting and Earth is embedded in the interaction region.',
        'link' => 'https://en.wikipedia.org/wiki/Corotating_interaction_region',
        'category' => 'Solar Phenomenon'
    ],
    'solar_wind_shock' => [
        'term' => 'Solar Wind Shock',
        'definition' => 'A discontinuity in the solar wind where properties (density, velocity, temperature, magnetic field) change abruptly. Shocks can be driven by coronal mass ejections or form at the leading edge of fast solar wind streams. Shocks can compress Earth\'s magnetosphere and trigger geomagnetic activity.',
        'link' => 'https://en.wikipedia.org/wiki/Interplanetary_shock',
        'category' => 'Solar Phenomenon'
    ],
    'solar_wind_turbulence' => [
        'term' => 'Solar Wind Turbulence',
        'definition' => 'Irregular fluctuations in solar wind properties (velocity, density, magnetic field) caused by wave interactions and nonlinear processes. Turbulence affects the propagation of energetic particles and can influence how coronal mass ejections evolve as they travel through the heliosphere.',
        'link' => 'https://en.wikipedia.org/wiki/Solar_wind',
        'category' => 'Solar Phenomenon'
    ],
    'pickup_ions' => [
        'term' => 'Pickup Ions',
        'definition' => 'Ions from interstellar space or planetary atmospheres that are ionized and picked up by the solar wind. Pickup ions are accelerated by the solar wind\'s electric and magnetic fields and can affect the solar wind\'s dynamics and composition, particularly in the outer heliosphere.',
        'link' => 'https://en.wikipedia.org/wiki/Pickup_ion',
        'category' => 'Solar Phenomenon'
    ],
    'solar_wind_composition' => [
        'term' => 'Solar Wind Composition',
        'definition' => 'The elemental and ionic composition of the solar wind, which varies with solar wind type and source region. Fast wind from coronal holes has different composition than slow wind from streamers. Composition measurements help identify the solar wind\'s origin and understand solar processes.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/solar-wind',
        'category' => 'Solar Phenomenon'
    ],
    'subsolar_point' => [
        'term' => 'Subsolar Point',
        'definition' => 'The point on Earth\'s surface where the Sun is directly overhead (at 90° elevation). This point moves throughout the day as Earth rotates.',
        'link' => 'https://en.wikipedia.org/wiki/Subsolar_point',
        'category' => 'Astronomy'
    ],
    'sunspot' => [
        'term' => 'Sunspot',
        'definition' => 'A temporary dark region on the Sun\'s photosphere caused by intense magnetic activity. Sunspots are cooler than surrounding areas and are associated with solar flares and CMEs.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/sunspotssolar-cycle',
        'category' => 'Solar Feature'
    ],
    'photosphere' => [
        'term' => 'Photosphere',
        'definition' => 'The visible surface of the Sun, approximately 500 km thick with a temperature around 5,800 K. The photosphere is where sunspots appear and where most visible light is emitted. It marks the boundary between the Sun\'s interior and atmosphere.',
        'link' => 'https://en.wikipedia.org/wiki/Photosphere',
        'category' => 'Solar Feature'
    ],
    'chromosphere' => [
        'term' => 'Chromosphere',
        'definition' => 'A thin layer of the Sun\'s atmosphere above the photosphere, approximately 2,000 km thick. The chromosphere appears red during solar eclipses and has temperatures around 10,000 K. It is the source of many emission lines observed in solar spectra.',
        'link' => 'https://en.wikipedia.org/wiki/Chromosphere',
        'category' => 'Solar Feature'
    ],
    'corona' => [
        'term' => 'Corona',
        'definition' => 'The Sun\'s outermost atmosphere, extending millions of kilometers into space. The corona has temperatures exceeding 1 million K and is visible during total solar eclipses. Coronal mass ejections originate from the corona.',
        'link' => 'https://en.wikipedia.org/wiki/Stellar_corona',
        'category' => 'Solar Feature'
    ],
    'solar_limb' => [
        'term' => 'Solar Limb',
        'definition' => 'The edge or rim of the Sun\'s disk as seen from Earth. Observations of the solar limb are important for studying the chromosphere, corona, and phenomena like prominences that extend beyond the photosphere.',
        'link' => 'https://en.wikipedia.org/wiki/Limb_(astronomy)',
        'category' => 'Solar Feature'
    ],
    'faculae' => [
        'term' => 'Faculae',
        'definition' => 'Bright regions on the Sun\'s photosphere that appear brighter than surrounding areas. Faculae are associated with magnetic fields and are more visible near the solar limb. They contribute to solar irradiance variations.',
        'link' => 'https://en.wikipedia.org/wiki/Facula',
        'category' => 'Solar Feature'
    ],
    'granulation' => [
        'term' => 'Granulation',
        'definition' => 'A pattern of bright cells (granules) covering the Sun\'s photosphere, caused by convection. Each granule is about 1,000 km across and lasts 8-20 minutes. Granulation represents hot plasma rising from below the photosphere.',
        'link' => 'https://en.wikipedia.org/wiki/Granule_(solar_physics)',
        'category' => 'Solar Feature'
    ],
    'supergranulation' => [
        'term' => 'Supergranulation',
        'definition' => 'Large-scale convective cells on the Sun\'s surface, approximately 30,000 km across and lasting 1-2 days. Supergranulation is visible in velocity measurements and is associated with the network of magnetic field concentrations.',
        'link' => 'https://en.wikipedia.org/wiki/Supergranulation',
        'category' => 'Solar Feature'
    ],
    'solar_minimum' => [
        'term' => 'Solar Minimum',
        'definition' => 'The period of lowest solar activity in the 11-year solar cycle, characterized by few sunspots and minimal solar flares. Solar minimum typically lasts 1-2 years. The most recent solar minimum occurred in 2019-2020.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/sunspotssolar-cycle',
        'category' => 'Solar Feature'
    ],
    'solar_maximum' => [
        'term' => 'Solar Maximum',
        'definition' => 'The period of highest solar activity in the 11-year solar cycle, characterized by many sunspots, frequent solar flares, and coronal mass ejections. Solar maximum typically occurs 4-5 years after solar minimum. The next maximum is expected around 2024-2025.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/sunspotssolar-cycle',
        'category' => 'Solar Feature'
    ],
    'swpc' => [
        'term' => 'SWPC',
        'definition' => 'Space Weather Prediction Center - A division of NOAA that monitors and forecasts space weather events and their impacts on Earth and space-based systems.',
        'link' => 'https://www.swpc.noaa.gov',
        'category' => 'Organization'
    ],
    'usgs' => [
        'term' => 'USGS',
        'definition' => 'United States Geological Survey - A scientific agency that monitors earthquakes, volcanoes, and other geological hazards. Provides real-time earthquake data used in this dashboard.',
        'link' => 'https://en.wikipedia.org/wiki/United_States_Geological_Survey',
        'category' => 'Organization'
    ],
    'nasa' => [
        'term' => 'NASA',
        'definition' => 'National Aeronautics and Space Administration - The United States government agency responsible for the nation\'s civilian space program and aeronautics research. NASA operates numerous space weather monitoring missions including SDO, SOHO, ACE, and Parker Solar Probe.',
        'link' => 'https://www.nasa.gov',
        'category' => 'Organization'
    ],
    'esa' => [
        'term' => 'ESA',
        'definition' => 'European Space Agency - An intergovernmental organization dedicated to space exploration. ESA operates missions including SOHO, Solar Orbiter, Cluster, and PROBA-2 that contribute to space weather monitoring and research.',
        'link' => 'https://www.esa.int',
        'category' => 'Organization'
    ],
    'noaa' => [
        'term' => 'NOAA',
        'definition' => 'National Oceanic and Atmospheric Administration - A U.S. federal agency that monitors weather, climate, oceans, and space weather. NOAA operates the Space Weather Prediction Center (SWPC) and GOES satellites.',
        'link' => 'https://www.noaa.gov',
        'category' => 'Organization'
    ],
    'gfz' => [
        'term' => 'GFZ',
        'definition' => 'German Research Centre for Geosciences (Helmholtz Centre Potsdam) - A research institution that operates geomagnetic observatories and provides Kp index data. GFZ maintains one of the longest continuous records of geomagnetic activity.',
        'link' => 'https://www.gfz-potsdam.de',
        'category' => 'Organization'
    ],
    'jaxa' => [
        'term' => 'JAXA',
        'definition' => 'Japan Aerospace Exploration Agency - The national aerospace and space agency of Japan. JAXA operates the Hinode solar observatory and contributes to international space weather monitoring efforts.',
        'link' => 'https://global.jaxa.jp',
        'category' => 'Organization'
    ],
    'csa' => [
        'term' => 'CSA',
        'definition' => 'Canadian Space Agency - Canada\'s national space agency that contributes to space weather research and monitoring. CSA provides ground-based magnetometer data and supports space weather forecasting.',
        'link' => 'https://www.asc-csa.gc.ca',
        'category' => 'Organization'
    ],
    'ips' => [
        'term' => 'IPS',
        'definition' => 'Australian Space Weather Services (formerly Ionospheric Prediction Service) - Australia\'s space weather forecasting service that monitors solar activity and provides forecasts for the Asia-Pacific region.',
        'link' => 'https://www.sws.bom.gov.au',
        'category' => 'Organization'
    ],
    'met_office' => [
        'term' => 'Met Office',
        'definition' => 'Met Office Space Weather Operations Centre - The UK\'s national space weather service that provides forecasts and warnings for space weather events affecting the UK and Europe.',
        'link' => 'https://www.metoffice.gov.uk',
        'category' => 'Organization'
    ],
    'nso' => [
        'term' => 'NSO',
        'definition' => 'National Solar Observatory - A U.S. research facility that operates ground-based solar telescopes including the Daniel K. Inouye Solar Telescope (DKIST). NSO provides high-resolution solar observations and data.',
        'link' => 'https://nso.edu',
        'category' => 'Organization'
    ],
    'aas' => [
        'term' => 'AAS',
        'definition' => 'American Astronomical Society - The major organization of professional astronomers in North America. AAS publishes research on solar physics and space weather through its journals and meetings.',
        'link' => 'https://aas.org',
        'category' => 'Organization'
    ],
    'agu' => [
        'term' => 'AGU',
        'definition' => 'American Geophysical Union - An international scientific organization focused on Earth and space sciences. AGU publishes research on space weather and geomagnetism and hosts major scientific conferences.',
        'link' => 'https://www.agu.org',
        'category' => 'Organization'
    ],
    'eida' => [
        'term' => 'EIDA',
        'definition' => 'European Integrated Data Archive - A distributed data center infrastructure that provides access to seismological and geophysical data from European observatories. EIDA includes earthquake data used in space weather correlation studies.',
        'link' => 'https://www.orfeus-eu.org/data/eida',
        'category' => 'Organization'
    ],
    'isc' => [
        'term' => 'ISC',
        'definition' => 'International Seismological Centre - A non-governmental organization that collects and analyzes global earthquake data. ISC maintains the definitive global earthquake catalog used in research and monitoring.',
        'link' => 'https://www.isc.ac.uk',
        'category' => 'Organization'
    ],
    'usnrc' => [
        'term' => 'USNRC',
        'definition' => 'U.S. Nuclear Regulatory Commission - A government agency that regulates nuclear power plants. USNRC monitors space weather events that could affect nuclear facility operations and electrical grid stability.',
        'link' => 'https://www.nrc.gov',
        'category' => 'Organization'
    ],
    'fema' => [
        'term' => 'FEMA',
        'definition' => 'Federal Emergency Management Agency - A U.S. agency that coordinates disaster response. FEMA works with NOAA/SWPC to prepare for and respond to severe space weather events that could impact critical infrastructure.',
        'link' => 'https://www.fema.gov',
        'category' => 'Organization'
    ],
    'itu' => [
        'term' => 'ITU',
        'definition' => 'International Telecommunication Union - A United Nations agency that coordinates global telecommunications. ITU addresses space weather impacts on radio communications and satellite systems.',
        'link' => 'https://www.itu.int',
        'category' => 'Organization'
    ],
    'wmo' => [
        'term' => 'WMO',
        'definition' => 'World Meteorological Organization - A specialized agency of the United Nations that coordinates international weather, climate, and space weather activities. WMO facilitates global space weather monitoring and forecasting.',
        'link' => 'https://public.wmo.int',
        'category' => 'Organization'
    ],
    'xrs' => [
        'term' => 'XRS',
        'definition' => 'X-Ray Sensor - An instrument on GOES satellites that measures solar X-ray flux in two wavelength bands. Used to detect and classify solar flares.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/x-ray-flare',
        'category' => 'Instrument'
    ],
    'aia' => [
        'term' => 'AIA',
        'definition' => 'Atmospheric Imaging Assembly - An instrument on NASA\'s Solar Dynamics Observatory (SDO) that images the Sun in 10 extreme ultraviolet and visible wavelengths. AIA provides high-resolution, full-disk images of the solar atmosphere every 12 seconds.',
        'link' => 'https://en.wikipedia.org/wiki/Atmospheric_Imaging_Assembly',
        'category' => 'Instrument'
    ],
    'eve' => [
        'term' => 'EVE',
        'definition' => 'Extreme Ultraviolet Variability Experiment - An instrument on SDO that measures solar extreme ultraviolet (EUV) irradiance with high spectral resolution. EVE monitors the Sun\'s EUV output, which drives ionospheric variability.',
        'link' => 'https://en.wikipedia.org/wiki/Extreme_ultraviolet_variability_experiment',
        'category' => 'Instrument'
    ],
    'magnetometer' => [
        'term' => 'Magnetometer',
        'definition' => 'An instrument that measures the strength and direction of magnetic fields. Space-based magnetometers on satellites like GOES, DSCOVR, and Wind monitor the interplanetary magnetic field (IMF) and Earth\'s magnetosphere. Ground-based magnetometers measure geomagnetic activity.',
        'link' => 'https://en.wikipedia.org/wiki/Magnetometer',
        'category' => 'Instrument'
    ],
    'plasma_detector' => [
        'term' => 'Plasma Detector',
        'definition' => 'Instruments that measure the properties of plasma (ionized gas) including density, temperature, velocity, and composition. Plasma detectors on satellites like ACE, DSCOVR, and Wind monitor solar wind particles and provide critical space weather data.',
        'link' => 'https://en.wikipedia.org/wiki/Plasma_detector',
        'category' => 'Instrument'
    ],
    'particle_detector' => [
        'term' => 'Particle Detector',
        'definition' => 'Instruments that detect and measure energetic particles (protons, electrons, ions) in space. Particle detectors on GOES satellites measure proton and electron flux, providing data for radiation storm monitoring and forecasting.',
        'link' => 'https://en.wikipedia.org/wiki/Particle_detector',
        'category' => 'Instrument'
    ],
    'spectrometer' => [
        'term' => 'Spectrometer',
        'definition' => 'An instrument that measures the intensity of light at different wavelengths, producing a spectrum. Solar spectrometers like EVE on SDO and instruments on IRIS analyze the Sun\'s emission to study solar activity and composition.',
        'link' => 'https://en.wikipedia.org/wiki/Spectrometer',
        'category' => 'Instrument'
    ],
    'helioseismometer' => [
        'term' => 'Helioseismometer',
        'definition' => 'An instrument that measures solar oscillations (helioseismology) to study the Sun\'s interior structure. The Helioseismic and Magnetic Imager (HMI) on SDO uses helioseismology to map the Sun\'s internal dynamics and magnetic fields.',
        'link' => 'https://en.wikipedia.org/wiki/Helioseismology',
        'category' => 'Instrument'
    ],
    'radio_receiver' => [
        'term' => 'Radio Receiver',
        'definition' => 'Instruments that detect and measure radio emissions from the Sun. Radio receivers monitor solar radio bursts, which can indicate solar flares and coronal mass ejections. Ground-based radio telescopes provide complementary data to space-based observations.',
        'link' => 'https://en.wikipedia.org/wiki/Radio_telescope',
        'category' => 'Instrument'
    ],
    'photometer' => [
        'term' => 'Photometer',
        'definition' => 'An instrument that measures the intensity of light. Solar photometers on various missions measure solar irradiance at different wavelengths, providing data on solar activity and its variations over the solar cycle.',
        'link' => 'https://en.wikipedia.org/wiki/Photometer',
        'category' => 'Instrument'
    ],
    'doppler_imager' => [
        'term' => 'Doppler Imager',
        'definition' => 'An instrument that uses the Doppler effect to measure velocities in the solar atmosphere. The Michelson Doppler Imager (MDI) on SOHO and HMI on SDO use Doppler imaging to study solar oscillations and surface flows.',
        'link' => 'https://en.wikipedia.org/wiki/Michelson_Doppler_Imager',
        'category' => 'Instrument'
    ],
    'polarimeter' => [
        'term' => 'Polarimeter',
        'definition' => 'An instrument that measures the polarization of light. Solar polarimeters study magnetic fields in the solar atmosphere by measuring how light is polarized by magnetic fields. HMI on SDO includes polarimetric capabilities.',
        'link' => 'https://en.wikipedia.org/wiki/Polarimeter',
        'category' => 'Instrument'
    ],
    'active_region' => [
        'term' => 'Active Region (AR)',
        'definition' => 'An area on the Sun\'s surface with strong magnetic fields, often associated with sunspots. Active regions are numbered sequentially (e.g., AR 14274) and are the primary sources of solar flares and coronal mass ejections.',
        'link' => 'https://en.wikipedia.org/wiki/Active_region',
        'category' => 'Solar Feature'
    ],
    'ar' => [
        'term' => 'AR',
        'definition' => 'Active Region - An area on the Sun\'s surface with strong magnetic fields, often associated with sunspots. Active regions are numbered sequentially (e.g., AR 14274) and are the primary sources of solar flares and coronal mass ejections.',
        'link' => 'https://en.wikipedia.org/wiki/Active_region',
        'category' => 'Solar Feature'
    ],
    'flare_intensity' => [
        'term' => 'Solar Flare Intensity',
        'definition' => 'Solar flares are classified by their X-ray brightness: X-class (≥10⁻⁴ W/m², strongest), M-class (10⁻⁵ to 10⁻⁴), C-class (10⁻⁶ to 10⁻⁵), B-class (10⁻⁷ to 10⁻⁶), and A-class (<10⁻⁷, weakest). Each class has subdivisions 1-9 (e.g., M5.2). X and M flares can affect Earth.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/solar-flares-radio-blackouts',
        'category' => 'Solar Event'
    ],
    'flares' => [
        'term' => 'Flares',
        'definition' => 'Solar flares - Sudden flashes of increased brightness on the Sun. Classified as A, B, C, M, and X (strongest). M and X flares can affect Earth\'s atmosphere and communications. Common values: C-class (minor), M-class (moderate, can cause radio blackouts), X-class (strong, can cause widespread radio blackouts and radiation storms).',
        'link' => 'https://www.swpc.noaa.gov/phenomena/solar-flares-radio-blackouts',
        'category' => 'Solar Event'
    ],
    'radiation_storm' => [
        'term' => 'Radiation Storm',
        'definition' => 'An increase in energetic particles (protons) in Earth\'s radiation belts caused by solar activity. Classified as S1 (minor), S2 (moderate), S3 (strong), S4 (severe), S5 (extreme). S3 and above can affect satellites and high-altitude aircraft. Common values: S0 (no storm), S1-S2 (minor effects), S3+ (significant impacts).',
        'link' => 'https://www.swpc.noaa.gov/phenomena/solar-radiation-storm',
        'category' => 'Space Weather'
    ],
    'storm_levels' => [
        'term' => 'Storm Levels',
        'definition' => 'Radiation storm levels (S-scale) measure energetic particle flux. S0 (no storm), S1 (minor, >10 MeV flux >10), S2 (moderate, >100), S3 (strong, >1000), S4 (severe, >10000), S5 (extreme, >100000). Higher levels can affect satellites, high-altitude aircraft, and astronauts.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/solar-radiation-storm',
        'category' => 'Space Weather'
    ],
    'magnitude' => [
        'term' => 'Magnitude',
        'definition' => 'Earthquake magnitude measures the energy released. Common values: <3.0 (usually not felt), 3.0-3.9 (minor, often felt), 4.0-4.9 (light, noticeable shaking), 5.0-5.9 (moderate, can cause damage), 6.0-6.9 (strong, significant damage), 7.0+ (major, severe damage). Each whole number increase represents ~32x more energy.',
        'link' => 'https://en.wikipedia.org/wiki/Richter_magnitude_scale',
        'category' => 'Seismology'
    ],
    'richter_scale' => [
        'term' => 'Richter Scale',
        'definition' => 'A logarithmic scale for measuring earthquake magnitude, developed by Charles Richter in 1935. The Richter scale is based on the amplitude of seismic waves recorded by seismographs. Each whole number increase represents approximately 10x more ground motion and 32x more energy.',
        'link' => 'https://en.wikipedia.org/wiki/Richter_magnitude_scale',
        'category' => 'Seismology'
    ],
    'moment_magnitude' => [
        'term' => 'Moment Magnitude',
        'definition' => 'A measure of earthquake size based on the seismic moment, which accounts for the area of fault rupture, average slip, and rock rigidity. Moment magnitude (Mw) is the preferred scale for large earthquakes and is more accurate than the Richter scale for events above M6.',
        'link' => 'https://en.wikipedia.org/wiki/Moment_magnitude_scale',
        'category' => 'Seismology'
    ],
    'epicenter' => [
        'term' => 'Epicenter',
        'definition' => 'The point on Earth\'s surface directly above the hypocenter (focus) where an earthquake originates. The epicenter is determined from seismic wave arrival times at multiple stations and is typically reported as latitude and longitude coordinates.',
        'link' => 'https://en.wikipedia.org/wiki/Epicenter',
        'category' => 'Seismology'
    ],
    'hypocenter' => [
        'term' => 'Hypocenter',
        'definition' => 'The actual location where an earthquake rupture begins, also called the focus. The hypocenter is specified by latitude, longitude, and depth. Shallow earthquakes (<70 km) typically cause more damage than deep earthquakes.',
        'link' => 'https://en.wikipedia.org/wiki/Hypocenter',
        'category' => 'Seismology'
    ],
    'seismograph' => [
        'term' => 'Seismograph',
        'definition' => 'An instrument that measures and records ground motion from earthquakes and other seismic sources. Modern seismographs use digital sensors and provide data used to determine earthquake location, magnitude, and source characteristics.',
        'link' => 'https://en.wikipedia.org/wiki/Seismometer',
        'category' => 'Seismology'
    ],
    'p_wave' => [
        'term' => 'P-Wave',
        'definition' => 'Primary wave - the fastest seismic wave that travels through Earth\'s interior. P-waves are compressional waves that can travel through solids, liquids, and gases. P-waves arrive first at seismographs and are used to locate earthquakes.',
        'link' => 'https://en.wikipedia.org/wiki/P-wave',
        'category' => 'Seismology'
    ],
    's_wave' => [
        'term' => 'S-Wave',
        'definition' => 'Secondary wave - a slower seismic wave that travels through Earth\'s interior. S-waves are shear waves that can only travel through solids. The time difference between P and S wave arrivals is used to determine earthquake distance.',
        'link' => 'https://en.wikipedia.org/wiki/S-wave',
        'category' => 'Seismology'
    ],
    'fault' => [
        'term' => 'Fault',
        'definition' => 'A fracture in Earth\'s crust where blocks of rock have moved relative to each other. Earthquakes occur when stress overcomes friction along faults, causing sudden slip. Major fault types include strike-slip, normal, and reverse (thrust) faults.',
        'link' => 'https://en.wikipedia.org/wiki/Fault_(geology)',
        'category' => 'Seismology'
    ],
    'aftershock' => [
        'term' => 'Aftershock',
        'definition' => 'A smaller earthquake that follows a larger mainshock in the same region. Aftershocks occur as the crust adjusts to the stress changes from the main earthquake. Aftershock sequences can last days, weeks, or months depending on the mainshock size.',
        'link' => 'https://en.wikipedia.org/wiki/Aftershock',
        'category' => 'Seismology'
    ],
    'alert' => [
        'term' => 'Alert',
        'definition' => 'USGS earthquake alert level indicating the potential impact. GREEN: Low impact, minimal damage expected. YELLOW: Moderate impact, some damage possible. ORANGE: Significant impact, substantial damage possible. RED: Severe impact, major damage expected. The alert level is based on estimated population exposure and shaking intensity.',
        'link' => 'https://earthquake.usgs.gov/data/pager/',
        'category' => 'Seismology'
    ],
    'significance' => [
        'term' => 'Significance',
        'definition' => 'USGS earthquake significance value (0-1000) indicating the event\'s importance based on magnitude, location, population exposure, and historical context. Higher values indicate more significant events. Values above 600 are considered significant, above 700 are major events, and above 800 are exceptional events that may have widespread impact.',
        'link' => 'https://earthquake.usgs.gov/earthquakes/eventpage/',
        'category' => 'Seismology'
    ],
    // Comet and astronomical terms
    'perihelion_distance' => [
        'term' => 'Perihelion Distance',
        'definition' => 'The closest distance a comet or planet reaches to the Sun in its orbit, measured in astronomical units (AU). One AU equals the average Earth-Sun distance (149.6 million km). Smaller perihelion distances mean the object gets very close to the Sun.',
        'link' => 'https://en.wikipedia.org/wiki/Perihelion_and_aphelion',
        'category' => 'Astronomy'
    ],
    'perihelion_time' => [
        'term' => 'Perihelion Time',
        'definition' => 'The date and time when a comet or planet reaches its closest point to the Sun (perihelion) in its orbital period. This is when comets are typically brightest and most active.',
        'link' => 'https://en.wikipedia.org/wiki/Perihelion_and_aphelion',
        'category' => 'Astronomy'
    ],
    'orbital_period' => [
        'term' => 'Orbital Period',
        'definition' => 'The time it takes for a comet or planet to complete one full orbit around the Sun, measured in years. Short-period comets (<200 years) return frequently, while long-period comets may take thousands or millions of years.',
        'link' => 'https://en.wikipedia.org/wiki/Orbital_period',
        'category' => 'Astronomy'
    ],
    'eccentricity' => [
        'term' => 'Eccentricity',
        'definition' => 'A measure of how elliptical (non-circular) an orbit is. Values range from 0 (perfect circle) to just under 1 (highly elliptical). Comets typically have eccentricities close to 1, creating very elongated orbits. Values >0.98 indicate highly elongated paths.',
        'link' => 'https://en.wikipedia.org/wiki/Orbital_eccentricity',
        'category' => 'Astronomy'
    ],
    'inclination' => [
        'term' => 'Inclination',
        'definition' => 'The angle between the orbital plane of a comet or planet and the ecliptic plane (Earth\'s orbital plane), measured in degrees. Values range from 0° (same plane as Earth) to 180° (retrograde orbit). Higher inclinations indicate orbits tilted relative to the solar system.',
        'link' => 'https://en.wikipedia.org/wiki/Orbital_inclination',
        'category' => 'Astronomy'
    ],
    'semi_major_axis' => [
        'term' => 'Semi-Major Axis',
        'definition' => 'Half the longest diameter of an elliptical orbit, measured in astronomical units (AU). This determines the size of the orbit and, combined with eccentricity, defines the orbital shape. Larger values indicate more distant orbits.',
        'link' => 'https://en.wikipedia.org/wiki/Semi-major_and_semi-minor_axes',
        'category' => 'Astronomy'
    ],
    'argument_of_perihelion' => [
        'term' => 'Argument of Perihelion',
        'definition' => 'The angle, measured in degrees, between the ascending node and the perihelion point in the orbital plane. This describes the orientation of the orbit and determines where along the orbit the closest approach to the Sun occurs.',
        'link' => 'https://en.wikipedia.org/wiki/Argument_of_periapsis',
        'category' => 'Astronomy'
    ],
    'longitude_ascending_node' => [
        'term' => 'Longitude of Ascending Node',
        'definition' => 'The angle, measured in degrees, between the reference direction (usually the vernal equinox) and the ascending node, where the orbit crosses the ecliptic plane going northward. Describes the orientation of the orbital plane in space.',
        'link' => 'https://en.wikipedia.org/wiki/Longitude_of_the_ascending_node',
        'category' => 'Astronomy'
    ],
    'slope_parameter' => [
        'term' => 'Slope Parameter',
        'definition' => 'A parameter (denoted as n or G) used in the standard magnitude formula for comets. It describes how the comet\'s brightness changes with distance from the Sun. Typical values range from 2 to 10, with higher values indicating faster brightness changes.',
        'link' => 'https://en.wikipedia.org/wiki/Comet#Magnitudes',
        'category' => 'Astronomy'
    ],
    'epoch' => [
        'term' => 'Epoch',
        'definition' => 'The reference date for which orbital elements are calculated. Orbital elements change over time due to gravitational perturbations, so they are specified for a particular epoch (date). Typically given in Julian Day format or calendar date.',
        'link' => 'https://en.wikipedia.org/wiki/Epoch_(astronomy)',
        'category' => 'Astronomy'
    ],
    'ephemeris' => [
        'term' => 'Ephemeris',
        'definition' => 'A table of predicted positions and properties of a celestial object (like a comet) over time, including coordinates (RA, Dec), distance, magnitude, and other observational data. Ephemerides help observers locate objects in the sky.',
        'link' => 'https://en.wikipedia.org/wiki/Ephemeris',
        'category' => 'Astronomy'
    ],
    'ra' => [
        'term' => 'Right Ascension (RA)',
        'definition' => 'The celestial equivalent of longitude, measured eastward from the vernal equinox along the celestial equator. Expressed in hours (0-24h) or degrees (0-360°). One hour equals 15 degrees. Used with declination to locate objects in the sky.',
        'link' => 'https://en.wikipedia.org/wiki/Right_ascension',
        'category' => 'Astronomy'
    ],
    'dec' => [
        'term' => 'Declination (Dec)',
        'definition' => 'The celestial equivalent of latitude, measuring how far north or south an object is from the celestial equator. Measured in degrees from -90° (south celestial pole) to +90° (north celestial pole). Used with right ascension to locate objects.',
        'link' => 'https://en.wikipedia.org/wiki/Declination',
        'category' => 'Astronomy'
    ],
    'distance' => [
        'term' => 'Distance from Earth',
        'definition' => 'The linear distance between Earth and a celestial object, typically measured in astronomical units (AU) or kilometers. One AU equals approximately 149.6 million km (93 million miles), the average Earth-Sun distance.',
        'link' => 'https://en.wikipedia.org/wiki/Astronomical_unit',
        'category' => 'Astronomy'
    ],
    'au' => [
        'term' => 'AU (Astronomical Unit)',
        'definition' => 'Astronomical Unit - A unit of distance equal to the average distance between Earth and the Sun, approximately 149.6 million kilometers (93 million miles). Used for measuring distances within the solar system.',
        'link' => 'https://en.wikipedia.org/wiki/Astronomical_unit',
        'category' => 'Astronomy'
    ],
    'years' => [
        'term' => 'Years',
        'definition' => 'A unit of time equal to one complete orbit of Earth around the Sun, approximately 365.25 days. Used to measure orbital periods of comets and planets.',
        'link' => 'https://en.wikipedia.org/wiki/Year',
        'category' => 'Astronomy'
    ],
    'current_position' => [
        'term' => 'Current Position',
        'definition' => 'The present-day sky coordinates (Right Ascension and Declination) of a celestial object as observed from Earth. These coordinates change over time as the object moves through its orbit.',
        'link' => 'https://en.wikipedia.org/wiki/Celestial_coordinate_system',
        'category' => 'Astronomy'
    ],
    'apparent_magnitude' => [
        'term' => 'Apparent Magnitude',
        'definition' => 'A measure of the brightness of a celestial object as seen from Earth. Lower numbers indicate brighter objects. The brightest stars are around magnitude 0-1, while the faintest objects visible to the naked eye are around magnitude 6. Each whole number represents a brightness difference of about 2.5×. Negative magnitudes indicate very bright objects (e.g., Sun: -26.7, Venus: -4.6).',
        'link' => 'https://en.wikipedia.org/wiki/Apparent_magnitude',
        'category' => 'Astronomy'
    ],
    'illumination' => [
        'term' => 'Illumination',
        'definition' => 'The percentage of the Moon\'s visible disk that is illuminated by sunlight, ranging from 0% (New Moon) to 100% (Full Moon). Moon phases are determined by the angle between the Sun, Earth, and Moon. Illumination affects visibility and brightness of the Moon.',
        'link' => 'https://en.wikipedia.org/wiki/Lunar_phase',
        'category' => 'Astronomy'
    ],
    'constellation' => [
        'term' => 'Constellation',
        'definition' => 'A group of stars that form a recognizable pattern in the night sky, often named after mythological figures, animals, or objects. The International Astronomical Union recognizes 88 official constellations. Constellations help astronomers locate celestial objects and are used as reference points in the sky.',
        'link' => 'https://en.wikipedia.org/wiki/Constellation',
        'category' => 'Astronomy'
    ],
    'altitude' => [
        'term' => 'Altitude',
        'definition' => 'The angular height of a celestial object above the horizon, measured in degrees from 0° (on the horizon) to 90° (directly overhead, called the zenith). Objects with higher altitude are easier to observe as they are above atmospheric distortion and light pollution near the horizon.',
        'link' => 'https://en.wikipedia.org/wiki/Horizon_coordinate_system',
        'category' => 'Astronomy'
    ],
    // SWPC Products and Models
    'ccor' => [
        'term' => 'CCOR',
        'definition' => 'Compact Coronagraph - A space-based coronagraph instrument that creates an artificial eclipse to observe the Sun\'s corona and detect coronal mass ejections (CMEs). CCOR-1 is an experimental coronagraph providing real-time solar observations.',
        'link' => 'https://www.swpc.noaa.gov/products/ccor-1-coronagraph-experimental',
        'category' => 'Instrument'
    ],
    'coronagraph' => [
        'term' => 'Coronagraph',
        'definition' => 'An instrument that creates an artificial eclipse by blocking the bright disk of the Sun, allowing observation of the fainter corona. Used to detect coronal mass ejections (CMEs) and study solar activity. Examples include LASCO, CCOR, and ground-based coronagraphs.',
        'link' => 'https://en.wikipedia.org/wiki/Coronagraph',
        'category' => 'Instrument'
    ],
    'ctipe' => [
        'term' => 'CTIPE',
        'definition' => 'Coupled Thermosphere Ionosphere Plasmasphere Electrodynamics - A physics-based model that predicts ionospheric conditions including Total Electron Content (TEC). Used for space weather forecasting and understanding ionospheric disturbances.',
        'link' => 'https://www.swpc.noaa.gov/products/ctipe-total-electron-content-forecast',
        'category' => 'Model'
    ],
    'gipsy' => [
        'term' => 'GIPSY',
        'definition' => 'Global Ionosphere Plasmasphere System - A model that simulates the global ionosphere and plasmasphere, predicting electron density, TEC, and other ionospheric parameters. GIPSY is used for space weather forecasting and GPS impact assessment.',
        'link' => 'https://www.swpc.noaa.gov',
        'category' => 'Model'
    ],
    'iri' => [
        'term' => 'IRI',
        'definition' => 'International Reference Ionosphere - An empirical model of the ionosphere that provides electron density, ion composition, and temperature profiles. IRI is widely used for ionospheric research, radio propagation predictions, and space weather applications.',
        'link' => 'https://irimodel.org',
        'category' => 'Model'
    ],
    'nequick' => [
        'term' => 'NeQuick',
        'definition' => 'A three-dimensional, time-dependent ionospheric electron density model developed by the International Telecommunication Union (ITU). NeQuick is used for single-frequency GPS positioning corrections and ionospheric delay predictions.',
        'link' => 'https://www.itu.int/en/ITU-R/study-groups/rsg3/Pages/ionosphere/nequick.aspx',
        'category' => 'Model'
    ],
    'igrf' => [
        'term' => 'IGRF',
        'definition' => 'International Geomagnetic Reference Field - A mathematical model of Earth\'s main magnetic field, updated every 5 years. IGRF provides the background magnetic field used in space weather models and geomagnetic navigation systems.',
        'link' => 'https://www.ngdc.noaa.gov/IAGA/vmod/igrf.html',
        'category' => 'Model'
    ],
    'ts07d' => [
        'term' => 'TS07D',
        'definition' => 'Tsyganenko-Sitnov Model - A data-based model of Earth\'s magnetosphere that describes the magnetic field configuration under different solar wind and IMF conditions. TS07D is used to understand magnetospheric dynamics and predict geomagnetic activity.',
        'link' => 'https://en.wikipedia.org/wiki/Tsyganenko_models',
        'category' => 'Model'
    ],
    'rbm' => [
        'term' => 'RBM',
        'definition' => 'Radiation Belt Model - Models that predict the flux of energetic particles in Earth\'s radiation belts. RBMs are used to assess radiation hazards for satellites and astronauts and to understand how radiation belts respond to space weather.',
        'link' => 'https://www.swpc.noaa.gov',
        'category' => 'Model'
    ],
    'sami3' => [
        'term' => 'SAMI3',
        'definition' => 'Sami3 is Another Model of the Ionosphere - A physics-based model that simulates the ionosphere and plasmasphere from 85 km to 20,000 km altitude. SAMI3 predicts electron and ion densities, temperatures, and velocities for space weather applications.',
        'link' => 'https://www.swpc.noaa.gov',
        'category' => 'Model'
    ],
    'tec' => [
        'term' => 'TEC (Total Electron Content)',
        'definition' => 'Total Electron Content - A measure of the total number of free electrons in a column of the ionosphere, typically measured in TEC units (1 TECU = 10¹⁶ electrons/m²). Higher TEC values can affect GPS signals and radio communications. Typical values: 0-50 TECU (quiet), 50-100 TECU (moderate), >100 TECU (disturbed).',
        'link' => 'https://www.swpc.noaa.gov/phenomena/total-electron-content',
        'category' => 'Ionosphere'
    ],
    'd_region' => [
        'term' => 'D-Region',
        'definition' => 'The lowest layer of the ionosphere, located at 60-90 km altitude. The D-region is weakly ionized and absorbs high-frequency radio waves, especially during solar flares. D-region absorption causes radio blackouts on the sunlit side of Earth.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/ionosphere',
        'category' => 'Ionosphere'
    ],
    'e_region' => [
        'term' => 'E-Region',
        'definition' => 'The middle layer of the ionosphere, located at 90-150 km altitude. The E-region reflects medium-frequency radio waves and is most dense during daytime. Sporadic E layers can form, affecting radio propagation.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/ionosphere',
        'category' => 'Ionosphere'
    ],
    'f_region' => [
        'term' => 'F-Region',
        'definition' => 'The highest and most dense layer of the ionosphere, located above 150 km. The F-region splits into F1 (150-200 km) and F2 (200-1000+ km) layers during daytime. The F-region reflects high-frequency radio waves and is critical for long-distance communications.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/ionosphere',
        'category' => 'Ionosphere'
    ],
    'fof2' => [
        'term' => 'foF2',
        'definition' => 'The critical frequency of the F2 layer - the highest frequency that can be reflected by the F2 region of the ionosphere. foF2 is a key parameter for HF radio propagation and varies with solar activity, time of day, and location.',
        'link' => 'https://en.wikipedia.org/wiki/Critical_frequency',
        'category' => 'Ionosphere'
    ],
    'spread_f' => [
        'term' => 'Spread F',
        'definition' => 'Irregularities in the F-region of the ionosphere that cause radio signals to spread in frequency. Spread F is common in equatorial and polar regions and can degrade GPS accuracy and HF radio communications, especially during geomagnetic storms.',
        'link' => 'https://en.wikipedia.org/wiki/Spread_F',
        'category' => 'Ionosphere'
    ],
    'ionospheric_storm' => [
        'term' => 'Ionospheric Storm',
        'definition' => 'A disturbance in the ionosphere caused by geomagnetic storms. Ionospheric storms can cause TEC variations, spread F, and changes in radio propagation. Effects are most pronounced at high and low latitudes.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/ionosphere',
        'category' => 'Ionosphere'
    ],
    'plasma_frequency' => [
        'term' => 'Plasma Frequency',
        'definition' => 'The natural frequency at which plasma electrons oscillate. The plasma frequency determines which radio frequencies can propagate through the ionosphere. Frequencies below the plasma frequency are reflected, while higher frequencies pass through.',
        'link' => 'https://en.wikipedia.org/wiki/Plasma_oscillation',
        'category' => 'Ionosphere'
    ],
    'hmf2' => [
        'term' => 'hmF2',
        'definition' => 'The height of maximum electron density in the F2 layer of the ionosphere. hmF2 typically ranges from 250-400 km and varies with solar activity, time of day, and geomagnetic conditions. Higher hmF2 values can extend HF radio propagation ranges.',
        'link' => 'https://en.wikipedia.org/wiki/F_region',
        'category' => 'Ionosphere'
    ],
    'ionosonde' => [
        'term' => 'Ionosonde',
        'definition' => 'A ground-based instrument that transmits radio pulses vertically and measures their reflection from the ionosphere. Ionosondes provide data on ionospheric structure, including critical frequencies and layer heights, used for HF radio propagation predictions.',
        'link' => 'https://en.wikipedia.org/wiki/Ionosonde',
        'category' => 'Ionosphere'
    ],
    'suvi' => [
        'term' => 'SUVI',
        'definition' => 'Solar Ultraviolet Imager - An instrument on GOES satellites that images the Sun in extreme ultraviolet wavelengths (94Å, 131Å, 171Å, 195Å, 284Å, 304Å). Provides real-time monitoring of solar activity, flares, and coronal mass ejections.',
        'link' => 'https://www.swpc.noaa.gov/products/goes-solar-ultraviolet-imager-suvi',
        'category' => 'Instrument'
    ],
    'enlil' => [
        'term' => 'ENLIL',
        'definition' => 'A 3D magnetohydrodynamic (MHD) model that simulates the propagation of coronal mass ejections (CMEs) and solar wind through the heliosphere. Named after the Sumerian god of wind. Provides forecasts of when CMEs will reach Earth and their expected impact.',
        'link' => 'https://www.swpc.noaa.gov/products/wsa-enlil-solar-wind-prediction',
        'category' => 'Model'
    ],
    'geospace' => [
        'term' => 'Geospace',
        'definition' => 'The region of space surrounding Earth, including the magnetosphere, ionosphere, and upper atmosphere. Geospace models predict how solar wind and space weather events affect Earth\'s magnetic field and ionosphere.',
        'link' => 'https://www.swpc.noaa.gov/products/geospace-ground-magnetic-perturbation-maps',
        'category' => 'Space Weather'
    ],
    'magnetosphere' => [
        'term' => 'Magnetosphere',
        'definition' => 'The region around Earth dominated by its magnetic field, extending from about 60,000 km to several million km into space. The magnetosphere protects Earth from solar wind and cosmic rays. During geomagnetic storms, the magnetosphere can be compressed and distorted.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/earths-magnetosphere',
        'category' => 'Space Weather'
    ],
    'geoelectric' => [
        'term' => 'Geoelectric Field',
        'definition' => 'Electric fields induced in Earth\'s surface by geomagnetic disturbances. During geomagnetic storms, rapid changes in the magnetic field create geoelectric fields that can induce currents in power grids, pipelines, and other conductive infrastructure. Measured in volts per kilometer (V/km).',
        'link' => 'https://www.swpc.noaa.gov/products/geoelectric-field-models-1-minute',
        'category' => 'Space Weather'
    ],
    'wam' => [
        'term' => 'WAM-IPE',
        'definition' => 'Whole Atmosphere Model - Ionosphere Plasmasphere Electrodynamics - A comprehensive model that simulates the entire atmosphere from the ground to the plasmasphere, including ionospheric conditions, neutral winds, and plasma dynamics. Used for space weather forecasting.',
        'link' => 'https://www.swpc.noaa.gov/products/wam-ipe',
        'category' => 'Model'
    ],
    'glotec' => [
        'term' => 'GLOTEC',
        'definition' => 'Global Total Electron Content - A model that provides global maps of ionospheric Total Electron Content (TEC). Used to predict GPS signal delays and ionospheric disturbances affecting radio communications and navigation systems.',
        'link' => 'https://www.swpc.noaa.gov/products/glotec',
        'category' => 'Model'
    ],
    'drap' => [
        'term' => 'DRAP',
        'definition' => 'D-Region Absorption Predictions - A model that forecasts radio wave absorption in the D-region of the ionosphere (60-90 km altitude). High absorption can cause radio blackouts, especially at high frequencies. Used to predict communication disruptions.',
        'link' => 'https://www.swpc.noaa.gov/products/d-region-absorption-predictions-d-rap',
        'category' => 'Model'
    ],
    'k-index' => [
        'term' => 'K-Index',
        'definition' => 'A measure of geomagnetic activity on a scale of 0-9, measured at individual observatories. The planetary Kp index is the average of K-indices from multiple stations. Common values: 0-4 (quiet to unsettled), 5 (minor storm), 6 (moderate storm), 7 (strong storm), 8-9 (severe to extreme storm).',
        'link' => 'https://en.wikipedia.org/wiki/K-index',
        'category' => 'Space Weather'
    ],
    'ovation' => [
        'term' => 'Ovation',
        'definition' => 'Ovation Aurora Forecast Model - A statistical model that predicts the probability and intensity of aurora (Northern and Southern Lights) based on solar wind conditions and geomagnetic activity. Provides 30-minute to 3-day forecasts of auroral visibility.',
        'link' => 'https://www.swpc.noaa.gov/products/aurora-30-minute-forecast',
        'category' => 'Model'
    ],
    'aurora' => [
        'term' => 'Aurora',
        'definition' => 'Natural light displays (Northern Lights/Aurora Borealis and Southern Lights/Aurora Australis) caused by charged particles from the Sun interacting with Earth\'s atmosphere. Visible during geomagnetic storms, typically at high latitudes (60-70°), but can extend to lower latitudes during strong storms.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/aurora',
        'category' => 'Space Weather'
    ],
    // Additional space weather terms from NOAA glossary
    'ionosphere' => [
        'term' => 'Ionosphere',
        'definition' => 'The region of Earth\'s upper atmosphere (approximately 60-1000 km altitude) where solar radiation ionizes atoms and molecules, creating free electrons and ions. The ionosphere affects radio wave propagation and GPS signals. Divided into D, E, and F regions based on altitude and electron density.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/ionosphere',
        'category' => 'Ionosphere'
    ],
    'coronal_hole' => [
        'term' => 'Coronal Hole',
        'definition' => 'A region in the Sun\'s corona where the magnetic field extends into space, allowing high-speed solar wind to escape. Coronal holes appear dark in extreme ultraviolet images and are sources of fast solar wind streams that can cause geomagnetic activity when they reach Earth.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/coronal-holes',
        'category' => 'Solar Feature'
    ],
    'f107' => [
        'term' => 'F10.7 cm Radio Flux',
        'definition' => 'A measure of solar radio emission at 10.7 cm wavelength (2800 MHz), expressed in solar flux units (sfu). One sfu = 10⁻²² W/m²/Hz. F10.7 correlates with solar activity and is used to model ionospheric conditions. Typical values: 67-100 sfu (solar minimum), 100-200 sfu (moderate), >200 sfu (solar maximum).',
        'link' => 'https://www.swpc.noaa.gov/phenomena/f107-cm-radio-emissions',
        'category' => 'Solar Activity'
    ],
    'sunspot_number' => [
        'term' => 'Sunspot Number',
        'definition' => 'A measure of solar activity based on the number and size of sunspots visible on the Sun. The sunspot number (also called Wolf number) varies with the 11-year solar cycle, from near zero at solar minimum to over 200 at solar maximum.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/sunspotssolar-cycle',
        'category' => 'Solar Activity'
    ],
    'solar_irradiance' => [
        'term' => 'Solar Irradiance',
        'definition' => 'The total amount of solar energy received per unit area at Earth, measured in watts per square meter (W/m²). Total solar irradiance (TSI) is approximately 1361 W/m² and varies by about 0.1% over the solar cycle. Variations affect Earth\'s climate.',
        'link' => 'https://en.wikipedia.org/wiki/Solar_irradiance',
        'category' => 'Solar Activity'
    ],
    'solar_rotation' => [
        'term' => 'Solar Rotation',
        'definition' => 'The rotation of the Sun, which varies with latitude. The Sun rotates faster at the equator (about 25 days) than at the poles (about 35 days). This differential rotation twists magnetic field lines and drives solar activity.',
        'link' => 'https://en.wikipedia.org/wiki/Solar_rotation',
        'category' => 'Solar Activity'
    ],
    'solar_dynamo' => [
        'term' => 'Solar Dynamo',
        'definition' => 'The process that generates the Sun\'s magnetic field through the motion of electrically conducting plasma in the solar interior. The solar dynamo is responsible for the 11-year solar cycle and all solar magnetic activity.',
        'link' => 'https://en.wikipedia.org/wiki/Solar_dynamo',
        'category' => 'Solar Activity'
    ],
    'butterfly_diagram' => [
        'term' => 'Butterfly Diagram',
        'definition' => 'A plot showing the latitude of sunspots over time, creating a butterfly-shaped pattern. Sunspots appear at mid-latitudes (about 30°) at the start of a solar cycle and migrate toward the equator as the cycle progresses, forming the "wings" of the butterfly.',
        'link' => 'https://en.wikipedia.org/wiki/Butterfly_diagram',
        'category' => 'Solar Activity'
    ],
    'solar_wind_stream' => [
        'term' => 'Solar Wind Stream',
        'definition' => 'A region of enhanced solar wind speed and density, often originating from coronal holes. High-speed solar wind streams can cause geomagnetic activity when they interact with Earth\'s magnetosphere, even in the absence of coronal mass ejections.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/solar-wind',
        'category' => 'Solar Activity'
    ],
    'solar_transit' => [
        'term' => 'Solar Transit',
        'definition' => 'The passage of an active region or sunspot across the visible disk of the Sun as the Sun rotates. Active regions are most geoeffective when near the central meridian (facing Earth), as CMEs launched from these regions are more likely to impact Earth.',
        'link' => 'https://en.wikipedia.org/wiki/Solar_rotation',
        'category' => 'Solar Activity'
    ],
    'solar_wind_pressure' => [
        'term' => 'Solar Wind Pressure',
        'definition' => 'The dynamic pressure exerted by the solar wind on Earth\'s magnetosphere, calculated as ρv² where ρ is density and v is velocity. High solar wind pressure compresses the magnetosphere and can trigger geomagnetic activity. Typical values: 1-5 nPa (normal), >10 nPa (high, storm conditions).',
        'link' => 'https://www.swpc.noaa.gov/phenomena/solar-wind',
        'category' => 'Solar Activity'
    ],
    'galactic_cosmic_rays' => [
        'term' => 'Galactic Cosmic Rays',
        'definition' => 'High-energy particles (mostly protons and atomic nuclei) originating from outside the solar system. GCRs are modulated by solar activity - during solar maximum, increased solar wind reduces GCR flux at Earth. GCRs can affect satellite electronics and pose radiation hazards for astronauts.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/galactic-cosmic-rays',
        'category' => 'Space Weather'
    ],
    'ionospheric_scintillation' => [
        'term' => 'Ionospheric Scintillation',
        'definition' => 'Rapid fluctuations in the amplitude and phase of radio signals passing through the ionosphere, caused by small-scale irregularities in electron density. Scintillation can degrade GPS accuracy and cause signal loss, particularly in equatorial and polar regions during geomagnetic storms.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/ionospheric-scintillation',
        'category' => 'Ionosphere'
    ],
    'solar_euv' => [
        'term' => 'Solar EUV Irradiance',
        'definition' => 'Solar Extreme Ultraviolet (EUV) radiation with wavelengths from 10-120 nm. EUV radiation is the primary source of ionization in Earth\'s ionosphere. Variations in EUV irradiance affect ionospheric electron density, radio propagation, and satellite drag. EUV levels vary with the 11-year solar cycle.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/solar-euv-irradiance',
        'category' => 'Solar Activity'
    ],
    'radiation_belts' => [
        'term' => 'Radiation Belts',
        'definition' => 'Regions of trapped energetic particles (electrons and protons) surrounding Earth, held by the geomagnetic field. The Van Allen radiation belts consist of an inner belt (1-2 Earth radii) and outer belt (3-7 Earth radii). During geomagnetic storms, radiation belt particles can increase, posing hazards to satellites and astronauts.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/radiation-belts',
        'category' => 'Space Weather'
    ],
    'ap_index' => [
        'term' => 'Ap Index',
        'definition' => 'A daily index of geomagnetic activity derived from the Kp index, measured in units of 2 nT. Ap ranges from 0 (quiet) to 400 (extreme). Values: 0-7 (quiet), 8-15 (unsettled), 16-29 (active), 30-49 (minor storm), 50-99 (moderate storm), 100-199 (strong storm), ≥200 (severe storm).',
        'link' => 'https://www.swpc.noaa.gov',
        'category' => 'Space Weather'
    ],
    'aa_index' => [
        'term' => 'aa Index',
        'definition' => 'A daily and half-daily index of geomagnetic activity determined from K indices at two nearly antipodal stations at invariant magnetic latitude 50° (Hartland, England, and Canberra, Australia). The aa index is available back to 1868 and is provided in units of 1 nT.',
        'link' => 'https://www.swpc.noaa.gov',
        'category' => 'Space Weather'
    ],
    'dst_index' => [
        'term' => 'Dst Index',
        'definition' => 'Disturbance Storm Time index - A measure of the strength of the ring current around Earth, derived from ground-based magnetometer measurements. Dst is expressed in nanoteslas (nT). Negative values indicate geomagnetic storms: >-50 nT (quiet), -50 to -100 nT (minor), -100 to -200 nT (moderate), -200 to -350 nT (severe), <-350 nT (extreme).',
        'link' => 'https://www.swpc.noaa.gov',
        'category' => 'Space Weather'
    ],
    'imf' => [
        'term' => 'IMF (Interplanetary Magnetic Field)',
        'definition' => 'The magnetic field carried by the solar wind from the Sun through interplanetary space. The IMF has three components: Bx (radial), By (east-west), and Bz (north-south). The Bz component is critical - when negative (southward), it allows energy transfer from solar wind to Earth\'s magnetosphere, causing geomagnetic storms.',
        'link' => 'https://www.swpc.noaa.gov',
        'category' => 'Magnetic Field'
    ],
    'solar_cycle' => [
        'term' => 'Solar Cycle',
        'definition' => 'The approximately 11-year periodic variation in solar activity, measured by sunspot number. Solar cycles alternate between solar minimum (few sunspots, low activity) and solar maximum (many sunspots, high activity). The current cycle is Solar Cycle 25, which began in December 2019.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/sunspotssolar-cycle',
        'category' => 'Solar Activity'
    ],
    'noaa_scales' => [
        'term' => 'NOAA Space Weather Scales',
        'definition' => 'Three scales used to categorize space weather events: G-scale (Geomagnetic Storms, G1-G5), R-scale (Radio Blackouts, R1-R5), and S-scale (Solar Radiation Storms, S1-S5). Each scale describes the severity and potential impacts of space weather events on technological systems and human activities.',
        'link' => 'https://www.swpc.noaa.gov/noaa-scales-explanation',
        'category' => 'Space Weather'
    ],
    'radio_blackout' => [
        'term' => 'Radio Blackout',
        'definition' => 'Degradation or complete loss of high-frequency (HF) radio communications on the sunlit side of Earth, caused by increased ionization in the D-region of the ionosphere during solar flares. Classified on the R-scale from R1 (minor) to R5 (extreme). X-class flares typically cause R3-R5 blackouts.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/solar-flares-radio-blackouts',
        'category' => 'Space Weather'
    ],
    'plasmasphere' => [
        'term' => 'Plasmasphere',
        'definition' => 'A region of cold, dense plasma surrounding Earth, co-rotating with the planet. The plasmasphere extends from the top of the ionosphere (about 1000 km) to 3-6 Earth radii. During geomagnetic storms, the plasmasphere can be compressed and eroded by enhanced solar wind.',
        'link' => 'https://www.swpc.noaa.gov',
        'category' => 'Space Weather'
    ],
    'substorm' => [
        'term' => 'Magnetospheric Substorm',
        'definition' => 'A brief disturbance in Earth\'s magnetosphere lasting 1-3 hours, characterized by auroral brightening, magnetic field perturbations, and particle acceleration. Substorms occur frequently during geomagnetic storms and can cause localized power grid fluctuations and satellite charging.',
        'link' => 'https://www.swpc.noaa.gov',
        'category' => 'Space Weather'
    ],
    'solar_proton_event' => [
        'term' => 'Solar Proton Event (SPE)',
        'definition' => 'An increase in energetic protons (typically >10 MeV) in the near-Earth space environment, usually associated with large solar flares and CMEs. SPEs are classified on the S-scale (S1-S5) and can pose radiation hazards to astronauts, high-altitude aircraft, and satellites.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/solar-radiation-storm',
        'category' => 'Space Weather'
    ],
    'forbush_decrease' => [
        'term' => 'Forbush Decrease',
        'definition' => 'A temporary decrease in galactic cosmic ray flux observed at Earth, typically lasting 1-3 days. Forbush decreases occur when coronal mass ejections (CMEs) and their associated magnetic fields sweep past Earth, temporarily shielding it from galactic cosmic rays.',
        'link' => 'https://www.swpc.noaa.gov',
        'category' => 'Space Weather'
    ],
    'schumann_resonance' => [
        'term' => 'Schumann Resonance',
        'definition' => 'A set of spectrum peaks in the extremely low frequency (ELF) portion of Earth\'s electromagnetic field spectrum. Schumann Resonances are generated and excited by lightning discharges in the cavity formed by Earth\'s surface and the ionosphere. The primary resonance is typically around 7.83 Hz, with harmonics at approximately 14.3, 20.8, 27.3, and 33.8 Hz. These frequencies represent the natural resonant frequency of Earth\'s atmosphere and can fluctuate based on global lightning activity and atmospheric conditions.',
        'link' => 'https://en.wikipedia.org/wiki/Schumann_resonances',
        'category' => 'Geophysics'
    ],
    'geomagnetic_field' => [
        'term' => 'Geomagnetic Field',
        'definition' => 'Earth\'s magnetic field, generated by the motion of molten iron in the outer core. The geomagnetic field extends from Earth\'s interior into space, forming the magnetosphere. It protects Earth from solar wind and cosmic rays. The field varies in strength and direction over time, with secular variation and occasional reversals.',
        'link' => 'https://en.wikipedia.org/wiki/Earth%27s_magnetic_field',
        'category' => 'Geophysics'
    ],
    'magnetic_declination' => [
        'term' => 'Magnetic Declination',
        'definition' => 'The angle between magnetic north (direction a compass points) and true north (geographic north). Magnetic declination varies by location and changes over time as Earth\'s magnetic field evolves. Navigators must account for declination when using compasses for accurate direction finding.',
        'link' => 'https://en.wikipedia.org/wiki/Magnetic_declination',
        'category' => 'Geophysics'
    ],
    'magnetic_inclination' => [
        'term' => 'Magnetic Inclination',
        'definition' => 'The angle between the magnetic field vector and the horizontal plane, also called magnetic dip. At the magnetic equator, inclination is 0° (horizontal), while at the magnetic poles it is ±90° (vertical). Inclination varies with latitude and is used to determine magnetic latitude.',
        'link' => 'https://en.wikipedia.org/wiki/Magnetic_dip',
        'category' => 'Geophysics'
    ],
    'secular_variation' => [
        'term' => 'Secular Variation',
        'definition' => 'Long-term changes in Earth\'s magnetic field over decades to centuries. Secular variation includes changes in field strength, declination, and inclination. These variations are caused by processes in Earth\'s outer core and are monitored by magnetic observatories worldwide.',
        'link' => 'https://en.wikipedia.org/wiki/Secular_variation',
        'category' => 'Geophysics'
    ],
    'magnetic_anomaly' => [
        'term' => 'Magnetic Anomaly',
        'definition' => 'A local deviation in Earth\'s magnetic field from the expected regional value. Magnetic anomalies can be caused by variations in rock composition, geological structures, or human-made objects. They are measured using magnetometers and are important in geological mapping and mineral exploration.',
        'link' => 'https://en.wikipedia.org/wiki/Magnetic_anomaly',
        'category' => 'Geophysics'
    ],
    'geomagnetic_reversal' => [
        'term' => 'Geomagnetic Reversal',
        'definition' => 'A change in Earth\'s magnetic field where the north and south magnetic poles swap positions. Geomagnetic reversals occur irregularly, with the last reversal happening approximately 780,000 years ago. During reversals, the magnetic field weakens but does not completely disappear.',
        'link' => 'https://en.wikipedia.org/wiki/Geomagnetic_reversal',
        'category' => 'Geophysics'
    ],
    'magnetotellurics' => [
        'term' => 'Magnetotellurics',
        'definition' => 'A geophysical method that uses natural variations in Earth\'s magnetic and electric fields to study the electrical conductivity of the subsurface. Magnetotellurics can probe deep into Earth\'s crust and mantle and is used in mineral exploration, geothermal studies, and tectonic research.',
        'link' => 'https://en.wikipedia.org/wiki/Magnetotellurics',
        'category' => 'Geophysics'
    ],
    'telluric_current' => [
        'term' => 'Telluric Current',
        'definition' => 'Natural electric currents that flow in Earth\'s crust and oceans, induced by variations in the geomagnetic field. Telluric currents are part of the global electrical circuit and can be affected by space weather. They are measured in geophysical surveys and can interfere with pipeline and power line operations.',
        'link' => 'https://en.wikipedia.org/wiki/Telluric_current',
        'category' => 'Geophysics'
    ],
    'geomagnetically_induced_current' => [
        'term' => 'Geomagnetically Induced Current (GIC)',
        'definition' => 'Electric currents induced in Earth\'s surface and man-made conductors (power lines, pipelines, cables) by rapid changes in the geomagnetic field during geomagnetic storms. GICs can cause transformer overheating, pipeline corrosion, and in extreme cases, power grid failures.',
        'link' => 'https://en.wikipedia.org/wiki/Geomagnetically_induced_current',
        'category' => 'Geophysics'
    ],
    'magnetic_storm_time' => [
        'term' => 'Magnetic Storm Time',
        'definition' => 'A time scale used in geomagnetic studies that accounts for the regular daily variation in Earth\'s magnetic field. By subtracting the quiet-day variation, scientists can isolate the disturbance caused by geomagnetic storms. The Dst index is a measure of storm-time magnetic field depression.',
        'link' => 'https://en.wikipedia.org/wiki/Disturbance_storm_time_index',
        'category' => 'Geophysics'
    ],
    'magnetic_observatory' => [
        'term' => 'Magnetic Observatory',
        'definition' => 'A facility that continuously measures Earth\'s magnetic field components (declination, inclination, and intensity). Magnetic observatories provide long-term records of geomagnetic variations and are essential for monitoring space weather effects and maintaining global magnetic field models.',
        'link' => 'https://en.wikipedia.org/wiki/Magnetic_observatory',
        'category' => 'Geophysics'
    ],
    'crustal_magnetic_field' => [
        'term' => 'Crustal Magnetic Field',
        'definition' => 'The component of Earth\'s magnetic field produced by magnetized rocks in the crust, as opposed to the main field generated in the core. Crustal fields are typically much weaker than the main field but are important for geological mapping and understanding tectonic history.',
        'link' => 'https://en.wikipedia.org/wiki/Magnetic_anomaly',
        'category' => 'Geophysics'
    ],
    'proton_flux' => [
        'term' => 'Proton Flux',
        'definition' => 'The number of energetic protons per unit area per unit time, measured in particles/(cm²·s·steradian). GOES satellites measure proton flux at multiple energy levels (>1 MeV, >10 MeV, >100 MeV). High proton flux indicates a solar radiation storm and can affect satellites and astronauts.',
        'link' => 'https://www.swpc.noaa.gov/phenomena/solar-radiation-storm',
        'category' => 'Space Weather'
    ],
    'electron_flux' => [
        'term' => 'Electron Flux',
        'definition' => 'The number of energetic electrons per unit area per unit time, measured in particles/(cm²·s·steradian). High electron flux in the radiation belts can cause satellite charging and surface charging, potentially leading to electrical discharges and satellite anomalies.',
        'link' => 'https://www.swpc.noaa.gov',
        'category' => 'Space Weather'
    ],
    'xray_flux' => [
        'term' => 'X-Ray Flux',
        'definition' => 'Solar X-ray radiation measured by GOES satellites in two wavelength bands: 0.1-0.8 nm (short) and 0.05-0.4 nm (long). X-ray flux is used to detect and classify solar flares. Background levels are typically A-class (<10⁻⁸ W/m²), with flares reaching X-class (≥10⁻⁴ W/m²).',
        'link' => 'https://www.swpc.noaa.gov/phenomena/solar-flares-radio-blackouts',
        'category' => 'Solar Activity'
    ],
    'mhd' => [
        'term' => 'MHD (Magnetohydrodynamics)',
        'definition' => 'The study of the dynamics of electrically conducting fluids (like plasma) in the presence of magnetic fields. MHD models are used to simulate solar wind propagation, CME evolution, and magnetospheric dynamics. Examples include the WSA-Enlil and Geospace models.',
        'link' => 'https://www.swpc.noaa.gov',
        'category' => 'Model'
    ],
    'wsa' => [
        'term' => 'WSA (Wang-Sheeley-Arge)',
        'definition' => 'A model that predicts solar wind speed and interplanetary magnetic field polarity at Earth based on coronal magnetic field observations. WSA is often coupled with the Enlil model to provide 1-4 day forecasts of solar wind conditions and CME arrival times.',
        'link' => 'https://www.swpc.noaa.gov/products/wsa-enlil-solar-wind-prediction',
        'category' => 'Model'
    ],
    'gps_impact' => [
        'term' => 'GPS Impact',
        'definition' => 'Space weather effects on Global Positioning System signals, including signal delays from increased ionospheric TEC, signal loss from ionospheric scintillation, and positioning errors. GPS impacts are most severe during geomagnetic storms and can affect navigation, timing, and precision applications.',
        'link' => 'https://www.swpc.noaa.gov/impacts/space-weather-and-gps-systems',
        'category' => 'Impact'
    ],
    'aviation_impact' => [
        'term' => 'Aviation Impact',
        'definition' => 'Space weather effects on aviation including increased radiation exposure at high altitudes and polar routes, HF radio communication disruptions, GPS navigation errors, and potential impacts on avionics systems. Airlines may reroute flights during severe space weather events.',
        'link' => 'https://www.swpc.noaa.gov/impacts/aviation',
        'category' => 'Impact'
    ],
    'pipeline_impact' => [
        'term' => 'Pipeline Impact',
        'definition' => 'Geomagnetically induced currents (GICs) in pipelines caused by geomagnetic storms. GICs can accelerate corrosion in pipelines and require increased cathodic protection. Long pipelines at high latitudes are most susceptible to space weather impacts.',
        'link' => 'https://www.swpc.noaa.gov/impacts/electric-power-transmission',
        'category' => 'Impact'
    ],
    'railway_impact' => [
        'term' => 'Railway Impact',
        'definition' => 'Space weather effects on railway systems including signal malfunctions from geomagnetically induced currents, GPS-based train control system disruptions, and potential impacts on railway communications. High-latitude railways are most affected.',
        'link' => 'https://www.swpc.noaa.gov',
        'category' => 'Impact'
    ],
    'oil_rig_impact' => [
        'term' => 'Oil Rig Impact',
        'definition' => 'Space weather effects on offshore oil and gas platforms including GPS positioning errors affecting drilling operations, HF radio communication disruptions, and potential impacts on navigation systems. Operations in polar regions are most vulnerable.',
        'link' => 'https://www.swpc.noaa.gov',
        'category' => 'Impact'
    ],
    'spacecraft_charging' => [
        'term' => 'Spacecraft Charging',
        'definition' => 'The accumulation of electric charge on spacecraft surfaces caused by interactions with space plasma and energetic particles. Surface charging and deep dielectric charging can cause electrical discharges, damage electronics, and lead to satellite anomalies.',
        'link' => 'https://www.swpc.noaa.gov/impacts/satellite-communications',
        'category' => 'Impact'
    ],
    'single_event_upset' => [
        'term' => 'Single Event Upset (SEU)',
        'definition' => 'A change of state in a microelectronic device caused by a single energetic particle (proton or heavy ion) passing through. SEUs can cause bit flips in memory, logic errors, and satellite malfunctions. More common during solar radiation storms.',
        'link' => 'https://en.wikipedia.org/wiki/Single_event_upset',
        'category' => 'Impact'
    ],
    'total_dose_effect' => [
        'term' => 'Total Dose Effect',
        'definition' => 'Cumulative radiation damage to spacecraft electronics from exposure to energetic particles over time. Total dose effects can degrade performance, reduce lifespan, and cause component failures. Satellites in high-radiation orbits are most affected.',
        'link' => 'https://en.wikipedia.org/wiki/Radiation_hardening',
        'category' => 'Impact'
    ],
    'atmospheric_drag' => [
        'term' => 'Atmospheric Drag',
        'definition' => 'Friction on satellites caused by the upper atmosphere. During geomagnetic storms, increased atmospheric density significantly increases drag on low Earth orbit satellites, causing orbital decay and requiring more frequent orbit adjustments.',
        'link' => 'https://www.swpc.noaa.gov/impacts/satellite-drag',
        'category' => 'Impact'
    ],
    'timing_impact' => [
        'term' => 'Timing Impact',
        'definition' => 'Space weather effects on precise timing systems that rely on GPS or other satellite signals. Ionospheric delays and signal disruptions can cause timing errors affecting financial transactions, telecommunications, power grid synchronization, and scientific measurements.',
        'link' => 'https://www.swpc.noaa.gov/impacts/space-weather-and-gps-systems',
        'category' => 'Impact'
    ],
    'power_grid_impact' => [
        'term' => 'Power Grid Impact',
        'definition' => 'Geomagnetically induced currents (GICs) in power transmission lines caused by rapid changes in Earth\'s magnetic field during geomagnetic storms. GICs can cause transformer overheating, voltage instability, and in extreme cases, widespread power outages.',
        'link' => 'https://www.swpc.noaa.gov/impacts/electric-power-transmission',
        'category' => 'Impact'
    ],
    'satellite_impact' => [
        'term' => 'Satellite Impact',
        'definition' => 'Space weather effects on satellites including surface charging, deep dielectric charging, increased atmospheric drag, radiation damage to electronics, and communication disruptions. Impacts vary with satellite altitude, orbit, and shielding.',
        'link' => 'https://www.swpc.noaa.gov/impacts/satellite-communications',
        'category' => 'Impact'
    ],
    'hf_radio_impact' => [
        'term' => 'HF Radio Impact',
        'definition' => 'Effects of space weather on high-frequency (3-30 MHz) radio communications, including signal absorption (radio blackouts), signal degradation, and propagation changes. Solar flares cause immediate blackouts, while geomagnetic storms affect long-distance propagation.',
        'link' => 'https://www.swpc.noaa.gov/impacts/hf-radio-communications',
        'category' => 'Impact'
    ],
    'satellite_drag' => [
        'term' => 'Satellite Drag',
        'definition' => 'Atmospheric drag on satellites caused by increased neutral density in the upper atmosphere during geomagnetic storms. Enhanced drag causes satellites to lose altitude faster, requiring more frequent orbit adjustments. Low Earth orbit satellites are most affected.',
        'link' => 'https://www.swpc.noaa.gov/impacts/satellite-drag',
        'category' => 'Impact'
    ],
    'temperature' => [
        'term' => 'Temperature',
        'definition' => 'A measure of the average kinetic energy of particles in a substance, indicating how hot or cold it is. In weather, temperature is typically measured in degrees Fahrenheit (°F) in the United States or degrees Celsius (°C) elsewhere. The "feels like" temperature accounts for wind chill or heat index effects.',
        'link' => 'https://en.wikipedia.org/wiki/Temperature',
        'category' => 'Weather'
    ],
    'humidity' => [
        'term' => 'Humidity',
        'definition' => 'The amount of water vapor present in the air. Relative humidity (RH) is expressed as a percentage and indicates how much moisture the air contains compared to the maximum it could hold at that temperature. Higher humidity makes temperatures feel warmer. Typical comfortable indoor humidity is 30-50%.',
        'link' => 'https://en.wikipedia.org/wiki/Humidity',
        'category' => 'Weather'
    ],
    'wind_speed' => [
        'term' => 'Wind Speed',
        'definition' => 'The velocity of moving air, measured in miles per hour (mph) or kilometers per hour (km/h). Wind speed affects temperature perception (wind chill), weather patterns, and can be measured at different heights (typically 10 meters above ground). Light winds: 0-12 mph, moderate: 13-24 mph, strong: 25-38 mph, gale force: 39-54 mph, and above.',
        'link' => 'https://en.wikipedia.org/wiki/Wind_speed',
        'category' => 'Weather'
    ],
    'visibility' => [
        'term' => 'Visibility',
        'definition' => 'The distance at which objects can be clearly distinguished, measured in miles or kilometers. Reduced visibility can be caused by fog, mist, haze, precipitation, or smoke. Good visibility is typically 10+ miles (16+ km). Visibility below 1 mile (1.6 km) significantly impacts transportation and aviation.',
        'link' => 'https://en.wikipedia.org/wiki/Visibility',
        'category' => 'Weather'
    ],
    'atmospheric_pressure' => [
        'term' => 'Atmospheric Pressure',
        'definition' => 'The force per unit area exerted by the weight of air above a given point. Measured in inches of mercury (inHg), millibars (mb), or hectopascals (hPa). Standard sea-level pressure is 29.92 inHg (1013.25 hPa). High pressure typically brings clear weather, while low pressure often brings clouds and precipitation.',
        'link' => 'https://en.wikipedia.org/wiki/Atmospheric_pressure',
        'category' => 'Weather'
    ],
    'aavso' => [
        'term' => 'AAVSO',
        'definition' => 'American Association of Variable Star Observers. A network of people who measure stars that change brightness and share those measurements. This page reads their campaigns and recent reports. It does not log you into AAVSO or send your estimates there.',
        'link' => 'https://www.aavso.org/',
        'category' => 'Variable stars'
    ],
    'variable_star' => [
        'term' => 'Variable star',
        'definition' => 'A star whose brightness changes. The change can take hours, days, or years. The type abbreviation, such as DSCT or EB, is a short code for the kind of change.',
        'link' => 'https://www.aavso.org/types-variables',
        'category' => 'Variable stars'
    ],
    'variable_type' => [
        'term' => 'Type',
        'definition' => 'A short code for how the star varies. It comes from the variable-star catalogue, not from this telescope. Click the code itself, such as DSCT or EB, for that specific meaning.',
        'link' => 'https://www.aavso.org/types-variables',
        'category' => 'Variable stars'
    ],
    'dsct' => [
        'term' => 'DSCT',
        'definition' => 'Delta Scuti. A star that pulses and usually changes by only a few tenths of a magnitude, often several times in one night.',
        'link' => 'https://www.aavso.org/types-variables',
        'category' => 'Variable stars'
    ],
    'eb' => [
        'term' => 'EB',
        'definition' => 'Eclipsing binary, Beta Lyrae kind. Two stars orbit each other and the light changes because one passes in front of the other. The dips are rounded rather than flat.',
        'link' => 'https://www.aavso.org/types-variables',
        'category' => 'Variable stars'
    ],
    'dpv' => [
        'term' => 'DPV',
        'definition' => 'Double periodic variable. A binary star with two repeating brightness cycles of different lengths.',
        'link' => 'https://www.aavso.org/types-variables',
        'category' => 'Variable stars'
    ],
    'ugss' => [
        'term' => 'UGSS',
        'definition' => 'A dwarf nova of the SS Cygni kind. It stays faint for a long time, then brightens by several magnitudes for days.',
        'link' => 'https://www.aavso.org/types-variables',
        'category' => 'Variable stars'
    ],
    'zza' => [
        'term' => 'ZZA',
        'definition' => 'A ZZ Ceti star, a white dwarf that pulses by a small amount. These changes are usually too small and too fast for a visual estimate with a 70 mm telescope.',
        'link' => 'https://www.aavso.org/types-variables',
        'category' => 'Variable stars'
    ],
    'magnitude' => [
        'term' => 'Magnitude',
        'definition' => 'How bright a star looks. A smaller number is brighter. One magnitude is about two and a half times in brightness. A visual estimate is judged by eye against comparison stars, usually to a tenth, such as 11.4.',
        'link' => 'https://www.aavso.org/magnitude',
        'category' => 'Variable stars'
    ],
    'comparison_star' => [
        'term' => 'Comparison',
        'definition' => 'A nearby star with a known brightness, printed on the AAVSO chart. You decide whether the variable looks closer to the brighter one or the fainter one. Type the chart label, such as 105, not a magnitude you made up.',
        'link' => 'https://www.aavso.org/observing',
        'category' => 'Variable stars'
    ],
    'chart_id' => [
        'term' => 'Chart ID',
        'definition' => 'The identifier printed on an AAVSO VSP chart. It ties your report to the comparison-star magnitudes on that chart. The Observer tool fills it when the VSP chart loads.',
        'link' => 'https://apps.aavso.org/vsp/',
        'category' => 'Variable stars'
    ],
    'observer_code' => [
        'term' => 'Observer code',
        'definition' => 'The short code AAVSO assigns to you, also called an obscode. It is not your login. This page remembers what you type. It does not register you or check the code with AAVSO.',
        'link' => 'https://www.aavso.org/obscode',
        'category' => 'Variable stars'
    ],
    'practice_estimate' => [
        'term' => 'Practice',
        'definition' => 'A drill kept in this browser. Use it while you are learning the field. Do not export a practice row as an observation.',
        'link' => 'https://www.aavso.org/observing',
        'category' => 'Variable stars'
    ],
    'real_estimate' => [
        'term' => 'Real',
        'definition' => 'Your own estimate, with the time and chart details you actually used. It is saved only in this browser. Real does not upload anything to your AAVSO observer profile. Export is a file you can submit yourself later.',
        'link' => 'https://www.aavso.org/observing',
        'category' => 'Variable stars'
    ],
    'fainter_than' => [
        'term' => 'Fainter than',
        'definition' => 'You could not see the star, but you could see a comparison star of this magnitude. The report means the variable was fainter than that value, not that you measured it at that value.',
        'link' => 'https://www.aavso.org/observing',
        'category' => 'Variable stars'
    ],
    'julian_date' => [
        'term' => 'JD',
        'definition' => 'Julian Date. A continuous day count used for observations. The time field on this page is your clock. The JD shown beside it is that same moment written the way AAVSO files expect.',
        'link' => 'https://en.wikipedia.org/wiki/Julian_day',
        'category' => 'Variable stars'
    ],
    'finder_chart' => [
        'term' => 'Finder',
        'definition' => 'A picture of the stars around the target so you can recognise the field in the eyepiece. The pictures here are old Digitized Sky Survey plates centered on the catalog position. They are not photos from tonight.',
        'link' => 'https://archive.stsci.edu/dss/',
        'category' => 'Variable stars'
    ],
    'light_curve' => [
        'term' => 'Light curve',
        'definition' => 'Brightness plotted against time. On this page each dot is one reported magnitude. Higher means brighter. The chart stays hidden until you choose to see other observers, so their numbers do not steer your own estimate.',
        'link' => 'https://www.aavso.org/light-curve',
        'category' => 'Variable stars'
    ],
];

