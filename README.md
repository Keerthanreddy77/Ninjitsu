# Twelve Signs

An open-world ninja RPG in the browser. You ran from a burning bridge six years ago; now you are home, and the war is about who lit it. Run, leap from tree to tree and cross water through a valley of 19 regions, make choices people remember, learn jutsu from teachers, scrolls and secret quests, and raise your clan's banner while two rival clans raid you back. The original board-style conquest game is still here as "Board game mode" on the title screen, or at `#board`.

## Run it

    npm install
    npm run dev       # play at http://localhost:5188
    npm test          # rules, duels, computer players and every path through the story
    npm run build     # production files in dist/, for any static host

## Where things are

- `src/core`: all rules, with no graphics. `rpg.ts` holds levels, prices, missions, territory and the clan war; `game.ts` and `ai.ts` run the board mode; `duel.ts` runs hand-sign duels.
- `src/story`: chapters, secret quests, practice scrolls, people and dialogue, written as data. To add a chapter or a secret, read `src/story/README.md`; for who everyone is, `src/story/bible.md`.
- `tools`: `people.py` bakes the heads (faces, hair, expressions) and `foliage.py` makes the leaf and branch pictures. Run them only to change a face or a plant; the results are already in `public`. A new character picks a face with `person` in `src/story/cast.ts`.
- Speed: `src/world/post.ts` `pace` lowers sharpness a little when a scene drops under 60 frames a second and raises it again later. Trees (`src/world/flora.ts`) and people (`range` in `src/open/body.ts`) get simpler with distance.
- `src/open`: the open world. `play.ts` is the game flow and controls, `moves.ts` running, leaping, body flicker and substitution (speeds are at the top), `fight.ts` combat, jutsu effects and enemy behaviour, `secrets.ts` secret quests while they are being played, `land.ts` the walkable valley, `body.ts` and `outfit.ts` characters, `hud.ts` the interface.
- `src/world`: terrain, trees, buildings, weather and post-processing, shared by both modes. `water.ts` is the reflecting lake and river.
- `src/duel`, `src/ui`: first-person duels, menus and settings.
- `src/board.ts`: board mode.
- `src/theme.ts`: every name tied to the fan setting. Set `FAN` to `false` to remove them.
- `src/core/content.ts`: clans, styles, jutsu and balance numbers. How jutsu grow (`RANKS`, `GROWTH`) and the skill tree (`SKILL`) are in `src/core/rpg.ts`; what they look like is in `src/duel/elements.ts` and `forms.ts`.

## Rights

An unofficial, free fan game. It uses original characters, clans and art, and is not affiliated with or endorsed by the rights holders of Naruto. Asset credits are in `public/CREDITS.txt`.
# Ninjitsu
