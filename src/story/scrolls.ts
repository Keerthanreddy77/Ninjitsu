import type { Place } from './types.ts';
/** Practice scrolls lying in hard-to-reach places. Each one teaches a jutsu you already know a little more. */
export const SCROLLS: { id: string; at: Place; text: string }[] = [
  { id: 'tiles', at: [-21.09, 37.76], text: 'Left on a roof by someone who meant to come back for it.' }, { id: 'wall', at: [-50.7, 33.7], text: 'Notes on breathing, in very small writing.' }, { id: 'lake', at: [6, 12], text: 'Oiled paper. It has been floating for years.' },
  { id: 'crow', at: [-48.1, -23], text: 'Half of it is a complaint about the wind.' }, { id: 'iron', at: [52.4, -9.2], text: 'Hammered into a sheet of tin.' }, { id: 'maple', at: [54.6, 10.8], text: 'A child has drawn a dog on the back.' }, { id: 'frost', at: [22.1, -32.2], text: 'The ink froze as it was written.' },
  { id: 'pines', at: [-16, -21], text: 'Every third word is crossed out and replaced with a better one.' }, { id: 'sparrow', at: [-49.5, -1.5], text: 'A letter to a student. It ends in the middle.' }, { id: 'north', at: [31, 4], text: 'The seal is Hidden Ember’s. The handwriting is Ren’s.' },
];
