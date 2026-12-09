(() => {
  const DB = window.JCWC_DB || [];
  const VISUALS = window.JCWC_VISUALS || [];
  const QUIZ = window.QUIZ_NIGHT_01;
  // Riddles (3 600) live in riddles-bundle.js, loaded async so the first screen is not blocked.
  let BATCH_RIDDLES = window.BATCH_RIDDLES || [];

  const DB_MAP = new Map(DB.map(p => [p.id, p]));
  const VIS_MAP = new Map(VISUALS.map(v => [v.asset_id, v]));

  // Resolve a person ID by exact full name (IDs were renumbered when the base grew to 1 200).
  const PID_BY_NAME = new Map(DB.map(p => [p.full_name, p.id]));
  const pidOf = (name, fallback) => PID_BY_NAME.get(name) || fallback;

  // Relative path resolver from app/index.html -> ../assets/...
  const assetUrl = rel => rel ? `../${String(rel).replace(/^\.?\//, '')}` : '';

  // Index portraits, rendered character cards, and related illustrations by person ID
  const PORTRAIT_BY_PERSON = new Map();
  const CARD_BY_PERSON = new Map();
  const EXTRAS_BY_PERSON = new Map();

  VISUALS.forEach(v => {
    const pids = v.linked_person_ids || [];
    if (v.visual_category === 'Historical portraits') {
      pids.forEach(pid => { if (!PORTRAIT_BY_PERSON.has(pid)) PORTRAIT_BY_PERSON.set(pid, v); });
    } else if (v.visual_category === 'Character cards' && pids.length) {
      pids.forEach(pid => { if (!CARD_BY_PERSON.has(pid)) CARD_BY_PERSON.set(pid, v); });
    } else if (['Historical environments', 'Historical illustrations', 'Quiz illustrations'].includes(v.visual_category)) {
      pids.forEach(pid => {
        if (!EXTRAS_BY_PERSON.has(pid)) EXTRAS_BY_PERSON.set(pid, []);
        EXTRAS_BY_PERSON.get(pid).push(v);
      });
    }
  });

  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));

  const visTagHTML = v => v?.is_ai_reconstruction
    ? `<span class="vis-tag ai" title="Художественная AI-реконструкция (JQV-GAM-0002): прижизненный портрет отсутствует">✦ AI-реконструкция</span>`
    : `<span class="vis-tag archival" title="Подлинный архивный материал (JQV-GAM-0001)">✓ Архив</span>`;

  const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
  const TYPE_LABELS = {
    single_choice: '4 варианта',
    multi_choice: 'Несколько ответов',
    true_false: 'Правда / Миф',
    order: 'Хронология',
    matching: 'Сопоставление',
    media_photo: 'Фото / артефакт',
    media_audio: 'Аудиозагадка',
    progressive_hints: '3 подсказки',
    open_text: 'Открытый ответ'
  };

  // Header stats
  document.getElementById('dbCountBadge').textContent = DB.length;
  document.getElementById('visCountBadge').textContent = VISUALS.length;
  const qnTotal = QUIZ.rounds.reduce((a, r) => a + r.questions.length, 0);
  const RIDDLE_PERSON_COUNT = () => new Set(BATCH_RIDDLES.map(r => r.person_id)).size;
  function updateRiddleCounters() {
    document.getElementById('riddleCountBadge').textContent = qnTotal + BATCH_RIDDLES.length;
    const opt = document.querySelector('#soloDeckSelect option[value="marathon"]');
    if (opt) {
      opt.textContent = BATCH_RIDDLES.length
        ? `Большой марафон (${BATCH_RIDDLES.length} загадок · ${RIDDLE_PERSON_COUNT()} героев)`
        : (window.RIDDLES_LOAD_FAILED ? 'Большой марафон (не удалось загрузить)' : 'Большой марафон (загрузка…)');
    }
    const qnOpt = document.querySelector('#soloDeckSelect option[value="quiz_night"]');
    // Solo deck only uses choice questions (see startSolo), not all qnTotal host questions.
    const soloQnCount = QUIZ.rounds.reduce((a, r) => a + r.questions.filter(q => ['single_choice', 'true_false', 'multi_choice'].includes(q.question_type)).length, 0);
    if (qnOpt) qnOpt.textContent = `QUIZ NIGHT № 1 (${soloQnCount} ${soloQnCount % 10 === 1 && soloQnCount % 100 !== 11 ? 'вопрос' : (soloQnCount % 10 >= 2 && soloQnCount % 10 <= 4 && (soloQnCount % 100 < 12 || soloQnCount % 100 > 14)) ? 'вопроса' : 'вопросов'})`;
  }
  updateRiddleCounters();

  // Era -> subtle mystery background asset
  const ERA_BG = {
    'Древний мир': 'JQV-MYS-0001',
    'Средние века': 'JQV-MYS-0001',
    'Раннее Новое время': 'JQV-MYS-0002',
    'XIX век': 'JQV-MYS-0003',
    'XX век': 'JQV-MYS-0004',
    'XXI век': 'JQV-MYS-0004'
  };
  function applyStageBg(el, era) {
    const bgAsset = VIS_MAP.get(ERA_BG[era]);
    if (bgAsset) {
      el.classList.add('with-mystery');
      el.style.backgroundImage = `linear-gradient(180deg, rgba(21,31,51,0.92) 0%, rgba(15,23,40,0.96) 100%), url('${assetUrl(bgAsset.tablet || bgAsset.file_path)}')`;
    } else {
      el.classList.remove('with-mystery');
      el.style.backgroundImage = '';
    }
  }

  // --- Subtle Web Audio chime ---
  function playChime() {
    if (!document.getElementById('soundToggle')?.checked) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.08, ctx.currentTime + i * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.12 + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + i * 0.12);
        osc.stop(ctx.currentTime + i * 0.12 + 0.5);
      });
    } catch (_) {}
  }

  // --- Tabs & Projector Mode ---
  document.querySelectorAll('.tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  const projectorBtn = document.getElementById('projectorBtn');
  projectorBtn.addEventListener('click', () => {
    document.body.classList.toggle('projector-mode');
    projectorBtn.textContent = document.body.classList.contains('projector-mode')
      ? 'Выйти из экрана'
      : 'Режим экрана';
  });

  // --- Person Detail Modal ---
  const modal = document.getElementById('personModal');
  const modalBody = document.getElementById('modalBody');
  function openPersonModal(id) {
    const p = DB_MAP.get(id);
    if (!p) return;
    const prt = PORTRAIT_BY_PERSON.get(id);
    const card = CARD_BY_PERSON.get(id);
    const extras = EXTRAS_BY_PERSON.get(id) || [];

    modalBody.innerHTML = `
      <div class="modal-hero">
        ${prt ? `
          <div class="modal-portrait">
            <img src="${assetUrl(prt.mobile || prt.file_path)}" alt="${esc(p.full_name)}" loading="lazy" />
            ${visTagHTML(prt)}
            <span class="muted" style="font-size:0.7rem;line-height:1.3">${esc(prt.license)}${prt.author ? ' · ' + esc(prt.author) : ''}</span>
          </div>
        ` : ''}
        <div class="modal-hero-info">
          <div class="badges" style="margin-bottom:0.5rem">
            <span class="badge badge-gold">${esc(p.id)}</span>
            <span class="badge badge-dim">${esc(p.era)}</span>
            <span class="badge badge-type">${esc(p.primary_category)}</span>
            <span class="badge badge-diff Beginner">✓ ${esc(p.verification_status)} (${esc(p.confidence_level)})</span>
          </div>
          <h2>${esc(p.full_name)}</h2>
          <p class="muted">${esc(p.birth_year)} — ${esc(p.death_year)} · ${esc(p.birth_place)} · ${esc(p.country_region)}<br/><strong>${esc(p.profession)}</strong></p>
        </div>
      </div>
      <div class="modal-block">
        <h4>Главное достижение</h4>
        <p>${esc(p.main_achievement)}</p>
      </div>
      <div class="modal-block">
        <h4>Биография</h4>
        <p>${esc(p.detailed_biography)}</p>
      </div>
      <div class="modal-block">
        <h4>Малоизвестный факт</h4>
        <p>${esc(p.little_known_fact)}</p>
      </div>
      <div class="modal-block">
        <h4>Подтверждение еврейского происхождения</h4>
        <p>${esc(p.jewish_origin_confirmation)}</p>
        <p class="muted"><em>Тип: ${esc(p.confirmation_type)}</em></p>
      </div>
      <div class="modal-block">
        <h4>Источники</h4>
        <ul class="muted" style="padding-left:1.2rem;margin:0">
          <li><strong>Происхождение:</strong> ${esc(p.origin_source)}</li>
          <li><strong>Достижения:</strong> ${esc(p.achievement_source)}</li>
          ${(p.additional_sources || []).map(s => `<li>${esc(s)}</li>`).join('')}
        </ul>
      </div>
      ${(card || extras.length) ? `
        <div class="modal-block">
          <h4>Связанные визуальные материалы</h4>
          <div class="modal-extras-grid">
            ${card ? `<figure style="margin:0"><img src="${assetUrl(card.file_path)}" alt="${esc(card.title)}" style="height:200px;object-fit:contain" /><figcaption class="muted" style="font-size:0.7rem">Коллекционная карта (${esc(card.asset_id)})</figcaption></figure>` : ''}
            ${extras.map(ex => `<figure style="margin:0"><img src="${assetUrl(ex.thumb || ex.file_path)}" alt="${esc(ex.title)}" /><figcaption class="muted" style="font-size:0.7rem">${esc(ex.title)}</figcaption></figure>`).join('')}
          </div>
        </div>
      ` : ''}
      <div class="modal-block">
        <h4>Загадка для квиза (сложность ${p.quiz_difficulty}/5)</h4>
        <p>${esc(p.quiz_riddle)}</p>
      </div>
    `;
    modal.classList.remove('hidden');
  }
  window.openPersonModal = openPersonModal;
  document.getElementById('modalCloseBtn').addEventListener('click', () => modal.classList.add('hidden'));
  document.getElementById('modalBackdrop').addEventListener('click', () => modal.classList.add('hidden'));

  function renderPortraitSnippet(personIds) {
    for (const id of (personIds || [])) {
      const prt = PORTRAIT_BY_PERSON.get(id);
      if (prt) {
        const p = DB_MAP.get(id);
        return `
          <img src="${assetUrl(prt.mobile || prt.file_path)}" alt="${esc(p?.full_name || id)}" />
          ${visTagHTML(prt)}
          <span class="muted" style="font-size:0.68rem;line-height:1.25">${esc(prt.license)}</span>
        `;
      }
    }
    return '';
  }

  function renderPersonChips(ids) {
    return (ids || []).map(id => {
      const p = DB_MAP.get(id);
      return `<button class="person-chip" onclick="openPersonModal('${esc(id)}')">${esc(id)} · ${esc(p ? p.full_name : id)}</button>`;
    }).join('');
  }

  // =========================================================================
  // TAB 1: QUIZ NIGHT (HOST ENGINE)
  // =========================================================================
  const flatQuestions = [];
  QUIZ.rounds.forEach(r => {
    r.questions.forEach((q, qi) => flatQuestions.push({ round: r, q, qi }));
  });
  let qnIndex = 0;
  let isTieBreaker = false;
  let answerRevealed = false;
  let revealedHints = 1;

  // Timer state
  let timerTotal = 30;
  let timerLeft = 30;
  let timerId = null;

  function formatTime(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }
  function updateTimerUI() {
    const disp = document.getElementById('timerDisplay');
    const bar = document.getElementById('timerBar');
    disp.textContent = formatTime(timerLeft);
    const pct = timerTotal > 0 ? Math.max(0, (timerLeft / timerTotal) * 100) : 0;
    bar.style.width = `${pct}%`;
    const low = timerLeft <= 10;
    disp.classList.toggle('low', low);
    bar.classList.toggle('low', low);
    document.getElementById('timerToggleBtn').textContent = timerId ? '⏸ Пауза' : '▶ Старт';
  }
  function stopTimer() {
    if (timerId) { clearInterval(timerId); timerId = null; }
    updateTimerUI();
  }
  function resetTimer(seconds) {
    stopTimer();
    timerTotal = seconds;
    timerLeft = seconds;
    updateTimerUI();
  }
  function toggleTimer() {
    if (timerId) { stopTimer(); return; }
    if (timerLeft <= 0) timerLeft = timerTotal;
    timerId = setInterval(() => {
      timerLeft = Math.max(0, timerLeft - 1);
      updateTimerUI();
      if (timerLeft === 0) {
        stopTimer();
        playChime();
      }
    }, 1000);
    updateTimerUI();
  }

  document.getElementById('timerToggleBtn').addEventListener('click', toggleTimer);
  document.getElementById('timerResetBtn').addEventListener('click', () => resetTimer(timerTotal));
  document.getElementById('timerPlusBtn').addEventListener('click', () => {
    timerLeft += 15;
    timerTotal = Math.max(timerTotal, timerLeft);
    updateTimerUI();
  });

  document.getElementById('hostInstructionsList').innerHTML =
    QUIZ.host_instructions.map(t => `<li>${esc(t)}</li>`).join('');
  document.getElementById('scoringNotes').textContent =
    `Макс. ${QUIZ.scoring_summary.max_points} баллов · ${QUIZ.scoring_summary.notes}`;

  function renderRoundStrip() {
    const strip = document.getElementById('roundStrip');
    const curRound = isTieBreaker ? -1 : flatQuestions[qnIndex].round.round_number;
    strip.innerHTML = QUIZ.rounds.map(r => `
      <button class="round-pill ${r.round_number === curRound ? 'active' : ''}" data-rn="${r.round_number}">
        Р${r.round_number}. ${esc(r.title)}
      </button>
    `).join('');
    strip.querySelectorAll('.round-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        const rn = Number(btn.dataset.rn);
        const idx = flatQuestions.findIndex(x => x.round.round_number === rn);
        if (idx >= 0) { isTieBreaker = false; qnIndex = idx; answerRevealed = false; revealedHints = 1; renderQN(); }
      });
    });
  }

  function renderQN() {
    renderRoundStrip();
    const stageCard = document.getElementById('stageCard');
    const mediaBox = document.getElementById('qnMediaBox');
    const optsEl = document.getElementById('qnOptions');
    const hintsEl = document.getElementById('qnHintsArea');
    const ansBox = document.getElementById('qnAnswerBox');
    const ansVis = document.getElementById('qnAnswerVisual');
    const nextHintBtn = document.getElementById('nextHintBtn');
    const revealBtn = document.getElementById('revealAnswerBtn');

    if (isTieBreaker) {
      const tb = QUIZ.tie_breaker;
      applyStageBg(stageCard, 'XXI век');
      document.getElementById('qnRoundBadge').textContent = 'Тай-брейк';
      document.getElementById('qnQBadge').textContent = 'Доп. вопрос';
      const diffB = document.getElementById('qnDiffBadge');
      diffB.textContent = 'Числовой'; diffB.className = 'badge badge-diff Advanced';
      document.getElementById('qnTypeBadge').textContent = 'Ближайшее число';
      document.getElementById('qnPointsBadge').textContent = 'Победа при равенстве';
      const usbAsset = VIS_MAP.get('JQV-QIZ-0002');
      if (usbAsset) {
        mediaBox.classList.remove('hidden');
        mediaBox.innerHTML = `<figure class="clue-figure" style="margin:0"><img src="${assetUrl(usbAsset.tablet || usbAsset.file_path)}" alt="USB clue" /><figcaption class="clue-caption">${visTagHTML(usbAsset)}<span>${esc(usbAsset.license)}</span></figcaption></figure>`;
      } else {
        mediaBox.classList.add('hidden');
      }
      optsEl.innerHTML = '';
      hintsEl.classList.add('hidden');
      nextHintBtn.classList.add('hidden');
      document.getElementById('qnPrompt').textContent = tb.prompt;
      document.getElementById('qnAnswerText').textContent = `${tb.numeric_answer.toLocaleString('ru-RU')} ${tb.unit}`;
      document.getElementById('qnAnswerExp').textContent = tb.explanation;
      document.getElementById('qnPersonLinks').innerHTML = renderPersonChips(tb.person_ids);
      document.getElementById('qnSources').textContent = 'Источники: ' + tb.sources.join(' · ');
      const prtHtml = renderPortraitSnippet(tb.person_ids);
      ansVis.innerHTML = prtHtml;
      ansVis.classList.toggle('hidden', !prtHtml);
      ansBox.classList.toggle('hidden', !answerRevealed);
      revealBtn.textContent = answerRevealed ? 'Скрыть ответ (R)' : 'Показать ответ (R)';
      resetTimer(45);
      return;
    }

    const { round, q } = flatQuestions[qnIndex];
    const firstPerson = DB_MAP.get(q.person_ids?.[0]);
    applyStageBg(stageCard, firstPerson?.era);

    document.getElementById('qnRoundBadge').textContent = `Раунд ${round.round_number}: ${round.title}`;
    document.getElementById('qnQBadge').textContent = `Вопрос ${q.id} (${qnIndex + 1}/${flatQuestions.length})`;
    const diffB = document.getElementById('qnDiffBadge');
    diffB.textContent = q.difficulty;
    diffB.className = `badge badge-diff ${q.difficulty}`;
    document.getElementById('qnTypeBadge').textContent = TYPE_LABELS[q.question_type] || q.question_type;
    document.getElementById('qnPointsBadge').textContent = round.supports_bet_x2
      ? '3 / 2 / 1 б. · ставка ×2'
      : `${round.points_per_question} ${round.points_per_question === 1 ? 'балл' : 'балла'}`;

    const clueAsset = q.clue_asset_id ? VIS_MAP.get(q.clue_asset_id) : null;
    if (clueAsset || q.media_note) {
      mediaBox.classList.remove('hidden');
      const imgBlock = clueAsset ? `
        <figure class="clue-figure" style="margin:${q.media_note ? '0.6rem 0 0' : '0'}">
          <img src="${assetUrl(clueAsset.tablet || clueAsset.file_path)}" alt="Историческая визуальная улика" />
          <figcaption class="clue-caption">
            <span>${visTagHTML(clueAsset)} ${answerRevealed ? esc(clueAsset.title) : 'Визуальная улика (имя скрыто до ответа)'}</span>
            <span>${esc(clueAsset.asset_id)} · ${esc(clueAsset.license)}</span>
          </figcaption>
        </figure>
      ` : '';
      const noteBlock = q.media_note ? `<div><strong>${q.question_type === 'media_audio' ? '🎵 Аудио' : '🖼 Изображение'}:</strong> ${esc(q.media_note)}${q.media_url ? ` — <a href="${esc(q.media_url)}" target="_blank" rel="noopener">Архив ↗</a>` : ''}</div>` : '';
      mediaBox.innerHTML = noteBlock + imgBlock;
    } else {
      mediaBox.classList.add('hidden');
    }

    document.getElementById('qnPrompt').textContent = q.prompt;

    if (q.options && q.options.length) {
      optsEl.innerHTML = q.options.map((opt, idx) => {
        const isCorrect = answerRevealed && (q.correct_indices || []).includes(idx);
        return `
          <div class="option-item ${isCorrect ? 'correct' : ''}">
            <span class="opt-letter">${q.question_type === 'true_false' ? (idx === 0 ? '✓' : '✕') : LETTERS[idx]}</span>
            <span>${esc(opt)}</span>
          </div>
        `;
      }).join('');
    } else {
      optsEl.innerHTML = '';
    }

    if (q.hints && q.hints.length) {
      hintsEl.classList.remove('hidden');
      hintsEl.innerHTML = q.hints.map((h, i) => {
        const open = i < revealedHints || answerRevealed;
        return open
          ? `<div class="hint-card"><div class="hint-tag">Подсказка ${h.step} · ${h.points} ${h.points === 1 ? 'балл' : 'балла'}</div>${esc(h.text)}</div>`
          : `<div class="hint-card locked">Подсказка ${h.step} (${h.points} ${h.points === 1 ? 'балл' : 'балла'}) — скрыта</div>`;
      }).join('');
      const hasMore = revealedHints < q.hints.length && !answerRevealed;
      nextHintBtn.classList.toggle('hidden', !hasMore);
    } else {
      hintsEl.classList.add('hidden');
      nextHintBtn.classList.add('hidden');
    }

    document.getElementById('qnAnswerText').textContent = q.answer;
    document.getElementById('qnAnswerExp').textContent = q.explanation;
    document.getElementById('qnPersonLinks').innerHTML = renderPersonChips(q.person_ids);
    document.getElementById('qnSources').textContent = 'Источники: ' + q.sources.join(' · ');

    const prtHtml = renderPortraitSnippet(q.person_ids);
    ansVis.innerHTML = prtHtml;
    ansVis.classList.toggle('hidden', !prtHtml);

    ansBox.classList.toggle('hidden', !answerRevealed);
    revealBtn.textContent = answerRevealed ? 'Скрыть ответ (R)' : 'Показать ответ (R)';

    document.getElementById('prevQBtn').disabled = qnIndex === 0;
    document.getElementById('nextQBtn').disabled = qnIndex === flatQuestions.length - 1;
    resetTimer(round.timer_seconds);
  }

  document.getElementById('prevQBtn').addEventListener('click', () => {
    if (isTieBreaker) { isTieBreaker = false; }
    else if (qnIndex > 0) qnIndex--;
    answerRevealed = false; revealedHints = 1; renderQN();
  });
  document.getElementById('nextQBtn').addEventListener('click', () => {
    if (isTieBreaker) { isTieBreaker = false; }
    else if (qnIndex < flatQuestions.length - 1) qnIndex++;
    answerRevealed = false; revealedHints = 1; renderQN();
  });
  document.getElementById('tieBreakerBtn').addEventListener('click', () => {
    isTieBreaker = !isTieBreaker; answerRevealed = false; renderQN();
  });
  document.getElementById('nextHintBtn').addEventListener('click', () => {
    const q = flatQuestions[qnIndex]?.q;
    if (q?.hints && revealedHints < q.hints.length) {
      revealedHints++;
      const curLeft = timerLeft;
      renderQN();
      timerLeft = curLeft;
      updateTimerUI();
    }
  });
  document.getElementById('revealAnswerBtn').addEventListener('click', () => {
    answerRevealed = !answerRevealed;
    const curLeft = timerLeft;
    renderQN();
    timerLeft = curLeft;
    updateTimerUI();
  });

  document.addEventListener('keydown', e => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
    if (!modal.classList.contains('hidden')) {
      if (e.key === 'Escape') modal.classList.add('hidden');
      return;
    }
    if (!document.getElementById('tab-quiznight').classList.contains('active')) return;
    if (e.code === 'Space') { e.preventDefault(); toggleTimer(); }
    else if (e.key === 'ArrowRight') document.getElementById('nextQBtn').click();
    else if (e.key === 'ArrowLeft') document.getElementById('prevQBtn').click();
    else if (e.key.toLowerCase() === 'r' || e.key.toLowerCase() === 'к') document.getElementById('revealAnswerBtn').click();
    else if (e.key.toLowerCase() === 'h' || e.key.toLowerCase() === 'р') document.getElementById('nextHintBtn').click();
  });

  // --- Team Scoreboard (localStorage) ---
  const STORAGE_KEY = 'jcwc_qn_teams_v1';
  let teams = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') || [
    { id: 1, name: 'Астролябия', score: 0, betUsed: false },
    { id: 2, name: 'Золотой век', score: 0, betUsed: false },
    { id: 3, name: 'Киноглаз', score: 0, betUsed: false },
    { id: 4, name: 'Два пистолета', score: 0, betUsed: false }
  ];
  function saveTeams() { localStorage.setItem(STORAGE_KEY, JSON.stringify(teams)); }
  function renderTeams() {
    const sorted = [...teams].sort((a, b) => b.score - a.score);
    const maxScore = sorted[0]?.score ?? 0;
    const list = document.getElementById('teamsList');
    list.innerHTML = sorted.map((t, i) => `
      <div class="team-row ${maxScore > 0 && t.score === maxScore ? 'leader' : ''}">
        <div class="team-top">
          <span class="team-name"><span class="team-rank">#${i + 1}</span>${esc(t.name)}</span>
          <span class="team-score">${t.score}</span>
        </div>
        <div class="team-btns">
          <button class="btn btn-xs btn-success" data-act="add" data-id="${t.id}" data-v="1">+1</button>
          <button class="btn btn-xs btn-success" data-act="add" data-id="${t.id}" data-v="2">+2</button>
          <button class="btn btn-xs btn-success" data-act="add" data-id="${t.id}" data-v="3">+3</button>
          <button class="btn btn-xs btn-gold" data-act="add" data-id="${t.id}" data-v="6" title="Ставка ×2 на 3 б.">+6</button>
          <button class="btn btn-xs btn-danger" data-act="add" data-id="${t.id}" data-v="-2">−2</button>
          <button class="btn btn-xs btn-ghost" data-act="add" data-id="${t.id}" data-v="-1">−1</button>
          <button class="btn btn-xs ${t.betUsed ? 'badge-dim' : 'btn-outline'}" data-act="bet" data-id="${t.id}" title="Отметить фишку ×2">${t.betUsed ? '×2 исп.' : '×2'}</button>
          <button class="btn btn-xs btn-ghost" data-act="del" data-id="${t.id}" title="Удалить команду">✕</button>
        </div>
      </div>
    `).join('');
    list.querySelectorAll('button').forEach(b => {
      b.addEventListener('click', () => {
        const id = Number(b.dataset.id);
        const t = teams.find(x => x.id === id);
        if (!t) return;
        if (b.dataset.act === 'add') t.score += Number(b.dataset.v);
        else if (b.dataset.act === 'bet') t.betUsed = !t.betUsed;
        else if (b.dataset.act === 'del') teams = teams.filter(x => x.id !== id);
        saveTeams(); renderTeams();
      });
    });
  }
  document.getElementById('addTeamBtn').addEventListener('click', () => {
    const inp = document.getElementById('newTeamInput');
    const name = inp.value.trim();
    if (!name || teams.length >= 12) return;
    teams.push({ id: Date.now(), name, score: 0, betUsed: false });
    inp.value = ''; saveTeams(); renderTeams();
  });
  document.getElementById('newTeamInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('addTeamBtn').click();
  });
  document.getElementById('resetScoresBtn').addEventListener('click', () => {
    teams.forEach(t => { t.score = 0; t.betUsed = false; });
    saveTeams(); renderTeams();
  });

  // =========================================================================
  // TAB 2: SOLO INTERACTIVE QUIZ (QUIZ NIGHT + 300-RIDDLE MARATHON)
  // =========================================================================
  let soloPool = [];
  let soloIdx = 0;
  let soloScore = 0;
  let soloCorrect = 0;
  let soloStreak = 0;
  let soloAnswered = false;
  let soloSelectedMulti = new Set();

  function diffNumToLabel(n) {
    if (n <= 1) return 'Beginner';
    if (n <= 3) return 'Intermediate';
    if (n === 4) return 'Advanced';
    return 'Expert';
  }

  function shuffleArr(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function startSolo(doShuffle = false) {
    const deck = document.getElementById('soloDeckSelect').value;
    const filter = document.getElementById('soloDiffFilter').value;

    if (deck === 'marathon') {
      soloPool = BATCH_RIDDLES.map(r => {
        const p = DB_MAP.get(r.person_id);
        return {
          id: r.id,
          person_ids: [r.person_id],
          question_type: 'single_choice',
          difficulty: diffNumToLabel(r.difficulty),
          meta_tag: [p?.era, r.angle || p?.primary_category].filter(Boolean).join(' · '),
          prompt: r.prompt,
          options: r.options,
          correct_indices: [r.correct_index],
          answer: r.options[r.correct_index],
          explanation: r.explanation,
          sources: p ? [p.origin_source, p.achievement_source].filter(Boolean) : ['JCWC Master Database']
        };
      }).filter(q => filter === 'ALL' || q.difficulty === filter);
      if (doShuffle || deck === 'marathon') soloPool = shuffleArr(soloPool);
    } else {
      soloPool = flatQuestions
        .filter(({ q }) => ['single_choice', 'true_false', 'multi_choice'].includes(q.question_type))
        .map(({ q }) => q)
        .filter(q => filter === 'ALL' || q.difficulty === filter);
      if (doShuffle) soloPool = shuffleArr(soloPool);
    }

    soloIdx = 0; soloScore = 0; soloCorrect = 0; soloStreak = 0; soloAnswered = false; soloSelectedMulti.clear();
    renderSolo();
  }

  function renderSolo() {
    const card = document.getElementById('soloCard');
    document.getElementById('soloScore').textContent = soloScore;
    document.getElementById('soloStreak').textContent = soloStreak;
    document.getElementById('soloProgress').textContent = soloPool.length ? `${Math.min(soloIdx + 1, soloPool.length)} / ${soloPool.length}` : '0 / 0';
    const done = soloAnswered ? soloIdx + 1 : soloIdx;
    document.getElementById('soloAccuracy').textContent = done > 0 ? `${Math.round((soloCorrect / done) * 100)}%` : '—';

    if (!soloPool.length) {
      const deckNow = document.getElementById('soloDeckSelect').value;
      if (deckNow === 'marathon' && !BATCH_RIDDLES.length) {
        card.innerHTML = window.RIDDLES_LOAD_FAILED
          ? `<p class="muted">Не удалось загрузить вопросы марафона. Проверьте подключение и обновите страницу.</p>`
          : `<p class="muted">Загружаем 3 600 вопросов марафона…</p>`;
        return;
      }
      card.innerHTML = `<p class="muted">Нет вопросов для выбранного фильтра. Попробуйте переключиться на «Большой марафон» или «Все сложности».</p>`;
      return;
    }
    if (soloIdx >= soloPool.length) {
      const pct = Math.round((soloCorrect / soloPool.length) * 100);
      const rank = pct >= 85 ? 'Магистр исторических расследований' : pct >= 60 ? 'Опытный исследователь эпох' : 'Любопытный путешественник во времени';
      card.innerHTML = `
        <div style="text-align:center;padding:1.5rem 0">
          <div class="badge badge-gold" style="margin-bottom:0.8rem">Финиш!</div>
          <h2 class="q-prompt" style="margin-bottom:0.5rem">${rank}</h2>
          <p class="muted">Правильных ответов: <strong>${soloCorrect} из ${soloPool.length} (${pct}%)</strong> · Итоговый счёт: <strong>${soloScore} баллов</strong></p>
          <button class="btn btn-gold" onclick="document.getElementById('soloRestartBtn').click()">Сыграть ещё раз</button>
        </div>
      `;
      return;
    }

    const q = soloPool[soloIdx];
    const isMulti = q.question_type === 'multi_choice';
    const prtHtml = soloAnswered ? renderPortraitSnippet(q.person_ids) : '';

    card.innerHTML = `
      <div class="stage-meta">
        <div class="badges">
          <span class="badge badge-gold">Вопрос ${soloIdx + 1}</span>
          <span class="badge badge-diff ${esc(q.difficulty)}">${esc(q.difficulty)}</span>
          <span class="badge badge-type">${esc(q.meta_tag || TYPE_LABELS[q.question_type])}</span>
        </div>
        <div class="points-pill">+100 баллов</div>
      </div>
      <h2 class="q-prompt">${esc(q.prompt)}</h2>
      <div class="options-grid" id="soloOpts">
        ${q.options.map((opt, idx) => {
          let cls = 'option-item clickable';
          if (soloAnswered) {
            cls = 'option-item';
            if (q.correct_indices.includes(idx)) cls += ' correct';
            else if (soloSelectedMulti.has(idx)) cls += ' wrong';
          } else if (soloSelectedMulti.has(idx)) {
            cls += ' selected';
          }
          return `<button class="${cls}" data-idx="${idx}"><span class="opt-letter">${q.question_type === 'true_false' ? (idx === 0 ? '✓' : '✕') : LETTERS[idx]}</span><span>${esc(opt)}</span></button>`;
        }).join('')}
      </div>
      ${isMulti && !soloAnswered ? `<button class="btn btn-gold" id="soloSubmitMulti">Проверить выбор</button>` : ''}
      ${soloAnswered ? `
        <div class="answer-box">
          <div class="answer-flex">
            ${prtHtml ? `<div class="answer-visual">${prtHtml}</div>` : ''}
            <div class="answer-copy">
              <div class="answer-label">Разбор</div>
              <div class="answer-main">${esc(q.answer)}</div>
              <p class="answer-exp">${esc(q.explanation)}</p>
              <div class="person-chips">${renderPersonChips(q.person_ids)}</div>
              <div class="sources-line" style="margin-top:0.4rem">Источники: ${esc(q.sources.join(' · '))}</div>
            </div>
          </div>
        </div>
        <button class="btn btn-gold" id="soloNextBtn">${soloIdx + 1 < soloPool.length ? 'Следующий вопрос →' : 'Показать итог'}</button>
      ` : ''}
    `;

    if (!soloAnswered) {
      card.querySelectorAll('#soloOpts button').forEach(b => {
        b.addEventListener('click', () => {
          const idx = Number(b.dataset.idx);
          if (isMulti) {
            if (soloSelectedMulti.has(idx)) soloSelectedMulti.delete(idx);
            else soloSelectedMulti.add(idx);
            renderSolo();
          } else {
            soloSelectedMulti = new Set([idx]);
            soloAnswered = true;
            if (q.correct_indices.includes(idx)) { soloScore += 100; soloCorrect++; soloStreak++; }
            else { soloStreak = 0; }
            renderSolo();
          }
        });
      });
      document.getElementById('soloSubmitMulti')?.addEventListener('click', () => {
        soloAnswered = true;
        const expected = [...q.correct_indices].sort().join(',');
        const got = [...soloSelectedMulti].sort().join(',');
        if (expected === got) { soloScore += 100; soloCorrect++; soloStreak++; }
        else { soloStreak = 0; }
        renderSolo();
      });
    } else {
      document.getElementById('soloNextBtn').addEventListener('click', () => {
        soloIdx++; soloAnswered = false; soloSelectedMulti.clear(); renderSolo();
      });
    }
  }
  document.getElementById('soloRestartBtn').addEventListener('click', () => startSolo(false));
  document.getElementById('soloShuffleBtn').addEventListener('click', () => startSolo(true));
  document.getElementById('soloDiffFilter').addEventListener('change', () => startSolo(false));
  document.getElementById('soloDeckSelect').addEventListener('change', () => startSolo(false));

  // riddles-bundle.js is loaded async (see index.html). Pick it up whenever it arrives.
  function onRiddlesReady() {
    if (BATCH_RIDDLES.length || !Array.isArray(window.BATCH_RIDDLES)) return;
    BATCH_RIDDLES = window.BATCH_RIDDLES;
    updateRiddleCounters();
    if (document.getElementById('soloDeckSelect').value === 'marathon' && !soloPool.length) startSolo(false);
  }
  window.addEventListener('riddles-ready', onRiddlesReady);
  window.addEventListener('riddles-failed', () => {
    updateRiddleCounters();
    if (document.getElementById('soloDeckSelect').value === 'marathon' && !soloPool.length) renderSolo();
  });

  // =========================================================================
  // TAB 3: ALL 9 GAME MODES (CANONICAL JCWC-0001..0104 + WEBP VISUALS)
  // =========================================================================
  const MODES = [
    { id: 'detective', label: '1. Historical Detective' },
    { id: 'footprint', label: '2. Jewish Footprint' },
    { id: 'whois', label: '3. Who Is Jewish?' },
    { id: 'timemachine', label: '4. Time Machine' },
    { id: 'day', label: '5. A Day in History' },
    { id: 'connections', label: '6. Historical Connections' },
    { id: 'auction', label: '7. Historical Auction' },
    { id: 'collection', label: '8. Historical Collection' },
    { id: 'whatif', label: '9. What If?' }
  ];
  let activeMode = 'detective';
  let activeMapId = 'JQV-MAP-0003';
  let collectLimit = 60; // 'all' view renders in pages (1 200 cards are too heavy for phones)
  let collectView = 'rendered'; // 'rendered' (22 WebP cards) | 'all' (104)

  let detClueStep = 1;
  let detRevealed = false;
  let detPerson = DB_MAP.get('JCWC-0011') || DB[0];

  const WHOIS_SET = [
    { name: 'Саломоне Росси (ок. 1570 – ок. 1630)', desc: 'Придворный композитор и скрипач герцога Мантуи', isJewish: true, id: 'JCWC-0027', note: 'Член еврейской общины Мантуи, автор «Песен Соломона» (1622/23). Источник: Grove Music Online.' },
    { name: 'Ада Лавлейс (1815–1852)', desc: 'Британский математик, автор первого алгоритма', isJewish: false, note: 'Английская аристократия (дочь лорда Байрона и Анны Милбэнк). Источник: Encyclopaedia Britannica.' },
    { name: 'Никола Тесла (1856–1943)', desc: 'Изобретатель в области переменного тока', isJewish: false, note: 'Сербская православная семья (отец — священник Милутин Тесла). Источник: Encyclopaedia Britannica.' },
    { name: 'Эмми Нётер (1882–1935)', desc: 'Немецкий математик, теорема Нётер', isJewish: true, id: 'JCWC-0066', note: 'Еврейская семья в Эрлангене; уволена нацистами в 1933 г. Источник: MacTutor, Britannica.' },
    { name: 'Мария Склодовская-Кюри (1867–1934)', desc: 'Дважды лауреат Нобелевской премии', isJewish: false, note: 'Польская католическая семья. Источник: NobelPrize.org.' },
    { name: 'Сулочана / Руби Майерс (1907–1983)', desc: 'Суперзвезда немого индийского кино (Болливуд)', isJewish: true, id: 'JCWC-0082', note: 'Семья багдадских евреев в Пуне (Индия). Источник: Jewish Women\'s Archive.' }
  ];
  let whoisPicked = new Set();
  let whoisChecked = false;

  const TM_ITEMS_INIT = [
    { key: 'A', year: 2000, era: 'XXI век', id: pidOf('Дов Моран', 'JCWC-0198'), text: 'Выход карманного USB-флеш-накопителя DiskOnKey (Дов Моран)' },
    { key: 'B', year: 1170, era: 'Средние века', id: 'JCWC-0016', text: 'Путевой дневник «Книга странствий» за 100 лет до Марко Поло' },
    { key: 'C', year: 1896, era: 'XIX век', id: 'JCWC-0058', text: 'Коридорная лаборатория в Бомбее и первая вакцина от чумы' },
    { key: 'D', year: 1556, era: 'Раннее Новое время', id: 'JCWC-0024', text: 'Международный торговый бойкот папского порта Анкона' },
    { key: 'E', year: 75, era: 'Древний мир', id: 'JCWC-0005', text: 'Политический визит иудейской царицы Береники в Рим' },
    { key: 'F', year: 1957, era: 'XX век', id: pidOf('Борис Евсеевич Черток', 'JCWC-0175'), text: 'Системы управления для запуска «Спутника-1» в ОКБ-1' }
  ];
  let tmOrder = [...TM_ITEMS_INIT];
  let tmChecked = false;

  let auctionBank = 1000;
  let auctionScore = 0;
  let auctionBid = 150;
  let auctionOpenLot = null;
  const AUCTION_LOTS = [
    { id: 1, title: '«Приговор, который не исполнили»', era: 'XX век, СССР', pts: 300, min: 100, pid: 'JCWC-0063', q: 'Первая женщина — академик АН СССР (1939) и единственная подсудимая процесса ЕАК 1952 года, избежавшая расстрела.', a: 'Лина Соломоновна Штерн (JCWC-0063)' },
    { id: 2, title: '«Договор трёх миров»', era: 'XVII век', pts: 400, min: 150, pid: 'JCWC-0026', q: 'Марокканский дипломат и капер из Феса, соавтор мароккано-нидерландского договора 1610 года.', a: 'Самуэль Паллаче (JCWC-0026)' },
    { id: 3, title: '«Книга без единой цитаты из Библии»', era: 'XI век, Испания', pts: 500, min: 200, pid: 'JCWC-0013', q: 'Поэт и философ из Малаги, 800 лет известный в Европе под именем «Авицеброн» (автор Fons Vitae).', a: 'Соломон ибн Габироль (JCWC-0013)' },
    { id: 4, title: '«Кольца и симметрия»', era: 'XX век, Германия', pts: 300, min: 100, pid: 'JCWC-0066', q: 'Математик, доказавшая теорему о связи непрерывных симметрий и законов сохранения.', a: 'Эмми Нётер (JCWC-0066)' }
  ];

  function renderModesNav() {
    const nav = document.getElementById('modesNav');
    nav.innerHTML = MODES.map(m =>
      `<button class="mode-pill ${m.id === activeMode ? 'active' : ''}" data-m="${m.id}">${esc(m.label)}</button>`
    ).join('');
    nav.querySelectorAll('.mode-pill').forEach(b => {
      b.addEventListener('click', () => { activeMode = b.dataset.m; renderModes(); });
    });
  }

  function renderModes() {
    renderModesNav();
    const st = document.getElementById('modeStage');
    st.classList.remove('with-mystery');
    st.style.backgroundImage = '';

    if (activeMode === 'detective') {
      const p = detPerson;
      applyStageBg(st, p.era);
      const clues = [
        `Эпоха и география: ${p.era} · ${p.country_region}. Профессия: ${p.profession}.`,
        `Ключевая загадка дела: ${p.quiz_riddle}`,
        `Малоизвестная улика: ${p.little_known_fact}`,
        `Место рождения и годы: ${p.birth_place} (${p.birth_year} — ${p.death_year}).`
      ];
      const pts = [100, 75, 50, 25][detClueStep - 1];
      const prtHtml = detRevealed ? renderPortraitSnippet([p.id]) : '';
      st.innerHTML = `
        <div class="stage-meta">
          <div class="badges"><span class="badge badge-gold">Historical Detective</span><span class="badge badge-dim">Генератор по всей базе (${DB.length} дел)</span></div>
          <div class="points-pill">Текущая награда: ${pts} б.</div>
        </div>
        <h2 class="q-prompt">Секретное досье ${esc(p.id)}</h2>
        <div class="hints-area">
          ${clues.map((c, i) => (i < detClueStep || detRevealed)
            ? `<div class="hint-card"><div class="hint-tag">Улика ${i + 1}</div>${esc(c)}</div>`
            : `<div class="hint-card locked">Улика ${i + 1} — засекречена</div>`
          ).join('')}
        </div>
        ${detRevealed ? `
          <div class="answer-box">
            <div class="answer-flex">
              ${prtHtml ? `<div class="answer-visual">${prtHtml}</div>` : ''}
              <div class="answer-copy">
                <div class="answer-label">Дело раскрыто</div>
                <div class="answer-main">${esc(p.full_name)}</div>
                <p class="answer-exp">${esc(p.main_achievement)}</p>
                <div class="person-chips">${renderPersonChips([p.id])}</div>
              </div>
            </div>
          </div>
        ` : ''}
        <div class="stage-footer">
          <button class="btn btn-ghost" id="detRandomBtn">🎲 Новое случайное дело</button>
          <div class="reveal-btns">
            ${detClueStep < 4 && !detRevealed ? `<button class="btn btn-outline" id="detNextClue">Открыть улику (${detClueStep + 1}/4)</button>` : ''}
            <button class="btn btn-gold" id="detRevealBtn">${detRevealed ? 'Скрыть ответ' : 'Раскрыть личность'}</button>
          </div>
        </div>
      `;
      document.getElementById('detRandomBtn').onclick = () => {
        detPerson = DB[Math.floor(Math.random() * DB.length)];
        detClueStep = 1; detRevealed = false; renderModes();
      };
      document.getElementById('detNextClue')?.addEventListener('click', () => { detClueStep++; renderModes(); });
      document.getElementById('detRevealBtn').onclick = () => { detRevealed = !detRevealed; renderModes(); };
    }

    else if (activeMode === 'footprint') {
      const maps = ['JQV-MAP-0001', 'JQV-MAP-0002', 'JQV-MAP-0003'].map(id => VIS_MAP.get(id)).filter(Boolean);
      const curMap = VIS_MAP.get(activeMapId) || maps[0];
      const pins = [
        { city: 'Александрия', coords: '31.2°N, 29.9°E', id: 'JCWC-0002', clue: 'Учение о Логосе, синтез Платона и Торы (I в. н. э.)' },
        { city: 'Багдад', coords: '33.3°N, 44.4°E', id: 'JCWC-0009', clue: 'Астрономические расчёты при основании столицы в 762 г.' },
        { city: 'Саламанка → Лиссабон', coords: '40.9°N, 5.6°W', id: 'JCWC-0022', clue: 'Almanach Perpetuum (1496) для Васко да Гамы и Колумба' },
        { city: 'Пуна → Бомбей', coords: '19.0°N, 72.8°E', id: 'JCWC-0082', clue: '8 ролей в одном немом фильме, премия Дадасахеба Фальке' },
        { city: 'Рио-де-Жанейро', coords: '22.9°S, 43.2°W', id: 'JCWC-0091', clue: 'Уроженка Украины, классик бразильской прозы XX века' }
      ];
      st.innerHTML = `
        <div class="stage-meta">
          <div class="badges"><span class="badge badge-gold">Jewish Footprint</span><span class="badge badge-dim">3 исторические карты · 5 точек</span></div>
          <div style="display:flex;gap:0.35rem;flex-wrap:wrap">
            ${maps.map((m, i) => `<button class="btn btn-xs ${m.asset_id === curMap?.asset_id ? 'btn-gold' : 'btn-ghost'}" data-map="${m.asset_id}">Карта ${i + 1}</button>`).join('')}
          </div>
        </div>
        <h2 class="q-prompt">Карта мирового следа: исторические маршруты</h2>
        ${curMap ? `
          <figure class="map-showcase">
            <img src="${assetUrl(curMap.tablet || curMap.file_path)}" alt="${esc(curMap.title)}" />
            <figcaption class="clue-caption">${visTagHTML(curMap)}<span>${esc(curMap.title)} · ${esc(curMap.license)}</span></figcaption>
          </figure>
        ` : ''}
        <div class="db-grid">
          ${pins.map((pin, i) => {
            const p = DB_MAP.get(pin.id);
            const prt = PORTRAIT_BY_PERSON.get(pin.id);
            return `
              <div class="db-card" onclick="openPersonModal('${pin.id}')">
                <div class="db-card-head">
                  ${prt ? `<img class="db-thumb" src="${assetUrl(prt.thumb || prt.file_path)}" alt="${esc(p?.full_name)}" loading="lazy" />` : ''}
                  <div>
                    <span class="badge badge-gold">📍 Пин ${i + 1} · ${esc(pin.coords)}</span>
                    <h3 style="margin-top:0.3rem">${esc(pin.city)}</h3>
                  </div>
                </div>
                <p class="ach">${esc(pin.clue)}</p>
                <p class="muted" style="margin-top:auto">Открыть → <strong>${esc(p?.full_name)}</strong></p>
              </div>
            `;
          }).join('')}
        </div>
      `;
      st.querySelectorAll('[data-map]').forEach(b => b.onclick = () => { activeMapId = b.dataset.map; renderModes(); });
    }

    else if (activeMode === 'whois') {
      let scoreText = '';
      if (whoisChecked) {
        let pts = 0;
        WHOIS_SET.forEach((item, i) => {
          if (whoisPicked.has(i)) pts += item.isJewish ? 20 : -10;
        });
        scoreText = `Результат: ${pts} из 60 баллов`;
      }
      st.innerHTML = `
        <div class="stage-meta">
          <div class="badges"><span class="badge badge-gold">Who Is Jewish?</span><span class="badge badge-dim">Без спорных случаев</span></div>
          <div class="points-pill">${whoisChecked ? scoreText : 'Найдите ровно 3 личности'}</div>
        </div>
        <h2 class="q-prompt">У кого из этих 6 фигур документально подтверждено еврейское происхождение?</h2>
        <div class="options-grid">
          ${WHOIS_SET.map((it, i) => {
            let cls = 'option-item clickable';
            if (whoisChecked) {
              cls = 'option-item';
              if (it.isJewish) cls += ' correct';
              else if (whoisPicked.has(i)) cls += ' wrong';
            } else if (whoisPicked.has(i)) cls += ' selected';
            const prt = whoisChecked && it.id ? PORTRAIT_BY_PERSON.get(it.id) : null;
            return `
              <button class="${cls}" data-wi="${i}" style="flex-direction:column;gap:0.35rem">
                <div style="display:flex;gap:0.6rem;align-items:center;width:100%">
                  ${prt ? `<img class="db-thumb" style="width:44px;height:54px" src="${assetUrl(prt.thumb)}" alt="" />` : ''}
                  <div>
                    <strong>${whoisPicked.has(i) ? '☑' : '☐'} ${esc(it.name)}</strong><br/>
                    <span class="muted">${esc(it.desc)}</span>
                  </div>
                </div>
                ${whoisChecked ? `<span style="font-size:0.78rem;color:${it.isJewish ? 'var(--green)' : 'var(--muted)'}">${it.isJewish ? '✓ Подтверждено: ' : '✕ Нееврейское: '}${esc(it.note)}</span>` : ''}
              </button>
            `;
          }).join('')}
        </div>
        <div class="stage-footer">
          <button class="btn btn-ghost" id="wiReset">Сбросить</button>
          <button class="btn btn-gold" id="wiCheck" ${whoisChecked ? 'disabled' : ''}>Проверить по источникам</button>
        </div>
      `;
      if (!whoisChecked) {
        st.querySelectorAll('[data-wi]').forEach(b => b.onclick = () => {
          const i = Number(b.dataset.wi);
          if (whoisPicked.has(i)) whoisPicked.delete(i); else whoisPicked.add(i);
          renderModes();
        });
      }
      document.getElementById('wiCheck').onclick = () => { whoisChecked = true; renderModes(); };
      document.getElementById('wiReset').onclick = () => { whoisPicked.clear(); whoisChecked = false; renderModes(); };
    }

    else if (activeMode === 'timemachine') {
      const sortedYears = [...TM_ITEMS_INIT].sort((a, b) => a.year - b.year).map(x => x.key);
      const exactMatches = tmOrder.filter((x, i) => x.key === sortedYears[i]).length;
      st.innerHTML = `
        <div class="stage-meta">
          <div class="badges"><span class="badge badge-gold">Time Machine</span><span class="badge badge-dim">6 эпох</span></div>
          <div class="points-pill">${tmChecked ? `Точно на месте: ${exactMatches} / 6` : 'От древности к XXI веку'}</div>
        </div>
        <h2 class="q-prompt">Расставьте 6 событий в хронологическом порядке (сверху — самое раннее)</h2>
        <div>
          ${tmOrder.map((it, i) => {
            const ok = tmChecked && it.key === sortedYears[i];
            const bad = tmChecked && !ok;
            return `
              <div class="sort-item" style="${ok ? 'border-color:var(--green)' : bad ? 'border-color:var(--red)' : ''}">
                <div>
                  <strong>${i + 1}.</strong> ${esc(it.text)}
                  ${tmChecked ? `<span class="badge badge-gold" style="margin-left:0.5rem">${it.year} г. · ${esc(it.era)}</span>` : ''}
                </div>
                <div class="sort-actions">
                  <button class="btn btn-xs btn-ghost" data-mv="-1" data-i="${i}" ${i === 0 ? 'disabled' : ''}>↑</button>
                  <button class="btn btn-xs btn-ghost" data-mv="1" data-i="${i}" ${i === tmOrder.length - 1 ? 'disabled' : ''}>↓</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
        <div class="stage-footer">
          <button class="btn btn-ghost" id="tmReset">Перемешать</button>
          <button class="btn btn-gold" id="tmCheck">Проверить ленту времени</button>
        </div>
      `;
      st.querySelectorAll('[data-mv]').forEach(b => b.onclick = () => {
        const i = Number(b.dataset.i), d = Number(b.dataset.mv);
        [tmOrder[i], tmOrder[i + d]] = [tmOrder[i + d], tmOrder[i]];
        tmChecked = false; renderModes();
      });
      document.getElementById('tmCheck').onclick = () => { tmChecked = true; renderModes(); };
      document.getElementById('tmReset').onclick = () => { tmOrder = [...TM_ITEMS_INIT]; tmChecked = false; renderModes(); };
    }

    else if (activeMode === 'day') {
      const prtHtml = renderPortraitSnippet(['JCWC-0058']);
      st.innerHTML = `
        <div class="badges" style="margin-bottom:0.7rem"><span class="badge badge-gold">A Day in History</span><span class="badge badge-dim">Документальная реконструкция</span></div>
        <h2 class="q-prompt">10 января 1897 года · Бомбей, Грант-колледж</h2>
        <p>В Бомбее бушует пандемия бубонной чумы. 36-летний бактериолог за несколько месяцев создал первую в мире противочумную вакцину в тесной коридорной лаборатории. Город охвачен паникой, испытаний на людях ещё не было. Как он поступил, чтобы доказать её безопасность?</p>
        <div class="options-grid" id="dayOpts">
          <button class="option-item clickable" data-ok="0"><span class="opt-letter">A</span>Приказал привить заключённых без предварительной проверки</button>
          <button class="option-item clickable" data-ok="1"><span class="opt-letter">B</span>Ввёл повышенную дозу вакцины самому себе, зафиксировал реакцию и продолжил работу</button>
          <button class="option-item clickable" data-ok="0"><span class="opt-letter">C</span>Отложил испытания на 5 лет и уехал в Париж</button>
          <button class="option-item clickable" data-ok="0"><span class="opt-letter">D</span>Опубликовал рецепт в газете без проверки</button>
        </div>
        <div id="dayRes" class="answer-box hidden">
          <div class="answer-flex">
            ${prtHtml ? `<div class="answer-visual">${prtHtml}</div>` : ''}
            <div class="answer-copy">
              <div class="answer-label">Реальный исход</div>
              <div class="answer-main">Вальдемар (Владимир) Хавкин (JCWC-0058) — вариант B</div>
              <p class="answer-exp">Как и с холерной вакциной в 1892 году, Хавкин сначала испытал препарат на себе, перенёс жар, подтвердил безопасность и спас сотни тысяч жизней в Индии.</p>
              <div class="person-chips">${renderPersonChips(['JCWC-0058'])}</div>
            </div>
          </div>
        </div>
      `;
      st.querySelectorAll('#dayOpts button').forEach(b => b.onclick = () => {
        st.querySelectorAll('#dayOpts button').forEach(x => { if (x.dataset.ok === '1') x.classList.add('correct'); });
        if (b.dataset.ok === '0') b.classList.add('wrong');
        document.getElementById('dayRes').classList.remove('hidden');
      });
    }

    else if (activeMode === 'connections') {
      st.innerHTML = `
        <div class="badges" style="margin-bottom:0.7rem"><span class="badge badge-gold">Historical Connections</span><span class="badge badge-diff Expert">Expert</span></div>
        <h2 class="q-prompt">От Багдада VIII века до Чили XXI века (1 200 лет астрономии)</h2>
        <div class="db-grid">
          ${[
            { step: '1 · VIII век (Багдад)', id: 'JCWC-0009', note: 'Трактаты об астролябии → учебники в Европе' },
            { step: '2 · XIV век (Прованс)', id: 'JCWC-0020', note: 'Изобретение «посоха Якова» и камера-обскура' },
            { step: '3 · XV век (Саламанка)', id: 'JCWC-0022', note: 'Медная астролябия и Almanach Perpetuum (1496)' },
            { step: '4 · XX–XXI вв. (США / Чили)', id: pidOf('Вера Рубин', 'JCWC-0192'), note: 'Кривые вращения галактик → тёмная материя' }
          ].map(n => {
            const p = DB_MAP.get(n.id);
            const prt = PORTRAIT_BY_PERSON.get(n.id);
            return `
              <div class="db-card" onclick="openPersonModal('${n.id}')">
                <div class="db-card-head">
                  ${prt ? `<img class="db-thumb" src="${assetUrl(prt.thumb)}" alt="" />` : ''}
                  <div><span class="badge badge-gold">${esc(n.step)}</span><h3 style="margin-top:0.3rem">${esc(p?.full_name)}</h3></div>
                </div>
                <p class="ach">${esc(n.note)}</p>
              </div>
            `;
          }).join('')}
        </div>
        <p class="muted" style="margin-top:1rem">Горизонтальная связь <strong>«Трое из Белостока»</strong>: ${renderPersonChips(['JCWC-0057', 'JCWC-0074', 'JCWC-0079'])}</p>
      `;
    }

    else if (activeMode === 'auction') {
      st.innerHTML = `
        <div class="stage-meta">
          <div class="badges"><span class="badge badge-gold">Historical Auction</span><span class="badge badge-dim">Банк: ${auctionBank} монет</span></div>
          <div class="points-pill">Очки: ${auctionScore}</div>
        </div>
        <h2 class="q-prompt">Исторический аукцион: выберите закрытый лот и сделайте ставку</h2>
        <div style="display:flex;gap:0.6rem;align-items:center;margin-bottom:1rem;flex-wrap:wrap">
          <span class="muted">Ваша ставка:</span>
          <input type="text" id="aucBidInp" value="${auctionBid}" style="width:110px" />
          <span class="muted">монет</span>
          <button class="btn btn-xs btn-ghost" id="aucReset">Сбросить банк (1000)</button>
        </div>
        <div class="db-grid">
          ${AUCTION_LOTS.map(l => `
            <div class="db-card">
              <span class="badge badge-gold" style="align-self:flex-start">Лот #${l.id} · ${esc(l.era)}</span>
              <h3>${esc(l.title)}</h3>
              <p class="muted">Мин. ставка: ${l.min} · Номинал: <strong>${l.pts} очков</strong></p>
              <button class="btn btn-outline btn-sm" data-lot="${l.id}">Открыть лот</button>
            </div>
          `).join('')}
        </div>
        ${auctionOpenLot ? `
          <div class="answer-box" style="margin-top:1rem;border-color:var(--gold);background:rgba(212,175,55,0.08)">
            <div class="answer-label" style="color:var(--gold-hi)">Активный лот #${auctionOpenLot.id} · ${auctionOpenLot.pts} очков</div>
            <p style="font-size:1.05rem;margin:0.4rem 0">${esc(auctionOpenLot.q)}</p>
            <details style="margin:0.5rem 0"><summary style="cursor:pointer;color:var(--green)">Показать ответ ведущему</summary><p><strong>${esc(auctionOpenLot.a)}</strong></p></details>
            <div style="display:flex;gap:0.5rem;margin-top:0.6rem">
              <button class="btn btn-sm btn-success" id="aucWin">✓ Верно (+${auctionOpenLot.pts} очк., −50% ставки)</button>
              <button class="btn btn-sm btn-danger" id="aucLose">✕ Ошибка (ставка сгорает)</button>
            </div>
          </div>
        ` : ''}
      `;
      document.getElementById('aucBidInp').onchange = e => { auctionBid = Math.max(50, Number(e.target.value) || 100); };
      document.getElementById('aucReset').onclick = () => { auctionBank = 1000; auctionScore = 0; auctionOpenLot = null; renderModes(); };
      st.querySelectorAll('[data-lot]').forEach(b => b.onclick = () => {
        auctionOpenLot = AUCTION_LOTS.find(x => x.id === Number(b.dataset.lot));
        renderModes();
      });
      document.getElementById('aucWin')?.addEventListener('click', () => {
        const spent = Math.min(auctionBank, auctionBid);
        auctionBank -= Math.round(spent * 0.5);
        auctionScore += auctionOpenLot.pts;
        auctionOpenLot = null; renderModes();
      });
      document.getElementById('aucLose')?.addEventListener('click', () => {
        auctionBank = Math.max(0, auctionBank - auctionBid);
        auctionOpenLot = null; renderModes();
      });
    }

    else if (activeMode === 'collection') {
      const renderedCards = VISUALS.filter(v => v.visual_category === 'Character cards' && (v.linked_person_ids || []).length);
      const getRarity = p => p.quiz_difficulty >= 5 ? ['legendary', 'LEGENDARY'] : p.quiz_difficulty === 4 ? ['epic', 'EPIC'] : p.quiz_difficulty === 3 ? ['rare', 'RARE'] : ['common', 'COMMON'];
      st.innerHTML = `
        <div class="stage-meta">
          <div class="badges"><span class="badge badge-gold">Historical Collection</span><span class="badge badge-dim">${renderedCards.length} иллюстрированных карт · ${DB.length} всего</span></div>
          <div style="display:flex;gap:0.4rem">
            <button class="btn btn-xs ${collectView === 'rendered' ? 'btn-gold' : 'btn-ghost'}" id="cvRendered">Готовые карты (${renderedCards.length})</button>
            <button class="btn btn-xs ${collectView === 'all' ? 'btn-gold' : 'btn-ghost'}" id="cvAll">Вся база (${DB.length})</button>
          </div>
        </div>
        <h2 class="q-prompt">Коллекционный альбом JCWC (нажмите на карточку для полного досье)</h2>
        ${collectView === 'rendered' ? `
          <div class="rendered-cards-grid">
            ${renderedCards.map(c => {
              const pid = c.linked_person_ids[0];
              const p = DB_MAP.get(pid);
              const prt = PORTRAIT_BY_PERSON.get(pid);
              return `
                <div class="rendered-card-tile" onclick="openPersonModal('${esc(pid)}')">
                  <img src="${assetUrl(c.file_path)}" alt="${esc(c.title)}" loading="lazy" />
                  <div class="rendered-card-meta">
                    <span class="muted">${esc(pid)} · ${esc(p?.full_name || '')}</span>
                    ${prt?.is_ai_reconstruction ? '<span class="vis-tag ai">AI</span>' : '<span class="vis-tag archival">✓</span>'}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        ` : `
          <div class="collect-grid">
            ${DB.slice(0, collectLimit).map(p => {
              const [rCls, rLbl] = getRarity(p);
              const prt = PORTRAIT_BY_PERSON.get(p.id);
              return `
                <div class="collect-card ${rCls}" onclick="openPersonModal('${esc(p.id)}')">
                  <div style="display:flex;justify-content:space-between;align-items:center">
                    <span class="rarity-tag ${rCls}">★ ${rLbl}</span>
                    <span class="muted" style="font-size:0.72rem">${esc(p.id)}</span>
                  </div>
                  <div class="db-card-head" style="margin-top:0.45rem">
                    ${prt ? `<img class="db-thumb" style="width:48px;height:60px" src="${assetUrl(prt.thumb)}" alt="" loading="lazy" />` : ''}
                    <div>
                      <h3 style="font-family:var(--serif);margin:0 0 0.12rem;font-size:1.18rem;color:var(--gold-hi)">${esc(p.full_name)}</h3>
                      <p class="muted" style="font-size:0.72rem;margin:0">${esc(p.era)} · ${esc(p.primary_category)}</p>
                    </div>
                  </div>
                  <p style="font-size:0.78rem;margin:0.45rem 0 0;color:#dbe2ee">${esc(p.main_achievement.slice(0, 100))}…</p>
                </div>
              `;
            }).join('')}
          </div>
          ${DB.length > collectLimit ? `<div class="load-more-row"><button class="btn btn-ghost" id="cvMore">Показать ещё ${Math.min(60, DB.length - collectLimit)} (осталось ${DB.length - collectLimit})</button></div>` : ''}
        `}
      `;
      document.getElementById('cvRendered').onclick = () => { collectView = 'rendered'; renderModes(); };
      document.getElementById('cvAll').onclick = () => { collectView = 'all'; collectLimit = 60; renderModes(); };
      const cvMore = document.getElementById('cvMore');
      if (cvMore) cvMore.onclick = () => { collectLimit += 60; renderModes(); };
    }

    else if (activeMode === 'whatif') {
      const cases = [
        { id: 'JCWC-0058', title: 'Что если бы Владимир Хавкин принял крещение и остался в Одессе?', fact: 'Отказ от крещения привёл его в Институт Пастера, а затем в Индию, где он создал первые вакцины от холеры (1892) и бубонной чумы (1896).', prompt: 'Как изменились бы темпы борьбы с третьей пандемией чумы в Бомбее (1896–1900)?' },
        { id: 'JCWC-0022', title: 'Что если бы таблицы Авраама Закуто не издали на латыни в 1496 г.?', fact: 'После изгнания 1492 г. его ученик Жозе Визинью издал Almanach Perpetuum в Лейрии; им пользовались Васко да Гама и Колумб.', prompt: 'Как это повлияло бы на навигацию в Южном полушарии без Полярной звезды?' },
        { id: 'JCWC-0089', title: 'Что если бы Гертруда Элайон ушла из науки после 15 отказов в аспирантуре?', fact: 'Она поступила в лабораторию в 1944 г. и без степени PhD создала 6-меркаптопурин, азатиоприн и ацикловир (Нобель 1988).', prompt: 'На сколько лет задержались бы трансплантация органов и противовирусная терапия?' }
      ];
      st.innerHTML = `
        <div class="badges" style="margin-bottom:0.7rem"><span class="badge badge-gold">What If?</span><span class="badge badge-dim">Дискуссионный режим · факт ≠ гипотеза</span></div>
        <h2 class="q-prompt">Альтернативные развилки на основе документальных биографий</h2>
        <div class="db-grid">
          ${cases.map((c, i) => {
            const prt = PORTRAIT_BY_PERSON.get(c.id);
            return `
              <div class="db-card" onclick="openPersonModal('${c.id}')">
                <div class="db-card-head">
                  ${prt ? `<img class="db-thumb" src="${assetUrl(prt.thumb)}" alt="" />` : ''}
                  <div><span class="badge badge-gold">Кейс #${i + 1} · ${c.id}</span><h3 style="margin-top:0.3rem;font-size:1.15rem">${esc(c.title)}</h3></div>
                </div>
                <p class="ach"><strong>Реальный факт:</strong> ${esc(c.fact)}</p>
                <p class="muted"><strong>Вопрос для команд (5 мин):</strong> ${esc(c.prompt)}</p>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }
  }

  // =========================================================================
  // TAB 4: VERIFIED DATABASE EXPLORER (104 RECORDS + PORTRAITS)
  // =========================================================================
  const eras = [...new Set(DB.map(p => p.era))];
  const cats = [...new Set(DB.map(p => p.primary_category))];
  const eraSel = document.getElementById('dbEraFilter');
  const catSel = document.getElementById('dbCatFilter');
  const onlyPrtCb = document.getElementById('dbOnlyPortraits');
  eras.forEach(e => { eraSel.innerHTML += `<option value="${esc(e)}">${esc(e)}</option>`; });
  cats.forEach(c => { catSel.innerHTML += `<option value="${esc(c)}">${esc(c)}</option>`; });

  // 1 200 records: render in pages so phones stay responsive.
  const DB_PAGE = 48;
  let dbLimit = DB_PAGE;
  let dbSearchTimer = null;

  function renderDB(resetLimit = true) {
    if (resetLimit === true) dbLimit = DB_PAGE;
    const q = document.getElementById('dbSearch').value.trim().toLowerCase();
    const era = eraSel.value;
    const cat = catSel.value;
    const onlyPrt = onlyPrtCb.checked;
    const filtered = DB.filter(p => {
      if (era !== 'ALL' && p.era !== era) return false;
      if (cat !== 'ALL' && p.primary_category !== cat) return false;
      if (onlyPrt && !PORTRAIT_BY_PERSON.has(p.id)) return false;
      if (!q) return true;
      const hay = `${p.id} ${p.full_name} ${(p.alternative_names || []).join(' ')} ${p.country_region} ${p.profession} ${p.main_achievement} ${p.little_known_fact}`.toLowerCase();
      return hay.includes(q);
    });
    const shown = filtered.slice(0, dbLimit);
    document.getElementById('dbShownCount').textContent = filtered.length > shown.length
      ? `Показано: ${shown.length} из ${filtered.length} (всего в базе ${DB.length})`
      : `Показано: ${filtered.length} из ${DB.length}`;
    const moreBtn = document.getElementById('dbMoreBtn');
    if (moreBtn) {
      const rest = filtered.length - shown.length;
      moreBtn.classList.toggle('hidden', rest <= 0);
      moreBtn.textContent = `Показать ещё ${Math.min(DB_PAGE, rest)} (осталось ${rest})`;
    }
    document.getElementById('dbGrid').innerHTML = (shown.length ? '' : '<p class="muted">Ничего не найдено. Измените запрос или фильтры.</p>') + shown.map(p => {
      const prt = PORTRAIT_BY_PERSON.get(p.id);
      return `
        <div class="db-card" onclick="openPersonModal('${esc(p.id)}')">
          <div class="db-card-head">
            ${prt ? `<img class="db-thumb" src="${assetUrl(prt.thumb || prt.file_path)}" alt="${esc(p.full_name)}" loading="lazy" />` : ''}
            <div style="min-width:0">
              <div class="badges" style="margin-bottom:0.25rem">
                <span class="badge badge-gold">${esc(p.id)}</span>
                <span class="badge badge-dim">${esc(p.era)}</span>
              </div>
              <h3>${esc(p.full_name)}</h3>
              <p class="muted" style="margin:0;font-size:0.78rem">${esc(p.birth_year)} — ${esc(p.death_year)} · ${esc(p.country_region)}</p>
            </div>
          </div>
          <p class="ach">${esc(p.main_achievement)}</p>
          <div class="badges" style="margin-top:auto;padding-top:0.4rem">
            <span class="badge badge-type">${esc(p.primary_category)}</span>
            <span class="badge badge-diff Beginner">✓ ${p.quiz_difficulty}/5</span>
            ${prt ? visTagHTML(prt) : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  document.getElementById('dbSearch').addEventListener('input', () => {
    clearTimeout(dbSearchTimer);
    dbSearchTimer = setTimeout(() => renderDB(true), 180);
  });
  eraSel.addEventListener('change', () => renderDB(true));
  catSel.addEventListener('change', () => renderDB(true));
  onlyPrtCb.addEventListener('change', () => renderDB(true));
  document.getElementById('dbMoreBtn')?.addEventListener('click', () => {
    dbLimit += DB_PAGE;
    renderDB(false);
  });

  // Initial render
  renderQN();
  renderTeams();
  startSolo(false);
  renderModes();
  renderDB(true);
  onRiddlesReady();
  document.getElementById('bootLoader')?.remove();
})();
