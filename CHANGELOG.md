# Lapan changelog

Public feature updates and fixes. Dates use Malaysia time.

## [1.0.56] — 2027-01-02

Highway junction previews and nationwide map updates

### Added

- Highway junction preview with expressway numbers, road signs, exit numbers and recommended lanes when available.
- Right-side highway junction panel in landscape navigation.

### Improved

- Expanded nationwide POI search to 988,558 searchable records (+459).
- Updated nationwide traffic light, speed limit and road hazard data.
- Refreshed mosque, surau and Quick Stops coverage across Malaysia.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.55] — 2026-12-31

More reliable navigation and enhanced security

### Improved

- Automatically reconnect GPS after a temporary signal loss without restarting navigation or losing the destination.
- Resume guidance automatically and recalculate from a reliable current location when needed.
- Strengthened application security and protection against excessive API requests.
- Improved safeguards against abuse of community road reports and confirmations.
- Improved alternative route availability near affected road dividers.
- Refined the driving route line and navigation turn-arrow appearance in 2D and 3D.

### Fixed

- Corrected reported road restrictions, junction movements, and turning directions.
- Corrected reported traffic-light locations, including removing incorrectly mapped signals.

> GPS recovery depends on device location services and signal availability. Always follow road signs and actual road conditions.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.54] — 2026-12-25

Expanded Malaysia POI and Quick Stops coverage

### Improved

- Expanded nationwide place search to 988,099 searchable records, adding 14,733 places from the refreshed OpenStreetMap extract.
- Updated Muslim prayer-place coverage to 6,902 mosques and surau across Malaysia.
- Expanded Quick Stops coverage for petrol stations, EV charging, food, groceries, shopping centres, parking, pharmacies, medical facilities, accommodation, parks, emergency services and highway rest areas.
- Retained existing reviewed local places, name corrections and previously licensed directory records.
- Moved landscape driving warnings to a separate upper-right panel that wraps long messages, prioritises alerts and supports manual dismissal without changing portrait guidance.

> OpenStreetMap data through 22 December 2026. Mapped listings may be incomplete or outdated; confirm accessibility, opening hours, charging availability and the actual entrance before travelling.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.53] — 2026-12-22

Smarter route learning and improved navigation

### Added

- Continue an interrupted journey to your previous destination. Confirm before navigation resumes with a new route from your current GPS location.
- Open Routes during navigation to choose a fresh alternative, refresh available options or keep your current route.
- Opt in to Remember this route to learn the route you actually drive and suggest a matching fresh route on future journeys.

### Improved

- The route chooser now has a prominent, theme-matched close button that stays visible while you scroll and dismisses the options without ending navigation.
- Added reviewed local place coverage and alternative name matching to place search.
- Refreshed mapped road data on 23 December 2026: 19,687 traffic-light locations, 25,515 speed-limit road sections and 26,323 permanent road hazards, using the latest OpenStreetMap regional extract. Existing reviewed local corrections are preserved.

### Fixed

- Improved spacing between the turn and arrival cards on compact screens and prioritised warnings to reduce overlap.
- The Back to map control now matches Classic, Adaptive day and night, and GTA Sunset.

> Journey recovery is stored in this browser for up to 12 hours and requires a fresh GPS fix. Route learning is optional, stays on this device, and saves only eligible completed single-leg journeys (up to 12 preferences for 90 days). It never automatically selects a remembered route; you can clear saved routes in More options.
>
> Alternative and remembered-route suggestions depend on fresh routing options, GPS and connectivity. Remembered-route matching is available for eligible live TomTom/HERE options.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.52] — 2026-12-15

Better route alignment and clearer navigation

### Improved

- Introduced TomTom and Valhalla hybrid route alignment (Beta) for better alignment with OpenStreetMap roads on eligible car routes, while retaining TomTom live traffic information.
- Adjusted the 2D and 3D navigation zoom levels to provide a wider view of surrounding roads and upcoming junctions.
- Improved Kokoro Heart and Yasmin voice guidance by omitting signed road and highway exit numbers from spoken instructions, while retaining manoeuvre directions, distances and roundabout exit order.
- Simplified the route options interface by removing technical routing status information while retaining relevant safety warnings.

### Fixed

- Corrected misleading straight-arrow instructions for left and right highway exits, including visual and spoken guidance.
- Resolved overlapping notification panels underneath the main navigation instruction panel.
- Fixed reported routing, turning, U-turn and junction guidance issues.

> Hybrid alignment is experimental and may fall back to the original full-precision TomTom geometry when matching cannot be validated. Road conditions and restrictions can change; follow road signs and actual conditions.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.51] — 2026-12-12

More Quick Stops and improved route feedback

### Added

- Find EV charging, food, parking, groceries, coffee, pharmacies, medical facilities, accommodation, parks and emergency-service locations in Quick Stops. Petrol, shopping, R&R, Masjid / Surau and eligible RV stops remain available.

### Improved

- Wrong-direction reports can now include an optional reason and the turn, road or exit you expected, making it easier to describe guidance issues.
- Quick Stops results have more space above the nearby-place and closest-first status line.
- Added a reviewed local place listing and four mapped traffic-light markers.
- Enhanced TomTom route geometry precision for improved route alignment, particularly at higher map zoom levels, while retaining live traffic information and turn-by-turn guidance.

### Fixed

- The navigation instruction panel sits closer to the top in portrait mode, with less space above it.
- Highway entrance directions and signed exit numbers now appear in the navigation panel and are spoken in English or Bahasa Malaysia when the routing provider supplies them.

> Quick Stops and traffic-light coverage may be incomplete. EV listings do not indicate real-time charger availability, and traffic-light markers do not show live signal status. For an emergency, use emergency services rather than relying on nearby listings.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.50] — 2026-12-06

A clearer view of turns in portrait navigation

### Improved

- In portrait 2D and 3D navigation, the map zooms in as you approach turns, U-turns and roundabouts, then returns to the usual zoom after the maneuver.
- Portrait 3D navigation uses a 60° camera tilt to show more of the road ahead.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.49] — 2026-12-03

Clearer turns and closer RV stops

### Improved

- The driving route line is 20% wider in 2D and 3D. A theme-matched arrow follows the route through the upcoming turn and points along the exit. Traffic-light icons that overlap the arrow clear temporarily.
- Quick Stops lists the closest RV stops first based on your current location. Find RV campsite still sorts by state, then by name.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.48] — 2026-12-02

Fuel cost estimates and easier RV campsite search

### Added

- See estimated fuel cost and litres for Car, Motorcycle and RV routes. Fuel settings under More options lets you set your fuel economy and use Malaysia’s published fuel price or enter your own. New profiles default to RON95 (BUDI95). For direct trips, the round-trip budget calculates a separate return route.
- Get an optional faster-route suggestion when live traffic shows severe congestion ahead.

### Improved

- In portrait navigation, the vehicle pointer sits closer to the arrival card so more of the route ahead is visible in 2D and 3D.
- Search the RV campsite directory by name under any stay filter, even when GPS is unavailable. Listings are sorted by state and campsite name.
- Find more Malaysian campsites and public beach stops, with clearer stay filters, parking guidance and tappable contact numbers where available.
- Planner section labels are more consistent, and Recent locations and Quick stops use the active theme accent.
- Find the official Lapan Malaysia Facebook page above the release history.

### Fixed

- Landscape warnings stay below the next manoeuvre. Screen rotation cancels taps in progress and clears unfinished road reports.
- Corrected a destination pin in expanded place search.

> Fuel price data comes from Malaysia’s official open data portal (data.gov.my). Estimates use the selected route distance and your saved fuel economy.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.47] — 2026-11-27

RV campsite finder and more reliable navigation

### Added

- Report wrong direction during navigation. Review the latest or previous maneuver, its map pin and routing provider before sending the report privately to Lapan or sharing it yourself.
- Find RV campsites near your current location. In Car mode, turn on Recreational Vehicle (RV) in More options to show Find RV campsite and RV stops in Quick Stops. The setting is off by default. Filter for Day Rest or Overnight Stay, then choose a campsite as your destination.
- Save campsite coordinates, phone numbers and available access notes on your device for offline use. You can remove saved campsites individually or clear the list. Maps and route planning require an internet connection.
- Choose a Satellite view for the planning map under More options → Screen & navigation → Planning map view.
- View and copy a map pin’s coordinates from the map picker. Paste them into the destination field to plan a route.
- Find the official MakaKami listing in More options. The badge follows your theme.

### Improved

- The route planner has collapsible Route preference and Quick Stops sections. Add Lapan to your phone is now below More options. Clear your starting point independently, and see Home and Work icons at saved destinations.
- Adaptive is the default skin and 3D is the default navigation view for new users. Lapan keeps your saved choices. The GTA Sunset planner now has a palm-and-sunset backdrop.
- Weather cards show conditions, temperatures and warnings more clearly below the ETA. Lapan in Numbers groups navigation figures for mobile reading and shows recent daily visits newest first.
- Place search matches more names and shows a cancellable loading dialog. Petrol, Shopping and R&R Quick Stops can use stored listings when live search is unavailable.
- Nearby road report confirmations show a 15-second countdown and close automatically. The speed display has more room for three digits, and Less Chatty is the default voice guidance mode.
- During navigation, the route line disappears behind your vehicle while the route and traffic colours ahead stay visible.
- Place search includes more named places across Malaysia from OpenStreetMap and more reviewed local listings.
- Lapan in Numbers follows the GTA Sunset skin in the map dialog and in a separate tab.
- The Report wrong direction button now matches the other road report tiles.

### Fixed

- Navigation controls stay aligned and easier to tap after rotating the phone. In landscape, the Then preview stays on the turn card and the navigation pointer follows the angle of the route.
- The route progress bar preserves the distance already travelled when the route is recalculated.
- Spoken guidance follows EN/BM changes during an active drive.
- After a detour, the map clears the passed route line once GPS confirms you’ve rejoined farther ahead.
- Navigation buttons stay responsive after switching between portrait and landscape, and repeated resize events no longer delay the map refresh indefinitely.

[GitHub change 1](https://github.com/alanchungRM/lapan-malaysia/commit/b611be95a24d3f23f5bebd8a1c3eff988363b423)

## [1.0.46] — 2026-11-23

Lighter 2D navigation and a 3D view option

### Added

- An optional striped route progress bar shows your remaining distance, traffic conditions where available, and community reports along the route. It appears on the left in portrait and on the right in landscape. Enable Show route progress bar in More options → Screen & navigation. It is off by default, and Lapan remembers your choice.
- Choose 2D or 3D before starting a drive in More options → Screen & navigation → Navigation view. You can also switch in the driving controls. Lapan remembers your choice for future drives.
- Lapan in Numbers now shows total navigation engagement, today’s estimated distance, estimated total distance, and estimated distance per engaged trip. Lapan Malaysia estimates distance on your device without collecting or storing precise GPS locations for these figures. Trips taken while your browser is opted out of visitor statistics are excluded.
- Added Today navigation to Lapan in Numbers. It counts navigation sessions that started today in Malaysia time after receiving a usable GPS fix.
- Open Road reports above Recent locations to browse active community reports across Malaysia. Each report shows its type, Malaysia time and an approximate location you can tap to open on the map.

### Improved

- Navigation starts in 2D until you choose a view. The flat map uses lighter graphics to help save battery, with smooth movement of the camera and vehicle marker between GPS updates.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.45] — 2026-11-19

GTA Sunset navigation skin

### Added

- Tap the star in the route planner to choose Classic, Adaptive, or the new GTA Sunset skin. Lapan remembers your choice in this browser.
- GTA Sunset brings a plum map, coral route lines in 2D and 3D, high-contrast turn panels, and sunset-gradient accents to Lapan.
- GTA Sunset plays looping background music at 30% volume by default. Adjust the volume or turn the music off in Voice & sound.
- While navigating with GTA Sunset, tap the music button below Share to turn background music off or back on.
- See rain and thunderstorms on the planning map in Classic, Adaptive and GTA Sunset. Shaded areas use MET Malaysia forecasts, and an amber outline marks active warnings.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.44] — 2026-11-19

Weather forecasts, route warnings and Malay voice navigation

### Added

- See today’s forecast near your destination and active weather warnings that affect areas along your planned route. An amber card below the ETA shows the affected areas and when the warning expires. Those areas are also highlighted on the map.
- Open JPS Public InfoBanjir from the route preview to check official flood information.
- Choose Yasmin, a female Bahasa Melayu voice for turn-by-turn guidance and road alerts. Open Voice & sound to try it.
- Paste a Google Maps or Waze share link directly into the destination field, then confirm the pin before getting directions.
- The 2D route preview shows active community reports as icons for each report type. Tap an icon to see what was reported and how long ago. Community reports are shown for awareness and do not change the route or ETA.
- A checkered finish flag marks the end of your selected route in the map preview and during navigation.
- Report heavy or standstill traffic anonymously. Affected segments appear in dashed orange or red in the route preview and during navigation. Traffic reports expire after 30 minutes.

### Improved

- The road report icon is now yellow so it’s easier to spot during navigation.

### Fixed

- In Less Chatty mode, Kokoro Heart and Malay Yasmin now announce each maneuver at most once, within 200 metres. Safety alerts and manual repeat are still available.
- Normal voice guidance now groups repeat reminders for each maneuver into one advance prompt and one distinct near-turn prompt.

> Weather forecasts and warnings come from MET Malaysia through Malaysia’s official open data API (data.gov.my). Lapan uses geoBoundaries administrative boundaries to match warnings to routes.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.43] — 2026-11-13

Adaptive themes, next-turn preview and nationwide POI search

### Added

- The new look is the default. Auto switches between Day and Night around local sunrise and sunset. Tap the star to switch to Classic. Lapan remembers your choice in the same browser.
- A Then row previews the following maneuver or arrival during navigation.
- Search more places now searches a directory of 878,679 POI listings across Malaysia, including Peninsular Malaysia, Sabah, Sarawak and Labuan, using Overture Maps contributor data. Coverage varies; some places may be missing or outdated.

### Improved

- Updated planner controls, saved-place buttons, Quick stops, menus and dialogs for clearer Day and Night contrast.
- The toll calculator, release history and statistics panel follow the new look.

### Fixed

- Added spacing between the Then preview and road warnings and prevented the informational part of the guidance card from intercepting taps.

> Thanks to Dandy Lau (@dandycrypto) for the adaptive Day and Night theme foundation in public GitHub PR #25.
>
> Nationwide POI coverage added on 18 November 2026. The POI total reflects the currently deployed directory snapshot.

[GitHub change 1](https://github.com/alanchungRM/lapan-malaysia/commit/d87494c0bf2fa34d7d7a2e9bbd1659981d22cb2b) · [GitHub change 2](https://github.com/alanchungRM/lapan-malaysia/commit/4826ba7fe8c9804da6fae8cb93b1242588a17a90)

## [1.0.42] — 2026-11-13

Natural English voice and easier driving controls

### Added

- Lapan adds a new natural English navigation voice.
- Saved Home and Work appear as pins on the planning map. Tap either pin to share the location.
- Valhalla provides backup routing for cars and motorcycles when TomTom is unavailable. It supports mapped toll avoidance and partial Class 1 toll estimates where fare data is available.

### Improved

- Report and Share location are now icon buttons directly below Recenter.
- Scheduled traffic checks run every 20 minutes on clear routes and every 10 minutes in congestion or when conditions are unknown. Checks are skipped near arrival.
- The Find my route button uses a simpler text label. The official Lapan Malaysia Facebook link and driving disclaimer are available under More options.

### Fixed

- Driving controls stay in place and respond as you approach or reach your destination.
- Route geometry and guidance now use the correct opening at a confirmed median U-turn.

[GitHub change 1](https://github.com/alanchungRM/lapan-malaysia/commit/1e00ceddb4e19374fbad532faca2659cf50a67a1)

## [1.0.41] — 2026-11-12

Anonymous road reports and easier sharing

### Added

- Report crashes, stopped vehicles, objects on the road, flooding, potholes, or Police | Hidden without an account. Tap a report pin to see its remaining time and vote Still there or Cleared. Reports expire after eight hours.
- Share a place with a short link, or use Share my drive to include your estimated arrival time when available. Tap a place on the map for Send and Routes.

### Improved

- Road report categories use distinct symbols and colours in the report menu, on the map, and in the details popup.

### Fixed

- Fixed an issue that could prevent drivers from ending navigation near arrival. The End navigation button now stays aligned with Details in portrait and landscape and is available on the arrival screen.

> Special thanks to Dandy (@dandycrypto) for the original contributions to anonymous road reports (PR #30) and place and ETA sharing (PR #32). Both features were adapted for Lapan and merged in PR #40.

[GitHub change 1](https://github.com/alanchungRM/lapan-malaysia/commit/399ca5015a0324ce5c08556b312f987c92ce20d1)

## [1.0.40] — 2026-11-11

Avoid Tolls, better search and clearer navigation

### Added

- Choose Faster or Avoid Tolls when planning a route. Rerouting keeps your toll preference.

### Improved

- Short place searches prioritize nearby results and show clearer branch names, addresses and distances.
- Landscape navigation gives the speed limit, current speed and driving controls separate space.
- Voice guidance uses more natural phrasing, rounded distances and clearer turn and exit instructions.

### Fixed

- Fixed reported route bugs.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.39] — 2026-11-07

Easier saved-place search, motorcycle routes and navigation fixes

### Added

- Motorcycle routing and a simpler Car label in the vehicle selector.

### Improved

- Home and Work setup now includes a clear Search more places action, with English and Bahasa Malaysia labels and cancellation safeguards.

### Fixed

- Reduce unnecessary traffic requests by reusing fresh planning data when navigation starts or restarts. End Navigation, arrival and GPS failure cancel pending checks and reroutes, and late callbacks cannot restart stopped navigation.

> Motorcycle routes require a supported routing provider and do not use the OSRM car fallback. Car Class 1 toll fares are not applied to motorcycles.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.38] — 2026-11-05

Saved places, toll estimates and road hazard alerts

### Added

- Yellow and red route sections show reported slow traffic and heavy congestion on planning and navigation maps.
- Expanded Class 1 toll estimates from published fare data for 33 Malaysian highways, with route-card prices, itemised breakdowns and English/Bahasa Malaysia labels (PR #33).
- Mapped toll-plaza, railway-crossing and speed-bump alerts, plus sharp-curve alerts derived from the route, with English/Bahasa Malaysia banners and voice prompts (PR #29).
- Home and Work shortcuts saved only on this device, with direct place search, current-location and map selection, explicit Save confirmation and English/Bahasa Malaysia labels (partially adapted from PR #27).

### Fixed

- Smaller map-attribution controls with improved positioning to prevent overlaps in planning and navigation.

### Improved

- Identical route plans are reused for up to two minutes. Selecting the same place preserves the current route, and Refresh route requests a fresh calculation.

> Congestion colours reuse traffic information from existing TomTom routing and traffic-refresh requests. This feature adds no API requests.
>
> Stale or unavailable congestion information is cleared. Uncoloured route sections do not guarantee clear traffic. OSRM-only routes do not provide live congestion data.
>
> Special thanks to Dandy (@dandycrypto, https://github.com/dandycrypto) for the open-source contributions in PR #29 (https://github.com/alanchungRM/lapan-malaysia/pull/29) and PR #33 (https://github.com/alanchungRM/lapan-malaysia/pull/33), adapted and tested for Lapan.
>
> Toll fares are estimates from bundled published data dated 2 November 2026. Coverage and plaza matching are incomplete; partial fares are marked with +. Standard Class 1 fares exclude temporary discounts. OSRM-only routes do not supply the TomTom toll-road sections required for automatic estimates.
>
> Road hazard data loads only when navigation starts and is cached in the browser. Alerts reuse mapped OpenStreetMap data and route geometry without additional TomTom requests. Coverage is incomplete and may be outdated; obey road signs and do not rely on alerts alone.
>
> Special thanks to Dandy (@dandycrypto, https://github.com/dandycrypto) for the original Home and Work shortcuts contribution in PR #27 (https://github.com/alanchungRM/lapan-malaysia/pull/27). Parts of this open-source contribution were reused and redesigned for Lapan, with additional selection, cancellation and storage safeguards.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.37] — 2026-11-04

Clearer driving guidance and more reliable navigation

### Added

- Mapped speed-limit signs, speedometer warnings and a saved 3/5/10 km/h warning margin (PRs #17 and #23).
- Bundled Malaysia camera data with camera-type labels (PR #24).
- Network-first app interface caching with a four-second fallback during network/server problems (PR #21).

### Improved

- Clearer turn arrows, sign-coloured guidance, arrival-time hierarchy and a closable driving shortcut tray (PR #31).
- Bundled prayer-place results participate in From and To search, with reviewed naming corrections.
- TomTom remains the primary route provider with OSRM fallback; scheduled traffic checks remain ten minutes.

### Fixed

- Route-drawing feedback stays below the turn banner as its height changes.
- Navigation preserves its route when the app is backgrounded and reacquires GPS on return, ignoring callbacks from replaced watches.

> Special thanks to @dandycrypto (https://github.com/dandycrypto) for the open-source contributions in PRs #17, #21, #23, #24 and #31, adapted and tested for this release.
>
> Speed-limit and camera coverage is incomplete and may be outdated; follow posted signs.
>
> The offline fallback saves the app interface only. Maps, search, routing and traffic still need internet; live APIs, private reports and authentication pages are not cached.
>
> OSRM has no live traffic or closure checks. Browser GPS can pause in the background; recovery requires the page to return to the foreground.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.36] — 2026-11-04

Simpler planning, Bahasa Malaysia and prayer stops

### Added

- EN/BM language switching with remembered preference and translated guidance; Malay speech uses an available device voice with English fallback.
- A clear-destination action beside the destination field.
- Masjid / Surau is available in Quick stops, with nearby locations and a Route here action.
- A bundled OSM dataset contains 6,678 Muslim places of worship across Peninsular and East Malaysia. Prayer-place searches run locally on the server without paid search calls.

### Improved

- Simplified planning with a prominent route action, grouped Menu controls and a destination that starts empty.
- Driving controls use a More button for secondary actions while essential guidance stays visible.
- Bundled Leaflet and marker assets, stronger security headers, asset caching and automatic test discovery.
- TomTom remains the primary routing provider with OSRM fallback. Scheduled traffic checks run every ten minutes. TomTom Search remains disabled.

### Fixed

- Recent locations starts collapsed, its disclosure arrow follows its state, and all saved entries can be reached by scrolling.
- Destination search now says “Search places”; restored Leaflet marker and layer-control images.

> Thank you to @dandycrypto (https://github.com/dandycrypto) for contributions through PRs #15, #16, #18, #19, #20 and #26, adapted and tested for this release.
>
> OSRM fallback has no live traffic or road-closure checks. Map data and translations may be incomplete; always follow road signs.
>
> Prayer-place results show up to 15 nearby mapped locations within 12 km. OSM coverage can be incomplete or outdated; access, facilities, opening hours and entrances are not independently verified.
>
> Prayer-place data © OpenStreetMap contributors, ODbL 1.0, through 3 November 2026. Malaysia boundary filtering is approximate and may omit some border or island locations.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.35] — 2026-11-02

Optional HOT FM navigation pointer

### Added

- An optional “I love hot fm” setting under Screen & navigation replaces the vehicle pointer with the supplied red HOT FM logo in driving views and the 2D fallback.

> The standard pointer remains the default. Your choice is saved only in this browser.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.34] — 2026-11-01

Clearer navigation and easier place search

### Added

- Navigation instructions highlight provider-supplied road references and signed exit numbers in yellow badges.

### Improved

- Night-map planning routes use bright mint with a dark outline, lavender alternatives and a yellow destination marker. Colours follow the selected map appearance.
- Search more places is a prominent high-contrast button with a helpful prompt above weak or empty results. Expanded search runs only when requested.

> Road and exit badges depend on the references supplied by the routing provider. Distance text, street-address numbers and roundabout exit counts are not highlighted as signed road numbers.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.33] — 2026-10-31

Expanded regional place search

### Added

- A regional directory of approximately 353,000 public places around Kuala Lumpur and Selangor supplements existing place and address search.

### Improved

- Additional search checks the free regional directory before requesting TomTom results. Matching supports normalized spelling, accents, punctuation and address terms.
- Compressed search sections are processed on the server, so phones receive only matching results. Caching and request limits reduce repeated work.

> Regional coverage is a snapshot and does not cover all Malaysia. Listings may be incomplete or outdated; check the business branch and accessible vehicle entrance before navigating.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.32] — 2026-10-31

Clearer navigation startup and speed display

### Added

- Navigation startup shows Finding GPS and Drawing route progress, clearing when the route source is ready, navigation ends or map fallback occurs.

### Improved

- The speed meter uses an opaque navy background, white fixed-width digits and a pale border. A larger display and digits improve readability in portrait and landscape navigation.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.31] — 2026-10-31

Day and night map appearance

### Added

- Choose Auto, Day or Night map appearance under Screen & navigation. Auto follows the device light/dark setting, and the preference is saved in this browser.

### Improved

- The appearance applies to planning, starting-point and destination map pickers, and 2D/3D driving views while preserving route overlays.

> Changing appearance requires an internet connection to load the selected map style.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.30] — 2026-10-30

Updated planning and location-picker maps

### Improved

- Planning, Choose start on map and Choose destination on map now use OpenFreeMap vector maps, matching the mapping source used by the driving view.

### Fixed

- Live route requests work correctly when no manual avoidance areas are configured. Failed planning clears the loading status and restores retry controls.

> Planning and driving retain separate map views. This update improves map consistency; routing and traffic information still come from their existing providers.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.29] — 2026-10-30

Clearer and more consistent voice guidance

### Improved

- Shorter spoken directions omit long road names and destination sign text while retaining structured road and exit numbers. Full directions remain visible on screen.

### Fixed

- The navigator keeps the selected voice across speech chunks, retries and device voice-list updates. Unavailable voices show a retry warning instead of silently switching to the system default.

> Available voices depend on the device and browser. Lapan waits briefly for device voices to load; select and test your preferred voice in Voice & sound.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.28] — 2026-10-29

More reliable navigation and place matching

### Added

- Automatic OSRM basic routing fallback when live routing is unavailable, with explicit traffic and closure limitations.
- Temporary local avoidance safeguards for reported blocked crossings, applied to route planning, replanning and returned route validation.

### Improved

- Place search prioritises distinctive business names, labels weak matches and requires confirmation. Additional search runs only without a convincing primary match; recent results and failure pauses reduce requests.
- Off-route checks use complete route geometry and sustained accurate GPS evidence. Stale and duplicate fixes are ignored, obsolete retries are cancelled after rejoining, and accepted routes redraw immediately.

### Fixed

- GPS updates no longer overwrite rerouting and retry status messages. Weak GPS fixes no longer jump the driving camera.
- English interface translation hints and fewer redundant navigation and ETA text replacements reduce browser-translator flicker.

> OSRM fallback has no live traffic or road-closure checks. Restricted or unusable route decisions are not silently bypassed.
>
> Reported-junction avoidance is a conservative local workaround, may divert valid nearby traffic, and may return no usable detour. It is not nationwide barrier detection.
>
> Place coverage still varies by provider. Browser extensions may override translation hints. Navigation changes passed automated checks; real driving validation remains necessary.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.27] — 2026-10-29

Clearer visitor statistics

### Added

- Separate visit and daily unique-browser counts alongside page views, with active browsers deduplicated across updated tabs.
- Recent daily visits retain seven days of page views and add visits and unique browsers. Device and browser type breakdowns remain available.

### Improved

- Page-load totals are clearly labelled as page views. Historical totals are retained; new metrics start with this release.
- Privacy information explains rotating daily browser identifiers, 30-minute visit inactivity, storage limitations and opt-out controls.

> Unique browsers are estimates, not unique people. Different browsers, private browsing or cleared storage can count separately. Visits restart after 30 minutes of inactivity or at the next Malaysia day.
>
> No names, IP addresses, GPS coordinates, destinations or routes are stored by the visitor counter. Browser privacy signals and opt-out are respected. Older unique counts cannot be reconstructed.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.26] — 2026-10-28

Automatic toll estimates and navigation improvements

### Added

- Collapsed automatic Class 1 route toll estimates combine matched PLUS, LDP and KESAS charges, with an itemised breakdown and official fare sources. The standalone PLUS calculator remains available separately.
- Optional mapped fixed speed-camera alerts provide on-screen and voice reminders within 600 metres along the selected route. Slow-down prompts use a numeric mapped speed limit when available.
- Search more places provides an additional Malaysian business/address search option when the secondary search service is available.

### Improved

- Automatic rerouting detects deviations sooner and silences outdated directions while a replacement route is being planned. Late route responses cannot replace a newer navigation session.
- Reviewed place coverage and matching now handle more spelling, ligature and punctuation variations.
- Statistics opens in a reusable panel. Back to map preserves the existing map, chosen route and navigation instead of opening another map.

### Fixed

- Missing PLUS charges are included when an entry–exit pair can be identified. Curated matching now covers 63 PLUS plazas, including NKVE and ELITE access points.
- Toll matching accounts for access-ramp boundaries, distinguishes similarly named plazas and checks actual crossings. An unresolved PLUS portion is explicitly marked unavailable rather than silently omitted.

> Automatic toll amounts are partial known subtotals for Class 1 cars, not guaranteed nationwide journey totals. Unsupported or ambiguous charges remain unavailable; missing fares never mean toll-free. Standard fares exclude temporary discounts.
>
> Speed-camera locations come from OpenStreetMap and can be incomplete or outdated. These are not live police reports or a verified enforcement registry.
>
> The additional search service depends on provider access and usage limits. It is currently unavailable for general searches until Search API access is enabled; existing search, reviewed places and Choose on map remain available.

[GitHub change 1](https://github.com/alanchungRM/lapan-malaysia/commit/067d9ac2e15f1d77d808e9e50ebbea53af649970) · [GitHub change 2](https://github.com/alanchungRM/lapan-malaysia/commit/93f6d778b3ac27197fdabbfe5a5b7efc70d2a2cb)

## [1.0.25] — 2026-10-27

Accurate map pin restoration and GPS selection

### Fixed

- Reopening the location picker restores the exact saved pin coordinates instead of an intermediate animated map centre.
- The displayed pin can be confirmed without first tapping or dragging it.

### Added

- Use my current location in the map picker requests a fresh GPS fix, shows reported accuracy and lets you confirm it for either starting point or destination.

> GPS accuracy depends on the device and signal. Permission errors leave the existing pin unchanged; late GPS responses cannot replace a manually adjusted pin.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.24] — 2026-10-27

Delete individual recent places

### Added

- Swipe left on a recent location to reveal Delete, then tap to remove only that place from this browser.
- A row actions button and keyboard controls provide the same delete option without swiping.

### Improved

- Swiping reveals an action without selecting the destination or deleting automatically. Only one row action stays open at a time.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.23] — 2026-10-27

Reliable end navigation

### Fixed

- End navigation closes the driving screen before releasing browser services, so a map, speech or screen-awake cleanup error cannot leave guidance stuck open.
- Ending guidance cancels pending rerouting and ignores late location or route callbacks.
- Arrival invalidates queued GPS callbacks so finished guidance is not restarted by an old location update.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.22] — 2026-10-27

Find typed places and choose locations on the map

### Improved

- Find my route now resolves typed starting points and destinations instead of requiring a suggestion to be selected first.
- Matching places show fuller address details, with a confirmation list when several locations match.
- Search distinguishes no matches from service failures and ignores outdated responses after edits.

### Added

- Choose a starting point or destination by tapping the map or dragging a pin, then confirm the location.

> Place coverage still depends on the search data. Map pins may route to a nearby accessible road; check the entrance before starting.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.21] — 2026-10-26

Uncluttered map credits in landscape

### Improved

- Map credits collapse to a small information control when the driving map loads or the phone rotates.
- The credit control sits away from the speed and navigation buttons, with provider links still available on tap.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.20] — 2026-10-26

Clear speed display and navigation controls

### Fixed

- Speed and recenter controls now share one layout, preventing them from overlapping.
- Control spacing follows the actual height of the ETA panel, including wrapped text and phone safe areas.

### Improved

- The speed readout appears first in the control stack. A compact grid keeps controls accessible in short landscape views.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.19] — 2026-10-26

Live route planning with reported closures

### Improved

- TomTom now chooses the road path using current traffic and reported closures, rather than only estimating the arrival time on an OSRM route.
- Off-route automatic replanning also uses live routing and matching turn instructions.
- Route labels show the provider and when closures were checked at planning time.

### Added

- Explicit basic-routing fallback when the live service is unavailable, labelled road closures NOT checked.

> Coverage depends on the provider. Newly blocked or unreported roads may be missing. Closures are checked when planning or replanning; this release does not add continuous closure monitoring or a manual road-block avoidance button.
>
> A route rejected by live routing is not silently replaced with a basic route. API keys remain server-side.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.18] — 2026-10-25

Anonymous visitor statistics

### Added

- A public Lapan in numbers page showing map-page visits, estimated active tabs, recent daily counts, and broad device/browser totals.
- A browser-local tracking opt-out and support for Do Not Track / Global Privacy Control.

> Counts start with this release and are approximate page visits, not unique people. No names, IP addresses, GPS coordinates, destinations or routes are stored by the visitor counter.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.17] — 2026-10-25

Road numbers and exit signs in directions

### Improved

- Turn instructions include road references, signed exit numbers and signposted destinations when supplied by the routing data.
- The same information appears in navigation, the directions list and spoken guidance.
- Clearer instructions for motorway exits, entry ramps and forks; roundabout exit counts remain separate from signed highway exit numbers.

> Coverage depends on the routing map. Missing exit references are not guessed; an example exit number is not treated as verified road data.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.16] — 2026-10-25

Add Lapan to your Home Screen

### Added

- An English illustrated guide for adding Lapan to an iPhone or Android Home Screen.
- iPhone Safari steps, Android Chrome install instructions, and a Create shortcut fallback.
- Branded Home Screen icons and a web app manifest for supported browsers.

> A shortcut may open in the browser. Internet access is still required for navigation services; there is no offline map download.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.15] — 2026-10-25

Voice guidance your way

### Added

- Voice & sound settings with Normal, Less chatty, Alerts only and Off modes.
- Open settings before a trip or from the speaker button during navigation.
- Voice mode and navigator voice are saved only in your own browser and restored on your next visit.

### Improved

- Less chatty skips distant turn reminders and speaks within 200 metres. Alerts only announces route updates and arrival.
- Manual repeat remains available in enabled modes; Off cancels automatic speech.

> Alerts only does not provide live road-hazard alerts. Device voice availability varies, and browser storage must be available to remember preferences.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.14] — 2026-10-25

Larger, clearer arrival estimates

### Improved

- Larger, high-contrast ETA and remaining journey time during navigation.
- Arrival estimates on route cards are easier to read.
- Navigation actions sit below the journey information on a compact card so they do not squeeze the ETA.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.13] — 2026-10-25

One consistent Lapan icon

### Improved

- The main app, changelog and browser tab use the same green Lapan icon with its white infinity symbol.
- Shared vector artwork keeps the logo consistent across fonts, devices and screen sizes.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.12] — 2026-10-25

A separate toll calculator

### Improved

- Moved the PLUS toll calculator out of route planning into its own Toll calculator option.
- Choose entry and exit plazas without planning a route. Fare estimates are independent of navigation and do not change your journey.
- Removed toll estimates and automatic plaza suggestions from route cards and route selection.

> PLUS fares cover the chosen plazas for a Class 1 car. Other highways are not included; optional manual costs remain in the calculator.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.11] — 2026-10-25

A public home for release notes

### Added

- A mobile-friendly changelog with version numbers, release dates and links to the public GitHub history.
- Open What’s new from the app header, version badge or About & privacy.

### Improved

- Every new release now requires a changelog entry alongside its version update.

> Release notes describe user-facing changes. They do not publish private configuration or credentials.

[GitHub history](https://github.com/alanchungRM/lapan-malaysia/commits/main/)

## [1.0.10] — 2026-10-25

Traffic-aware arrival estimates

### Added

- TomTom traffic-aware ETA for the selected route, including arrival time and remaining journey duration.
- Route matching checks help keep traffic estimates aligned with the road route shown on the map.

### Improved

- Traffic is reassessed at most once every two minutes during navigation.
- The selected route card updates its duration and arrival estimate when traffic data is available.
- Clear labels distinguish TomTom traffic from the baseline road estimate.

> If traffic data is unavailable, a provider limit is reached or the route cannot be matched, Lapan uses the road estimate.
>
> This release adds traffic-aware ETA; coloured live-congestion map overlays are not enabled.

[GitHub change 1](https://github.com/alanchungRM/lapan-malaysia/commit/2012ae2265b94ffb08f6d3d73415703519f2d908)

## [1.0.9] — 2026-10-24

Consistent release numbering

### Improved

- One application version is used across the header and About & privacy.
- New releases increment the patch version. Rebuilds and deployment retries keep the same release number.

[GitHub change 1](https://github.com/alanchungRM/lapan-malaysia/commit/44da086973f05243fa5355dd6c3c86fcf8cd5225)

## [1.0.8] — 2026-10-24

Clearer guidance, voice recovery and map details

### Added

- Mapped traffic-light locations in 2D and 3D views, with a toggle under Map details.
- Arrival clock time, remaining minutes and distance that update with GPS progress.
- A repeat-instruction button and reminders as you approach a turn.
- A visible application version.

### Fixed

- Voice announcements can finish before the next one starts; interrupted or stalled speech gets a bounded retry.
- Unmuting voice guidance triggers a fresh instruction.

### Improved

- Screen-awake starts automatically during navigation and attempts recovery after interruptions, with a compatibility fallback and visible status.

> Traffic-light icons indicate mapped locations only, not live red/green signal status. Coverage may be incomplete.
>
> Screen-awake and voice behaviour depend on browser and phone support. In this release, arrival estimates did not yet use live traffic.
>
> These updates were published under version 1.0.8 before per-release numbering was introduced.

[GitHub change 1](https://github.com/alanchungRM/lapan-malaysia/commit/e056b502d2a5a84368d3adc5c4a1c04cb7d3a917) · [GitHub change 2](https://github.com/alanchungRM/lapan-malaysia/commit/50d9527cc48ebef1ddc48773145038d8cc5fa9ed) · [GitHub change 3](https://github.com/alanchungRM/lapan-malaysia/commit/dc6a27debb811e240ca1d791b9e5768d0e8f9e1c) · [GitHub change 4](https://github.com/alanchungRM/lapan-malaysia/commit/bdd115c0733f47a491a2ebea13756c517bc26ab0)

## Early development — 2026-10-24

Early public development

### Added

- Public source code, tests and a deployment guide on GitHub.
- A compact Quick stops picker for nearby petrol stations, R&R stops and shopping centres.
- Recent locations saved in the browser, device voice selection and PLUS Class 1 toll-fare lookup.

### Improved

- Heading-following 2D navigation, a tilted 3D map, smooth vehicle movement and compact driving controls.
- Automatic rerouting keeps GPS active and retries when the routing connection fails.
- Toll-plaza choices and secondary options stay collapsed until opened.

> This section groups the early public commits; it does not assign version numbers retroactively.
>
> Nearby-stop distances are straight-line distances. Check road access and highway direction. PLUS fares do not include every highway operator.

[GitHub change 1](https://github.com/alanchungRM/lapan-malaysia/commit/2cf6086390019c93cab9a93a4c7fca6fe6d1ab35) · [GitHub change 2](https://github.com/alanchungRM/lapan-malaysia/commit/dccda3f5b9b09685fdad08fadd2020296c83bb78) · [GitHub change 3](https://github.com/alanchungRM/lapan-malaysia/commit/05c993e4e80729ab1e46baf8fa75686ba99bbb1c)
