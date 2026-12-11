# Sunwell
A quiet solarpunk aquaponics game. Build a greenhouse, complete water loops, and watch the garden settle in.

## Play
[Play Sunwell in your browser](https://jesserweigel.github.io/sunwell/). No account or install required. Creative and Stewardship farms save separately in your browser, and local copies do not share saves with the live site.

To run locally, serve the files in `dist/` with a static web server, then open `index.html`.

- **Creative:** every part is available. Build for looks, inspect or watch your farm.
- **Stewardship:** begin with bare ground and basic parts. Make a square with a tank, pipe, biofilter and bed. Add solar anywhere. Add a battery, then advance time from the workbench. A power shortage stops the pump; an imbalanced loop slows growth instead of killing fish. Watching and leaving the page do not advance farm time.
- **Habitat:** Mountain Glasshouse and Tideglass Coast support the same layout, with different sun and water-temperature modifiers in Stewardship.
- Open any workbench category to read its part cards before placing anything. Inspect a tile for connected-loop readings. Closing the first loop, harvesting a crop and powering a full night unlock parts.

Rates for fish waste, filtration and plant demand are illustrative game units. Watt and watt-hour accounting follows the game clock, with simplified solar output and no battery losses. Not fish-care instructions. Inspiration: [FAO aquaponics basics](https://www.fao.org/newsroom/story/Seven-rules-of-thumb-to-follow-in-aquaponics/en) and [U.S. DOE solar and storage](https://www.energy.gov/cmei/systems/solar-integration-solar-energy-and-storage-basics).

## Test
`node --test tests/farm.test.cjs`

The included soundtrack is the original synthesized loop After the Rain.
