import type { Line, Person } from './types.ts';
const skin = [0xc08a66, 0xa8714e, 0xd2a07c, 0x8f5c3e], ninja = { style: 'ninja' as const, hair: 0x17120f, skin: skin[0] }, robe = { style: 'robe' as const, face: 'bare' as const, accent: 0 };
/** Everyone with a name. Want, need and flaw are in bible.md. */
export const CAST: Record<string, Person> = {
  elder: { name: 'Elder Daichi', home: [-1.35, -0.75], look: { person: 'elder', ...robe, cloth: 0x5b635a, trim: 0x8a7a5c, head: 'hat', skin: skin[0], hair: 0x4a4540, hairShape: 3 },
    about: ['Leads the Hidden Reed. He answers hard questions with talk of rice.', { say: 'He told Salt Road the truth about the bridge, and stayed to be looked at.', when: { flag: { truth: 'told' } } }, { say: 'He carries the truth about the bridge. So do you.', when: { flag: { truth: 'kept' } } }],
    idle: ['The seedlings do not care who holds the hill. I find that restful.', { say: 'Three families walked past my door this morning. The fourth stopped and left turnips.', when: { flag: { truth: 'told' } } }, { say: 'You look at me differently now. I had wondered what that would be like.', when: { flag: { truth: 'kept' } } }] },
  suzu: { name: 'Suzu', job: 'teacher', home: [1.95, 1.75], look: { person: 'suzu', ...robe, cloth: 0x6a4d50, trim: 0xb8a888, head: 'hair', skin: skin[1], hair: 0x2a1c14, hairShape: 4 }, color: 0x6a4d50,
    about: ['Trained beside your brother. Keeps count of every favour.', { say: 'Knows Ren is alive. Has not said what she feels about it, twice.', when: { done: 'mask' } }],
    idle: ['Your left hand is late on the Ram sign. Ren had the same trouble.', { say: 'He is alive and he wrote to nobody. I am composing a speech.', when: { done: 'mask' } }, { say: 'I gave Ren the speech. He applauded. I may forgive him in the spring.', when: { done: 'ember' } }] },
  shop: { name: 'Hana, merchant', job: 'shop', home: [0.45, -2.35], look: { person: 'woman2', ...robe, cloth: 0x54604a, trim: 0xa89a7a, head: 'hat', skin: skin[3], hair: 0x201814, hairShape: 6 } },
  board: { name: 'Kenta, contracts', job: 'contracts', home: [-2, 1.35], look: { person: 'man2', ...robe, cloth: 0x4d5a6a, trim: 0x9a8f78, head: 'hat', skin: skin[2], hair: 0x4a4540, hairShape: 5 } },
  tomo: { name: 'Tomo', size: 0.86, home: [1.25, -1.35], when: { done: 'road' }, look: { person: 'tomo', ...ninja, cloth: 0x6a5a34, trim: 0x2c2820, accent: 0x7d6a3c, head: 'hair', face: 'bare', skin: skin[2], hairShape: 7 },
    about: ['Fourteen. Times himself on every road in the valley.', { say: 'Runs messages for the clan. You hear of raids sooner because of him.', when: { flag: { tomo: 'runner' } } }, { say: 'Told to stay behind the walls. He helps in the fields and glares at the gate.', when: { flag: { tomo: 'home' } } }],
    idle: ['Four minutes six to the ferry! There was a goose. I would have had four flat.', { say: 'I only need one arm to run. Watch. No, you are not watching.', when: { done: 'five' } }, { say: 'Ren says I land too hard. He signed it. I made him sign it again so I could learn the sign for “hard”.', when: { done: 'ember' } }] },
  ren: { name: 'Ren', size: 1.04, look: { person: 'ren', ...ninja, cloth: 0x2f3c52, trim: 0x1e2024, accent: 0x3d5570, head: 'band', face: 'bare', vest: true, hairShape: 4 },
    about: ['Your older brother. He held the Moonshade bridge.', { say: 'Alive. The smoke took his voice, so he speaks with his hands.', when: { done: 'mask' } }] },
  mask: { name: 'The White Mask', skill: 'fair', color: 0x4a4a48, look: { ...ninja, cloth: 0xb9b4a6, trim: 0x2a2826, accent: 0x4a4438, head: 'hood', face: 'fox' } },
  akane: { name: 'Lady Akane', skill: 'fierce', color: 0x6a2a24, look: { person: 'akane', ...ninja, cloth: 0x6a1f1c, trim: 0x1a1616, accent: 0x8a3c28, head: 'hair', face: 'bare', vest: true, hairShape: 4 },
    about: ['Leads Hidden Ember. Says your clan burned the bridge.', { say: 'Lost thirty-one people at the bridge. Her son was the ninth.', when: { done: 'ember' } }] },
  garo: { name: 'Garo of the Sand', look: { person: 'garo', ...ninja, cloth: 0x6b5836, trim: 0x2c241a, accent: 0x9a7a3c, head: 'band', face: 'wrap', vest: true, skin: skin[1], hairShape: 6 },
    about: ['Captain of Hidden Dune. Four thousand people eat from his mill.', { say: 'You share the mill. Hidden Dune no longer raids you.', when: { flag: { dune: 'pact' } } }, { say: 'You sent him home with empty carts. Hidden Dune remembers.', when: { flag: { dune: 'broken' } } }] },
  // People found only through secrets.
  jubei: { name: 'Jubei, no fixed address', size: 1.05, look: { person: 'jubei', ...robe, cloth: 0x6b3f34, trim: 0xb09a70, head: 'hair', skin: skin[0], hair: 0x9a958c, hairShape: 9 }, about: ['Fishes without a hook. Has a poem about every inn that threw him out.', { say: 'Taught your brother before he taught you.', when: { done: 'mask' } }], idle: ['I am working on a poem. It has one word so far, and I do not like it.'] },
  rin: { name: 'Rin, lamp thief', size: 0.96, look: { person: 'rin', ...ninja, cloth: 0x3a3440, trim: 0x1c1a20, accent: 0x7a4a2a, head: 'band', face: 'wrap', skin: skin[2], hairShape: 7 }, about: ['Steals flames, never lamps.'], idle: ['One at a time. Fire hates being counted.'] },
  enshu: { name: 'Enshu, the drowned monk', color: 0x35505a, look: { person: 'elder', ...robe, cloth: 0x4a5f66, trim: 0x8fa0a0, head: 'hat', skin: skin[3], hair: 0x8a8a86, hairShape: 3 }, about: ['Rang a bell under the lake for forty years.'], idle: ['Listen. No, after that.'] },
  sayo: { name: 'Sayo', look: { person: 'sayo', ...robe, cloth: 0x4a5148, trim: 0x7f8a7a, head: 'hair', skin: skin[0], hair: 0xb0aca4, hairShape: 4 }, about: ['Blind for thirty years. Has never been surprised, except by you.'], idle: ['You had fish for lunch. It is all right. So did the man behind you.'] },
  isamu: { name: 'Isamu, Ember medic', look: { person: 'isamu', ...ninja, cloth: 0x5a2a24, trim: 0x231c1b, accent: 0xb0a48c, head: 'band', face: 'bare', skin: skin[1], hairShape: 5 }, about: ['Told Lady Akane to stop, and was left behind for it.'], idle: ['Do not sit there. That is my good leg.'] },
  toku: { name: 'Toku', size: 0.92, look: { person: 'sayo', ...robe, cloth: 0x6a5c3c, trim: 0x9a8c64, head: 'hat', skin: skin[1], hair: 0x8f8a82, hairShape: 3 }, about: ['Has lost one ox, one spade and one tax collector’s hat to her field.'], idle: ['It is not hungry. It is just wide.'] },
  shade: { name: 'Yoru', color: 0x3a3a4a, look: { person: 'yoru', ...ninja, cloth: 0x3a3f4a, trim: 0x17181c, accent: 0x6a6f7a, head: 'band', face: 'wrap', skin: skin[2], hairShape: 6 }, about: ['Learns everything you learn, a week later.'], idle: ['Go on. Do the next thing. I will catch up.'] },
};
/** What people in the villages say in passing. The later, more particular lines are preferred. */
export const VILLAGERS: Line[] = [
  'The rice came in late this year. So did the soldiers.', 'I sleep better when I can see your banner.', 'They say the lake holds you up if your chakra is steady. I will stay on the bridge.', 'If you are going north, take pills. Nobody there will sell you any.', 'The mountain regions make a blade sharper. Something in the ore.',
  { say: 'You are the one who rang the bell. My children were in bed that night. Thank you.', when: { done: 'bridge' } },
  { say: 'He stood in the square and said it aloud. The oil, the bell, all of it. My mother threw a sandal. Then she sat down next to him.', when: { flag: { truth: 'told' } } }, { say: 'My uncle packed up when he heard. I stayed. At least here they tell you.', when: { flag: { truth: 'told' } } },
  { say: 'The elder does not sleep. His lamp is on all night. Is he ill?', when: { flag: { truth: 'kept' } } },
  { say: 'Sand carts at the mill, and nobody drew a sword. I counted the sacks twice.', when: { flag: { dune: 'pact' } } }, { say: 'They burned a barn by the south paddies. Sand on the floor. You know who.', when: { flag: { dune: 'broken' } } },
  { say: 'There are two banners on the bridge now. The children use them as goalposts.', when: { flag: { akane: 'pact' } } },
];
/** Lines of the closing page. Only those that fit what the player did are shown. */
export const ENDING: Line[] = [
  'You walk back from the bridge. It takes an hour. You have never known how long that road is.',
  { say: 'Lady Akane keeps the north bank and you keep the south. Once a year both sides read thirty-two names on the bridge. You read the last one, and he waves.', when: { flag: { akane: 'pact' } } },
  { say: 'Hidden Ember went over Frost Gate with its dead written on a long strip of cloth. The valley is quiet. Some mornings the quiet sounds like something waiting.', when: { flag: { akane: 'exile' } } },
  { say: 'Daichi teaches children to plant in straight rows. When they ask about the bridge, he tells them.', when: { flag: { truth: 'told' } } },
  { say: 'Daichi died in the first week of spring, before he had told anyone. You found the speech in his sleeve. You read it in the square yourself.', when: { flag: { truth: 'kept' } } },
  { say: 'Garo’s first grain cart came back full of glass beads for Tomo’s sling. Nobody knows what he meant by it.', when: { flag: { dune: 'pact' } } },
  { say: 'The mill wheel still turns under guard. Four guards by day, eight by night.', when: { flag: { dune: 'broken' } } },
  { say: 'Tomo ran the river road in three minutes fifty-eight. Ren held the bell rope and let him ring it.' },
];
