import type { Secret } from '../types.ts';
/** The old man at the ferry, and the jutsu that needs no signs. */
export default [
  { id: 'jubei', kind: 'Apprenticeship', title: 'A Line With No Hook', who: 'jubei', learn: 'spiral', xp: 320, find: { at: [-14, 14], r: 1.2 },
    rumour: 'There is an old man on the lake shore by the ferry, fishing without a hook. He says the fish come up to argue.',
    intro: { lines: ['Quiet. You are frightening the fish. There are no fish, but I was enjoying the idea.', 'Jubei. Traveller, poet, asked to leave four inns. You run like somebody who was taught to run away.'],
      choices: [{ text: 'I came back, didn’t I?', do: { trust: { jubei: 1 } }, say: ['So you did. That is the harder direction.'] }, { text: 'What do you catch with no hook?', do: { trust: { jubei: 1 } }, say: ['Students, mostly. I throw them back.'] }],
      then: ['I put five lamps out on the water this morning. Bring me the light from each before the first goes out, and I will show you something with no hand signs in it at all.'] },
    steps: [
      { t: 'race', text: 'Run across the lake and touch all five lamps in time', path: [[-10.4, 11.5], [-6, 9], [-2, 13], [-5, 17.5], [-10, 15.2]], secs: 8, done: { lines: ['Ha! You looked at your feet twice. The water noticed. I will allow it.', 'Here, a waterskin. Now make the water inside it turn. No, do not shake it. Ask it.'] } },
      { t: 'focus', text: 'First stage, turning: answer each sign before it fades', n: 6, secs: 2.1, done: { lines: ['It burst all down your front. Perfect. That is what it is supposed to do.', 'My own teacher took a month to tell me that. I had a cough for the whole of it.', 'Now put the water aside and turn the air. Those straw men owe me money.'] } },
      { t: 'cast', text: 'Second stage, force: burst three straw men with the unfinished sphere', id: 'spiral', n: 3, size: 0.55, done: { lines: ['It leaks. You are pushing so hard that it runs out between your fingers.', { who: '', say: 'Boots on the shingle. Four of them, and one is holding a very long bill.' }, 'Ah. Those will be from the fourth inn.'] } },
      { t: 'beat', text: 'Send Jubei’s creditors home', by: 'rogue', n: 4, captain: 'Innkeeper Bunta', done: { lines: ['You could have just paid them. I could have just paid them. Well.', 'Did you feel it, though? You stopped thinking about your hand because you were thinking about me.'], choices: [{ text: 'You did this on purpose', do: { trust: { jubei: 1 } }, say: ['I ran up that bill for eleven days. Teaching is expensive.'] }, { text: 'You owe me a dinner', do: { trust: { jubei: 1 } }, say: ['There is an inn I can still go to. It is a long walk.'] }], then: ['Last stage. Hold it steady while everything else moves.'] } },
      { t: 'cast', text: 'Third stage, holding it: burst four straw men before the time runs out', id: 'spiral', n: 4, size: 0.8, secs: 48, done: { lines: [{ who: '', say: 'The sphere sits in your palm and hums. The grass lies flat in a ring around you.' }, 'Three years. It took me three years. If you tell anybody I will say it was two.', 'I had a student with your left hand. He sent me one letter, about a bridge. Go and find him if you can.'] } },
    ],
    note: ['An old man with no hook taught you to hold a storm in one hand.'] },
] satisfies Secret[];
