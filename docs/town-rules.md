# Building a town: JP's rules

Read before starting any town. (Rules added 26 Dec 2026 are for towns built after Nakasu; finished towns stay as they are.)

## Layout
- Start from the real street shape (OpenStreetMap): bends, slopes, diagonals, dead ends. Not a default grid.
- Spread the points of interest (shops, shrine, challengers, landmarks) around the whole walkable area. Every street you can walk must lead to something.
- Size is up to Claude: small is fine, nothing extravagant. The full city is drawn around it; only part is walkable.
- You arrive in front of the station: its own lot, normal size, clear of the shops beside it.
- Buildings between the player and the camera stay low; heights vary everywhere else.

## Places and people
- At least 4 shops to walk into and at least 4 Warlords challengers; more of both in bigger towns. Shops without a challenger are welcome.
- Every shop has its own staff, and no face appears twice. Touristy places have at least one tourist.
- Greetings and goodbyes fit the place and the kind of shop. Goodbyes are Japanese only. Open shops have a lit 営業中 sign.
- Spirits are real creatures, never object-shaped. The boss looks the most impressive.

## Words
- Every town's words are already chosen and locked in src/content/townWords.json. Never remake or edit that file.

## Art
- In the end every town gets its own new art. For now big, famous towns do; smaller ones share a region's building set as a placeholder, with their own landmark, shops and people. Layout, words and conversations don't wait for art.
- New art is drawn by ChatGPT with the approved Dōtonbori pictures attached; JP approves it before anything goes live.
- All Japanese goes through the language review.

## Before saying it is done
- Bots: every street walked, every shop entered and left, every gate, station both ways, shrine, challengers, people not in walls. Screenshots of the whole walkable area.

## Decided, still to build
- Money: every Warlords win and every spirit beaten pays; small shop jobs helping customers in Japanese. Cash only starts to matter once that works.
- Flights where trains don't go (Okinawa), done like the Shinkansen: check-in, gate, window seat.
