# Brief: pick the towns of one region (Yomichi)

Yomichi is a Japanese-learning adventure game set in real Japan, built from OpenStreetMap at true scale (each town is a ~1–1.5 km
area of a real place you walk around). The player (an American who has visited Tokyo/Nezu, Gunma onsen, Osaka/Namba,
Fukuoka, Kumamoto) explores town by town. The whole vocabulary is split equally across Japan's 47 prefectures; inside each
prefecture its towns are tiered by language difficulty: easy, medium, hard (every tier mixes levels; tier is about words,
not about the place). The owner wants the world RECOGNIZABLE: the most famous, popular, trendy and iconic places first.

For EACH prefecture in your region:
1. Pick 3 towns (one per tier), or up to 6 for very big/rich prefectures (Tokyo, Osaka, Kyoto, Kanagawa, Hokkaido, Fukuoka,
   Aichi, Hyogo, Okinawa may have 4–6; extra towns share a tier). Prefer the iconic: famous districts, landmark areas,
   trendy streets, beloved old towns, onsen towns, castle towns. Spread variety (big-city district vs old town vs onsen vs
   port vs rural) within a prefecture. Tier assignment: easy = the most welcoming/famous first visit; hard = the
   denser/busier or more specialised place; but any place can be any tier.
2. Each town is a walkable area of about 1–1.5 km across. Give its centre (lat, lon) and a bbox [south, west, north, east]
   in decimal degrees that contains its core streets and its landmarks (keep area ≤ 0.0002 deg²; e.g. 0.012 × 0.015).
3. List the landmarks INSIDE each town's bbox (temples, shrines, castles, towers, famous crossings/streets/signs/markets,
   bridges, statues), each with lat/lon.
4. List the prefecture's other iconic sights that are NOT in a town (nature, remote sites): mark each as a "special place"
   (its own scene: e.g. a bamboo grove walk, a mountain climb, a gorge, a monkey park, a famous garden, an island) with
   lat/lon and one line on how it could be played (e.g. third-person walk, viewpoint, boat ride).
5. Make sure the region's MOST famous sights all appear somewhere (in a town or as a special place).

Use web search to verify coordinates and facts (Wikipedia/Wikimedia, official tourism sites, japan-guide.com). No guessing
coordinates: look them up.

Write ONE JSON file: /home/claude/yomu2-game/tools/data/towns/regions/<region>.json with this shape:
{ "region": "kansai", "prefectures": [ { "pref": "Osaka", "pref_ja": "大阪府",
    "towns": [ { "id": "dotonbori", "name": "Dōtonbori & Namba", "ja": "道頓堀・難波", "tier": "easy",
                 "kind": "neon entertainment district", "why": "one line", "center": [34.6687, 135.5013],
                 "bbox": [34.6640, 135.4930, 34.6740, 135.5080],
                 "landmarks": [ { "name": "Glico sign", "ja": "グリコサイン", "lat": 34.6688, "lon": 135.5011 } ] } ],
    "special_places": [ { "name": "...", "ja": "...", "lat": 0, "lon": 0, "play": "one line" } ] } ] }
Kinds to use (closest fit): neon entertainment district, trendy youth streets, shopping arcade, big avenue and business,
shitamachi residential, old town and temple streets, station-front suburb, port and waterfront, onsen town, rural village,
castle town, island town, snowy north town, resort/beach.
For Osaka keep "dotonbori" exactly as above (already built) as one of its towns.
Reply with only: number of towns, number of landmarks, number of special places, and any prefecture you found hard.
