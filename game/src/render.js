// render.js — draws the lantern table as DOM: keeper hand face-up on top,
// clash zone in the middle, your big readable hand along the bottom.
// Cards slide/flip in with CSS; damage numbers float from the clash zone.

import { SUITS, counters } from "./cards.js";
import { chainBonus, finalScore, intentHint } from "./engine.js";

const $ = (html) => {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export function cardElement(card, opts = {}) {
  const suit = SUITS[card.suit];
  const el = $(`
    <article class="card suit-${card.suit} ${opts.small ? "card-small" : ""} ${opts.classes || ""}"
             style="--suit:${suit.color};--deep:${suit.deep}" ${opts.index !== undefined ? `data-index="${opts.index}" tabindex="0" role="button" aria-label="${esc(card.name)}, cost ${card.cost}, ${esc(card.text)}"` : ""}>
      <header><span class="cost" title="Energy cost">${card.cost}</span>
              <span class="suit-tag">${suit.shape} ${suit.name}</span>
              <span class="power">${card.power}</span></header>
      <div class="art"><span class="glyph">${card.glyph}</span><span class="shape-bg">${suit.shape}</span></div>
      <h3>${esc(card.name)}</h3>
      <p>${esc(card.text)}</p>
      ${opts.tag ? `<span class="card-tag">${esc(opts.tag)}</span>` : ""}
      ${opts.key ? `<span class="key-hint">${opts.key}</span>` : ""}
    </article>`);
  return el;
}

function fighterBar(label, fighter, extra) {
  const pct = Math.max(0, Math.round((fighter.hp / fighter.maxHp) * 100));
  return $(`
    <section class="fighter-bar">
      <strong>${label}</strong>
      <div class="hp-track"><div class="hp-fill ${pct <= 30 ? "hp-low" : ""}" style="width:${pct}%"></div>
        <span class="hp-text">♥ ${fighter.hp} / ${fighter.maxHp}</span></div>
      <span class="shield-chip" title="Shield absorbs damage first">⛨ ${fighter.shield}</span>
      <span class="deck-chip" title="Cards left in deck">🂠 ${fighter.deck.length}</span>
      ${extra || ""}
    </section>`);
}

function energyPips(fighter) {
  let pips = "";
  for (let i = 0; i < fighter.maxEnergy; i++)
    pips += `<span class="pip ${i < fighter.energy ? "pip-on" : ""}">✦</span>`;
  return `<span class="energy" title="Energy: spend it on card costs">${pips}</span>`;
}

export function renderTable(root, state, ui) {
  root.innerHTML = "";
  const table = $(`<main class="table phase-${state.phase}"></main>`);

  // Keeper row: bar + telegraphed intent
  const top = $(`<div class="top-row"></div>`);
  top.append(fighterBar("🕯 THE KEEPER", state.keeper,
    state.intent ? `<span class="intent ${state.intentWeakened ? "intent-weak" : ""}" style="--suit:${SUITS[state.intent.suit].color}">
      INTENT ${SUITS[state.intent.suit].shape} ${SUITS[state.intent.suit].name} ${state.intentWeakened ? Math.ceil(state.intent.power / 2) : state.intent.power}${state.intentWeakened ? " (halved!)" : ""}</span>` : ""));
  table.append(top);

  // Keeper's hand, face-up and readable — you plan against real cards.
  const keeperHand = $(`<section class="hand keeper-hand" aria-label="Keeper hand"></section>`);
  state.keeper.hand.forEach((card) => {
    const isIntent = state.intent && state.intent.card === card;
    keeperHand.append(cardElement(card, { small: true, classes: isIntent ? "is-intent" : "", tag: isIntent ? "INTENT" : "" }));
  });
  table.append(keeperHand);

  // Clash zone: last cards played, chain meter, battle log
  const clash = $(`<section class="clash"></section>`);
  const left = $(`<div class="clash-slot"></div>`);
  if (state.lastKeeperCard) left.append(cardElement(state.lastKeeperCard.card, { small: true, classes: "played-keeper" }));
  else left.append($(`<div class="clash-empty">Keeper<br>waits…</div>`));
  const centre = $(`<div class="clash-centre">
      <div class="lantern">🏮</div>
      <div class="chain-meter ${state.chainCount >= 2 ? "chain-hot" : ""}">
        ${state.chainCount >= 2 ? `CHAIN ×${state.chainCount} ${SUITS[state.chainSuit].shape} +${state.chainCount >= 3 ? 5 : 2}` : "Play same-suit cards to chain +2 / +5"}
      </div>
      <p class="hint">${esc(intentHint(state))}</p>
      <div class="log">${state.log.map((l) => `<p>${esc(l)}</p>`).join("")}</div>
    </div>`);
  const right = $(`<div class="clash-slot"></div>`);
  if (state.lastPlayed) right.append(cardElement(state.lastPlayed.card, { small: true, classes: "played-player" + (state.lastPlayed.countered ? " was-counter" : ""), tag: state.lastPlayed.countered ? "COUNTER!" : "" }));
  else right.append($(`<div class="clash-empty">Your card<br>lands here</div>`));
  clash.append(left, centre, right);
  table.append(clash);

  // Player bar + hand
  const bottom = $(`<div class="bottom-row"></div>`);
  bottom.append(fighterBar("YOU", state.player, energyPips(state.player)));
  const endBtn = $(`<button id="end-turn" class="end-turn" ${state.phase !== "player" ? "disabled" : ""}>END TURN ⏎<small>Space</small></button>`);
  endBtn.addEventListener("click", () => ui.onEndTurn());
  bottom.append(endBtn);
  table.append(bottom);

  const hand = $(`<section class="hand player-hand" aria-label="Your hand"></section>`);
  state.player.hand.forEach((card, i) => {
    const affordable = card.cost <= state.player.energy && state.phase === "player";
    const isCounter = state.intent && !state.counterUsedThisTurn && counters(card.suit, state.intent.suit);
    const bonus = chainBonus(state, card);
    const el = cardElement(card, {
      index: i, key: i + 1,
      classes: [affordable ? "playable" : "unaffordable", isCounter ? "is-counter" : "", bonus ? "is-chain" : ""].join(" "),
      tag: isCounter ? "COUNTER!" : bonus ? `CHAIN +${bonus}` : "",
    });
    el.addEventListener("click", () => ui.onPlay(i));
    el.addEventListener("keydown", (e) => { if (e.key === "Enter") ui.onPlay(i); });
    hand.append(el);
  });
  table.append(hand);

  // Floating damage / shield numbers
  for (const f of state.floaters) {
    const el = $(`<div class="floater ${f.kind}" style="left:${f.x}%;top:${f.y}%">${esc(f.text)}</div>`);
    table.append(el);
  }
  root.append(table);
  return table;
}

export function renderOverlay(root, state, ui) {
  const old = root.querySelector(".overlay");
  if (old) old.remove();
  if (state.phase === "player" || state.phase === "keeper") return;

  let html = "";
  if (state.phase === "title") {
    html = `<div class="overlay title-screen">
      <div class="title-lanterns">🏮 ✦ 🏮</div>
      <h1>EMBER <span class="amp">&amp;</span> TIDE</h1>
      <p class="subtitle">A LANTERN DUEL OF SUITS, CHAINS &amp; COUNTERS</p>
      <div class="suit-legend">
        ${Object.values(SUITS).map((s) => `<span style="--suit:${s.color}"><b>${s.shape} ${s.name}</b> ${s.verb} ${s.beats === "all" ? "every suit" : SUITS[s.beats].name}</span>`).join("")}
      </div>
      <p class="howto">The Keeper telegraphs its next card as an <b>INTENT</b> — counter its suit to halve it.
      Chain same-suit cards for <b>+2 / +5</b> power. First lantern to go dark loses.</p>
      <div class="difficulty-row">
        ${["novice", "adept", "master"].map((d) => `<button data-diff="${d}" class="${ui.difficulty === d ? "chosen" : ""}">${d.toUpperCase()}</button>`).join("")}
      </div>
      <button id="start-btn" class="big-btn">LIGHT THE LANTERNS ⏎</button>
      <p class="controls">Click a card or press 1–7 · Space ends turn · M mutes</p>
    </div>`;
  } else {
    const won = state.phase === "victory";
    html = `<div class="overlay ${won ? "victory-screen" : "defeat-screen"}">
      <div class="title-lanterns">${won ? "✦ 🏮 ✦ 🏮 ✦" : "☾ · ☾"}</div>
      <h1>${won ? "VICTORY!" : "YOUR LANTERN FADES…"}</h1>
      <p class="subtitle">${won ? "The Keeper bows. The harbour lights are yours." : "The Keeper keeps the harbour tonight. Shuffle and return."}</p>
      <div class="score-grid">
        <span>Turns<b>${state.turn}</b></span>
        <span>Damage dealt<b>${state.damageDealt}</b></span>
        <span>Counters<b>${state.countersLanded}</b></span>
        <span>Best chain<b>×${Math.max(1, state.bestChain)}</b></span>
        <span>HP left<b>${state.player.hp}</b></span>
        <span class="score-total">SCORE<b>${finalScore(state)}</b></span>
      </div>
      <button id="again-btn" class="big-btn">${won ? "DUEL AGAIN ⏎" : "RELIGHT &amp; RETRY ⏎"}</button>
      <p class="controls">Press R for a fresh shuffle</p>
    </div>`;
  }
  const overlay = $(html);
  overlay.querySelectorAll("[data-diff]").forEach((b) =>
    b.addEventListener("click", () => ui.onDifficulty(b.dataset.diff)));
  const start = overlay.querySelector("#start-btn");
  if (start) start.addEventListener("click", () => ui.onStart());
  const again = overlay.querySelector("#again-btn");
  if (again) again.addEventListener("click", () => ui.onRestart());
  root.append(overlay);
}
