import type { Chapter } from '../types.ts';
/** Opening. Movement is taught by running for your life; the story hook is what the bell does. */
export default { order: 0, title: 'The Bell', quests: [
  { id: 'bridge', title: 'The Night of the Bridge', auto: true, ryo: 0, xp: 0,
    stage: { card: ['Six years ago', 'East of the Moonshade bridge'], at: [39, 33.4], toward: [22, 32], clock: 21.6, rain: 0.9, chase: { by: 'ember', n: 4 } },
    intro: { lines: [{ who: 'ren', say: 'Up. They are through the trees. Can you run?' }], choices: [{ text: 'Faster than you', say: [{ who: 'ren', say: 'Prove it on the way.' }] }, { text: 'How many are there?', say: [{ who: 'ren', say: 'More than we have legs. Go.' }] }] },
    steps: [
      { t: 'go', region: 'moonshade', at: [8.9, 32.3], with: ['ren'], text: 'Hold Shift and run for the bridge. Space leaps, and near trees it carries you from trunk to trunk',
        done: { lines: [{ who: 'ren', say: 'One plank wide in the middle. One person could hold it all night.' }, { who: 'ren', say: 'Daichi is waiting for the bell. When it rings, he knows the crossing is clear. You ring it.' }],
          choices: [{ text: 'You are coming with me', say: [{ who: 'ren', say: 'You are quick and I am stubborn. We should each do what we are good at.' }] }, { text: 'I will ring it and come back', do: { set: { promise: true } }, say: [{ who: 'ren', say: 'Then I will only have to be stubborn for a little while.' }] }], then: [{ who: 'ren', say: 'Do not stop on the road. Go.' }] } },
      { t: 'go', region: 'drum-fields', at: [-9, 30.6], meet: { cast: 'ren', at: [7.2, 31.1], pose: 'Sword_Idle' }, text: 'Cross the bridge. Press V to body flicker forward',
        done: { lines: [{ who: '', say: 'Steel, behind you, on wood. Then his laugh. He is enjoying himself.', view: { eye: [8.4, 1.1, 27], to: [6.6, 1.35, 30.6] } }] } },
      { t: 'go', region: 'salt-road', text: 'Reach the bell at Salt Road',
        done: { lines: [{ who: '', say: 'You ring the bell until your arms shake.', cue: 'bell' }, { who: '', say: 'The river turns orange.', cue: 'blaze', view: { eye: [8.9, 0.8, 26.3], to: [5.9, 1.25, 30.2] } }],
          choices: [{ text: 'Look back', do: { set: { looked: true } }, say: [{ who: '', say: 'The bridge is burning from underneath. Nobody is standing on it.', cue: 'blaze', view: { eye: [7.7, 0.55, 27.5], to: [5.9, 1.35, 30.2] } }] }, { text: 'Keep facing the bell', do: { set: { looked: false } }, say: [{ who: '', say: 'You watch your shadow jump on the wall. You do not turn round.' }] }], then: [{ who: '', say: 'By morning you had left the valley.' }] } },
    ], note: ['Six years ago Ren held the Moonshade bridge while you ran to ring the bell. The bridge burned. You left before morning.'] },
] } satisfies Chapter;
