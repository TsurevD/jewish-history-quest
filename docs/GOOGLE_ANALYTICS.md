# Google Analytics 4 — Jewish History Quest

**Measurement ID:** `G-LW09N0F4BZ` (override at build time with `NEXT_PUBLIC_GA_ID`; `NEXT_PUBLIC_GA_ID=off` disables GA).

## Where GA is installed

| Surface | How |
|---|---|
| Full site (Next.js, `web/`) — every page | `web/src/components/GoogleAnalytics.tsx` in the root layout (`web/src/app/layout.tsx`). Loaded only in production builds (`next dev` does not send data). |
| Static quiz on GitHub Pages (`/quiz/`) | gtag snippet in `app/index.html`. |
| SEO pages of personalities (`/p/`, incl. «Загадка дня») | `GA_SNIPPET` in `scripts/build_site.py` (generated on every Pages deploy). |

Page views: the first one is sent by `gtag('config')`; client-side navigations in the Next.js app are counted by GA4 **Enhanced Measurement → "Page changes based on browser history events"** (on by default in a web data stream — keep it on, otherwise only the first page of a visit is counted).

## Game events (`web/src/lib/gtag.ts` → `gaEvent`)

Names follow `docs/ANALYTICS_TRACKING_AND_BASELINE.md` §5.2.

| Event | When | Main params |
|---|---|---|
| `game_started` | Start of a game (all `/play` modes incl. Блиц and Испытание дня, «Поле чудес», rubric / photo / klezmer quizzes, «Правда или миф») | `game_mode`, `session_id`, `pack_id`, `planned_questions`, filters |
| `question_answered` | Every answer | `game_mode`, `is_correct`, `answer_result` (`correct` / `wrong` / `timeout`), `person_id`, `points_awarded`, `answer_type` (wheel: `letter` / `word`) |
| `game_completed` | End of a game | `game_mode`, `score`, `max_score`, `correct_answers`, `planned_questions`, `out_of_lives`, `duration_sec` |
| `card_unlocked` | A new collectible card is earned | `person_id`, `card_rarity`, `game_mode` |
| `card_opened` | A personality card page `/personalities/<id>` is opened | `person_id` |
| `wheel_spin` | Spin of the «Поле чудес» drum | `sector_kind`, `sector_value`, `round_index` |
| `wheel_round_completed` | Round of «Поле чудес» won / lost | `round_result`, `points_awarded`, `person_id` |
| `quiz_night_room_created` | Host creates a Quiz Night room | `pack_id` |
| `quiz_night_started` / `quiz_night_finished` | Host starts / finishes the game | `room_code` |
| `quiz_night_team_joined` | A team joins a room | `room_code` |
| `quiz_night_answer_submitted` | A team submits an answer | `room_code`, `bet_points` |

`game_mode` values: `classic`, `blitz`, `daily`, `detective`, `timeline`, `who_among_them`, `geo`, `pilot_quest`, `wheel`, `rubric_quiz`, `photo_quiz`, `klezmer_quiz`, `true_false`, `home_teaser`, `quiz_night`.

## One-time setup in the GA4 UI

Event parameters are visible in reports only after they are registered:
**Admin → Custom definitions → Create custom dimension (scope: Event)** for at least
`game_mode`, `answer_result`, `is_correct`, `pack_id`, `person_id`, `card_rarity`, `sector_kind`, `round_result`;
and **custom metrics** for `score`, `points_awarded`, `duration_sec` if needed.
Live check: **Admin → DebugView** or **Reports → Realtime**.
