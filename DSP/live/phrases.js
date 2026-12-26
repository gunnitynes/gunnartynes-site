// What an instrument can play by itself on its page: four phrases, the first ones rhythmic. notes: [beat, key, strength, length in beats]
const chords = (list, every, len, v = .7) => list.flatMap ((c, b) => c.map ((n, i) => [b * every + .02 * i, n, v, len]));
const row = (key, steps, v = .8, len = .22, at = .25) => [...steps].flatMap ((c, i) => c === "." ? [] : [[i * at, key, c === "x" ? v * .7 : v, len]]);
const twice = (bars, beats, notes) => Array.from ({ length: bars }, (_, k) => notes.map (([b, ...r]) => [b + k * beats, ...r])).flat();
const beat = [...row (36, "X..X..X...X.X..."), ...row (60, "....X.......X..x"), ...row (79, "x.xxx.x.x.xxx.xx", .55, .12)];
const beat2 = [...row (36, "X..X..X...X....."), ...row (55, "....X..x.x..X..."), ...row (84, "x.xxx.x.x.x.x.x.", .55, .12), [3.5, 67, .6, .4]];
const melody = [[0,57,.7,1.6],[1.5,60,.6,.6],[2,64,.75,2.1],[4,62,.7,1.1],[5,60,.6,.6],[5.5,59,.6,.6],[6,57,.7,2.1],[8,53,.7,1.1],[9,57,.65,1.1],[10,60,.7,1.6],[11.5,62,.6,.6],[12,65,.85,2.1],[14,64,.7,.9],[14.75,62,.6,.4],[15,60,.65,.95]];
const fingers = [[0,48,.75,2.9],[3,50,.6,.9],[4,53,.7,2.9],[7,52,.6,.9],[8,57,.8,2.9],[11,55,.6,.9],[12,50,.7,1.9],[14,55,.7,1.9]];
export const PHRASES = {
  synth: [
    { name: "Rhythm", bpm: 100, beats: 8, notes: [...beat, ...beat2.map (([b, ...r]) => [b + 4, ...r])] },
    { name: "Slow chords", bpm: 66, beats: 16, notes: chords ([[45,57,60,64,71],[41,57,60,64,69],[48,55,60,64,74],[43,55,59,62,69]], 4, 3.8) },
    { name: "Melody", bpm: 72, beats: 16, notes: melody },
    { name: "Bass line", bpm: 100, beats: 16, notes: [33,36,29,31].flatMap ((r, b) => [[b*4,r,.95,.9],[b*4+1.5,r,.7,.4],[b*4+2,r+12,.75,.3],[b*4+2.75,r+7,.7,.3],[b*4+3.5,r+10,.7,.45]]) },
  ],
  hold: [      // instruments that make the rhythm themselves while a key is down
    { name: "One held key", bpm: 90, beats: 16, notes: [[0, 60, .85, 15.98]] },
    { name: "Four keys in turn", bpm: 96, beats: 16, notes: [60, 63, 58, 67].map ((n, b) => [b * 4, n, .85, 3.95]) },
    { name: "Two keys together", bpm: 84, beats: 16, notes: [[0, 60, .8, 7.95], [0, 67, .8, 7.95], [8, 58, .8, 7.9], [8, 65, .8, 7.9]] },
    { name: "Short taps", bpm: 110, beats: 8, notes: [...row (60, "X..X..X.....X...", .85, .4), ...row (64, "........X.x.....", .85, .4), ...row (67, "X.....X...X.X...", .8, .4).map (([b, ...r]) => [b + 4, ...r])] },
  ],
  finger: [      // one key gives a whole chord
    { name: "One finger", bpm: 76, beats: 16, notes: fingers },
    { name: "Rhythm", bpm: 104, beats: 8, notes: [...row (48, "X..X..X...X.X...", .8, .3), ...row (53, "X..X..X.....X...", .8, .3).map (([b, ...r]) => [b + 4, ...r]), [7.5, 55, .7, .4]] },
    { name: "Climbing", bpm: 88, beats: 8, notes: [48, 50, 52, 53, 55, 57, 59, 60].map ((n, i) => [i, n, .7, .95]) },
    { name: "Long and slow", bpm: 60, beats: 16, notes: [[0, 57, .7, 3.9], [4, 53, .7, 3.9], [8, 48, .7, 3.9], [12, 55, .7, 3.9]] },
  ],
  names: [      // for a plugin that says what the chords are called
    { name: "Two, five, one", bpm: 84, beats: 16, notes: chords ([[50,57,60,65],[43,59,62,65],[48,55,59,64],[45,55,61,64]], 4, 3.8) },
    { name: "Rhythm", bpm: 104, beats: 8, notes: [0, .75, 1.5, 2.5, 3.5].flatMap (b => [45, 57, 60, 64].map (n => [b, n, .75, .3])).concat ([4, 4.75, 5.5, 6.5, 7.5].flatMap (b => [41, 57, 60, 65].map (n => [b, n, .75, .3]))) },
    { name: "A minor story", bpm: 72, beats: 16, notes: chords ([[45,57,60,64],[43,55,59,62],[41,57,60,64],[40,56,59,62]], 4, 3.8) },
    { name: "Borrowed chords", bpm: 72, beats: 16, notes: chords ([[48,55,60,64],[41,56,60,65],[46,56,62,65],[48,55,60,63]], 4, 3.8) },
  ],
};
