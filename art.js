// Pixel art and the prize lists. Sprites are painted on a small grid, then written out as SVG squares.
const INK = '#2b0410';
const CROWNS = [
  ['Tomato red', '#e8344a', '#a3142c'], ['Satsuma orange', '#ff8a2b', '#c25408'],
  ['Custard yellow', '#ffd23f', '#c98a00'], ['Sprout green', '#5cc254', '#2f8230'],
  ['Cold-sea blue', '#3fa2ee', '#1b69a8'], ['Cabbage purple', '#ad68d8', '#74359c'],
];

const JOKES = [
  ['Why did the sprout go to therapy?', 'Nobody ever picked it for seconds.'],
  ['What do you call a reindeer with no eyes?', 'No idea. (No-eye deer.)'],
  ['Why was the snowman rummaging through the carrots?', 'He was picking his nose.'],
  ['What do you get if you cross a turkey with an octopus?', 'A leg for everyone at the table.'],
  ['Why does Santa have three gardens?', 'So he can hoe, hoe, hoe.'],
  ['What do elves learn at school?', 'The elf-abet.'],
  ['Why did the gravy get promoted?', 'It really thickened the plot.'],
  ['What do snowmen eat for breakfast?', 'Snowflakes.'],
  ['Why is Christmas dinner like a bad phone signal?', 'By four o\'clock, nobody can move and you\'ve lost Grandad.'],
  ['What did the stuffing say to the turkey?', 'I feel like we\'re getting close.'],
  ['Why did the bauble break up with the tree?', 'It was tired of being strung along.'],
  ['What do you call Santa when he stops moving?', 'Santa Pause.'],
  ['Why don\'t Christmas trees knit?', 'They keep dropping their needles.'],
  ['What did one pig in blanket say to the other?', 'It\'s a wrap.'],
  ['Why did the roast potato blush?', 'It saw the salad dressing.'],
  ['How does a snowman get around?', 'By icicle.'],
  ['Why was the advent calendar so nervous?', 'Its days were numbered.'],
  ['What do you call an elf who sings?', 'A wrapper.'],
  ['Why did the mince pie go to the dentist?', 'It needed a new filling.'],
  ['What falls at the North Pole but never gets hurt?', 'Snow.'],
  ['Why are Christmas jumpers so good at secrets?', 'They\'re very close-knit.'],
  ['What did the cranberry say at the party?', 'Sorry, I\'m a bit saucy.'],
  ['Why did the cracker go to the doctor?', 'It kept snapping at people.'],
  ['What do you call a cat on the beach at Christmas?', 'Sandy Claws.'],
  ['Why did the parsnip win an award?', 'It was outstanding in its field.'],
  ['What do angry mice send each other in December?', 'Cross-mouse cards.'],
  ['Why did nobody bid for the reindeer?', 'It was two deer.'],
  ['What is the best thing to put into a Christmas dinner?', 'Your teeth.'],
  ['Why did the fairy lights fail their exam?', 'They weren\'t very bright.'],
  ['What did the trifle say to the cheeseboard?', 'You\'re not even my final layer.'],
];

const FACTS = [
  'Christmas crackers were invented by Tom Smith, a London sweet-maker, in the 1840s.',
  'The Christmas tree in Trafalgar Square has been a gift from Norway every year since 1947.',
  '"Jingle Bells" was first published in 1857 as "One Horse Open Sleigh".',
  'Female reindeer keep their antlers through winter. Most males have dropped theirs by Christmas.',
  'The inside of a reindeer\'s eye turns from gold in summer to blue in winter.',
  'The first text message, sent in December 1992, said "Merry Christmas".',
  '"Silent Night" was first performed in a village church in Austria in 1818.',
  'Sprouts, cabbage, kale, broccoli and cauliflower are all the same species of plant.',
  'Fried chicken is a popular Christmas meal in Japan, thanks to a 1970s advert.',
  '"Jingle Bells" was played in space in 1965, on a smuggled harmonica and bells.',
  'Children in Iceland have 13 Father Christmases: mischievous brothers called the Yule Lads.',
  'The crew of Apollo 8 spent Christmas Eve 1968 orbiting the Moon.',
  'Christmas Day only became a public holiday in Scotland in 1958.',
  'Mistletoe is a part-time parasite. It takes water and nutrients from the tree it grows on.',
  'The first commercial Christmas card was made in London in 1843.',
  'Electric Christmas tree lights date from 1882, when a colleague of Thomas Edison wired up his own tree.',
  'Fresh cranberries bounce. Growers have used that to sort the good ones.',
  'Christmas Island got its name because a ship\'s captain sailed past it on Christmas Day 1643.',
  'Saint Nicholas, the original Santa, lived in what is now Turkey.',
  'The first 6,000 copies of "A Christmas Carol" sold out in under a week in 1843.',
];

function Pix(w, h) {
  const c = new Array(w * h).fill(null);
  const p = {
    w, h,
    get: (x, y) => x < 0 || y < 0 || x >= w || y >= h ? null : c[y * w + x],
    set(x, y, col) { if (x >= 0 && y >= 0 && x < w && y < h) c[y * w + x] = col; return p; },
    rect(x, y, a, b, col) { for (let j = y; j < y + b; j++) for (let i = x; i < x + a; i++) p.set(i, j, col); return p; },
    paint(fn) { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = fn(x, y); if (v) p.set(x, y, v); } return p; },
    outline(col = INK) {
      const edge = [];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!p.get(x, y) && (p.get(x - 1, y) || p.get(x + 1, y) || p.get(x, y - 1) || p.get(x, y + 1))) edge.push([x, y]);
      edge.forEach(([x, y]) => p.set(x, y, col)); return p;
    },
    // Copy with every cell moved, for bending and leaning without leaving the pixel grid.
    warp(fn, W = w, H = h) { const q = Pix(W, H); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = p.get(x, y); if (v) q.set(...fn(x, y), v); } return q; },
    cells() {
      let s = '';
      for (let y = 0; y < h; y++) for (let x = 0; x < w;) {
        const v = p.get(x, y); let n = 1;
        while (x + n < w && p.get(x + n, y) === v) n++;
        if (v) s += `<rect x="${x}" y="${y}" width="${n}" height="1" fill="${v}"/>`;
        x += n;
      }
      return s;
    },
    canvas() {
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const x = cv.getContext('2d');
      for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) { const v = p.get(i, y); if (v) { x.fillStyle = v; x.fillRect(i, y, 1, 1); } }
      return cv;
    },
    svg: (align = 'xMidYMid') => `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="${align} meet" shape-rendering="crispEdges" aria-hidden="true">${p.cells()}</svg>`,
  };
  return p;
}
// Letters to colours; dots and spaces are empty.
const sprite = (rows, pal) => Pix(Math.max(...rows.map(r => r.length)), rows.length).paint((x, y) => pal[rows[y][x]]);

// Lighter (k > 0) or darker (k < 0) version of a colour, for shading.
const shade = (hex, k) => '#' + [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)).toString(16).padStart(2, '0'); }).join('');
const STAR = ['...#...', '...#...', '.#####.', '...#...', '...#...'], TREE = ['...#...', '..###..', '.#####.', '#######', '...#...'];
const FLAKE = ['...#.#...', '.#..#..#.', '..#.#.#..', '#..###..#', '.#######.', '#..###..#', '..#.#.#..', '.#..#..#.', '...#.#...'];
const HOLLY = ['ggg.........ggg', 'gdgg.g...g.ggdg', 'ggdggg...gggdgg', '.ggdgg...ggdgg.', '..ggdgg.ggdgg..', '.ggggdrrrdgggg.', '....grwrrrg....', '.....rrrrr.....', '......rrr......'];
const BULB = ['.k.', 'ccc', 'lcc', 'ccc', '.c.'], BULBS = [['#ffc93c', '#fff8f3'], ['#ff5a6e', '#ffd3dc'], ['#4fc3ff', '#fff8f3'], ['#ff9adf', '#fff8f3']];
const on = (map, x, y) => map[y]?.[x] === '#';
const mod = (a, n) => ((a % n) + n) % n;

// The crackers to choose from: end colour, band colour, and the wrapping's colour at (x, y).
const DESIGNS = [
  { name: 'Candy stripe', end: '#19a88f', band: '#ffc93c', wrap: (x, y) => mod(x + y, 10) < 5 ? '#e8344a' : '#fff8f3' },
  { name: 'Starry night', end: '#ffc93c', band: '#fff8f3', wrap: (x, y) => on(STAR, mod(x + (y / 9 | 0) * 6, 12) - 2, y % 9 - 2) ? '#ffc93c' : '#2c3a8c' },
  { name: 'Christmas jumper', end: '#4a78e0', band: '#fff8f3', wrap: (x, y) => { const r = y % 14; return r < 3 ? (Math.abs(mod(x, 6) - 3) >= r + 1 ? '#fff8f3' : '#4a78e0') : r > 5 && r < 11 && on(TREE, mod(x - 1, 10) - 1, r - 6) ? '#fff8f3' : '#4a78e0'; } },
  { name: 'Polka dot', end: '#f56a97', band: '#19a88f', wrap: (x, y) => { const a = mod(x + (y / 7 | 0) % 2 * 5, 10) - 4.5, b = y % 7 - 3; return a * a + b * b < 7 ? '#f56a97' : '#ffe0e7'; } },
  { name: 'Tartan', end: '#e8344a', band: '#ffc93c', wrap: (x, y) => { const a = mod(x, 12), b = y % 12; return a === 8 || b === 8 ? '#ffc93c' : a < 5 && b < 5 ? '#14532d' : a < 5 || b < 5 ? '#1f7a44' : '#e8344a'; } },
  { name: 'Christmas pudding', end: '#5cc254', band: '#e8344a', wrap: (x, y) => y > 15 + [0, 2, 5, 6, 4, 1, 0, 3, 4, 2][mod(x, 10)] ? '#fff8f3' : mod(x * 7 + y * 5, 23) < 2 ? '#2b0410' : '#8a4a2b' },
  { name: 'Fairy lights', end: '#ff8a2b', band: '#ffc93c', wrap: (x, y) => { const r = mod(y - 3, 12), n = Math.floor((x + (y - 3 > 11 ? 4 : 0)) / 8), i = mod(x + (y - 3 > 11 ? 4 : 0), 8), k = BULB[r - 3]?.[i - 2], [c, l] = BULBS[mod(n + (y - 3 > 11 ? 2 : 0), 4)]; return k === 'c' ? c : k === 'l' ? l : k === 'k' || r === [0, 1, 2, 2, 2, 1, 0, 0][i] ? '#5cc254' : '#0f4527'; } },
  { name: 'Snowflake', end: '#8fd3f5', band: '#fff8f3', wrap: (x, y) => on(FLAKE, mod(x + (y > 14 ? 7 : 0), 14) - 3, mod(y - 4, 12) - 1) ? '#2f86c9' : '#dff4ff' },
  { name: 'Holly', end: '#1f7a44', band: '#e8344a', wrap: (x, y) => ({ g: '#1f7a44', d: '#5cc254', r: '#e8344a', w: '#fff8f3' })[HOLLY[mod(y - 5, 11)]?.[mod(x + (y > 15 ? 13 : 4), 18)]] || '#fff0cf' },
  { name: 'Gingerbread', end: '#fff8f3', band: '#ff5a6e', wrap: (x, y) => { const a = mod(x + y + 6, 14), b = mod(x - y + 6, 14), u = mod(x, 14) - 7, v = mod(y, 14) - 7, s = Math.min(u * u + v * v, (7 - Math.abs(u)) ** 2 + (7 - Math.abs(v)) ** 2); return a < 2 || b < 2 ? '#fff8f3' : s < 5 ? BULBS[mod(Math.round(x / 7) + 2 * Math.round(y / 7), 4)][0] : '#c9793a'; } },
];

// Half a cracker, torn edge at the top. 'L' and 'R' turn it on its side for the solo cracker.
function half(way, design = 0) {
  const { end, band, wrap } = DESIGNS[design] || DESIGNS[0], W = 44, H = 62, m = 21.5;
  const wide = y => y < 34 ? 15 : y < 40 ? 15 - (y - 33) * 1.7 : y < 44 ? 4.5 : 4.5 + (y - 43) * .95;
  const p = Pix(W, H).paint((x, y) => {
    const dx = x - m, hw = wide(y), saw = Math.abs((x + 1) % 6 - 3);
    if (Math.abs(dx) > hw || y < 1 + saw || y > 59 - saw) return null;
    if (y >= 40) return Math.floor((dx / hw + 1) * 4.5) % 2 ? shade(end, -.35) : end;
    return shade(y >= 30 ? end : y >= 27 ? band : wrap(x, y), dx < -9 && dx > -13 ? .4 : dx > 9 ? -.28 : 0);
  }).outline();
  const bow = sprite(['.kkkk.....kkkk.', 'kyyyykkkkkyyyyk', 'kyyoyyyoyyyoyyk', 'kyyyyyoooyyyyyk', 'kyyoyyyoyyyoyyk', 'kyyyykkkkkyyyyk', '.kkkk.....kkkk.'], { k: INK, y: '#ffc93c', o: '#c98a00' });
  for (let y = 0; y < 7; y++) for (let x = 0; x < 15; x++) if (bow.get(x, y)) p.set(14 + x, 38 + y, bow.get(x, y));
  if (way === 'L') return p.warp((x, y) => [H - 1 - y, x], H, W).svg();
  if (way === 'R') return p.warp((x, y) => [y, x], H, W).svg();
  return p.svg('xMidYMin');
}

const crownPix = ([, a, b]) => Pix(52, 26).paint((x, y) => {
  const i = x - 1; if (i < 0 || i >= 50 || y > 24) return null;
  const top = 1 + Math.round(Math.abs(i % 10 - 4.5) * 2);
  if (y < top) return null;
  return y > 21 || i % 10 === 0 && y > 11 ? b : y === top || y === top + 1 ? '#fff8f3' : a;
}).outline();
const crownArt = c => crownPix(c).svg();

const fishPix = Pix(46, 26).paint((x, y) => {
  const r = '#ff4a5e', d = '#b5122e', body = ((x - 26) / 16) ** 2 + ((y - 13) / 7.5) ** 2;
  if (x === 36 && (y === 10 || y === 11)) return INK;
  if (x >= 34 && x <= 37 && y >= 9 && y <= 12) return '#ffffff';
  if (body <= 1) return x === 31 && Math.abs(y - 13) < 5 || (x < 30 && (x + (y % 4 < 2 ? 2 : 0)) % 5 === 0 && y % 2) ? d : y < 9 ? '#ff8d98' : r;
  if (x >= 2 && x < 13 && Math.abs(y - 13) <= (13 - x) * .85 && !(x < 5 && Math.abs(y - 13) < 5 - x)) return (y + 20) % 4 ? r : d;
  if (x > 18 && x < 30 && y > 2 && y < 9 && y > 9 - (x - 17) * .6) return x % 3 ? r : d;
  return null;
}).outline();
const fishArt = () => fishPix.svg();

function topPix(spin, lean) {
  const p = Pix(40, 42).paint((x, y) => {
    const dx = x - 19.5;
    if (y >= 1 && y < 11) return Math.abs(dx) < 2 ? (dx > 0 ? '#c98a00' : '#ffc93c') : null;
    const hw = y < 14 ? 13 + (y - 11) * 2 : y < 17 ? 18 : y < 40 ? 18 * Math.sqrt((40 - y) / 24) : 0;
    if (Math.abs(dx) > hw) return null;
    if (y < 14) return '#8fb0ff';
    const a = Math.asin(Math.max(-1, Math.min(1, dx / hw))) + spin;
    return ['#4a78e0', '#ffc93c', '#4a78e0', '#f56a97'][((Math.floor(a / (Math.PI / 4)) % 4) + 4) % 4];
  }).outline();
  return p.warp((x, y) => [x + 24 + Math.round((41 - y) * Math.tan(lean)), y], 88, 44);
}
const topArt = () => topPix(.4, 0).svg();

const frogPix = sprite(['..kkk......kkk..', '.kwwwk....kwwwk.', '.kwkwkkkkkkwkwk.', '.kwwwggggggwwwk.', '.kggggggggggggk.', 'kgglggggggggLggk', 'kgkggggggggggkgk', 'kggkkkkkkkkkkggk', '.kggllllllllggk.', 'kdkggllllllggkdk', 'kddkggggggggkddk', 'kdddkkkkkkkkdddk', '.kkkk......kkkk.'],
  { k: INK, w: '#ffffff', g: '#5cc254', l: '#b6f09a', L: '#b6f09a', d: '#2f8230' });
const frogArt = () => frogPix.svg();
const mugPix = Pix(26, 20).paint((x, y) => {
  if (y < 1 || y > 18) return null;
  if (x >= 1 && x < 19) return y > 6 && y < 11 ? '#19a88f' : x > 15 ? '#d9bfae' : '#fff8f3';
  if (x < 25 && y > 3 && y < 14 && (x > 21 || y < 6 || y > 11)) return '#d9bfae';
  return null;
}).outline();

const homeArt = () => sprite(['.....kk.....', '....krrk.kk.', '...krrrrkrk.', '..krrrrrrrk.', '.krrrrrrrrk.', 'krrrrrrrrrrk', 'kkkwwwwwwkkk', '..kwwyywwk..', '..kwwyywwk..', '..kwwyywwk..', '..kkkkkkkk..'], { k: INK, r: '#e8344a', w: '#fff8f3', y: '#c98a00' }).svg();

const rodPix = Pix(12, 24).rect(5, 0, 2, 18, '#dfe3ee').rect(3, 18, 6, 5, '#e8344a').outline();
const tubePix = Pix(12, 32).rect(3, 1, 6, 5, '#e8344a').rect(2, 6, 8, 25, '#ffc93c').rect(3, 6, 1, 25, '#ffefb8').rect(8, 6, 2, 25, '#c98a00').rect(4, 9, 4, 3, INK).outline();
const whistleSvg = out => `<svg viewBox="0 0 12 54" shape-rendering="crispEdges" aria-hidden="true"><g transform="translate(0 ${20 + out})">${rodPix.cells()}</g>${tubePix.cells()}</svg>`;
const whistleArt = () => whistleSvg(6);

// Tap impact: a white-hot star, a burst, then a ring of shards flying out.
const IMPACT = [['#ffc93c', '#ff8a2b'], ['#ffb0c8', '#f56a97'], ['#b9f5e6', '#19a88f']].map(([lite, deep]) => [0, 1, 2, 3, 4].map(f => Pix(33, 33).paint((x, y) => {
  const dx = x - 16, dy = y - 16, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
  const ray = Math.abs(((a / (Math.PI / 4) + 8.5) % 1) - .5) * 2, long = Math.round(a / (Math.PI / 4)) % 2 === 0; // eight rays, every other one longer
  if (f < 2) {
    const reach = (f ? 15 : 9) * (long ? 1 : .68) * (1 - ray * .72);
    return r > reach ? null : r < reach * .55 ? '#ffffff' : r < reach * .8 ? lite : deep;
  }
  const inner = [0, 0, 7, 10.5, 13.5][f], outer = [0, 0, 14, 16, 16][f], thin = [0, 0, .5, .32, .2][f];
  return r > inner && r < outer * (long ? 1 : .85) && ray < thin ? (r < (inner + outer) / 2 ? (f === 2 ? '#ffffff' : lite) : deep) : null;
}).canvas()));
