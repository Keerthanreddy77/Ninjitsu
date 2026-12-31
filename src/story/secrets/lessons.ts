import type { Secret } from '../types.ts';
/** Lessons people offer openly. Ask Suzu to train you; Ren finds you himself. */
export default [
  { id: 'suzu-ember', kind: 'Lesson', lesson: 'suzu', title: 'Suzu: Ember Burst', who: 'suzu', learn: 'ember', xp: 60, find: { at: [-22.6, 33] }, rumour: 'Fire starts small. So do you.',
    intro: { lines: ['Fire is a held breath with an opinion. Snake, Ram, Tiger.', 'Hands first. If you set fire to my sleeve, you are sewing it.'] },
    steps: [{ t: 'focus', text: 'Answer Suzu’s signs before they fade', n: 4, secs: 2.4, done: { lines: ['Better. Your Ram has stopped looking like a dropped glove.'] } }, { t: 'cast', text: 'Burn three straw men', id: 'ember', n: 3, done: { lines: ['Three out of three. I had money on two.'] } }],
    note: ['Suzu taught you to breathe fire, and mended her own sleeve.'] },
  { id: 'suzu-wave', kind: 'Lesson', lesson: 'suzu', title: 'Suzu: Water Wall', who: 'suzu', learn: 'waterwall', xp: 60, find: { at: [-22.6, 33] }, rumour: 'Water goes round everything, then through it.',
    intro: { lines: ['Tiger, Monkey, Ram. You do not make water. You remind the air that it has some.'] },
    steps: [{ t: 'focus', text: 'Answer Suzu’s signs before they fade', n: 4, secs: 2.3, done: { lines: ['Good. Now knock something over. I find it helps.'] } }, { t: 'cast', text: 'Knock down three straw men', id: 'waterwall', n: 3, done: { lines: ['That was my laundry as well. We will call it clean.'] } }],
    note: ['Suzu taught you to call a wave where there was no water.'] },
  { id: 'suzu-stone', kind: 'Lesson', lesson: 'suzu', title: 'Suzu: Earth Wall', who: 'suzu', learn: 'earthwall', xp: 60, find: { at: [-22.6, 33] }, rumour: 'Earth is patient. Borrow some of that.',
    intro: { lines: ['Boar, Ram, Snake. Earth will not hurry for you, so do not ask it twice.'] },
    steps: [{ t: 'focus', text: 'Answer Suzu’s signs before they fade', n: 4, secs: 2.3, done: { lines: ['Your feet are finally on the ground. I had begun to wonder.'] } }, { t: 'cast', text: 'Bury three straw men', id: 'earthwall', n: 3, done: { lines: ['Now you owe me a flat training yard. I am writing it down.'] } }],
    note: ['Suzu taught you to raise the ground, and added it to your debts.'] },
  { id: 'ren-fire', kind: 'Lesson', title: 'What the Big Ones Are For', who: 'ren', learn: 'fireball', xp: 260, when: { done: 'mask' }, find: { at: [-5.9, 24], r: 1.2, hours: [15, 21] }, rumour: 'Your brother has been seen at the end of the day on the shore by Drum Fields, throwing stones at the lake.',
    intro: { lines: ['[signs] Father brought me here when I was nine. Snake, Ram, Monkey, Boar, Horse, Tiger. I set fire to a duck.', { who: '', say: 'He looks at your hands, then moves your left thumb a finger’s width.' }],
      choices: [{ text: 'Was the duck all right?', do: { trust: { ren: 1 } }, say: ['[signs] It was fine. It came back every year to look at me.'] }, { text: 'Why did you never write?', do: { trust: { ren: 1 } }, say: ['[signs] I wrote forty letters. Every one of them ended with where I was.'] }] },
    steps: [
      { t: 'focus', text: 'Six signs: answer each one before it fades', n: 8, secs: 1.7, done: { lines: ['[signs] Good. Again, with your whole chest this time. Over the water. Away from the ducks.'] } },
      { t: 'cast', text: 'Burn three rafts on the lake', at: [-4.4, 20.4], id: 'fireball', n: 3, size: 0.7, water: true, done: { lines: ['[signs] Small. Mine was small too. It grows each time you use it, if you keep meaning it.', { who: '', say: 'He breathes in, and the whole shore turns orange. When it is dark again he is laughing without any sound.' }] } },
    ],
    note: ['Ren taught you the family fire at the edge of the lake.'] },
] satisfies Secret[];
