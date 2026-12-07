/**
 * Jewish History Quest — Dual-Sink Product Analytics SDK (GA4 + Supabase)
 *
 * Syncs cleanly with:
 *   - schema/analytics_events.sql (Supabase tables: analytics_users, game_sessions, question_attempts, product_events)
 *   - docs/ANALYTICS_TRACKING_AND_BASELINE.md (GA4 event taxonomy & custom dimensions)
 *   - JCWC content IDs (person_id: JCWC-XXXX, riddle_id: JCWC-XXXX-Q[1-3], geo_region_norm)
 */

export type Locale = 'ru' | 'en' | 'he';

export type GameMode =
  | 'обычная викторина'
  | 'командный квиз'
  | 'исторический детектив'
  | 'географическая игра'
  | 'кто из них'
  | 'историческое соревнование'
  | 'коллекционная карточка'
  | 'pilot_quest'
  | 'quiz_night';

export type GeoRegionNorm =
  | 'Западная Европа'
  | 'Восточная Европа и Российская империя / СССР'
  | 'Ближний Восток'
  | 'Пиренейский полуостров и Средиземноморье'
  | 'Центральная и Юго-Восточная Европа'
  | 'Северная Америка и Карибы'
  | 'Африка'
  | 'Азия, Океания и Латинская Америка';

export type CardRarity =
  | 'Классическая'
  | 'Редкая'
  | 'Эпическая'
  | 'Архивная редкость';

export type DifficultyFilter = '1-2' | '3' | '4-5' | 'mixed' | 'onboarding_ramp' | 'adaptive';

export interface UtmAttribution {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
  partner_ref?: string;
  referrer?: string;
}

export interface AnalyticsConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  locale: Locale;
  debug?: boolean;
}

export interface GameStartPayload {
  gameMode: GameMode;
  packId: string; // e.g. 'batch_01', 'pilot_quest_01', 'quiz_night_01'
  plannedQuestions: number;
  difficultyFilter?: DifficultyFilter;
  eraFilter?: string;
  categoryFilter?: string;
  isReplay?: boolean;
}

export interface QuestionAnswerPayload {
  sessionId: string;
  questionPosition: number;
  personId: string; // 'JCWC-0001'
  riddleId?: string; // 'JCWC-0001-Q1'
  riddleAngle?: 'достижение' | 'малоизвестный факт' | 'география и биография';
  era: string;
  primaryCategory: string;
  geoRegionNorm: GeoRegionNorm;
  statedDifficulty: 1 | 2 | 3 | 4 | 5;
  selectedOptionIndex?: 0 | 1 | 2 | 3;
  isCorrect: boolean;
  clueStepRevealed?: 0 | 1 | 2 | 3;
  responseTimeMs: number;
  explanationReadMs?: number;
  hasVisualAsset: boolean;
}

export interface GameCompletePayload {
  sessionId: string;
  gameMode: GameMode;
  answeredQuestions: number;
  correctAnswers: number;
  hintsUsed: number;
  score: number;
  durationSec: number;
}

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

const ANON_STORAGE_KEY = 'jhq_anonymous_id';
const FIRST_UTM_STORAGE_KEY = 'jhq_first_utm';

function getOrCreateAnonymousId(): string {
  if (typeof window === 'undefined') return 'server';
  const existing = window.localStorage.getItem(ANON_STORAGE_KEY);
  if (existing) return existing;
  const generated =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `anon_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  window.localStorage.setItem(ANON_STORAGE_KEY, generated);
  return generated;
}

function captureUtmAttribution(): { firstTouch: UtmAttribution; current: UtmAttribution } {
  if (typeof window === 'undefined') return { firstTouch: {}, current: {} };
  const params = new URLSearchParams(window.location.search);
  const current: UtmAttribution = {
    utm_source: params.get('utm_source') ?? undefined,
    utm_medium: params.get('utm_medium') ?? undefined,
    utm_campaign: params.get('utm_campaign') ?? undefined,
    utm_content: params.get('utm_content') ?? undefined,
    utm_term: params.get('utm_term') ?? undefined,
    partner_ref: params.get('ref') ?? params.get('partner_ref') ?? undefined,
    referrer: document.referrer || undefined,
  };

  const savedRaw = window.localStorage.getItem(FIRST_UTM_STORAGE_KEY);
  if (savedRaw) {
    try {
      return { firstTouch: JSON.parse(savedRaw) as UtmAttribution, current };
    } catch {
      // fall through to rewrite
    }
  }
  window.localStorage.setItem(FIRST_UTM_STORAGE_KEY, JSON.stringify(current));
  return { firstTouch: current, current };
}

function detectDeviceType(): 'mobile' | 'tablet' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 768) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

export class JhqAnalytics {
  private readonly config: AnalyticsConfig;
  private readonly anonymousId: string;
  private readonly attribution: { firstTouch: UtmAttribution; current: UtmAttribution };
  private userId: string | null = null;
  private activeSession: { sessionId: string; gameMode: GameMode; lastPosition: number; lastRiddleId?: string } | null =
    null;

  constructor(config: AnalyticsConfig) {
    this.config = config;
    this.anonymousId = getOrCreateAnonymousId();
    this.attribution = captureUtmAttribution();
    this.registerAbandonListener();
  }

  /** Optional: bind authenticated Supabase user_id once user signs in. */
  public setUserId(userId: string | null): void {
    this.userId = userId;
  }

  /** Idempotent first-touch user upsert in Supabase `analytics_users`. */
  public async identifyVisitor(): Promise<void> {
    const ft = this.attribution.firstTouch;
    await this.postSupabase('analytics_users?on_conflict=anonymous_id', {
      anonymous_id: this.anonymousId,
      locale: this.config.locale,
      first_utm_source: ft.utm_source ?? null,
      first_utm_medium: ft.utm_medium ?? null,
      first_utm_campaign: ft.utm_campaign ?? null,
      first_utm_content: ft.utm_content ?? null,
      first_utm_term: ft.utm_term ?? null,
      first_referrer: ft.referrer ?? null,
      partner_ref: ft.partner_ref ?? null,
    }, true);
  }

  public trackModeSelected(gameMode: GameMode, entryPoint: string): void {
    const props = { game_mode: gameMode, entry_point: entryPoint, locale: this.config.locale };
    this.sendGA4('game_mode_selected', props);
    void this.insertProductEvent('game_mode_selected', props);
  }

  public async trackGameStart(payload: GameStartPayload): Promise<string> {
    const sessionId =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

    this.activeSession = { sessionId, gameMode: payload.gameMode, lastPosition: 0 };

    const cur = this.attribution.current;
    this.sendGA4('game_started', {
      session_id: sessionId,
      game_mode: payload.gameMode,
      pack_id: payload.packId,
      difficulty_filter: payload.difficultyFilter ?? 'mixed',
      is_replay: Boolean(payload.isReplay),
      locale: this.config.locale,
      partner_ref: cur.partner_ref,
    });

    await this.postSupabase('game_sessions', {
      session_id: sessionId,
      user_id: this.userId,
      anonymous_id: this.anonymousId,
      game_mode: payload.gameMode,
      pack_id: payload.packId,
      difficulty_filter: payload.difficultyFilter ?? 'mixed',
      era_filter: payload.eraFilter ?? null,
      category_filter: payload.categoryFilter ?? null,
      status: 'started',
      planned_questions: payload.plannedQuestions,
      is_replay: Boolean(payload.isReplay),
      device_type: detectDeviceType(),
      utm_source: cur.utm_source ?? null,
      utm_medium: cur.utm_medium ?? null,
      utm_campaign: cur.utm_campaign ?? null,
    });

    return sessionId;
  }

  public async trackQuestionAnswered(payload: QuestionAnswerPayload): Promise<void> {
    if (this.activeSession?.sessionId === payload.sessionId) {
      this.activeSession.lastPosition = payload.questionPosition;
      this.activeSession.lastRiddleId = payload.riddleId;
    }

    this.sendGA4('question_answered', {
      session_id: payload.sessionId,
      question_position: payload.questionPosition,
      person_id: payload.personId,
      riddle_id: payload.riddleId,
      riddle_angle: payload.riddleAngle,
      era: payload.era,
      primary_category: payload.primaryCategory,
      geo_region_norm: payload.geoRegionNorm,
      stated_difficulty: payload.statedDifficulty,
      is_correct: payload.isCorrect,
      response_time_ms: payload.responseTimeMs,
      clue_step_revealed: payload.clueStepRevealed ?? 0,
      has_visual_asset: payload.hasVisualAsset,
    });

    await this.postSupabase('question_attempts', {
      session_id: payload.sessionId,
      user_id: this.userId,
      question_position: payload.questionPosition,
      person_id: payload.personId,
      riddle_id: payload.riddleId ?? null,
      riddle_angle: payload.riddleAngle ?? null,
      era: payload.era,
      primary_category: payload.primaryCategory,
      geo_region_norm: payload.geoRegionNorm,
      stated_difficulty: payload.statedDifficulty,
      selected_option_index: payload.selectedOptionIndex ?? null,
      is_correct: payload.isCorrect,
      clue_step_revealed: payload.clueStepRevealed ?? 0,
      response_time_ms: Math.max(0, Math.round(payload.responseTimeMs)),
      explanation_read_ms: payload.explanationReadMs ? Math.max(0, Math.round(payload.explanationReadMs)) : null,
      has_visual_asset: payload.hasVisualAsset,
    });
  }

  public trackHintUsed(sessionId: string, personId: string, clueStep: 1 | 2 | 3): void {
    const props = { session_id: sessionId, person_id: personId, clue_step: clueStep };
    this.sendGA4('hint_used', props);
    void this.insertProductEvent('hint_used', props, sessionId);
  }

  public async trackGameCompleted(payload: GameCompletePayload): Promise<void> {
    if (this.activeSession?.sessionId === payload.sessionId) {
      this.activeSession = null;
    }

    this.sendGA4('game_completed', {
      session_id: payload.sessionId,
      game_mode: payload.gameMode,
      score: payload.score,
      correct_answers: payload.correctAnswers,
      answered_questions: payload.answeredQuestions,
      hints_used: payload.hintsUsed,
      duration_sec: payload.durationSec,
    });

    await this.patchSupabase(`game_sessions?session_id=eq.${encodeURIComponent(payload.sessionId)}`, {
      status: 'completed',
      completed_at: new Date().toISOString(),
      answered_questions: payload.answeredQuestions,
      correct_answers: payload.correctAnswers,
      hints_used: payload.hintsUsed,
      score: payload.score,
      duration_sec: payload.durationSec,
    });
  }

  public trackCardUnlocked(personId: string, cardRarity: CardRarity, hasVisualAsset: boolean, totalCardsOwned: number): void {
    const props = {
      person_id: personId,
      card_rarity: cardRarity,
      has_visual_asset: hasVisualAsset,
      total_cards_owned: totalCardsOwned,
    };
    this.sendGA4('card_unlocked', props);
    void this.insertProductEvent('card_unlocked', props, this.activeSession?.sessionId);
  }

  public trackResultShared(shareChannel: string, gameMode: GameMode, scoreTier: string): void {
    const props = {
      share_channel: shareChannel,
      game_mode: gameMode,
      score_tier: scoreTier,
      partner_ref: this.attribution.current.partner_ref,
    };
    this.sendGA4('result_shared', props);
    void this.insertProductEvent('result_shared', props, this.activeSession?.sessionId);
  }

  public trackPaywallViewed(trigger: string, offerType: string, price: number, currency: string): void {
    const props = { paywall_trigger: trigger, offer_type: offerType, price, currency };
    this.sendGA4('paywall_viewed', props);
    void this.insertProductEvent('paywall_viewed', props, this.activeSession?.sessionId);
  }

  private registerAbandonListener(): void {
    if (typeof window === 'undefined') return;
    window.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'hidden' || !this.activeSession) return;
      const { sessionId, gameMode, lastPosition, lastRiddleId } = this.activeSession;
      const props = {
        session_id: sessionId,
        game_mode: gameMode,
        last_question_position: lastPosition,
        last_riddle_id: lastRiddleId ?? null,
      };
      this.sendGA4('game_abandoned', props);
      // Use keepalive fetch so the abandon event survives tab close
      void fetch(`${this.config.supabaseUrl}/rest/v1/product_events`, {
        method: 'POST',
        keepalive: true,
        headers: this.supabaseHeaders(),
        body: JSON.stringify({
          event_name: 'game_abandoned',
          user_id: this.userId,
          anonymous_id: this.anonymousId,
          session_id: sessionId,
          page_path: window.location.pathname,
          locale: this.config.locale,
          properties: props,
        }),
      }).catch(() => {});
    });
  }

  private sendGA4(eventName: string, params: Record<string, unknown>): void {
    if (this.config.debug) {
      console.debug('[JHQ GA4]', eventName, params);
    }
    if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
      window.gtag('event', eventName, params);
    }
  }

  private async insertProductEvent(
    eventName: string,
    properties: Record<string, unknown>,
    sessionId?: string,
  ): Promise<void> {
    await this.postSupabase('product_events', {
      event_name: eventName,
      user_id: this.userId,
      anonymous_id: this.anonymousId,
      session_id: sessionId ?? null,
      page_path: typeof window !== 'undefined' ? window.location.pathname : null,
      locale: this.config.locale,
      properties,
    });
  }

  private supabaseHeaders(upsert = false): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      apikey: this.config.supabaseAnonKey,
      Authorization: `Bearer ${this.config.supabaseAnonKey}`,
      Prefer: upsert ? 'resolution=ignore-duplicates,return=minimal' : 'return=minimal',
    };
  }

  private async postSupabase(tablePath: string, body: Record<string, unknown>, upsert = false): Promise<void> {
    try {
      await fetch(`${this.config.supabaseUrl}/rest/v1/${tablePath}`, {
        method: 'POST',
        headers: this.supabaseHeaders(upsert),
        body: JSON.stringify(body),
      });
    } catch (err) {
      if (this.config.debug) console.warn('[JHQ Supabase POST failed]', tablePath, err);
    }
  }

  private async patchSupabase(tablePath: string, body: Record<string, unknown>): Promise<void> {
    try {
      await fetch(`${this.config.supabaseUrl}/rest/v1/${tablePath}`, {
        method: 'PATCH',
        headers: this.supabaseHeaders(),
        body: JSON.stringify(body),
      });
    } catch (err) {
      if (this.config.debug) console.warn('[JHQ Supabase PATCH failed]', tablePath, err);
    }
  }
}
