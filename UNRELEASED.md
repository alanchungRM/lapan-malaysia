# Pending website release notes

- Show recent daily visits newest first on Lapan in Numbers.

- Group navigation figures under Navigation statistics and improve mobile readability.

- Show rain and thunderstorm effects on the planning map using MET Malaysia forecasts and warnings.

- Use a PNG favicon for Google Search on the canonical production domain.

- Add a palm-and-sunset backdrop to the GTA Sunset route planner.

Nationwide POI coverage and the 878,679-listing total were incorporated into the existing v1.0.43 notes on 18 November 2026. Other maintenance items remain pending.

- Additional-place search maintenance: common-word intersection fixes and an immediate, cancellable loading dialog.

- Document contributor-owned POI hosting and keep deployment-specific account and origin settings out of public source.


- Preserve production homepage and changelog indexability with canonical URLs, crawlable robots and sitemap, and SEO regression checks.
- Show report confirmation within 300 m with a visible 15-second countdown and automatic dismissal.
- Match additional-place selection and close controls to the active skin.
- Improve three-digit speedometer spacing and allow clearing the starting point independently.
- Use English Kokoro Heart by default while preserving saved voice choices, and improve routing restriction and U-turn guidance.

- Staging: record upstream Valhalla failures without route details.

The following items are recorded in GitHub CHANGELOG.md under v1.0.38, but are not yet included in the website release notes.

- Prepare alternate routing-provider support, with provider-aware guidance, traffic refreshes and existing OSRM fallback.

- fix HERE motorway and U-turn instruction handling that rejected valid car/motorcycle routes, and show specific routing failures instead of hiding them behind a generic motorcycle error.

- accept HERE middle-branch guidance at forks and motorway entries and retain the branch in English/Malay directions and voice, with regression coverage for all documented vehicle instruction types.

- calculate HERE Car toll subtotals from existing local Class 1 fare data and HERE toll-road markers. Known prices remain partial; missing prices remain unavailable. No HERE toll-pricing or extra TomTom routing requests; motorcycle toll pricing remains unavailable.

- Historical promotion baseline before Valhalla became the fallback. Retain provider controls and the motorcycle fallback restriction.

## Next public release scope

Owner approved the road-report countdown, themed place picker, clear starting point, speedometer spacing and default English voice notes. Omit routing fixes and search-indexing maintenance from the next public release announcement. Nationwide POI search and external storage are now promoted to production; actual deployment-specific configuration remains private. Do not increase the visible version or publish new release entries until authorized.

- Recover additional TomTom options near reported road dividers when the primary search returns a single route. The additional candidates pass the same local restriction and closure checks.
- Keep primary TomTom route searches available when only an optional alternative request is rate-limited.
- Retry eligible TomTom searches near a divider before falling back when the initial search finds no usable route.

- Add opt-in RV campsite search and Quick Stops for Car mode. Show nearby campsites from the current GPS fix and allow saving their details to the device for offline access.
- Make Quick Stops collapsible and match its chevron to the active theme.
- Keep navigation controls responsive after rotation, keep the Then preview visible in landscape, and align the navigation pointer to the projected route.
- Switch spoken directions when the app language changes during active navigation.

- Update the Persiaran Delima / Persiaran Bayu Impian 2 junction for the new traffic signal and northbound turn-only restriction.

- Wrong-direction reports can include a reason and the turn, road or exit the driver expected.

- Restore standard driving route line width in 2D and 3D, including traffic overlays.

- Web: offer explicit journey recovery after interruption (browser-local destination and preferences, 12-hour expiry, confirm and calculate a current route using fresh GPS). Support fresh alternatives during guidance with keep-current, refresh and a theme-aware sticky close control that cancels pending requests without ending navigation.

- Web: opt-in Remember this route saves only eligible completed single-leg journeys on the device (coarse GPS corridor, up to 12 preferences for 90 days); match against fresh TomTom/HERE routes and never silently select or force an old route. Saved preferences can be cleared.

- Web: keep navigation instructions and arrival panels separate on compact screens; display one priority warning at a time. Make Back to map follow Classic, Adaptive (day/night) and GTA Sunset.

- Shopping Quick Stops remain route-only in production: no Explore this mall, external mall website or official directory actions.

- Automatically reconnect GPS during navigation or rerouting without losing the destination, and resume from a fresh location.
- Add optional persistent limits and validation for public API requests and community reports, including safe routing fallback.
