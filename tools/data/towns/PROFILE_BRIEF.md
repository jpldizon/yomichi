# Brief: research town profiles (Yomichi)

Yomichi is a Japanese-learning adventure game set in real Japan. Each town is a ~1–1.5 km area of a real place, built at
true scale from OpenStreetMap (streets, building footprints, shops). Art comes from reusable neighbourhood kits
(neon entertainment, trendy youth streets, shopping arcade, big avenue and business, shitamachi residential, old town and
temple streets, station-front suburb, port and waterfront, onsen town, rural village, castle town, island town, snowy north
town, resort/beach) plus a few one-off pieces per town. Your profile is what makes the town look and feel like ITSELF: the
builder will follow it without asking anyone. Be concrete and visual (materials, colours, heights, what is on the street),
not touristy prose.

For each town assigned to you (its entry is in tools/data/towns/regions/<region>.json: id, name, centre, bbox, landmarks),
research it with web search (Wikipedia/Wikimedia Commons, official tourism sites, japan-guide.com, local city pages, travel
blogs and photo-heavy pages; Street View descriptions where you can find them) and write ONE file:
tools/data/towns/profiles/<town id>.md with exactly these sections:

## Summary
2–3 sentences: what this place is and what it feels like at street level. Day/night character.

## Kit
Primary kit and secondary kits (from the list above) and which streets/parts of the bbox use which.

## Exteriors
Building types, typical heights (storeys), materials and colours (e.g. dark wooden machiya with bengara-red lattices; white
plaster kura with black tile; glass and stone towers; mixed-use 5–8 storey pencil buildings with signboards), roofs, signage
style (vertical kanban, neon, noren, lanterns, chōchin), shutters, balconies, AC units, vending machines density, greenery.
List 5–10 SIGNATURE details a visitor would recognise.

## Streets
Street widths, paving (asphalt / stone / tiled arcade floors), covered arcades, alleys (yokochō), utility poles & wires
(present/buried), canals/rivers, slopes and stairs, bridges, plazas, traffic (cars, bikes, rickshaws, trams), street
furniture, trees, seasonal decorations.

## Landmarks
First VERIFY each landmark's lat/lon (and the town's bbox/centre) against a real source (Wikipedia coordinates, OSM,
official site); some region-file coordinates were written from memory. Start this section with a line
`Corrections: <landmark>: <lat>, <lon> (source)` for every one you fix, or `Corrections: none`.
For every landmark in the bbox: what it looks like (shape, size in metres, colours, materials), what to draw as the one-off
piece, and where it sits. Add any important landmark missing from the region file (with lat/lon).

## Shops and interiors
The shop mix (what you see most: ramen, udon, izakaya, konbini, souvenir, kimono rental, drugstores, pachinko, cafés...).
Local specialities (food the town is known for, e.g. Hakata tonkotsu ramen, Sanuki udon, takoyaki) and what a typical local
shop looks like INSIDE (layout, counter vs tables, ticket machine or not, decor, materials). 2–4 town-specific interior types
if any (e.g. machiya tea house, yatai stall, onsen ryokan lobby, sake brewery).

## People
Who is on the street and in what share (e.g. 40% tourists, 25% office workers, 15% students, 20% locals/elderly), with what
they wear (salaryman suits, school uniforms, kimono rental, hiking gear, yukata at onsen towns), and time-of-day shifts.
Staff types in local shops. Anything notable (deer in Nara, rickshaw pullers in Arashiyama, monkeys...).

## Sound and atmosphere
Ambient sounds, smells, typical music/jingles, seasonal festivals (name, month), the local dialect (name; 3–5 common words
or phrases with meaning), and one line of what a local shopkeeper might say in that dialect.

## Art notes
What the kits cannot cover: a short list of one-off pieces this town needs (beyond the landmarks), with a one-line visual
description each. Colour palette for the town (5 hex colours).

## Sources
Bulleted links to the pages you actually used.

Length: 500–900 words per profile. Write in English (Japanese names in Japanese too). No invention: if you cannot find
something, say "unknown" rather than guess. When done, reply with only the town ids you wrote.
