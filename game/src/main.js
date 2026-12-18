// main.js — input, turn flow, staged screenshot states (?shot=…), and boot.
// Keyboard: 1–7 play a card, Space ends the turn, Enter starts, R restarts, M mutes.

import { cardByName, seededRng } from "./cards.js";
import { endPlayerTurn, newDuel, playCard, say, startDuel } from "./engine.js";
import { renderOverlay, renderTable } from "./render.js";
import { isMuted, setMuted, sounds } from "./audio.js";

const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed") || Math.floor(Math.random() * 1e9));
const root = document.getElementById("app");
const status = document.getElementById("status");

let difficulty = "adept";
let state = newDuel(seededRng(seed), difficulty);

function announce(text) { status.textContent = text; }

function draw() {
  renderTable(root, state, ui);
  renderOverlay(root, state, ui);
  const last = state.log[0];
  if (last) announce(last);
}

function addFloater(text, kind, x, y) {
  const f = { text, kind, x, y };
  state.floaters.push(f);
  setTimeout(() => {
    state.floaters = state.floaters.filter((o) => o !== f);
    if (state.phase === "player") draw();
  }, 1200);
}

const ui = {
  get difficulty() { return difficulty; },
  onDifficulty(d) { difficulty = d; state = newDuel(seededRng(seed), difficulty); draw(); },
  onStart() { startDuel(state); sounds.deal(); draw(); },
  onRestart() { state = newDuel(seededRng(seed + state.turn * 7919), difficulty); startDuel(state); sounds.deal(); draw(); },
  onPlay(index) {
    const result = playCard(state, index);
    if (!result) return;
    sounds.play(state.chainCount);
    if (result.countered) { sounds.counter(); addFloater("COUNTER!", "counter", 58, 34); }
    for (const e of result.events) {
      if (e.type === "damage" && e.amount > 0) addFloater(`-${e.amount}`, "damage", 66, 16);
      if (e.type === "shield") { sounds.shield(); addFloater(`⛨ +${e.amount}`, "shield", 30, 62); }
    }
    if (state.phase === "victory") sounds.victory();
    draw();
  },
  onEndTurn() {
    if (state.phase !== "player") return;
    const hpBefore = state.player.hp;
    endPlayerTurn(state);
    sounds.turn();
    if (state.player.hp < hpBefore) {
      sounds.hurt();
      addFloater(`-${hpBefore - state.player.hp}`, "damage", 30, 62);
      const table = root.querySelector(".table");
      if (table) table.classList.add("shake");
    }
    if (state.phase === "defeat") sounds.defeat();
    if (state.phase === "victory") sounds.victory();
    draw();
  },
};

document.addEventListener("keydown", (e) => {
  if (e.key === "m" || e.key === "M") { setMuted(!isMuted()); return; }
  if (state.phase === "title" && (e.key === "Enter" || e.key === " ")) { ui.onStart(); return; }
  if ((state.phase === "victory" || state.phase === "defeat") && (e.key === "Enter" || e.key === "r" || e.key === "R")) { ui.onRestart(); return; }
  if (state.phase !== "player") return;
  if (e.key === " ") { e.preventDefault(); ui.onEndTurn(); }
  const n = Number(e.key);
  if (n >= 1 && n <= 7) ui.onPlay(n - 1);
});

// --- Staged screenshot states: real renders of the game's own code ---
function stageShot(name) {
  state = newDuel(seededRng(7), "adept");
  if (name === "title") { draw(); return; }
  startDuel(state);
  // A mid-duel table worth covering: hands full, shields up, a chain live,
  // and the Keeper's EMBER intent waiting to be countered by TIDE.
  state.turn = 4;
  state.player.hp = 22; state.player.shield = 6; state.player.energy = 3; state.player.maxEnergy = 4;
  state.keeper.hp = 19; state.keeper.shield = 4;
  state.player.hand = ["Wave Slap", "Lantern Flare", "Cinder Jab", "Shell Wall", "Nova Lantern"].map(cardByName);
  state.keeper.hand = ["Pyre Bloom", "Ash Veil", "Briar Poke", "Moonpool", "Comet Dart"].map(cardByName);
  state.intent = { card: state.keeper.hand[0], suit: "ember", power: 11 };
  state.chainSuit = "ember"; state.chainCount = 2; state.bestChain = 2;
  state.lastPlayed = { card: cardByName("Kindle"), bonus: 0, countered: false };
  state.lastKeeperCard = { card: cardByName("Briar Poke"), power: 4, weakened: false };
  state.log = [
    "CHAIN ×2 — Kindle lit the way. One more EMBER for TRIO FLARE +5!",
    "Keeper intent: EMBER 11 — counter it with TIDE.",
  ];
  if (name === "victory") {
    state.phase = "victory";
    state.keeper.hp = 0; state.player.hp = 14; state.turn = 9;
    state.damageDealt = 41; state.countersLanded = 4; state.bestChain = 3; state.cardsPlayed = 17;
  }
  if (name === "defeat") {
    state.phase = "defeat";
    state.player.hp = 0; state.keeper.hp = 9; state.turn = 11;
    state.damageDealt = 27; state.countersLanded = 2; state.bestChain = 3; state.cardsPlayed = 19;
  }
  draw();
}

const shot = params.get("shot");
if (shot) stageShot(shot);
else draw();
