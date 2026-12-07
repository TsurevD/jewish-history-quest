-- Jewish History Quest — Backend Product Analytics & Monetization Schema (PostgreSQL / Supabase)
-- Purpose: Source of truth for Acquisition, Engagement, Game Analytics, Retention Cohorts, Quiz Night, and Monetization.
-- Compatible with JCWC content IDs (person_id: JCWC-XXXX, riddle_id: JCWC-XXXX-Q[1-3]).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Users & Acquisition Attribution (First-touch + Last-touch UTM)
CREATE TABLE IF NOT EXISTS public.analytics_users (
    user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    anonymous_id TEXT UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    locale TEXT NOT NULL DEFAULT 'ru' CHECK (locale IN ('ru', 'en', 'he')),
    first_utm_source TEXT,
    first_utm_medium TEXT,
    first_utm_campaign TEXT,
    first_utm_content TEXT,
    first_utm_term TEXT,
    first_referrer TEXT,
    partner_ref TEXT,
    acquisition_channel TEXT GENERATED ALWAYS AS (
        CASE
            WHEN first_utm_medium IN ('cpc', 'ppc', 'paid_social', 'paid') THEN 'paid'
            WHEN first_utm_source IS NOT NULL THEN first_utm_source
            WHEN first_referrer IS NOT NULL AND first_referrer <> '' THEN 'referral'
            ELSE 'direct'
        END
    ) STORED,
    is_paid_subscriber BOOLEAN NOT NULL DEFAULT FALSE
);

-- 2. Game Sessions (Covers all 7 JCWC game modes + Pilot Quests + Quiz Night)
CREATE TABLE IF NOT EXISTS public.game_sessions (
    session_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.analytics_users(user_id) ON DELETE SET NULL,
    anonymous_id TEXT NOT NULL,
    ga_client_id TEXT,
    ga_session_id TEXT,
    game_mode TEXT NOT NULL CHECK (game_mode IN (
        'обычная викторина',
        'командный квиз',
        'исторический детектив',
        'географическая игра',
        'кто из них',
        'историческое соревнование',
        'коллекционная карточка',
        'pilot_quest',
        'quiz_night'
    )),
    pack_id TEXT NOT NULL,                 -- e.g., 'batch_01', 'pilot_quest_01', 'quiz_night_01'
    difficulty_filter TEXT DEFAULT 'mixed', -- '1-2', '3', '4-5', 'mixed', 'adaptive'
    era_filter TEXT,
    category_filter TEXT,
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at TIMESTAMPTZ,
    status TEXT NOT NULL DEFAULT 'started' CHECK (status IN ('started', 'completed', 'abandoned')),
    planned_questions INT NOT NULL DEFAULT 10,
    answered_questions INT NOT NULL DEFAULT 0,
    correct_answers INT NOT NULL DEFAULT 0,
    hints_used INT NOT NULL DEFAULT 0,
    score INT NOT NULL DEFAULT 0,
    duration_sec INT,
    is_replay BOOLEAN NOT NULL DEFAULT FALSE,
    device_type TEXT CHECK (device_type IN ('mobile', 'tablet', 'desktop')),
    utm_source TEXT,
    utm_medium TEXT,
    utm_campaign TEXT
);

CREATE INDEX IF NOT EXISTS idx_game_sessions_started_at ON public.game_sessions (started_at DESC);
CREATE INDEX IF NOT EXISTS idx_game_sessions_user_id ON public.game_sessions (user_id, started_at);
CREATE INDEX IF NOT EXISTS idx_game_sessions_mode_status ON public.game_sessions (game_mode, status);

-- 3. Question / Riddle-Level Telemetry (Exact Drop-Off, Accuracy & Difficulty Calibration)
CREATE TABLE IF NOT EXISTS public.question_attempts (
    attempt_id BIGSERIAL PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES public.game_sessions(session_id) ON DELETE CASCADE,
    user_id UUID REFERENCES public.analytics_users(user_id) ON DELETE SET NULL,
    question_position INT NOT NULL,        -- 1..N inside session (for exact drop-off curve)
    person_id TEXT NOT NULL,               -- FK-style join to batch_01.json ('JCWC-0001')
    riddle_id TEXT,                        -- 'JCWC-0001-Q1' (NULL for non-riddle rounds)
    riddle_angle TEXT,                     -- 'достижение' | 'малоизвестный факт' | 'география и биография'
    era TEXT,
    primary_category TEXT,
    geo_region_norm TEXT,                  -- Normalized macro-region (6-8 values, NOT fragmented raw string)
    stated_difficulty SMALLINT CHECK (stated_difficulty BETWEEN 1 AND 5),
    selected_option_index SMALLINT CHECK (selected_option_index BETWEEN 0 AND 3),
    is_correct BOOLEAN NOT NULL,
    clue_step_revealed SMALLINT DEFAULT 0, -- 0..3 for 'исторический детектив'
    response_time_ms INT CHECK (response_time_ms >= 0),
    explanation_read_ms INT CHECK (explanation_read_ms >= 0),
    has_visual_asset BOOLEAN NOT NULL DEFAULT FALSE,
    answered_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_question_attempts_person ON public.question_attempts (person_id, is_correct);
CREATE INDEX IF NOT EXISTS idx_question_attempts_riddle ON public.question_attempts (riddle_id, stated_difficulty);
CREATE INDEX IF NOT EXISTS idx_question_attempts_session ON public.question_attempts (session_id, question_position);

-- 4. Quiz Night Events & Team Results (Online & Offline/Hybrid Monetized Events)
CREATE TABLE IF NOT EXISTS public.quiz_night_events (
    event_id TEXT PRIMARY KEY,             -- e.g., 'quiz_night_01_2026_12_20'
    edition_code TEXT NOT NULL,            -- e.g., 'quiz_night_01'
    event_date TIMESTAMPTZ NOT NULL,
    format TEXT NOT NULL CHECK (format IN ('online', 'offline', 'hybrid')),
    ticket_price_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'ILS',
    registered_teams INT NOT NULL DEFAULT 0,
    checked_in_teams INT NOT NULL DEFAULT 0,
    total_players INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.quiz_night_team_rounds (
    id BIGSERIAL PRIMARY KEY,
    event_id TEXT NOT NULL REFERENCES public.quiz_night_events(event_id) ON DELETE CASCADE,
    team_id TEXT NOT NULL,
    team_size SMALLINT CHECK (team_size > 0),
    round_number SMALLINT NOT NULL CHECK (round_number BETWEEN 1 AND 8), -- 1..7 + tie-break
    round_name TEXT NOT NULL,
    points_earned NUMERIC(6, 2) NOT NULL DEFAULT 0,
    max_points NUMERIC(6, 2) NOT NULL,
    bet_points NUMERIC(6, 2),              -- Round 7 'Исторический детектив со ставками'
    UNIQUE (event_id, team_id, round_number)
);

-- 5. Generic Product & Funnel Events (Clickstream / Feature Usage / Card Drops / Shares)
CREATE TABLE IF NOT EXISTS public.product_events (
    event_id BIGSERIAL PRIMARY KEY,
    event_name TEXT NOT NULL,
    event_time TIMESTAMPTZ NOT NULL DEFAULT now(),
    user_id UUID REFERENCES public.analytics_users(user_id) ON DELETE SET NULL,
    anonymous_id TEXT NOT NULL,
    session_id UUID REFERENCES public.game_sessions(session_id) ON DELETE SET NULL,
    page_path TEXT,
    locale TEXT,
    properties JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_product_events_name_time ON public.product_events (event_name, event_time DESC);
CREATE INDEX IF NOT EXISTS idx_product_events_anon_time ON public.product_events (anonymous_id, event_time DESC);

-- 6. Monetization: Payments & Subscriptions
CREATE TABLE IF NOT EXISTS public.billing_transactions (
    transaction_id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.analytics_users(user_id) ON DELETE RESTRICT,
    product_type TEXT NOT NULL CHECK (product_type IN (
        'subscription_monthly',
        'subscription_annual',
        'quiz_night_ticket',
        'quest_pack_one_time',
        'b2b_school_license',
        'donation'
    )),
    quiz_night_event_id TEXT REFERENCES public.quiz_night_events(event_id),
    amount_gross NUMERIC(10, 2) NOT NULL,
    amount_net NUMERIC(10, 2) NOT NULL,
    currency TEXT NOT NULL DEFAULT 'USD',
    status TEXT NOT NULL CHECK (status IN ('pending', 'succeeded', 'refunded', 'failed')),
    provider TEXT,                         -- 'stripe', 'paddle', 'tranzila', etc.
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_billing_user_status ON public.billing_transactions (user_id, status, created_at);

-- ============================================================================
-- READY-TO-RUN ANALYTICAL VIEWS
-- ============================================================================

-- View A: D1 / D7 / D30 Cohort Retention (by first game_session date)
CREATE OR REPLACE VIEW public.v_cohort_retention AS
WITH first_seen AS (
    SELECT
        anonymous_id,
        DATE_TRUNC('day', MIN(started_at))::DATE AS cohort_date
    FROM public.game_sessions
    GROUP BY anonymous_id
),
activity AS (
    SELECT DISTINCT
        gs.anonymous_id,
        fs.cohort_date,
        (DATE_TRUNC('day', gs.started_at)::DATE - fs.cohort_date) AS day_number
    FROM public.game_sessions gs
    JOIN first_seen fs ON fs.anonymous_id = gs.anonymous_id
)
SELECT
    cohort_date,
    COUNT(DISTINCT anonymous_id) FILTER (WHERE day_number = 0) AS cohort_size,
    ROUND(100.0 * COUNT(DISTINCT anonymous_id) FILTER (WHERE day_number = 1)
        / NULLIF(COUNT(DISTINCT anonymous_id) FILTER (WHERE day_number = 0), 0), 2) AS d1_retention_pct,
    ROUND(100.0 * COUNT(DISTINCT anonymous_id) FILTER (WHERE day_number = 7)
        / NULLIF(COUNT(DISTINCT anonymous_id) FILTER (WHERE day_number = 0), 0), 2) AS d7_retention_pct,
    ROUND(100.0 * COUNT(DISTINCT anonymous_id) FILTER (WHERE day_number = 30)
        / NULLIF(COUNT(DISTINCT anonymous_id) FILTER (WHERE day_number = 0), 0), 2) AS d30_retention_pct
FROM activity
GROUP BY cohort_date
ORDER BY cohort_date DESC;

-- View B: Riddle Difficulty Calibration (Stated vs Observed Accuracy)
CREATE OR REPLACE VIEW public.v_riddle_calibration AS
SELECT
    riddle_id,
    person_id,
    era,
    primary_category,
    riddle_angle,
    stated_difficulty,
    COUNT(*) AS attempts,
    ROUND(100.0 * AVG(CASE WHEN is_correct THEN 1.0 ELSE 0.0 END), 1) AS accuracy_pct,
    PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY response_time_ms) AS median_response_ms
FROM public.question_attempts
WHERE riddle_id IS NOT NULL
GROUP BY riddle_id, person_id, era, primary_category, riddle_angle, stated_difficulty;

-- View C: Mode Completion & Replay Performance
CREATE OR REPLACE VIEW public.v_mode_performance AS
SELECT
    game_mode,
    COUNT(*) AS sessions_started,
    COUNT(*) FILTER (WHERE status = 'completed') AS sessions_completed,
    ROUND(100.0 * COUNT(*) FILTER (WHERE status = 'completed') / NULLIF(COUNT(*), 0), 1) AS completion_rate_pct,
    ROUND(100.0 * COUNT(*) FILTER (WHERE is_replay) / NULLIF(COUNT(*), 0), 1) AS replay_rate_pct,
    ROUND(AVG(duration_sec)::NUMERIC, 1) AS avg_duration_sec,
    ROUND(AVG(answered_questions)::NUMERIC, 2) AS avg_questions_answered
FROM public.game_sessions
GROUP BY game_mode
ORDER BY sessions_started DESC;
