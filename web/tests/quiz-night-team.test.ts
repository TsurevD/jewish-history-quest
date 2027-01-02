import assert from "node:assert/strict";
import test from "node:test";
import { readTeamToken, teamCookieName } from "../src/lib/quiz-night";

test("team cookie name is stable and uppercased", () => {
  assert.equal(teamCookieName("ab12cd"), "jhq_qn_team_AB12CD");
});

test("readTeamToken prefers the httpOnly cookie, then the restore header", () => {
  assert.equal(readTeamToken("cookie-token", "header-token"), "cookie-token");
  assert.equal(readTeamToken(null, "header-token"), "header-token");
  assert.equal(readTeamToken("  ", "header-token"), "header-token");
  assert.equal(readTeamToken(null, null), null);
});
