# Adding to the story

The story is data. You can add a chapter without touching any game code.

1. Read `bible.md`.
2. Create `chapters/04-your-name.ts`. The game finds the file by itself and plays chapters by `order`, which must be the next number.
3. Run `npm test`. It plays the whole story with different choices and reports misspelled people, places, jutsu and flags, lines that are too long, and paths that never finish.
4. Run `npm run dev` and play it.

## A complete chapter to copy

```ts
import type { Chapter } from '../types.ts';
export default { order: 4, title: 'High Water', quests: [
  { id: 'flood', title: 'The River Rises', giver: 'elder', ryo: 200, xp: 200, accept: 'Show me',
    intro: { lines: ['The river is at the second step. It has never been at the second step.', 'Somebody upstream has shut something. Go and look at Reedmill.'] },
    steps: [
      { t: 'go', region: 'reedmill', text: 'Find out what is holding the river back',
        done: { lines: [{ who: 'garo', say: 'The wheel is jammed. If I open the gate now, your low fields drown. If I wait, my mill goes.' }],
          choices: [
            { text: 'Open it. We will move the sacks', do: { set: { gate: 'open' }, trust: { garo: 1 }, ryo: -50 }, say: [{ who: 'garo', say: 'I will send thirty people with strong backs.' }] },
            { text: 'Hold it one more night', do: { set: { gate: 'shut' }, trust: { garo: -1 } }, say: [{ who: 'garo', say: 'One night. I will sit on the gate myself.' }] },
          ] } },
      { t: 'talk', npc: 'elder', text: 'Tell Elder Daichi', done: { lines: [{ say: 'Wet feet, dry grain. I can live with that sum.', when: { flag: { gate: 'open' } } }, { say: 'The fields are dry tonight. Listen to that wheel, though.', when: { flag: { gate: 'shut' } } }] } },
    ],
    note: ['The river rose, and you chose who would get wet.'] },
] } satisfies Chapter;
```

## Kinds of step

| `t` | The player has to | Extra fields |
|---|---|---|
| `talk` | speak to someone in Salt Road | `npc` |
| `go` | reach a region, or an exact spot | `region`, `at`, `time` in seconds |
| `kill` | beat enemies in a region | `region`, `n` |
| `get` | collect scrolls in a region | `region`, `n` |
| `take` | capture a region | `region` |
| `duel` | win a hand-sign duel | `region`, `foe`, `cast`, `challenge`, `reveal` |
| `hold` | own several regions at once | `n` |
| `level` | reach a level | `n` |

Any step can also have:

- `with: ['suzu']`: people who travel and fight beside the player.
- `meet`: someone waiting at a place.
- `stage`: a title card, a new starting point, the hour, rain, or people in pursuit.
- `done`: the scene played when the step is finished.

## Lines and choices

- Plain text is spoken by whoever the scene belongs to. `{ who: 'ren', say: '…' }` is somebody else, and `who: ''` is narration.
- Start a line with `[signs]` and the speaker's hands form signs while it is on screen.
- `when` shows a line, a choice, a person or a mission only if it fits: `flag`, `not`, `trust`, `done`.
- `do` is what a choice changes: `set` flags, `trust`, `ryo`, `xp`, `guards`.
- `view` places the camera, and `cue` plays `bell`, `blaze` or `drum`.
- If somebody speaks who is not nearby, the game brings them in for the scene.

## Adding a secret quest

Secrets are missions nobody hands out. Put a file in `secrets/` whose default export is a list of them; the game finds it by itself. `secrets/valley.ts` has nine to copy from. `npm test` checks people, jutsu, line lengths and flags.

- `rumour` is what villagers and Kenta say about it. `find` is where it starts: `at`, `r`, `hours`, and `sneak` if the hero must arrive unheard.
- `kind` is shown in the journal. Each hidden secret needs its own.
- `who` is the person there. `when` and `knows` hold it back until a flag is set or enough jutsu are known.
- `lesson: 'suzu'` makes it an open lesson from that person instead of a hidden one.
- Rewards: `learn` a jutsu, `skill` points, `practice`, `ryo`, `xp`.

| `t` | The player has to | Extra fields |
|---|---|---|
| `reach` | be somewhere, perhaps at some hour | `r`, `hours` |
| `still` | stand without moving | `secs`, `hours` |
| `race` | touch lamps in order in time | `path`, `secs` |
| `chase` | catch somebody | `cast`, `path` |
| `stalk` | follow somebody unheard | `path`, `heard` |
| `search` | find things in the grass | `n`, `r`, `what` |
| `steal` | take something from under guard | `by`, `guards`, `what` |
| `beat` | win a fight | `by`, `n`, `captain` |
| `signs` | weave signs worked out from a riddle | `signs` |
| `focus` | answer signs before they fade | `n`, `secs` |
| `cast` | use the jutsu being taught | `id`, `n`, `secs`, `size`, `water` |
| `duel` | win a hand-sign duel | `challenge`, `skill` |
| `give` | hand something over | `what`, `n` |

Pick open ground at least 7 from an enemy banner. A good runner covers about 5 units a second; allow twice the time that takes.

## Adding a person

Add an entry to `cast.ts`. Give them a `home` if they live in Salt Road, `about` lines for the People page and `idle` lines for small talk. Add their want, need and flaw to `bible.md`.

The full list of fields, with comments, is in `types.ts`.
