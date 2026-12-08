// End-to-end HTTP smoke test for the «Поле чудес» wheel mode.
// Usage: node scripts/smoke-wheel.mjs [baseUrl]   (default http://localhost:3000)
// Plays a full game against a running server: start → spin → letters / «+» →
// one round solved by a correct word (answer read read-only from var/jhq.db as
// a test oracle), one round lost by a wrong word, the rest by letters → summary.
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";

const BASE = process.argv[2] ?? "http://localhost:3000";
const DB_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "var", "jhq.db");
// Board / guessedLetters are upper-case on the server.
const LETTERS = "ОЕАИНТСРВЛКМДПУЯЫЬГЗБЧЙХЖШЮЦЩЭФЪ".split("");

let cookie = "";
let failures = 0;
const check = (cond, msg) => {
  if (!cond) failures++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${msg}`);
};

async function call(method, url, body) {
  const res = await fetch(BASE + url, {
    method,
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const setCookie = res.headers.get("set-cookie");
  if (setCookie) cookie = setCookie.split(";")[0];
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

function oracleAnswer(sessionId, roundIndex) {
  const db = new Database(DB_PATH, { readonly: true, fileMustExist: true });
  try {
    const row = db.prepare("SELECT question_payload_json AS p FROM game_sessions WHERE id = ?").get(sessionId);
    return JSON.parse(row.p).rounds[roundIndex].answer;
  } finally {
    db.close();
  }
}

const health = await call("GET", "/api/health");
check(health.status === 200, `/api/health → ${health.status}`);
const page = await fetch(BASE + "/wheel");
check(page.status === 200, `GET /wheel → ${page.status}`);

const start = await call("POST", "/api/wheel");
check(start.status === 201, `POST /api/wheel → ${start.status}`);
check(Boolean(cookie), "guest cookie issued");
let state = start.json;
const id = state.sessionId;
check(state.phase === "spin" && state.round.board.every((c) => c === null), "new game: phase=spin, board fully hidden");
check(state.round.reveal === null, "answer not leaked in initial state");

// Negative paths.
check((await call("POST", `/api/wheel/${id}`, { type: "letter", letter: "а" })).status === 409, "letter before spin → 409");
check((await call("POST", `/api/wheel/${id}`, { type: "bogus" })).status === 400, "invalid action → 400");
check((await call("POST", `/api/wheel/does-not-exist`, { type: "spin" })).status === 404, "unknown session → 404");
const saved = cookie;
cookie = "";
const foreign = await call("GET", `/api/wheel/${id}`);
check(foreign.status === 403 || foreign.status === 404, `foreign client reading session → ${foreign.status}`);
cookie = saved;

const act = async (action) => {
  const r = await call("POST", `/api/wheel/${id}`, action);
  if (r.status !== 200) throw new Error(`${JSON.stringify(action)} → ${r.status} ${JSON.stringify(r.json)}`);
  state = r.json.state;
  return r.json.events;
};

const total = state.totalRounds;
let spins = 0;
for (let roundNo = 0; roundNo < total; roundNo++) {
  check(state.roundIndex === roundNo, `round ${roundNo + 1}/${total} started`);
  const mode = roundNo === 0 ? "word" : roundNo === 1 ? "wrong" : "letters";
  let guard = 0;
  while (state.phase === "spin" || state.phase === "letter" || state.phase === "plus") {
    if (++guard > 200) throw new Error("round did not terminate");
    if (state.phase === "spin") {
      if (mode === "word" && spins > 0) {
        const answer = oracleAnswer(id, roundNo);
        const ev = await act({ type: "word", word: answer.toUpperCase() });
        check(ev.some((e) => e.type === "word_correct") && ev.some((e) => e.type === "round_won"), `correct word "${answer}" → word_correct + round_won`);
        continue;
      }
      if (mode === "wrong" && spins > 0) {
        const ev = await act({ type: "word", word: "неверноеслово" });
        check(ev.some((e) => e.type === "word_wrong") && state.round.status === "lost", "wrong word → round lost");
        check(state.round.roundScore === 0, "lost round banks 0");
        continue;
      }
      const ev = await act({ type: "spin" });
      spins++;
      check(typeof ev[0]?.sectorIndex === "number", `spin → sector ${ev[0]?.sectorIndex} (${ev.map((e) => e.type).join(",")}) phase=${state.phase}`);
    } else if (state.phase === "letter") {
      const used = new Set([...state.round.guessedLetters, ...state.round.wrongLetters]);
      const letter = LETTERS.find((l) => !used.has(l));
      const ev = await act({ type: "letter", letter });
      const hit = ev.find((e) => e.type === "letter_hit");
      if (hit) check(state.round.board.filter((c) => c === letter).length >= hit.count, `letter "${letter}" hit ×${hit.count} revealed on board`);
    } else {
      const pos = state.round.board.findIndex((c) => c === null);
      await act({ type: "open", position: pos });
      check(state.round.board[pos] !== null, `«+» opened position ${pos}`);
    }
  }
  check(state.round.reveal !== null && state.round.reveal.answer.length > 0, `round over (${state.round.status}), answer revealed: ${state.round.reveal?.answer}`);
  if (state.phase === "round_over") {
    await act({ type: "next" });
  }
}

check(state.phase === "finished" && state.status === "completed", "game finished/completed");
check(state.history.length === total, `history has ${state.history.length}/${total} rounds`);
const sum = state.history.reduce((s, h) => s + h.roundScore, 0);
check(sum === state.totalScore, `history sum ${sum} === totalScore ${state.totalScore}`);
check(state.roundsWon === state.history.filter((h) => h.status === "won").length, `roundsWon=${state.roundsWon}`);
const after = await call("POST", `/api/wheel/${id}`, { type: "spin" });
check(after.status === 400, `action on completed game → ${after.status}`);
const reread = await call("GET", `/api/wheel/${id}`);
check(reread.status === 200 && reread.json.phase === "finished", "GET after finish returns finished state");

console.log(`\n${failures === 0 ? "ALL PASSED" : `${failures} FAILURE(S)`} — spins=${spins}, score=${state.totalScore}`);
process.exit(failures === 0 ? 0 : 1);
