/* Featherfield card data: birds, bonus cards and round goals.
   Original card set built around birds of the Indian subcontinent. */
(function (root) {
  'use strict';

  const FOODS = ['worm', 'seed', 'fish', 'berry', 'mouse'];
  const FOOD_ICON = { worm: '🐛', seed: '🌰', fish: '🐟', berry: '🍒', mouse: '🐭', wild: '✳️' };
  const FOOD_NAME = { worm: 'worm', seed: 'seed', fish: 'fish', berry: 'berry', mouse: 'mouse', wild: 'any food' };
  const HAB_ICON = { F: '🌲', G: '🌾', W: '💧' };
  const HAB_NAME = { F: 'Forest', G: 'Grassland', W: 'Wetland' };
  const NEST_NAME = { bowl: 'Bowl', cavity: 'Cavity', platform: 'Platform', ground: 'Ground', star: 'Any nest', none: 'No nest' };

  // Power builders
  const B = (type, a) => Object.assign({ when: 'brown', type }, a || {});
  const Wt = (type, a) => Object.assign({ when: 'white', type }, a || {});
  const Pk = (trig, type, a) => ({ when: 'pink', trig, effect: Object.assign({ type }, a || {}) });

  // [name, points, habitats, cost, nest, egg capacity, wingspan cm, colour, shape, power]
  const RAW = [
    // Forest and garden birds
    ['House Sparrow', 2, 'FG', 'seed', 'cavity', 4, 21, '#8b6b4a', 'perch', B('tuckHandDraw')],
    ['Common Myna', 2, 'FG', 'wild', 'cavity', 4, 39, '#5b3f2a', 'perch', Pk('play', 'tuck', { n: 1 })],
    ['Rose-ringed Parakeet', 4, 'FG', 'seed berry', 'cavity', 3, 45, '#3da35d', 'perch', B('tuckHandGain', { food: 'seed' })],
    ['Red-vented Bulbul', 2, 'F', 'berry', 'bowl', 3, 28, '#4a4038', 'perch', B('feeder', { food: 'berry' })],
    ['Asian Koel', 4, 'F', 'berry berry', 'none', 0, 56, '#1d2330', 'perch', B('layNest', { nest: 'platform' })],
    ['Indian Roller', 5, 'FG', 'worm mouse', 'cavity', 3, 66, '#3b7dd8', 'perch', B('roll', { food: 'worm' })],
    ['Spotted Owlet', 4, 'FG', 'worm mouse', 'cavity', 3, 48, '#8a7560', 'raptor', B('roll', { food: 'mouse' })],
    ['Coppersmith Barbet', 3, 'F', 'berry', 'cavity', 3, 26, '#5aa84a', 'perch', B('cache', { food: 'berry', n: 1 })],
    ['Purple Sunbird', 3, 'FG', 'berry', 'bowl', 2, 15, '#4b2f8f', 'perch', B('allGain', { food: 'berry' })],
    ['Oriental Magpie-Robin', 3, 'FG', 'worm', 'cavity', 4, 28, '#222a33', 'perch', Pk('lay', 'layThis', { n: 1 })],
    ['Indian Grey Hornbill', 6, 'F', 'berry berry', 'cavity', 2, 70, '#8f8c85', 'perch', null],
    ['Great Hornbill', 8, 'F', 'berry berry mouse', 'cavity', 1, 150, '#e0b52f', 'perch', null],
    ['Shikra', 5, 'FG', 'mouse worm', 'platform', 3, 62, '#7d8a99', 'raptor', B('hunt', { max: 50 })],
    ['Crested Serpent Eagle', 7, 'F', 'mouse mouse', 'platform', 1, 155, '#5a4632', 'raptor', B('hunt', { max: 100 })],
    ['Indian Eagle-Owl', 6, 'FG', 'mouse mouse', 'ground', 2, 140, '#8b6a43', 'raptor', B('hunt', { max: 75 })],
    ['Black Drongo', 3, 'FG', 'worm', 'bowl', 3, 40, '#1e2228', 'perch', B('feeder', { food: 'worm' })],
    ['Greater Racket-tailed Drongo', 4, 'F', 'worm worm', 'bowl', 3, 48, '#23303d', 'perch', Pk('food', 'gain', { food: 'worm', n: 1 })],
    ['Jungle Babbler', 2, 'FG', 'worm seed', 'bowl', 4, 34, '#9b8f7a', 'perch', B('tuckHandLay')],
    ['Indian Golden Oriole', 4, 'F', 'berry worm', 'bowl', 3, 45, '#e8b90f', 'perch', Wt('draw', { n: 2 })],
    ['Indian Paradise Flycatcher', 4, 'F', 'worm', 'bowl', 2, 28, '#c4542a', 'perch', Wt('gain', { food: 'worm', n: 2 })],
    ['Common Tailorbird', 2, 'FG', 'worm', 'bowl', 4, 15, '#8fb04f', 'perch', B('layNest', { nest: 'bowl' })],
    ['Ashy Prinia', 1, 'G', 'worm', 'bowl', 4, 15, '#8a8d8f', 'perch', B('layThis', { n: 1 })],
    ['Indian Pitta', 5, 'F', 'worm worm', 'ground', 4, 35, '#3cb371', 'ground', Wt('layNest', { nest: 'ground' })],
    ['Malabar Whistling Thrush', 4, 'FW', 'worm fish', 'bowl', 3, 42, '#20307a', 'perch', B('eggToCards', { n: 2 })],
    ['Rufous Treepie', 4, 'FG', 'berry worm', 'bowl', 3, 45, '#a0522d', 'perch', B('cache', { food: 'worm', n: 1 })],
    ['House Crow', 3, 'FG', 'wild wild', 'platform', 4, 80, '#3a3a3a', 'perch', B('eggToCards', { n: 2 })],
    ['Large-billed Crow', 4, 'FGW', 'wild wild', 'platform', 3, 100, '#15191e', 'perch', B('cache', { food: 'mouse', n: 1 })],
    ['Alexandrine Parakeet', 5, 'F', 'seed seed berry', 'cavity', 3, 52, '#2e8b57', 'perch', B('feeder', { food: 'seed' })],
    ['Plum-headed Parakeet', 3, 'F', 'seed berry', 'cavity', 4, 35, '#8e4585', 'perch', Pk('food', 'gain', { food: 'seed', n: 1 })],
    ['Yellow-footed Green Pigeon', 4, 'F', 'berry berry', 'platform', 2, 55, '#9acd32', 'perch', Wt('gain', { food: 'berry', n: 2 })],
    ['Laughing Dove', 2, 'FG', 'seed', 'platform', 3, 42, '#c49a7a', 'perch', B('layNest', { nest: 'platform' })],
    ['Rock Pigeon', 1, 'G', 'seed', 'platform', 5, 67, '#7f8c99', 'perch', B('layThis', { n: 1 })],
    ['Collared Scops Owl', 4, 'F', 'mouse', 'cavity', 3, 58, '#9a8468', 'raptor', B('hunt', { max: 40 })],
    ['Greater Coucal', 4, 'FG', 'worm mouse', 'bowl', 3, 68, '#6b2f1f', 'ground', B('hunt', { max: 45 })],
    ['Common Hoopoe', 4, 'G', 'worm worm', 'cavity', 5, 46, '#d9915a', 'ground', Wt('layNest', { nest: 'cavity' })],
    ['Green Bee-eater', 3, 'G', 'worm', 'cavity', 4, 29, '#4caf50', 'perch', B('gain', { food: 'worm', n: 1 })],
    ['Indian Nightjar', 3, 'G', 'worm', 'ground', 2, 45, '#8a7a62', 'ground', Pk('cards', 'tuck', { n: 1 })],
    ['Asian Palm Swift', 2, 'FG', 'worm', 'star', 2, 25, '#5c4a3a', 'swift', B('tuckHandDraw')],
    ['Barn Swallow', 2, 'GW', 'worm', 'bowl', 4, 33, '#1f3a68', 'swift', B('tuckHandLay')],
    ['Wire-tailed Swallow', 2, 'W', 'worm', 'bowl', 3, 28, '#2c5aa0', 'swift', B('tuckHandDraw')],
    ['White-browed Wagtail', 2, 'W', 'worm', 'bowl', 4, 30, '#33363a', 'perch', B('feeder', { food: 'worm' })],
    ['Baya Weaver', 3, 'GW', 'seed', 'star', 3, 23, '#e0c040', 'perch', Wt('layNest', { nest: 'bowl' })],
    ['Scaly-breasted Munia', 1, 'G', 'seed', 'bowl', 5, 17, '#7a5a3a', 'perch', B('tuckHandGain', { food: 'seed' })],
    ['Red Junglefowl', 5, 'F', 'seed worm', 'ground', 5, 70, '#c0392b', 'ground', B('layNest', { nest: 'ground' })],
    ['Indian Peafowl', 7, 'FG', 'seed berry worm', 'ground', 4, 140, '#1f6fb2', 'ground', Wt('bonusDraw')],
    ['Himalayan Monal', 6, 'F', 'seed worm berry', 'ground', 3, 85, '#5a2a8a', 'ground', Wt('layNest', { nest: 'ground' })],
    // Grassland and open-country birds
    ['Grey Francolin', 3, 'G', 'seed worm', 'ground', 5, 50, '#9b8667', 'ground', B('layThis', { n: 1 })],
    ['Great Indian Bustard', 9, 'G', 'seed worm mouse', 'ground', 1, 230, '#c2a06b', 'ground', null],
    ['Indian Courser', 4, 'G', 'worm worm', 'ground', 2, 55, '#b5773b', 'ground', Pk('lay', 'layThis', { n: 1 })],
    ['Red-wattled Lapwing', 3, 'GW', 'worm', 'ground', 4, 80, '#b58a5a', 'wader', B('draw', { n: 1 })],
    ['Black Kite', 5, 'FGW', 'mouse wild', 'platform', 2, 150, '#5b4636', 'raptor', B('hunt', { max: 75 })],
    ['Indian Vulture', 7, 'G', 'mouse mouse', 'platform', 1, 215, '#a08b6b', 'raptor', null],
    ['Bearded Vulture', 7, 'G', 'mouse mouse', 'platform', 1, 270, '#c47a3a', 'raptor', B('cache', { food: 'mouse', n: 1 })],
    ['Steppe Eagle', 6, 'G', 'mouse mouse', 'platform', 2, 190, '#6e5640', 'raptor', B('hunt', { max: 100 })],
    ['Peregrine Falcon', 5, 'GW', 'mouse', 'ground', 3, 100, '#4e5d6c', 'raptor', B('hunt', { max: 50 })],
    ['Common Kestrel', 4, 'G', 'mouse', 'cavity', 4, 75, '#b06a3b', 'raptor', B('roll', { food: 'mouse' })],
    ['Barn Owl', 5, 'FG', 'mouse', 'cavity', 4, 95, '#d9bf8c', 'raptor', B('roll', { food: 'mouse' })],
    ['Crested Hawk-Eagle', 6, 'F', 'mouse mouse', 'platform', 1, 130, '#6b5a45', 'raptor', B('hunt', { max: 75 })],
    ['Cattle Egret', 3, 'GW', 'worm', 'platform', 4, 92, '#e9dcb8', 'wader', B('feeder', { food: 'worm' })],
    ['Sarus Crane', 8, 'GW', 'seed worm fish', 'ground', 2, 250, '#9aa3ab', 'wader', Wt('layThis', { n: 2 })],
    ['Bar-headed Goose', 6, 'GW', 'seed seed', 'ground', 3, 150, '#cfcfc8', 'duck', Wt('tuck', { n: 2 })],
    // Wetland birds
    ['Osprey', 5, 'W', 'fish', 'platform', 2, 160, '#6b5640', 'raptor', B('roll', { food: 'fish' })],
    ['Brahminy Kite', 5, 'W', 'fish mouse', 'platform', 2, 120, '#b35a2a', 'raptor', B('roll', { food: 'fish' })],
    ['Indian Pond Heron', 3, 'W', 'fish worm', 'platform', 3, 80, '#c9b38a', 'wader', B('roll', { food: 'fish' })],
    ['Little Egret', 4, 'W', 'fish', 'platform', 3, 95, '#e8e8e0', 'wader', B('cache', { food: 'fish', n: 1 })],
    ['Purple Heron', 6, 'W', 'fish fish', 'platform', 2, 130, '#7d4a5a', 'wader', B('roll', { food: 'fish' })],
    ['Grey Heron', 6, 'W', 'fish fish', 'platform', 2, 175, '#8c9aa6', 'wader', Wt('draw', { n: 2 })],
    ['Painted Stork', 7, 'W', 'fish fish worm', 'platform', 2, 155, '#e8a0b0', 'wader', null],
    ['Asian Openbill', 5, 'W', 'worm fish', 'platform', 3, 147, '#cfcfc6', 'wader', B('cache', { food: 'worm', n: 1 })],
    ['Woolly-necked Stork', 6, 'GW', 'worm fish', 'platform', 2, 170, '#3b3b45', 'wader', B('draw', { n: 1 })],
    ['Black-necked Stork', 8, 'W', 'fish fish mouse', 'platform', 1, 230, '#2f3a4a', 'wader', null],
    ['Lesser Adjutant', 6, 'W', 'fish mouse', 'platform', 2, 210, '#4a4a4a', 'wader', B('hunt', { max: 75 })],
    ['Greater Flamingo', 5, 'W', 'worm worm', 'ground', 1, 150, '#f19cbb', 'wader', B('tuckHandDraw')],
    ['Black-headed Ibis', 5, 'W', 'worm fish', 'platform', 3, 115, '#bdbcb4', 'wader', B('eggToCards', { n: 2 })],
    ['Eurasian Spoonbill', 5, 'W', 'worm fish', 'platform', 3, 125, '#ecece6', 'wader', Wt('bonusDraw')],
    ['Spot-billed Pelican', 7, 'W', 'fish fish fish', 'platform', 2, 250, '#c8ccd0', 'duck', B('cache', { food: 'fish', n: 1 })],
    ['Little Cormorant', 3, 'W', 'fish', 'platform', 4, 90, '#262626', 'duck', B('feeder', { food: 'fish' })],
    ['Oriental Darter', 5, 'W', 'fish fish', 'platform', 3, 120, '#3b3026', 'wader', B('roll', { food: 'fish' })],
    ['Common Kingfisher', 3, 'W', 'fish', 'cavity', 4, 25, '#1e88c7', 'perch', B('gain', { food: 'fish', n: 1 })],
    ['White-throated Kingfisher', 4, 'FGW', 'fish worm', 'cavity', 4, 40, '#1565c0', 'perch', B('tuckHandGain', { food: 'fish' })],
    ['Pied Kingfisher', 3, 'W', 'fish', 'cavity', 4, 45, '#2b2b2b', 'perch', B('roll', { food: 'fish' })],
    ['Stork-billed Kingfisher', 5, 'FW', 'fish fish', 'cavity', 3, 55, '#2a9d8f', 'perch', B('cache', { food: 'fish', n: 1 })],
    ['Lesser Whistling Duck', 2, 'W', 'seed', 'ground', 5, 75, '#a46a3a', 'duck', B('layThis', { n: 1 })],
    ['Indian Spot-billed Duck', 3, 'W', 'seed fish', 'ground', 5, 90, '#6d5a46', 'duck', Pk('lay', 'layThis', { n: 1 })],
    ['Northern Pintail', 4, 'W', 'seed worm', 'ground', 4, 85, '#8a7a6a', 'duck', B('allDraw')],
    ['Cotton Pygmy Goose', 3, 'W', 'seed', 'cavity', 4, 52, '#e6e2d4', 'duck', B('layNest', { nest: 'cavity' })],
    ['Little Grebe', 2, 'W', 'worm', 'platform', 4, 42, '#7a4a2a', 'duck', B('draw', { n: 1 })],
    ['Eurasian Coot', 2, 'W', 'seed', 'platform', 5, 75, '#2a2d33', 'duck', B('layThis', { n: 1 })],
    ['Grey-headed Swamphen', 4, 'W', 'seed berry', 'platform', 4, 95, '#2f4fa8', 'ground', Wt('layNest', { nest: 'platform' })],
    ['White-breasted Waterhen', 2, 'W', 'worm', 'bowl', 4, 48, '#3a3f45', 'ground', B('tuckHandDraw')],
    ['Bronze-winged Jacana', 3, 'W', 'worm seed', 'platform', 4, 55, '#2b4a2e', 'wader', B('draw', { n: 1 })],
    ['Pheasant-tailed Jacana', 4, 'W', 'worm seed', 'platform', 3, 60, '#5a3a2a', 'wader', B('eggToCards', { n: 2 })],
    ['Black-winged Stilt', 3, 'W', 'worm', 'ground', 3, 72, '#2a2a2a', 'wader', Pk('cards', 'tuck', { n: 1 })],
    ['Indian Skimmer', 5, 'W', 'fish fish', 'ground', 3, 108, '#2d2d2d', 'swift', B('roll', { food: 'fish' })],
    ['River Tern', 4, 'W', 'fish', 'ground', 3, 80, '#b8c0c8', 'swift', Pk('food', 'gain', { food: 'fish', n: 1 })],
    ['Indian Robin', 2, 'G', 'worm', 'cavity', 3, 25, '#3b2a26', 'perch', B('layNest', { nest: 'cavity' })],
    ['Ashy-crowned Sparrow-Lark', 2, 'G', 'seed', 'ground', 3, 24, '#7d6b55', 'ground', B('layNest', { nest: 'ground' })]
  ];

  function parseCost(str) {
    const cost = {};
    let wild = 0;
    str.split(/\s+/).filter(Boolean).forEach(f => {
      if (f === 'wild') wild++;
      else cost[f] = (cost[f] || 0) + 1;
    });
    return { cost, wild };
  }

  const BIRDS = RAW.map((r, i) => {
    const c = parseCost(r[3]);
    return {
      id: 'b' + (i + 1),
      name: r[0], pts: r[1], hab: r[2].split(''), cost: c.cost, wild: c.wild,
      nest: r[4], eggs: r[5], wing: r[6], color: r[7], shape: r[8], power: r[9]
    };
  });
  const BIRD = {};
  BIRDS.forEach(b => { BIRD[b.id] = b; });

  // ---------- Power text ----------
  const fi = f => FOOD_ICON[f] + ' ' + FOOD_NAME[f];
  function effectText(e) {
    switch (e.type) {
      case 'gain': return 'gain ' + (e.n > 1 ? e.n + ' ' : '1 ') + fi(e.food) + ' from the supply';
      case 'cache': return 'cache ' + (e.n || 1) + ' ' + fi(e.food) + ' from the supply on this bird';
      case 'layThis': return 'lay ' + (e.n || 1) + ' egg' + ((e.n || 1) > 1 ? 's' : '') + ' on this bird';
      case 'tuck': return 'tuck ' + (e.n || 1) + ' card' + ((e.n || 1) > 1 ? 's' : '') + ' from the deck behind this bird';
      default: return '';
    }
  }
  function powerText(p) {
    if (!p) return '';
    const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
    switch (p.type) {
      case 'gain': case 'cache': case 'layThis': case 'tuck':
        return cap(effectText(p)) + '.';
      case 'layNest': return 'Lay 1 egg on each of your birds with a ' + NEST_NAME[p.nest].toLowerCase() + ' nest (any-nest birds count).';
      case 'draw': return 'Draw ' + p.n + ' card' + (p.n > 1 ? 's' : '') + ' from the deck.';
      case 'hunt': return 'Reveal the top card of the deck. If its wingspan is under ' + p.max + ' cm, tuck it behind this bird. If not, discard it.';
      case 'roll': return 'Roll the dice outside the birdfeeder. If any shows ' + fi(p.food) + ', cache 1 ' + FOOD_NAME[p.food] + ' on this bird.';
      case 'feeder': return 'Take 1 ' + fi(p.food) + ' from the birdfeeder, if one is there.';
      case 'allGain': return 'Every player gains 1 ' + fi(p.food) + ' from the supply.';
      case 'allDraw': return 'Every player draws 1 card from the deck.';
      case 'tuckHandDraw': return 'You may tuck 1 card from your hand behind this bird. If you do, draw 1 card.';
      case 'tuckHandLay': return 'You may tuck 1 card from your hand behind this bird. If you do, lay 1 egg on this bird.';
      case 'tuckHandGain': return 'You may tuck 1 card from your hand behind this bird. If you do, gain 1 ' + fi(p.food) + '.';
      case 'eggToCards': return 'You may discard 1 egg from another of your birds to draw ' + p.n + ' cards.';
      case 'bonusDraw': return 'Draw 2 bonus cards and keep 1.';
      default:
        if (p.when === 'pink') {
          const trig = { lay: 'lays eggs', food: 'gains food', cards: 'draws cards', play: 'plays a bird' }[p.trig];
          return 'When another player ' + trig + ', ' + effectText(p.effect) + '.';
        }
        return '';
    }
  }
  const POWER_LABEL = { brown: 'When activated', white: 'When played', pink: 'Once between turns' };

  // ---------- Bonus cards ----------
  const COLOUR_WORDS = /\b(Red|Grey|Purple|Green|Golden|Black|White|Rufous|Ashy|Plum|Yellow|Bronze|Pied)\b/;
  const costCount = b => Object.values(b.cost).reduce((a, n) => a + n, 0) + b.wild;
  const isPredator = b => !!b.power && (b.power.type === 'hunt' || b.power.type === 'roll');
  const BONUS = [
    { id: 'k1', name: 'Big Wings', text: 'Birds with a wingspan of 120 cm or more.', per: 2, test: (b) => b.wing >= 120 },
    { id: 'k2', name: 'Tiny Flyers', text: 'Birds with a wingspan under 30 cm.', per: 2, test: (b) => b.wing < 30 },
    { id: 'k3', name: 'Raptor Watcher', text: 'Birds with a hunting or dice-rolling power.', per: 2, test: (b) => isPredator(b) },
    { id: 'k4', name: 'Angler', text: 'Birds with 🐟 fish in their food cost.', per: 1, test: (b) => !!b.cost.fish },
    { id: 'k5', name: 'Seed Saver', text: 'Birds with 🌰 seed in their food cost.', per: 1, test: (b) => !!b.cost.seed },
    { id: 'k6', name: 'Cavity Nester', text: 'Birds with a cavity nest.', per: 1, test: (b) => b.nest === 'cavity' },
    { id: 'k7', name: 'Ground Nester', text: 'Birds with a ground nest.', per: 1, test: (b) => b.nest === 'ground' },
    { id: 'k8', name: 'Full House', text: 'Birds whose nest is full of eggs.', per: 2, test: (b, s) => b.eggs > 0 && s.eggs >= b.eggs },
    { id: 'k9', name: 'Flock Keeper', text: 'Birds with at least 1 tucked card.', per: 2, test: (b, s) => s.tuck > 0 },
    { id: 'k10', name: 'Well Stocked', text: 'Birds with at least 1 cached food.', per: 2, test: (b, s) => s.cache > 0 },
    { id: 'k11', name: 'Colour Spotter', text: 'Birds with a colour in their name.', per: 1, test: (b) => COLOUR_WORDS.test(b.name) },
    { id: 'k12', name: 'Bargain Hunter', text: 'Birds that cost exactly 1 food.', per: 1, test: (b) => costCount(b) === 1 },
    { id: 'k13', name: 'Marsh Warden', text: 'Birds that can only live in wetland.', per: 1, test: (b) => b.hab.length === 1 && b.hab[0] === 'W' },
    { id: 'k14', name: 'Woodland Ranger', text: 'Birds that can only live in forest.', per: 2, test: (b) => b.hab.length === 1 && b.hab[0] === 'F' }
  ];
  const BONUS_BY = {};
  BONUS.forEach(k => { BONUS_BY[k.id] = k; });

  // ---------- Round goals ----------
  const allSlots = p => ['F', 'G', 'W'].reduce((a, h) => a.concat(p.board[h]), []);
  const nestEggs = nest => p => allSlots(p).reduce((a, s) => {
    const n = BIRD[s.card].nest;
    return a + ((n === nest || n === 'star') ? s.eggs : 0);
  }, 0);
  const GOALS = [
    { id: 'g1', name: 'Birds in your forest', f: p => p.board.F.length },
    { id: 'g2', name: 'Birds in your grassland', f: p => p.board.G.length },
    { id: 'g3', name: 'Birds in your wetland', f: p => p.board.W.length },
    { id: 'g4', name: 'Eggs in your forest', f: p => p.board.F.reduce((a, s) => a + s.eggs, 0) },
    { id: 'g5', name: 'Eggs in your grassland', f: p => p.board.G.reduce((a, s) => a + s.eggs, 0) },
    { id: 'g6', name: 'Eggs in your wetland', f: p => p.board.W.reduce((a, s) => a + s.eggs, 0) },
    { id: 'g7', name: 'Eggs on bowl-nest birds', f: nestEggs('bowl') },
    { id: 'g8', name: 'Eggs on cavity-nest birds', f: nestEggs('cavity') },
    { id: 'g9', name: 'Eggs on platform-nest birds', f: nestEggs('platform') },
    { id: 'g10', name: 'Eggs on ground-nest birds', f: nestEggs('ground') },
    { id: 'g11', name: 'Birds in play', f: p => allSlots(p).length },
    { id: 'g12', name: 'Birds with tucked cards', f: p => allSlots(p).filter(s => s.tuck > 0).length },
    { id: 'g13', name: 'Food cached on your birds', f: p => allSlots(p).reduce((a, s) => a + s.cache, 0) },
    { id: 'g14', name: 'Cards in your hand', f: p => p.handCount != null ? p.handCount : p.hand.length },
    { id: 'g15', name: 'Food in your supply', f: p => Object.values(p.food).reduce((a, n) => a + n, 0) },
    { id: 'g16', name: 'Birds with a wingspan of 100 cm or more', f: p => allSlots(p).filter(s => BIRD[s.card].wing >= 100).length },
    { id: 'g17', name: 'Birds with “when activated” powers', f: p => allSlots(p).filter(s => BIRD[s.card].power && BIRD[s.card].power.when === 'brown').length }
  ];
  const GOAL_BY = {};
  GOALS.forEach(g => { GOAL_BY[g.id] = g; });

  const Cards = {
    FOODS, FOOD_ICON, FOOD_NAME, HAB_ICON, HAB_NAME, NEST_NAME, POWER_LABEL,
    BIRDS, BIRD, BONUS, BONUS_BY, GOALS, GOAL_BY,
    powerText, costCount, allSlots
  };
  root.FFCards = Cards;
  if (typeof module !== 'undefined' && module.exports) module.exports = Cards;
})(typeof globalThis !== 'undefined' ? globalThis : this);
