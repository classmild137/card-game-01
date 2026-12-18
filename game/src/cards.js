// cards.js — the four lantern suits and every card in Ember & Tide.
// Suits are told apart by colour AND shape, never by text alone:
//   EMBER red triangle · TIDE blue circle · THORN green diamond · STAR gold spark
// Counter wheel: TIDE douses EMBER, EMBER burns THORN, THORN drinks TIDE.
// STAR is wild: it counters every suit, and nothing counters it — but it costs more.

export const SUITS = {
  ember: { id: "ember", name: "EMBER", shape: "▲", color: "#ff5a3c", deep: "#7a1e10", beats: "thorn", verb: "burns" },
  tide:  { id: "tide",  name: "TIDE",  shape: "●", color: "#38b6ff", deep: "#0d3f63", beats: "ember", verb: "douses" },
  thorn: { id: "thorn", name: "THORN", shape: "◆", color: "#4fe08a", deep: "#14532e", beats: "tide",  verb: "drinks" },
  star:  { id: "star",  name: "STAR",  shape: "✦", color: "#ffd23c", deep: "#6b4d05", beats: "all",   verb: "outshines" },
};

export function counters(attackSuit, defendSuit) {
  if (attackSuit === "star") return defendSuit !== "star";
  return SUITS[attackSuit].beats === defendSuit;
}

export function counterSuitFor(suit) {
  // Which suit counters `suit`? (the readable answer the intent banner teaches)
  for (const s of Object.values(SUITS)) if (s.beats === suit) return s.id;
  return "star";
}

// kind: strike = damage · guard = shield · trick = draw/heal/drain · surge = damage + draw
const CARD_LIBRARY = [
  // EMBER — cheap, hot, all offence
  { name: "Cinder Jab",    suit: "ember", cost: 1, kind: "strike", power: 4,  glyph: "▲", text: "Deal 4." },
  { name: "Lantern Flare", suit: "ember", cost: 2, kind: "strike", power: 7,  glyph: "✺", text: "Deal 7." },
  { name: "Pyre Bloom",    suit: "ember", cost: 3, kind: "strike", power: 11, glyph: "❀", text: "Deal 11." },
  { name: "Ash Veil",      suit: "ember", cost: 1, kind: "guard",  power: 6,  glyph: "☁", text: "Gain 6 shield." },
  { name: "Kindle",        suit: "ember", cost: 0, kind: "trick",  power: 1,  glyph: "✧", text: "Draw 1. Chain starter." },
  // TIDE — shields, healing, patience
  { name: "Wave Slap",     suit: "tide", cost: 1, kind: "strike", power: 4,  glyph: "≈", text: "Deal 4." },
  { name: "Undertow",      suit: "tide", cost: 2, kind: "strike", power: 6,  glyph: "◉", text: "Deal 6, gain 3 shield." },
  { name: "Moonpool",      suit: "tide", cost: 2, kind: "trick",  power: 6,  glyph: "☾", text: "Heal 6." },
  { name: "Shell Wall",    suit: "tide", cost: 1, kind: "guard",  power: 8,  glyph: "⬢", text: "Gain 8 shield." },
  { name: "Riptide",       suit: "tide", cost: 3, kind: "surge",  power: 8,  glyph: "≋", text: "Deal 8, draw 1." },
  // THORN — drain and grow
  { name: "Briar Poke",    suit: "thorn", cost: 1, kind: "strike", power: 4,  glyph: "♣", text: "Deal 4." },
  { name: "Sap Siphon",    suit: "thorn", cost: 2, kind: "drain",  power: 5,  glyph: "❦", text: "Deal 5, heal 3." },
  { name: "Bramble Aegis", suit: "thorn", cost: 2, kind: "guard",  power: 10, glyph: "✿", text: "Gain 10 shield." },
  { name: "Seedburst",     suit: "thorn", cost: 1, kind: "trick",  power: 2,  glyph: "✽", text: "Draw 2, discard none." },
  { name: "Elder Root",    suit: "thorn", cost: 3, kind: "strike", power: 10, glyph: "♠", text: "Deal 10." },
  // STAR — wild counters, priced like it
  { name: "Comet Dart",    suit: "star", cost: 2, kind: "strike", power: 7,  glyph: "☄", text: "Deal 7. Counters all." },
  { name: "Nova Lantern",  suit: "star", cost: 4, kind: "strike", power: 14, glyph: "✦", text: "Deal 14. Counters all." },
  { name: "Wish",          suit: "star", cost: 1, kind: "trick",  power: 1,  glyph: "★", text: "Draw 1, gain 1 energy." },
];

// A 30-card deck: two copies of the workhorses, one of the finishers.
const DECK_RECIPE = [
  ["Cinder Jab", 3], ["Lantern Flare", 2], ["Pyre Bloom", 1], ["Ash Veil", 2], ["Kindle", 2],
  ["Wave Slap", 3], ["Undertow", 2], ["Moonpool", 1], ["Shell Wall", 2], ["Riptide", 1],
  ["Briar Poke", 3], ["Sap Siphon", 2], ["Bramble Aegis", 1], ["Seedburst", 2], ["Elder Root", 1],
  ["Comet Dart", 1], ["Nova Lantern", 1], ["Wish", 1],
];

let uid = 0;
export function buildDeck(rng) {
  const byName = new Map(CARD_LIBRARY.map((c) => [c.name, c]));
  const deck = [];
  for (const [name, copies] of DECK_RECIPE)
    for (let i = 0; i < copies; i++) deck.push({ ...byName.get(name), uid: ++uid });
  shuffle(deck, rng);
  return deck;
}

export function cardByName(name) {
  const found = CARD_LIBRARY.find((c) => c.name === name);
  return { ...found, uid: ++uid };
}

export function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// Deterministic RNG so ?seed= screenshots and replays are stable.
export function seededRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
