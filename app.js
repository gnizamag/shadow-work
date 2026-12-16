(function () {
  'use strict';

  var STORAGE_KEY = 'shadow_work_journal_v1';
  var DATA = window.SHADOW_WORK_DATA;

  if (!DATA || !DATA.sections) {
    console.error('No se pudo cargar SHADOW_WORK_DATA.');
    return;
  }

  // Flatten questions for easy navigation and lookup
  var ALL_QUESTIONS = [];
  var SECTION_BY_ID = {};
  var QUESTION_BY_ID = {};

  DATA.sections.forEach(function (sec) {
    SECTION_BY_ID[sec.id] = sec;
    sec.questions.forEach(function (q, idx) {
      var enriched = {
        id: q.id,
        number: q.number,
        text: q.text,
        hint: q.hint || '',
        sectionId: sec.id,
        sectionNumber: sec.number,
        sectionTitle: sec.title,
        indexInSection: idx,
        totalInSection: sec.questions.length,
        globalIndex: ALL_QUESTIONS.length,
      };
      ALL_QUESTIONS.push(enriched);
      QUESTION_BY_ID[q.id] = enriched;
    });
  });

  // Pure-JS SHA-256 (works over HTTP/file/HTTPS without crypto.subtle)
  function sha256Hex(ascii) {
    function rightRotate(value, amount) {
      return (value >>> amount) | (value << (32 - amount));
    }
    var mathPow = Math.pow;
    var maxWord = mathPow(2, 32);
    var lengthProperty = 'length';
    var i, j;
    var result = '';

    var words = [];
    var asciiBitLength = ascii[lengthProperty] * 8;
    var hash = (sha256Hex.h = sha256Hex.h || []);
    var k = (sha256Hex.k = sha256Hex.k || []);
    var primeCounter = k[lengthProperty];

    var isComposite = {};
    for (var candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (i = 0; i < 313; i += candidate) {
          isComposite[i] = candidate;
        }
        hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      }
    }

    ascii += '\x80';
    while ((ascii[lengthProperty] % 64) - 56) ascii += '\x00';
    for (i = 0; i < ascii[lengthProperty]; i++) {
      j = ascii.charCodeAt(i);
      if (j >> 8) return '';
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words[lengthProperty]] = (asciiBitLength / maxWord) | 0;
    words[words[lengthProperty]] = asciiBitLength;

    for (j = 0; j < words[lengthProperty]; ) {
      var w = words.slice(j, (j += 16));
      var oldHash = hash;
      hash = hash.slice(0, 8);

      for (i = 0; i < 64; i++) {
        var w15 = w[i - 15],
          w2 = w[i - 2];
        var a = hash[0],
          e = hash[4];
        var temp1 =
          hash[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) +
          k[i] +
          (w[i] =
            i < 16
              ? w[i]
              : (w[i - 16] +
                  (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                  w[i - 7] +
                  (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
                0);
        var temp2 =
          (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

        hash = [(temp1 + temp2) | 0].concat(hash);
        hash[4] = (hash[4] + temp1) | 0;
      }

      for (i = 0; i < 8; i++) {
        hash[i] = (hash[i] + oldHash[i]) | 0;
      }
    }

    for (i = 0; i < 8; i++) {
      for (j = 3; j + 1; j--) {
        var b = (hash[i] >> (j * 8)) & 255;
        result += (b < 16 ? 0 : '') + b.toString(16);
      }
    }
    return result;
  }

  function defaultState() {
    return {
      version: 1,
      userName: '',
      theme: 'auto',
      onboardingDone: false,
      lastQuestionId: null,
      pin: {
        enabled: false,
        hash: null,
        autoLock: true,
      },
      answers: {},
    };
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      var parsed = JSON.parse(raw);
      var base = defaultState();
      return {
        version: 1,
        userName: typeof parsed.userName === 'string' ? parsed.userName : '',
        theme: parsed.theme === 'light' || parsed.theme === 'dark' || parsed.theme === 'auto' ? parsed.theme : 'auto',
        onboardingDone: Boolean(parsed.onboardingDone),
        lastQuestionId:
          typeof parsed.lastQuestionId === 'string' && QUESTION_BY_ID[parsed.lastQuestionId]
            ? parsed.lastQuestionId
            : null,
        pin: {
          enabled: Boolean(parsed.pin && parsed.pin.enabled && parsed.pin.hash),
          hash: parsed.pin && typeof parsed.pin.hash === 'string' ? parsed.pin.hash : null,
          autoLock: parsed.pin && typeof parsed.pin.autoLock === 'boolean' ? parsed.pin.autoLock : true,
        },
        answers: parsed.answers && typeof parsed.answers === 'object' ? parsed.answers : {},
      };
    } catch (_err) {
      return defaultState();
    }
  }

  var state = loadState();
  var currentView = 'home'; // 'home' | 'section' | 'question'
  var currentSectionId = null;
  var currentQuestionId = null;
  var saveTimer = null;
  var toastTimer = null;
  var pinBuffer = '';
  var isLocked = Boolean(state.pin.enabled && state.pin.hash);

  function persistState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (_err) {
      showToast('No se pudo guardar en el navegador. Revisa el almacenamiento.');
      return false;
    }
  }

  // DOM helpers
  function $(id) {
    return document.getElementById(id);
  }

  var els = {
    btnBack: $('btn-back'),
    btnHomeBrand: $('btn-home-brand'),
    topBarTitle: $('top-bar-title'),
    btnLockNow: $('btn-lock-now'),
    btnOpenExport: $('btn-open-export'),
    btnOpenSettings: $('btn-open-settings'),

    viewHome: $('view-home'),
    viewSection: $('view-section'),
    viewQuestion: $('view-question'),

    homeGreeting: $('home-greeting'),
    homeProgressSubtitle: $('home-progress-subtitle'),
    homeProgressFill: $('home-progress-fill'),
    continueWrap: $('continue-wrap'),
    btnContinue: $('btn-continue'),
    btnContinueLabel: $('btn-continue-label'),
    introText: $('intro-text'),
    flaggedSummaryPill: $('flagged-summary-pill'),
    sectionsGrid: $('sections-grid'),

    sectionViewEyebrow: $('section-view-eyebrow'),
    sectionViewTitle: $('section-view-title'),
    sectionViewSubtitle: $('section-view-subtitle'),
    sectionViewCount: $('section-view-count'),
    sectionProgressFill: $('section-progress-fill'),
    questionsList: $('questions-list'),

    questionBreadcrumb: $('question-breadcrumb'),
    btnToggleFlag: $('btn-toggle-flag'),
    questionPrompt: $('question-prompt'),
    questionHint: $('question-hint'),
    answerTextarea: $('answer-textarea'),
    saveIndicator: $('save-indicator'),
    saveStatusText: $('save-status-text'),
    lastEditedText: $('last-edited-text'),
    btnPrevQuestion: $('btn-prev-question'),
    btnNextQuestion: $('btn-next-question'),
    btnNextLabel: $('btn-next-label'),

    modalOnboarding: $('modal-onboarding'),
    onboardingNameInput: $('onboarding-name-input'),
    btnOnboardingStart: $('btn-onboarding-start'),
    btnOnboardingSkip: $('btn-onboarding-skip'),

    modalExport: $('modal-export'),
    exportCountAnswered: $('export-count-answered'),
    exportCountFlagged: $('export-count-flagged'),
    btnExportPdf: $('btn-export-pdf'),
    btnExportPrint: $('btn-export-print'),
    btnExportCopy: $('btn-export-copy'),

    modalSettings: $('modal-settings'),
    settingsNameInput: $('settings-name-input'),
    themeSegmented: $('theme-segmented'),
    togglePinEnabled: $('toggle-pin-enabled'),
    pinConfigPanel: $('pin-config-panel'),
    pinInput1: $('pin-input-1'),
    pinInput2: $('pin-input-2'),
    btnSavePin: $('btn-save-pin'),
    togglePinAutolock: $('toggle-pin-autolock'),
    btnBackupExport: $('btn-backup-export'),
    btnBackupImport: $('btn-backup-import'),
    backupFileInput: $('backup-file-input'),
    btnResetAll: $('btn-reset-all'),

    modalConfirm: $('modal-confirm'),
    confirmTitle: $('confirm-title'),
    confirmDesc: $('confirm-desc'),
    confirmExtraWrap: $('confirm-extra-wrap'),
    confirmExtraLabel: $('confirm-extra-label'),
    confirmExtraInput: $('confirm-extra-input'),
    btnConfirmCancel: $('btn-confirm-cancel'),
    btnConfirmOk: $('btn-confirm-ok'),

    pinLockOverlay: $('pin-lock-overlay'),
    pinLockSubtitle: $('pin-lock-subtitle'),
    pinDots: $('pin-dots'),
    pinErrorMsg: $('pin-error-msg'),
    pinKeypad: $('pin-keypad'),
    btnPinForgot: $('btn-pin-forgot'),
    btnPinBackspace: $('btn-pin-backspace'),

    toast: $('toast'),
    printDocument: $('print-document'),
  };

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      els.toast.classList.add('hidden');
    }, 3000);
  }

  // Theme management
  var mediaQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function resolveTheme(mode) {
    if (mode === 'dark' || mode === 'light') return mode;
    return mediaQuery && mediaQuery.matches ? 'dark' : 'light';
  }

  function applyTheme() {
    var resolved = resolveTheme(state.theme);
    document.documentElement.setAttribute('data-theme', state.theme);
    document.documentElement.setAttribute('data-resolved-theme', resolved);
    var metaTheme = $('meta-theme-color');
    if (metaTheme) {
      metaTheme.setAttribute('content', resolved === 'dark' ? '#161412' : '#FAF7F2');
    }
    var btns = els.themeSegmented.querySelectorAll('.seg-btn');
    btns.forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-theme-value') === state.theme);
    });
  }

  if (mediaQuery && mediaQuery.addEventListener) {
    mediaQuery.addEventListener('change', function () {
      if (state.theme === 'auto') applyTheme();
    });
  }

  // Helpers for answers & counts
  function getAnswerEntry(qId) {
    return state.answers[qId] || { text: '', flagged: false, updatedAt: null };
  }

  function isAnswered(qId) {
    var entry = state.answers[qId];
    return Boolean(entry && typeof entry.text === 'string' && entry.text.trim().length > 0);
  }

  function getStats() {
    var answered = 0;
    var flagged = 0;
    ALL_QUESTIONS.forEach(function (q) {
      var entry = getAnswerEntry(q.id);
      if (entry.text && entry.text.trim().length > 0) answered++;
      if (entry.flagged) flagged++;
    });
    return {
      answered: answered,
      flagged: flagged,
      total: ALL_QUESTIONS.length,
    };
  }

  function formatDateTimeEs(iso) {
    if (!iso) return '';
    try {
      var d = new Date(iso);
      return d.toLocaleDateString('es-ES', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch (_e) {
      return '';
    }
  }

  // Render Home
  function renderHome() {
    var stats = getStats();
    var cleanName = state.userName.trim();
    els.homeGreeting.textContent = cleanName ? 'Hola, ' + cleanName : 'Tu espacio de reflexión';
    els.homeProgressSubtitle.textContent =
      stats.answered + ' de ' + stats.total + ' reflexiones escritas · A tu propio ritmo';

    var pct = Math.round((stats.answered / stats.total) * 100);
    els.homeProgressFill.style.width = pct + '%';

    els.introText.textContent = DATA.meta.intro;

    if (stats.flagged > 0) {
      els.flaggedSummaryPill.textContent = stats.flagged + ' marcada(s) para sesión';
      els.flaggedSummaryPill.classList.remove('hidden');
    } else {
      els.flaggedSummaryPill.classList.add('hidden');
    }

    if (state.lastQuestionId && QUESTION_BY_ID[state.lastQuestionId]) {
      var qInfo = QUESTION_BY_ID[state.lastQuestionId];
      els.btnContinueLabel.textContent =
        'Continuar (Pregunta ' + qInfo.number + ' de ' + stats.total + ')';
      els.continueWrap.classList.remove('hidden');
    } else {
      els.continueWrap.classList.add('hidden');
    }

    els.sectionsGrid.innerHTML = '';
    DATA.sections.forEach(function (sec) {
      var secAnswered = 0;
      sec.questions.forEach(function (q) {
        if (isAnswered(q.id)) secAnswered++;
      });
      var secTotal = sec.questions.length;
      var secPct = Math.round((secAnswered / secTotal) * 100);

      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'section-card';
      card.addEventListener('click', function () {
        navigateTo('section', { sectionId: sec.id });
      });

      var top = document.createElement('div');
      top.className = 'section-card-top';

      var numPill = document.createElement('span');
      numPill.className = 'section-num-pill';
      numPill.textContent = 'Bloque ' + sec.number;

      var countEl = document.createElement('span');
      countEl.className = 'section-card-count' + (secAnswered === secTotal ? ' done' : '');
      countEl.textContent = secAnswered + ' / ' + secTotal;

      top.appendChild(numPill);
      top.appendChild(countEl);

      var titleEl = document.createElement('h3');
      titleEl.className = 'section-card-title';
      titleEl.textContent = sec.title;

      var subEl = document.createElement('p');
      subEl.className = 'section-card-sub';
      subEl.textContent = sec.subtitle || '';

      var track = document.createElement('div');
      track.className = 'mini-progress-track';
      var fill = document.createElement('div');
      fill.className = 'mini-progress-fill';
      fill.style.width = secPct + '%';
      track.appendChild(fill);

      card.appendChild(top);
      card.appendChild(titleEl);
      if (sec.subtitle) card.appendChild(subEl);
      card.appendChild(track);
      els.sectionsGrid.appendChild(card);
    });
  }

  // Render Section Overview
  function renderSection() {
    var sec = SECTION_BY_ID[currentSectionId];
    if (!sec) {
      navigateTo('home');
      return;
    }

    var secAnswered = 0;
    sec.questions.forEach(function (q) {
      if (isAnswered(q.id)) secAnswered++;
    });
    var secTotal = sec.questions.length;
    var pct = Math.round((secAnswered / secTotal) * 100);

    els.sectionViewEyebrow.textContent = 'Bloque ' + sec.number + ' de ' + DATA.sections.length;
    els.sectionViewTitle.textContent = sec.title;
    els.sectionViewSubtitle.textContent = sec.subtitle || '';
    els.sectionViewSubtitle.classList.toggle('hidden', !sec.subtitle);
    els.sectionViewCount.textContent = secAnswered + ' / ' + secTotal + ' respondidas';
    els.sectionProgressFill.style.width = pct + '%';

    els.questionsList.innerHTML = '';
    sec.questions.forEach(function (q, idx) {
      var entry = getAnswerEntry(q.id);
      var answered = entry.text && entry.text.trim().length > 0;

      var row = document.createElement('button');
      row.type = 'button';
      row.className = 'question-row-card';
      row.addEventListener('click', function () {
        navigateTo('question', { questionId: q.id });
      });

      var circle = document.createElement('span');
      circle.className = 'q-status-circle' + (answered ? ' answered' : '');
      if (answered) {
        circle.innerHTML =
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
      } else {
        circle.textContent = String(idx + 1);
      }

      var body = document.createElement('div');
      body.className = 'q-row-body';

      var title = document.createElement('p');
      title.className = 'q-row-title';
      title.textContent = q.number + '. ' + q.text;

      var preview = document.createElement('p');
      preview.className = 'q-row-preview' + (answered ? '' : ' empty');
      preview.textContent = answered ? entry.text.trim() : 'Toca para escribir tu reflexión…';

      body.appendChild(title);
      body.appendChild(preview);

      row.appendChild(circle);
      row.appendChild(body);

      if (entry.flagged) {
        var badges = document.createElement('div');
        badges.className = 'q-row-badges';
        badges.innerHTML =
          '<span class="star-badge" title="Marcada para comentar en sesión"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></span>';
        row.appendChild(badges);
      }

      els.questionsList.appendChild(row);
    });
  }

  // Render Focused Question View
  function autoResizeTextarea() {
    var ta = els.answerTextarea;
    ta.style.height = 'auto';
    var nextHeight = Math.max(190, ta.scrollHeight + 4);
    ta.style.height = nextHeight + 'px';
  }

  function renderQuestion() {
    var q = QUESTION_BY_ID[currentQuestionId];
    if (!q) {
      navigateTo('home');
      return;
    }

    state.lastQuestionId = q.id;
    persistState();

    els.questionBreadcrumb.textContent =
      'Bloque ' + q.sectionNumber + ' · Pregunta ' + (q.indexInSection + 1) + ' de ' + q.totalInSection;
    els.questionPrompt.textContent = q.number + '. ' + q.text;

    if (q.hint) {
      els.questionHint.textContent = '(' + q.hint + ')';
      els.questionHint.classList.remove('hidden');
    } else {
      els.questionHint.classList.add('hidden');
    }

    var entry = getAnswerEntry(q.id);
    els.answerTextarea.value = entry.text || '';
    autoResizeTextarea();

    els.btnToggleFlag.setAttribute('aria-pressed', entry.flagged ? 'true' : 'false');
    els.saveIndicator.classList.remove('saving');
    els.saveStatusText.textContent = entry.text && entry.text.trim()
      ? 'Guardado en este dispositivo'
      : 'Listo para escribir';
    els.lastEditedText.textContent = entry.updatedAt ? 'Editado: ' + formatDateTimeEs(entry.updatedAt) : '';

    els.btnPrevQuestion.disabled = q.globalIndex === 0;
    var isLastOverall = q.globalIndex === ALL_QUESTIONS.length - 1;
    els.btnNextLabel.textContent = isLastOverall ? 'Finalizar bloque' : 'Siguiente';
  }

  function saveCurrentAnswerNow() {
    if (currentView !== 'question' || !currentQuestionId) return;
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    var prev = getAnswerEntry(currentQuestionId);
    var nextText = els.answerTextarea.value;
    if (nextText === prev.text) {
      els.saveIndicator.classList.remove('saving');
      return;
    }
    var nowIso = new Date().toISOString();
    state.answers[currentQuestionId] = {
      text: nextText,
      flagged: Boolean(prev.flagged),
      updatedAt: nowIso,
    };
    persistState();
    els.saveIndicator.classList.remove('saving');
    els.saveStatusText.textContent = 'Guardado automáticamente';
    els.lastEditedText.textContent = 'Editado: ' + formatDateTimeEs(nowIso);
  }

  // Navigation
  function updateViewVisibility() {
    els.viewHome.classList.toggle('hidden', currentView !== 'home');
    els.viewSection.classList.toggle('hidden', currentView !== 'section');
    els.viewQuestion.classList.toggle('hidden', currentView !== 'question');

    els.btnBack.classList.toggle('hidden', currentView === 'home');
    els.btnLockNow.classList.toggle('hidden', !(state.pin.enabled && state.pin.hash));

    if (currentView === 'home') {
      els.topBarTitle.textContent = 'Shadow Work';
      renderHome();
    } else if (currentView === 'section') {
      var sec = SECTION_BY_ID[currentSectionId];
      els.topBarTitle.textContent = sec ? 'Bloque ' + sec.number : 'Bloque';
      renderSection();
    } else if (currentView === 'question') {
      var q = QUESTION_BY_ID[currentQuestionId];
      els.topBarTitle.textContent = q ? 'Pregunta ' + q.number + ' / ' + ALL_QUESTIONS.length : 'Pregunta';
      renderQuestion();
    }
  }

  function navigateTo(view, params, skipHistory) {
    saveCurrentAnswerNow();
    currentView = view;
    if (view === 'section' && params && params.sectionId) {
      currentSectionId = params.sectionId;
    } else if (view === 'question' && params && params.questionId) {
      currentQuestionId = params.questionId;
      var q = QUESTION_BY_ID[currentQuestionId];
      if (q) currentSectionId = q.sectionId;
    }

    if (!skipHistory && window.history && window.history.pushState) {
      window.history.pushState(
        {
          view: currentView,
          sectionId: currentSectionId,
          questionId: currentQuestionId,
        },
        ''
      );
    }

    updateViewVisibility();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  window.addEventListener('popstate', function (event) {
    saveCurrentAnswerNow();
    var st = event.state;
    if (!st || !st.view) {
      currentView = 'home';
      updateViewVisibility();
      return;
    }
    currentView = st.view;
    currentSectionId = st.sectionId || null;
    currentQuestionId = st.questionId || null;
    updateViewVisibility();
  });

  // Modals
  function openModal(id) {
    var modal = $(id);
    if (modal) modal.classList.remove('hidden');
  }

  function closeModal(id) {
    var modal = $(id);
    if (modal) modal.classList.add('hidden');
  }

  document.querySelectorAll('[data-close-modal]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      closeModal(btn.getAttribute('data-close-modal'));
    });
  });

  document.querySelectorAll('.modal-backdrop').forEach(function (backdrop) {
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop && backdrop.id !== 'modal-onboarding') {
        closeModal(backdrop.id);
      }
    });
  });

  // Confirmation Dialog helper
  var confirmCallback = null;
  var confirmExpectedWord = null;

  function openConfirmDialog(opts) {
    els.confirmTitle.textContent = opts.title || '¿Estás segura?';
    els.confirmDesc.textContent = opts.desc || '';
    els.btnConfirmOk.textContent = opts.okText || 'Confirmar';
    confirmExpectedWord = opts.requireWord || null;
    confirmCallback = opts.onConfirm || null;

    if (confirmExpectedWord) {
      els.confirmExtraWrap.classList.remove('hidden');
      els.confirmExtraLabel.textContent = 'Escribe ' + confirmExpectedWord + ' para confirmar:';
      els.confirmExtraInput.value = '';
    } else {
      els.confirmExtraWrap.classList.add('hidden');
    }

    openModal('modal-confirm');
  }

  els.btnConfirmCancel.addEventListener('click', function () {
    confirmCallback = null;
    closeModal('modal-confirm');
  });

  els.btnConfirmOk.addEventListener('click', function () {
    if (confirmExpectedWord) {
      if (els.confirmExtraInput.value.trim().toUpperCase() !== confirmExpectedWord) {
        showToast('Escribe ' + confirmExpectedWord + ' exactamente para continuar.');
        return;
      }
    }
    var cb = confirmCallback;
    confirmCallback = null;
    closeModal('modal-confirm');
    if (typeof cb === 'function') cb();
  });

  // PIN Lock Logic
  function updatePinDots() {
    var dots = els.pinDots.querySelectorAll('span');
    dots.forEach(function (dot, idx) {
      dot.classList.toggle('filled', idx < pinBuffer.length);
    });
  }

  function showPinLock() {
    if (!(state.pin.enabled && state.pin.hash)) return;
    isLocked = true;
    pinBuffer = '';
    updatePinDots();
    els.pinErrorMsg.classList.add('hidden');
    var namePart = state.userName.trim() ? 'Hola, ' + state.userName.trim() + '. ' : '';
    els.pinLockSubtitle.textContent = namePart + 'Ingresa tu PIN de 4 dígitos para continuar';
    els.pinLockOverlay.classList.remove('hidden');
  }

  function unlockWithBuffer() {
    var hashed = sha256Hex('sw_pin_' + pinBuffer);
    if (hashed === state.pin.hash) {
      isLocked = false;
      pinBuffer = '';
      updatePinDots();
      els.pinErrorMsg.classList.add('hidden');
      els.pinLockOverlay.classList.add('hidden');
    } else {
      pinBuffer = '';
      updatePinDots();
      els.pinErrorMsg.classList.remove('hidden');
    }
  }

  els.pinKeypad.addEventListener('click', function (e) {
    var btn = e.target.closest('.pin-key');
    if (!btn) return;
    var digit = btn.getAttribute('data-digit');
    if (digit !== null) {
      if (pinBuffer.length < 4) {
        pinBuffer += digit;
        els.pinErrorMsg.classList.add('hidden');
        updatePinDots();
        if (pinBuffer.length === 4) {
          setTimeout(unlockWithBuffer, 110);
        }
      }
    }
  });

  els.btnPinBackspace.addEventListener('click', function () {
    if (pinBuffer.length > 0) {
      pinBuffer = pinBuffer.slice(0, -1);
      updatePinDots();
    }
  });

  els.btnPinForgot.addEventListener('click', function () {
    openConfirmDialog({
      title: '¿Olvidaste tu PIN?',
      desc: 'Como tus datos son 100% privados y no existen en ningún servidor, no es posible recuperar el PIN. Si continúas, se borrarán las respuestas guardadas en este dispositivo para restablecer el acceso.',
      okText: 'Restablecer todo',
      requireWord: 'BORRAR',
      onConfirm: function () {
        state = defaultState();
        state.onboardingDone = true;
        persistState();
        isLocked = false;
        els.pinLockOverlay.classList.add('hidden');
        applyTheme();
        navigateTo('home');
        showToast('Se restableció la aplicación.');
      },
    });
  });

  // Export & Share Modal
  function getSelectedExportScope() {
    var checked = document.querySelector('input[name="export-scope"]:checked');
    return checked ? checked.value : 'answered';
  }

  function openExportModal() {
    saveCurrentAnswerNow();
    var stats = getStats();
    els.exportCountAnswered.textContent = stats.answered + ' pregunta(s)';
    els.exportCountFlagged.textContent = stats.flagged + ' pregunta(s)';

    var answeredRadio = document.querySelector('input[name="export-scope"][value="answered"]');
    var allRadio = document.querySelector('input[name="export-scope"][value="all"]');
    if (stats.answered > 0 && answeredRadio) {
      answeredRadio.checked = true;
    } else if (allRadio) {
      allRadio.checked = true;
    }

    openModal('modal-export');
  }

  function getFilteredQuestionsForScope(scope) {
    var groups = [];
    DATA.sections.forEach(function (sec) {
      var items = [];
      sec.questions.forEach(function (q) {
        var entry = getAnswerEntry(q.id);
        var hasAns = entry.text && entry.text.trim().length > 0;
        var include =
          scope === 'all' ||
          (scope === 'answered' && hasAns) ||
          (scope === 'flagged' && entry.flagged);
        if (include) {
          items.push({ question: q, entry: entry });
        }
      });
      if (items.length > 0) {
        groups.push({ section: sec, items: items });
      }
    });
    return groups;
  }

  function buildPrintDocument(scope) {
    var groups = getFilteredQuestionsForScope(scope);
    var stats = getStats();
    var root = els.printDocument;
    root.innerHTML = '';

    var header = document.createElement('div');
    header.className = 'print-header';
    var h1 = document.createElement('h1');
    h1.textContent = 'Shadow Work — Mis Reflexiones';
    header.appendChild(h1);

    var m1 = document.createElement('p');
    m1.className = 'print-meta';
    m1.textContent =
      (state.userName.trim() ? 'Participante: ' + state.userName.trim() + ' · ' : '') +
      'Fecha: ' +
      new Date().toLocaleDateString('es-ES', { year: 'numeric', month: 'long', day: 'numeric' });
    header.appendChild(m1);

    var m2 = document.createElement('p');
    m2.className = 'print-meta';
    m2.textContent =
      DATA.meta.specialist + ' · ' + DATA.meta.organization + ' · ' + stats.answered + ' de ' + stats.total + ' respondidas';
    header.appendChild(m2);

    root.appendChild(header);

    if (groups.length === 0) {
      var emptyP = document.createElement('p');
      emptyP.textContent = 'No hay preguntas que coincidan con el filtro elegido.';
      root.appendChild(emptyP);
      return;
    }

    groups.forEach(function (g) {
      var secDiv = document.createElement('div');
      secDiv.className = 'print-section';

      var secTitle = document.createElement('h2');
      secTitle.className = 'print-section-title';
      secTitle.textContent =
        'Bloque ' + g.section.number + ': ' + g.section.title + (g.section.subtitle ? ' (' + g.section.subtitle + ')' : '');
      secDiv.appendChild(secTitle);

      g.items.forEach(function (item) {
        var qa = document.createElement('div');
        qa.className = 'print-qa';

        var qP = document.createElement('p');
        qP.className = 'print-q';
        qP.textContent = item.question.number + '. ' + item.question.text;
        qa.appendChild(qP);

        if (item.entry.flagged) {
          var flP = document.createElement('p');
          flP.className = 'print-flag';
          flP.textContent = '[Marcada para comentar en sesión]';
          qa.appendChild(flP);
        }

        var aP = document.createElement('p');
        var ans = (item.entry.text || '').trim();
        aP.className = 'print-a' + (ans ? '' : ' empty');
        aP.textContent = ans || '(Sin respuesta escrita aún)';
        qa.appendChild(aP);

        secDiv.appendChild(qa);
      });

      root.appendChild(secDiv);
    });
  }

  function buildPlainTextExport(scope) {
    var groups = getFilteredQuestionsForScope(scope);
    var lines = [];
    lines.push('SHADOW WORK — MIS REFLEXIONES');
    if (state.userName.trim()) {
      lines.push('Participante: ' + state.userName.trim());
    }
    lines.push('Especialista: ' + DATA.meta.specialist + ' (' + DATA.meta.organization + ')');
    lines.push('Fecha: ' + new Date().toLocaleDateString('es-ES'));
    lines.push('');

    if (groups.length === 0) {
      lines.push('Aún no hay preguntas que coincidan con el filtro seleccionado.');
      return lines.join('\n');
    }

    groups.forEach(function (g) {
      lines.push('=== BLOQUE ' + g.section.number + ': ' + g.section.title.toUpperCase() + ' ===');
      lines.push('');
      g.items.forEach(function (item) {
        lines.push(item.question.number + '. ' + item.question.text);
        if (item.entry.flagged) {
          lines.push('[Marcada para comentar en sesión]');
        }
        var ans = (item.entry.text || '').trim();
        lines.push(ans || '(Sin respuesta escrita aún)');
        lines.push('');
      });
    });
    return lines.join('\n');
  }

  els.btnExportPdf.addEventListener('click', async function () {
    var scope = getSelectedExportScope();
    if (!window.ShadowWorkPDF) {
      showToast('No se encontró el módulo PDF.');
      return;
    }
    try {
      var res = await window.ShadowWorkPDF.shareOrDownloadPDF({
        data: DATA,
        answers: state.answers,
        userName: state.userName,
        scope: scope,
      });
      closeModal('modal-export');
      if (res.method === 'download') {
        showToast('PDF descargado (' + res.result.pageCount + ' pág.).');
      } else if (res.method === 'share') {
        showToast('PDF listo para compartir.');
      }
    } catch (err) {
      console.error(err);
      showToast('Hubo un problema al generar el PDF.');
    }
  });

  els.btnExportPrint.addEventListener('click', function () {
    var scope = getSelectedExportScope();
    buildPrintDocument(scope);
    closeModal('modal-export');
    setTimeout(function () {
      window.print();
    }, 120);
  });

  els.btnExportCopy.addEventListener('click', async function () {
    var scope = getSelectedExportScope();
    var text = buildPlainTextExport(scope);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        var helper = document.createElement('textarea');
        helper.value = text;
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        document.execCommand('copy');
        document.body.removeChild(helper);
      }
      closeModal('modal-export');
      showToast('Respuestas copiadas al portapapeles.');
    } catch (_err) {
      showToast('No se pudo copiar automáticamente.');
    }
  });

  // Settings Modal
  function syncSettingsUI() {
    els.settingsNameInput.value = state.userName;
    applyTheme();
    els.togglePinEnabled.checked = Boolean(state.pin.enabled && state.pin.hash);
    els.pinConfigPanel.classList.toggle('hidden', !els.togglePinEnabled.checked);
    els.togglePinAutolock.checked = Boolean(state.pin.autoLock);
    els.pinInput1.value = '';
    els.pinInput2.value = '';
  }

  els.btnOpenSettings.addEventListener('click', function () {
    saveCurrentAnswerNow();
    syncSettingsUI();
    openModal('modal-settings');
  });

  els.settingsNameInput.addEventListener('input', function () {
    state.userName = els.settingsNameInput.value;
    persistState();
    if (currentView === 'home') renderHome();
  });

  els.themeSegmented.addEventListener('click', function (e) {
    var btn = e.target.closest('.seg-btn');
    if (!btn) return;
    state.theme = btn.getAttribute('data-theme-value') || 'auto';
    persistState();
    applyTheme();
  });

  els.togglePinEnabled.addEventListener('change', function () {
    var wantEnable = els.togglePinEnabled.checked;
    if (wantEnable) {
      els.pinConfigPanel.classList.remove('hidden');
      if (!state.pin.hash) {
        showToast('Ingresa un PIN de 4 números y toca Guardar PIN.');
      } else {
        state.pin.enabled = true;
        persistState();
        updateViewVisibility();
      }
    } else {
      state.pin.enabled = false;
      persistState();
      els.pinConfigPanel.classList.add('hidden');
      updateViewVisibility();
      showToast('Bloqueo con PIN desactivado.');
    }
  });

  els.togglePinAutolock.addEventListener('change', function () {
    state.pin.autoLock = els.togglePinAutolock.checked;
    persistState();
  });

  els.btnSavePin.addEventListener('click', function () {
    var p1 = els.pinInput1.value.trim();
    var p2 = els.pinInput2.value.trim();
    if (!/^\d{4}$/.test(p1)) {
      showToast('El PIN debe tener exactamente 4 números.');
      return;
    }
    if (p1 !== p2) {
      showToast('Los dos PIN no coinciden.');
      return;
    }
    state.pin.hash = sha256Hex('sw_pin_' + p1);
    state.pin.enabled = true;
    state.pin.autoLock = els.togglePinAutolock.checked;
    persistState();
    els.pinInput1.value = '';
    els.pinInput2.value = '';
    updateViewVisibility();
    showToast('PIN guardado correctamente.');
  });

  // Backup Export & Import
  els.btnBackupExport.addEventListener('click', async function () {
    saveCurrentAnswerNow();
    var payload = {
      app: 'ShadowWork',
      version: 1,
      exportedAt: new Date().toISOString(),
      userName: state.userName,
      theme: state.theme,
      answers: state.answers,
    };
    var jsonStr = JSON.stringify(payload, null, 2);
    var filename = 'respaldo_shadow_work_' + new Date().toISOString().slice(0, 10) + '.json';
    var blob = new Blob([jsonStr], { type: 'application/json' });

    if (
      typeof File !== 'undefined' &&
      navigator.share &&
      navigator.canShare
    ) {
      try {
        var file = new File([blob], filename, { type: 'application/json' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: 'Respaldo Shadow Work',
          });
          showToast('Respaldo listo.');
          return;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }

    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1000);
    showToast('Respaldo descargado.');
  });

  els.btnBackupImport.addEventListener('click', function () {
    els.backupFileInput.value = '';
    els.backupFileInput.click();
  });

  els.backupFileInput.addEventListener('change', function () {
    var file = els.backupFileInput.files && els.backupFileInput.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(String(reader.result || ''));
        if (!data || data.app !== 'ShadowWork' || !data.answers || typeof data.answers !== 'object') {
          showToast('El archivo no es un respaldo válido de Shadow Work.');
          return;
        }
        var count = 0;
        Object.keys(data.answers).forEach(function (qId) {
          if (QUESTION_BY_ID[qId] && data.answers[qId] && (data.answers[qId].text || '').trim()) {
            count++;
          }
        });

        openConfirmDialog({
          title: 'Restaurar respaldo',
          desc:
            'Este respaldo contiene ' +
            count +
            ' respuesta(s) escrita(s). Al restaurarlo se reemplazarán las respuestas actuales en este dispositivo.',
          okText: 'Sí, restaurar',
          onConfirm: function () {
            if (typeof data.userName === 'string') state.userName = data.userName;
            var cleanAnswers = {};
            Object.keys(data.answers).forEach(function (qId) {
              if (QUESTION_BY_ID[qId] && data.answers[qId]) {
                cleanAnswers[qId] = {
                  text: typeof data.answers[qId].text === 'string' ? data.answers[qId].text : '',
                  flagged: Boolean(data.answers[qId].flagged),
                  updatedAt: data.answers[qId].updatedAt || null,
                };
              }
            });
            state.answers = cleanAnswers;
            persistState();
            syncSettingsUI();
            closeModal('modal-settings');
            navigateTo('home');
            showToast('Respaldo restaurado (' + count + ' respuestas).');
          },
        });
      } catch (_err) {
        showToast('No se pudo leer el archivo JSON.');
      }
    };
    reader.readAsText(file);
  });

  // Reset all answers
  els.btnResetAll.addEventListener('click', function () {
    openConfirmDialog({
      title: 'Borrar todas las respuestas',
      desc: 'Esta acción eliminará permanentemente todo lo que has escrito en este dispositivo.',
      okText: 'Borrar todo',
      requireWord: 'BORRAR',
      onConfirm: function () {
        state.answers = {};
        state.lastQuestionId = null;
        persistState();
        closeModal('modal-settings');
        navigateTo('home');
        showToast('Se borraron todas las respuestas.');
      },
    });
  });

  // Event Listeners
  els.btnBack.addEventListener('click', function () {
    saveCurrentAnswerNow();
    if (currentView === 'question') {
      navigateTo('section', { sectionId: currentSectionId });
    } else if (currentView === 'section') {
      navigateTo('home');
    }
  });

  els.btnHomeBrand.addEventListener('click', function () {
    if (currentView !== 'home') {
      navigateTo('home');
    }
  });

  els.btnLockNow.addEventListener('click', function () {
    saveCurrentAnswerNow();
    showPinLock();
  });

  els.btnOpenExport.addEventListener('click', openExportModal);

  els.btnContinue.addEventListener('click', function () {
    if (state.lastQuestionId && QUESTION_BY_ID[state.lastQuestionId]) {
      navigateTo('question', { questionId: state.lastQuestionId });
    }
  });

  els.answerTextarea.addEventListener('input', function () {
    autoResizeTextarea();
    els.saveIndicator.classList.add('saving');
    els.saveStatusText.textContent = 'Guardando…';
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(saveCurrentAnswerNow, 250);
  });

  els.answerTextarea.addEventListener('blur', saveCurrentAnswerNow);

  els.btnToggleFlag.addEventListener('click', function () {
    if (!currentQuestionId) return;
    saveCurrentAnswerNow();
    var entry = getAnswerEntry(currentQuestionId);
    var nextFlag = !entry.flagged;
    state.answers[currentQuestionId] = {
      text: entry.text || '',
      flagged: nextFlag,
      updatedAt: entry.updatedAt || new Date().toISOString(),
    };
    persistState();
    els.btnToggleFlag.setAttribute('aria-pressed', nextFlag ? 'true' : 'false');
    showToast(nextFlag ? 'Marcada para comentar en sesión.' : 'Marca quitada.');
  });

  els.btnPrevQuestion.addEventListener('click', function () {
    var q = QUESTION_BY_ID[currentQuestionId];
    if (!q || q.globalIndex === 0) return;
    var prevQ = ALL_QUESTIONS[q.globalIndex - 1];
    navigateTo('question', { questionId: prevQ.id });
  });

  els.btnNextQuestion.addEventListener('click', function () {
    var q = QUESTION_BY_ID[currentQuestionId];
    if (!q) return;
    if (q.globalIndex < ALL_QUESTIONS.length - 1) {
      var nextQ = ALL_QUESTIONS[q.globalIndex + 1];
      navigateTo('question', { questionId: nextQ.id });
    } else {
      navigateTo('section', { sectionId: q.sectionId });
      showToast('Has llegado al final de las preguntas.');
    }
  });

  // Onboarding
  function finishOnboarding(withName) {
    if (withName) {
      state.userName = els.onboardingNameInput.value.trim();
    }
    state.onboardingDone = true;
    persistState();
    closeModal('modal-onboarding');
    renderHome();
  }

  els.btnOnboardingStart.addEventListener('click', function () {
    finishOnboarding(true);
  });

  els.btnOnboardingSkip.addEventListener('click', function () {
    finishOnboarding(false);
  });

  // Lifecycle safety for iOS Safari
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') {
      saveCurrentAnswerNow();
      if (state.pin.enabled && state.pin.hash && state.pin.autoLock && !isLocked) {
        showPinLock();
      }
    }
  });

  window.addEventListener('pagehide', saveCurrentAnswerNow);

  // Register Service Worker
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () {
        // Ignore if running in an unsupported context
      });
    });
  }

  // Initial Boot
  applyTheme();
  if (window.history && window.history.replaceState) {
    window.history.replaceState({ view: 'home', sectionId: null, questionId: null }, '');
  }
  updateViewVisibility();

  if (isLocked) {
    showPinLock();
  } else if (!state.onboardingDone) {
    openModal('modal-onboarding');
  }
})();
