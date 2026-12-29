# Sunwell
A quiet solarpunk aquaponics game. Build a greenhouse, complete water loops, and watch the garden settle in.

## Play
[Play Sunwell in your browser](https://jesserweigel.github.io/sunwell/). No account or install required. Creative and Stewardship farms save separately in your browser, and local copies do not share saves with the live site.

To run locally, serve the files in `dist/` with a static web server, then open `index.html`.

- **Creative:** every part is available. Build for looks, inspect or watch your farm.
- **Stewardship:** begin with bare ground and basic parts. Make a square with a tank, pipe, biofilter and bed. Add solar anywhere. Add a battery, then advance time from the workbench. A power shortage stops the pump; an imbalanced loop slows growth instead of killing fish. The power panel reports actual demand served by solar or stored energy, plus charging and outages. Filters only process waste when they are on a closed return path. Watching and leaving the page do not advance farm time. Each unlocked crop gets a free nursery start if none is planted or banked. Collect seeds from a mature bed to replant it and bank a packet for another bed. Harvesting does not produce seed packets; undo restores the bank. When multiple crops mature, the farm workbench offers Harvest all or Collect all seeds, each as a single undoable action; inspect a bed for individual choices. At night, crops grow at half their usual rate with circulating water, or at the daytime rate if a powered lantern is within two tile steps. Lanterns never stack their benefit and pumps take power priority. Inspect a lantern to compare six-hour crop growth, stored energy and overnight circulation with it enabled or switched off. Switch it off in the inspector to save power without removing the decoration; enable it again at any time. Inspect a tank to change between standard and light stocking. Light stocking halves the relative waste and nutrient potential, without changing pump demand, so it can relieve filtration overload. For a connected tank, the inspector forecasts its loop’s current waste and delivered nutrients, plus how many beds would grow more or less over the next six hours if stocking changed. This is a reversible game abstraction, not a real stocking recommendation. Inspect a connected filter to compare a permitted replacement’s loop capacity, whole-farm pump demand, and six-hour circulation and crop growth before building it. Inspect any installed solar panel or battery to preview the consequences of removing it, including storage lost immediately and expected circulation through dawn. Older saves retain their beds and unlocks, without inventing spare packets.
- **Habitat:** Mountain Glasshouse and Tideglass Coast support the same layout, with different sun and water-temperature modifiers in Stewardship. Moving to another habitat preserves the layout; Undo restores the previous habitat and farm state.
- Open any workbench category to read its part cards before placing anything. Inspect a tile for connected-loop readings. Use Move in the inspector to relocate an installed part to an empty tile in either mode. Crop maturity, seed packets, battery charge, stocking and lantern settings are preserved; plumbing may need reconnecting. Cancel with Inspect or Escape, and undo a move in one step. Building over another part asks you to confirm the replacement, including any lost crop progress, stored energy or seed packet. Cancel keeps the original part; confirmed replacements undo in one step. The explicit Remove tool still removes a chosen part directly. Closing the first loop, harvesting a crop and powering a full night unlock parts. Before the overnight milestone, the workbench shows elapsed powered hours separately from the remaining forecast; if power was interrupted, start again at the next dusk.

Rates for fish waste, filtration and plant demand are illustrative game units. Watt and watt-hour accounting follows the game clock, with simplified solar output and no battery losses. Not fish-care instructions. Inspiration: [FAO aquaponics basics](https://www.fao.org/newsroom/story/Seven-rules-of-thumb-to-follow-in-aquaponics/en) and [U.S. DOE solar and storage](https://www.energy.gov/cmei/systems/solar-integration-solar-energy-and-storage-basics).

## Test
`node --test tests/*.test.cjs`

## Music
Use the sound icon to opt in. Each habitat has its own playlist, with short crossfades between tracks. Mountain Glasshouse and Tideglass Coast recordings were generated locally with [ACE Music](https://acemusic.ai) v1 Flash. Only the rendered recordings are included, not the model or its runtime. The original synthesized track, *After the Rain*, remains as a fallback.

Recording details (ACE Music v1 Flash local CLI v0.1.0, [model terms](https://huggingface.co/ACE-Music/ACE-Music-V1-Flash/blob/746e9c989fe1180c0e7ba0706c607bbfbe663799/LICENSE)):

| Habitat | Tracks in playback order | Generation seed |
| --- | --- | --- |
| Mountain Glasshouse | Glasshouse Morning; Canopy Rhythm; Terrace Light; Rain on the Roof | 104; 104 (score); 147; 226 (score) |
| Tideglass Coast | First Tide; Salt Mist; Harbor Lights | 237; 352 (score); 499 |
