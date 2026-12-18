// engine.js — the duel rules: turns, combo chains, counters, and the Keeper AI.
// The Keeper's next card is telegraphed as an INTENT (suit + power) before you
// act, so every turn is a readable decision: counter it, race it, or shield up.
// Combo chain: playing same-suit cards back-to-back adds +2, then +5 power.

import { buildDeck, counters, counterSuitFor, SUITS } from "./cards.js";

export const DIFFICULTIES = {
  novice: { label: "NOVICE KEEPER", keeperHp: 38, keeperEnergy: 3, smart: 0.35 },
  adept:  { label: "ADEPT KEEPER",  keeperHp: 50, keeperEnergy: 4, smart: 0.7 },
  master: { label: "MASTER KEEPER", keeperHp: 62, keeperEnergy: 5, smart: 1.0 },
};

export function newDuel(rng, difficulty = "adept") {
  const diff = DIFFICULTIES[difficulty];
  const state = {
    rng, difficulty, diff,
    turn: 1, phase: "title", // title | player | keeper | victory | defeat
    player: makeFighter(30), keeper: makeFighter(diff.keeperHp),
    chainSuit: null, chainCount: 0, bestChain: 0,
    countersLanded: 0, damageDealt: 0, cardsPlayed: 0,
    intent: null, intentWeakened: false, counterUsedThisTurn: false,
    lastPlayed: null, lastKeeperCard: null, log: [],
    floaters: [], shake: 0, flash: null,
  };
  state.player.deck = buildDeck(rng);
  state.keeper.deck = buildDeck(rng);
  drawTo(state.player, 5);
  drawTo(state.keeper, 5);
  return state;
}

function makeFighter(hp) {
  return { hp, maxHp: hp, shield: 0, energy: 3, maxEnergy: 3, hand: [], deck: [], discard: [] };
}

export function startDuel(state) {
  state.phase = "player";
  beginPlayerTurn(state, true);
  planKeeperIntent(state);
  say(state, "The Keeper lights the first lantern. Counter the intent!");
}

function drawTo(fighter, size) {
  while (fighter.hand.length < size) {
    if (!fighter.deck.length) {
      if (!fighter.discard.length) break;
      fighter.deck = fighter.discard.splice(0);
    }
    fighter.hand.push(fighter.deck.pop());
  }
}

function draw(fighter, n) {
  const before = fighter.hand.length;
  drawTo(fighter, Math.min(7, before + n));
  return fighter.hand.length - before;
}

export function say(state, text) {
  state.log.unshift(text);
  state.log = state.log.slice(0, 4);
}

export function chainBonus(state, card) {
  if (state.chainSuit !== card.suit) return 0;
  return state.chainCount >= 2 ? 5 : 2; // 2nd same-suit +2, 3rd+ +5 TRIO FLARE
}

export function canPlay(state, card) {
  return state.phase === "player" && card.cost <= state.player.energy;
}

export function playCard(state, index) {
  const card = state.player.hand[index];
  if (!card || !canPlay(state, card)) return null;
  state.player.hand.splice(index, 1);
  state.player.energy -= card.cost;
  state.cardsPlayed++;

  const bonus = chainBonus(state, card);
  if (state.chainSuit === card.suit) state.chainCount++;
  else { state.chainSuit = card.suit; state.chainCount = 1; }
  state.bestChain = Math.max(state.bestChain, state.chainCount);

  // Counter: first card whose suit beats the telegraphed intent weakens it.
  let countered = false;
  if (state.intent && !state.counterUsedThisTurn && counters(card.suit, state.intent.suit)) {
    countered = true;
    state.counterUsedThisTurn = true;
    state.intentWeakened = true;
    state.countersLanded++;
    state.player.shield += 4;
    say(state, `COUNTER! ${SUITS[card.suit].name} ${SUITS[card.suit].verb} ${SUITS[state.intent.suit].name} — intent halved, +4 shield.`);
  }

  const power = card.power + bonus;
  const events = applyCard(state, state.player, state.keeper, card, power);
  if (bonus) say(state, `${state.chainCount >= 3 ? "TRIO FLARE" : "CHAIN"} ×${state.chainCount} — ${card.name} +${bonus} power!`);
  state.player.discard.push(card);
  state.lastPlayed = { card, bonus, countered };
  checkEnd(state);
  return { card, bonus, countered, events };
}

function applyCard(state, attacker, defender, card, power) {
  const events = [];
  const hurt = (amount) => {
    const blocked = Math.min(defender.shield, amount);
    defender.shield -= blocked;
    const through = amount - blocked;
    defender.hp = Math.max(0, defender.hp - through);
    events.push({ type: "damage", amount: through, blocked, onKeeper: defender === state.keeper });
    if (defender === state.keeper) state.damageDealt += through;
    return through;
  };
  switch (card.kind) {
    case "strike": hurt(power); break;
    case "surge": hurt(power); draw(attacker, 1); break;
    case "drain": hurt(power); attacker.hp = Math.min(attacker.maxHp, attacker.hp + 3); break;
    case "guard": attacker.shield += power; events.push({ type: "shield", amount: power }); break;
    case "trick":
      if (card.name === "Moonpool") attacker.hp = Math.min(attacker.maxHp, attacker.hp + power);
      else if (card.name === "Wish") { draw(attacker, 1); attacker.energy += 1; }
      else draw(attacker, power);
      break;
  }
  if (card.name === "Undertow") attacker.shield += 3;
  return events;
}

export function endPlayerTurn(state) {
  if (state.phase !== "player") return;
  state.phase = "keeper";
  state.chainSuit = null; state.chainCount = 0;
  keeperActs(state);
  if (checkEnd(state)) return;
  state.turn++;
  beginPlayerTurn(state, false);
  planKeeperIntent(state);
  state.phase = "player";
}

function beginPlayerTurn(state, first) {
  const p = state.player;
  p.shield = Math.floor(p.shield / 2); // shields fade, they never snowball
  p.maxEnergy = Math.min(6, 3 + Math.floor((state.turn - 1) / 2));
  p.energy = p.maxEnergy;
  if (!first) drawTo(p, 5);
  state.counterUsedThisTurn = false;
  state.intentWeakened = false;
}

// --- The Keeper AI: readable, counterable, and it adapts to your last suit ---
export function planKeeperIntent(state) {
  const k = state.keeper;
  drawTo(k, 5);
  k.energy = state.diff.keeperEnergy + Math.min(2, Math.floor(state.turn / 4));
  const choice = chooseKeeperCard(state, k.energy);
  state.intent = choice ? { card: choice, suit: choice.suit, power: intentPower(choice) } : null;
}

function intentPower(card) {
  return card.kind === "guard" || card.kind === "trick" ? card.power : card.power;
}

function chooseKeeperCard(state, energy) {
  const k = state.keeper, p = state.player;
  const affordable = k.hand.filter((c) => c.cost <= energy);
  if (!affordable.length) return null;
  const smart = state.rng() < state.diff.smart;
  const score = (c) => {
    let s = c.power + state.rng() * 2;
    if (!smart) return s;
    if (c.kind === "strike" || c.kind === "surge" || c.kind === "drain") {
      if (c.power >= p.hp + p.shield) s += 100;              // take the kill
      if (state.lastPlayed && counters(c.suit, state.lastPlayed.card.suit)) s += 4; // punish your suit
      if (p.shield >= 8 && c.power <= p.shield) s -= 5;      // don't feed a wall
    }
    if (k.hp <= 10 && (c.name === "Moonpool" || c.kind === "guard")) s += 9; // survive
    if (c.kind === "guard" && k.shield >= 10) s -= 6;
    return s;
  };
  return affordable.sort((a, b) => score(b) - score(a))[0];
}

function keeperActs(state) {
  const k = state.keeper;
  k.shield = Math.floor(k.shield / 2);
  let energy = k.energy;
  let played = 0;
  // First the telegraphed intent (halved if you countered it), then up to two extra
  // card if energy remains — the intent is a promise, never a bluff.
  while (played < 3) {
    const card = played === 0 && state.intent ? state.intent.card : chooseKeeperCard(state, energy);
    if (!card || card.cost > energy || !k.hand.includes(card)) break;
    k.hand.splice(k.hand.indexOf(card), 1);
    energy -= card.cost;
    const power = played === 0 && state.intentWeakened ? Math.ceil(card.power / 2) : card.power;
    applyCard(state, k, state.player, card, power);
    k.discard.push(card);
    state.lastKeeperCard = { card, power, weakened: played === 0 && state.intentWeakened };
    say(state, `Keeper plays ${card.name} (${SUITS[card.suit].name} ${power})${state.lastKeeperCard.weakened ? " — weakened by your counter" : ""}.`);
    played++;
    if (checkEnd(state)) return;
  }
  drawTo(k, 5);
}

function checkEnd(state) {
  if (state.keeper.hp <= 0) { state.phase = "victory"; return true; }
  if (state.player.hp <= 0) { state.phase = "defeat"; return true; }
  return false;
}

export function intentHint(state) {
  if (!state.intent) return "The Keeper hesitates…";
  const suit = SUITS[state.intent.suit];
  const answer = SUITS[counterSuitFor(state.intent.suit)];
  return `Keeper intent: ${suit.shape} ${suit.name} ${state.intent.power} — counter with ${answer.shape} ${answer.name}`;
}

export function finalScore(state) {
  return Math.max(0,
    state.damageDealt * 10 + state.countersLanded * 150 +
    state.bestChain * 100 + (state.phase === "victory" ? 1000 + state.player.hp * 25 : 0) -
    state.turn * 15);
}
