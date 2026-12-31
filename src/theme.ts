/** Every name tied to the fan setting lives here. Set FAN to false for fully original names. */
export const FAN = true;
const pick = <T,>(fan: T, original: T) => (FAN ? fan : original);
export const THEME = {
  title: 'Twelve Signs',
  tagline: pick('A valley between the Lands of Fire, Wind and Earth. Too small for every clan that wants it.', 'A valley between three great nations. Too small for every clan that wants it.'),
  notice: pick('Unofficial, free fan game set in the world of Naruto. Not affiliated with or endorsed by its rights holders.', 'An original ninja world.'),
  you: 'You', rivals: ['Hidden Ember', 'Hidden Dune'], bandits: pick('Rogue ninja', 'Bandits'),
  regions: { 'crow-peak': 'Crow Peak', 'lantern-wood': 'Lantern Wood', 'broken-tooth': 'Broken Tooth', 'heron-wood': 'Heron Wood', 'frost-gate': 'Frost Gate', 'sparrow-fields': 'Sparrow Fields', reedmill: 'Reedmill', 'whisper-pines': 'Whisper Pines', 'long-terraces': 'Long Terraces', ironback: 'Ironback', 'hollow-wood': 'Hollow Wood', 'ferry-fields': 'Ferry Fields', lakeside: 'Lakeside', 'red-maple': 'Red Maple', 'old-wall': 'Old Wall', 'salt-road': 'Salt Road', 'drum-fields': 'Drum Fields', moonshade: 'Moonshade', 'south-paddies': 'South Paddies' } as Record<string, string>,
};
export const COLORS = [0x2c62b8, 0xb5301f, 0xc98a1a];
export const CSS_COLORS = ['#5c93e8', '#e2614c', '#e6ae45'];
