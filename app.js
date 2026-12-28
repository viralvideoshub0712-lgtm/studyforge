/* =========================================================
   StudyForge — Flashcards, Spaced Repetition & Quiz Trainer
   Zero-dependency local-first web app (localStorage)
   ========================================================= */

(() => {
  "use strict";

  const STORAGE_KEY = "studyforge_state_v1";
  const DAY_MS = 86400000;

  function uid() {
    return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
  }

  function makeCard(front, back) {
    return { id: uid(), front, back, intervalDays: 0, ease: 2.5, reps: 0, dueAt: 0 };
  }

  function defaultState() {
    return {
      theme: "dark",
      reviewedToday: 0,
      decks: [
        {
          id: "d-js",
          title: "JavaScript Essentials",
          emoji: "⚡",
          description: "Core language concepts, async patterns, and array methods.",
          cards: [
            makeCard("What does `Array.prototype.map()` return?", "A new array populated with the results of calling a function on every element."),
            makeCard("What is the difference between `let` and `const`?", "`let` allows reassignment; `const` prevents reassignment of the binding."),
            makeCard("What does `async/await` compile down to conceptually?", "Syntactic sugar built on top of JavaScript Promises."),
            makeCard("What is a closure in JavaScript?", "A function bundled together with references to its lexical surrounding scope."),
            makeCard("What does `===` check that `==` does not?", "Both value equality and type equality (strict equality).")
          ]
        },
        {
          id: "d-web",
          title: "HTML & CSS Layout",
          emoji: "🎨",
          description: "Flexbox, Grid, semantics, and responsive design fundamentals.",
          cards: [
            makeCard("Which CSS property controls spacing between Grid tracks?", "`gap` (or `row-gap` / `column-gap`)."),
            makeCard("What does `box-sizing: border-box` do?", "Includes padding and border inside the element's declared width and height."),
            makeCard("In Flexbox, what centers items along the main axis?", "`justify-content: center`."),
            makeCard("Which HTML tag defines the main navigation links?", "`<nav>`.")
          ]
        },
        {
          id: "d-sql",
          title: "SQL Quick Review",
          emoji: "🗄️",
          description: "Essential queries, joins, and aggregation keywords.",
          cards: [
            makeCard("Which clause filters grouped rows after `GROUP BY`?", "`HAVING`."),
            makeCard("What does `LEFT JOIN` return?", "All rows from the left table and matching rows from the right table (NULL if unmatched)."),
            makeCard("Which keyword removes duplicate rows from results?", "`DISTINCT`."),
            makeCard("What command deletes rows from a table without dropping it?", "`DELETE FROM table_name WHERE ...`.")
          ]
        }
      ]
    };
  }

  let state = loadState();
  let currentView = "decks";
  let studyDeckId = state.decks[0]?.id || "";
  let studyQueue = [];
  let practiceAll = false;
  let currentCard = null;
  let quizState = null;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const p = JSON.parse(raw);
      return {
        theme: p.theme || "dark",
        reviewedToday: Number(p.reviewedToday) || 0,
        decks: Array.isArray(p.decks) ? p.decks : []
      };
    } catch {
      return defaultState();
    }
  }

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { showToast("Unable to save locally"); }
  }

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(msg) {
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    $("#toast-container").appendChild(el);
    setTimeout(() => el.remove(), 2500);
  }

  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.theme);
    const isDark = state.theme === "dark";
    $("#theme-icon").textContent = isDark ? "☀️" : "🌙";
    $("#theme-label").textContent = isDark ? "Light mode" : "Dark mode";
  }

  function dueCards(deck) {
    const now = Date.now();
    return (deck.cards || []).filter((c) => !c.dueAt || c.dueAt <= now);
  }

  function nextInterval(card, rating) {
    let ease = card.ease || 2.5;
    let iv = card.intervalDays || 0;
    if (rating === 1) return { intervalDays: 0, ease: Math.max(1.3, ease - 0.2), dueAt: Date.now() + 60000, label: "1m" };
    if (rating === 2) {
      iv = iv === 0 ? 0.5 : Math.max(1, Math.round(iv * 1.2));
      ease = Math.max(1.3, ease - 0.15);
    } else if (rating === 3) {
      iv = iv === 0 ? 1 : iv < 3 ? 3 : Math.round(iv * ease);
    } else {
      iv = iv === 0 ? 4 : Math.round(iv * ease * 1.3);
      ease = ease + 0.15;
    }
    const label = iv < 1 ? `${Math.round(iv * 24)}h` : `${iv}d`;
    return { intervalDays: iv, ease, dueAt: Date.now() + iv * DAY_MS, label };
  }

  function updateStats() {
    const totalCards = state.decks.reduce((s, d) => s + (d.cards || []).length, 0);
    const totalDue = state.decks.reduce((s, d) => s + dueCards(d).length, 0);
    const totalMastered = state.decks.reduce((s, d) => s + (d.cards || []).filter((c) => (c.intervalDays || 0) >= 7).length, 0);

    $("#nav-due-badge").textContent = totalDue;
    $("#sidebar-reviewed").textContent = state.reviewedToday;
    $("#kpi-decks").textContent = state.decks.length;
    $("#kpi-cards").textContent = totalCards;
    $("#kpi-due").textContent = totalDue;
    $("#kpi-mastered").textContent = totalMastered;
  }

  function renderDecks() {
    updateStats();
    const grid = $("#decks-grid");
    if (!state.decks.length) {
      grid.innerHTML = `<div class="card empty-state" style="grid-column:1/-1;">No decks yet. Click "+ New Deck" to create one!</div>`;
      return;
    }

    grid.innerHTML = state.decks
      .map((d) => {
        const total = (d.cards || []).length;
        const due = dueCards(d).length;
        const mastered = (d.cards || []).filter((c) => (c.intervalDays || 0) >= 7).length;
        const pct = total ? Math.round((mastered / total) * 100) : 0;
        return `
          <article class="deck-card">
            <div class="deck-top">
              <span class="deck-emoji">${esc(d.emoji || "📘")}</span>
              <span class="pill">${due} due</span>
            </div>
            <h3 class="deck-title">${esc(d.title)}</h3>
            <p class="deck-desc">${esc(d.description || "")}</p>
            <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
            <div class="deck-meta">
              <span>${total} card${total === 1 ? "" : "s"}</span>
              <span>${pct}% mastered</span>
            </div>
            <div class="deck-actions">
              <button class="btn btn-primary btn-sm" data-study="${esc(d.id)}" type="button">Study</button>
              <button class="btn btn-secondary btn-sm" data-quiz="${esc(d.id)}" type="button">Quiz</button>
              <button class="btn btn-ghost btn-sm" data-manage="${esc(d.id)}" type="button" style="margin-left:auto;">Manage</button>
            </div>
          </article>
        `;
      })
      .join("");

    grid.querySelectorAll("[data-study]").forEach((b) => b.addEventListener("click", () => {
      studyDeckId = b.dataset.study;
      practiceAll = false;
      switchView("study");
    }));
    grid.querySelectorAll("[data-quiz]").forEach((b) => b.addEventListener("click", () => {
      studyDeckId = b.dataset.quiz;
      switchView("quiz");
      startQuiz();
    }));
    grid.querySelectorAll("[data-manage]").forEach((b) => b.addEventListener("click", () => openDeckModal(b.dataset.manage)));
  }

  function populateDeckSelect(selId) {
    const sel = $(selId);
    sel.innerHTML = state.decks.map((d) => `<option value="${esc(d.id)}">${esc(d.emoji)} ${esc(d.title)}</option>`).join("");
    if (studyDeckId && state.decks.some((d) => d.id === studyDeckId)) sel.value = studyDeckId;
    else if (state.decks[0]) { studyDeckId = state.decks[0].id; sel.value = studyDeckId; }
  }

  function loadStudyQueue() {
    populateDeckSelect("#study-deck-select");
    const deck = state.decks.find((d) => d.id === studyDeckId);
    if (!deck) { studyQueue = []; showNextStudyCard(); return; }
    studyQueue = practiceAll ? (deck.cards || []).slice() : dueCards(deck);
    showNextStudyCard();
  }

  function showNextStudyCard() {
    $("#flashcard").classList.remove("flipped");
    $("#rate-bar").hidden = true;
    $("#study-remaining").textContent = `${studyQueue.length} remaining`;

    if (!studyQueue.length) {
      currentCard = null;
      $("#flashcard-scene").hidden = true;
      $("#study-done").hidden = false;
      return;
    }

    currentCard = studyQueue[0];
    $("#flashcard-scene").hidden = false;
    $("#study-done").hidden = true;
    $("#card-front").textContent = currentCard.front;
    $("#card-back").textContent = currentCard.back;

    [1, 2, 3, 4].forEach((r) => {
      $("#int-" + r).textContent = nextInterval(currentCard, r).label;
    });
  }

  function rateCurrentCard(rating) {
    if (!currentCard) return;
    const res = nextInterval(currentCard, rating);
    currentCard.intervalDays = res.intervalDays;
    currentCard.ease = res.ease;
    currentCard.dueAt = res.dueAt;
    currentCard.reps = (currentCard.reps || 0) + 1;
    state.reviewedToday = (state.reviewedToday || 0) + 1;

    studyQueue.shift();
    if (rating === 1) studyQueue.push(currentCard);
    saveState();
    updateStats();
    showNextStudyCard();
  }

  // Quiz Mode
  function startQuiz() {
    populateDeckSelect("#quiz-deck-select");
    const deck = state.decks.find((d) => d.id === $("#quiz-deck-select").value);
    if (!deck || (deck.cards || []).length < 2) {
      $("#quiz-box").innerHTML = `<div class="quiz-empty">Add at least 2 cards to this deck to run a multiple-choice quiz.</div>`;
      return;
    }
    quizState = {
      deck,
      questions: deck.cards.slice().sort(() => Math.random() - 0.5),
      index: 0,
      score: 0
    };
    renderQuizQuestion();
  }

  function renderQuizQuestion() {
    const box = $("#quiz-box");
    if (!quizState || quizState.index >= quizState.questions.length) {
      const total = quizState?.questions.length || 0;
      const pct = total ? Math.round((quizState.score / total) * 100) : 0;
      box.innerHTML = `
        <div class="quiz-empty">
          <h3>Quiz Complete!</h3>
          <p style="font-size:1.3rem;font-weight:700;color:var(--accent);">${quizState.score} / ${total} (${pct}%)</p>
          <button class="btn btn-primary btn-sm" id="retry-quiz-btn" type="button">Try Again</button>
        </div>
      `;
      $("#retry-quiz-btn").addEventListener("click", startQuiz);
      return;
    }

    const q = quizState.questions[quizState.index];
    const distractors = quizState.deck.cards
      .filter((c) => c.id !== q.id)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3)
      .map((c) => c.back);
    const options = [q.back, ...distractors].sort(() => Math.random() - 0.5);

    box.innerHTML = `
      <div class="card-header-row">
        <span class="pill">Question ${quizState.index + 1} / ${quizState.questions.length}</span>
        <span class="pill">Score: ${quizState.score}</span>
      </div>
      <div class="quiz-q">${esc(q.front)}</div>
      <div class="quiz-options">
        ${options.map((o) => `<button class="quiz-opt" data-ans="${esc(o)}" type="button">${esc(o)}</button>`).join("")}
      </div>
    `;

    box.querySelectorAll(".quiz-opt").forEach((btn) => {
      btn.addEventListener("click", () => {
        const picked = btn.dataset.ans;
        const isCorrect = picked === q.back;
        if (isCorrect) quizState.score++;
        box.querySelectorAll(".quiz-opt").forEach((b) => {
          b.disabled = true;
          if (b.dataset.ans === q.back) b.classList.add("correct");
          else if (b === btn && !isCorrect) b.classList.add("wrong");
        });
        setTimeout(() => {
          quizState.index++;
          renderQuizQuestion();
        }, 900);
      });
    });
  }

  // Deck Modal
  function openDeckModal(id = null) {
    const d = id ? state.decks.find((x) => x.id === id) : null;
    $("#deck-modal-title").textContent = d ? `Manage: ${d.title}` : "New Deck";
    $("#deck-id").value = d ? d.id : "";
    $("#deck-title").value = d ? d.title : "";
    $("#deck-emoji").value = d ? d.emoji || "📘" : "📘";
    $("#deck-desc").value = d ? d.description || "" : "";
    $("#deck-delete-btn").hidden = !d;
    $("#cards-manager").hidden = !d;
    if (d) renderDeckCardsList(d);
    $("#deck-modal").hidden = false;
  }

  function renderDeckCardsList(deck) {
    const list = $("#deck-cards-list");
    list.innerHTML = (deck.cards || [])
      .map((c) => `
        <div class="deck-card-row">
          <div style="flex:1;"><strong>${esc(c.front)}</strong><div style="color:var(--text-dim);font-size:0.78rem;">${esc(c.back)}</div></div>
          <button class="icon-btn" data-del-card="${esc(c.id)}" type="button">×</button>
        </div>
      `)
      .join("");
    list.querySelectorAll("[data-del-card]").forEach((btn) => {
      btn.addEventListener("click", () => {
        deck.cards = deck.cards.filter((c) => c.id !== btn.dataset.delCard);
        saveState();
        renderDeckCardsList(deck);
        renderDecks();
      });
    });
  }

  function switchView(view) {
    currentView = view;
    $$(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
    $$(".view").forEach((s) => s.classList.toggle("active", s.id === `view-${view}`));
    const meta = {
      decks: ["Your Decks", "Master any subject with SM-2 spaced repetition and quick quizzes."],
      study: ["Study Mode", "Flip cards and rate recall to schedule optimal review intervals."],
      quiz: ["Quiz Trainer", "Test yourself with randomized multiple-choice questions."],
      settings: ["Settings", "Theme preferences and local JSON deck backups."]
    };
    $("#page-title").textContent = meta[view][0];
    $("#page-subtitle").textContent = meta[view][1];
    if (view === "decks") renderDecks();
    if (view === "study") loadStudyQueue();
    if (view === "quiz") populateDeckSelect("#quiz-deck-select");
  }

  function init() {
    $$(".nav-item").forEach((b) => b.addEventListener("click", () => switchView(b.dataset.view)));
    $("#theme-toggle").addEventListener("click", () => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      saveState();
      applyTheme();
    });

    $("#new-deck-btn").addEventListener("click", () => openDeckModal());
    $("#study-deck-select").addEventListener("change", (e) => {
      studyDeckId = e.target.value;
      practiceAll = false;
      loadStudyQueue();
    });
    $("#practice-all-btn").addEventListener("click", () => {
      practiceAll = true;
      loadStudyQueue();
    });
    $("#flashcard-scene").addEventListener("click", () => {
      $("#flashcard").classList.toggle("flipped");
      $("#rate-bar").hidden = !$("#flashcard").classList.contains("flipped");
    });
    $$("[data-rate]").forEach((btn) => btn.addEventListener("click", () => rateCurrentCard(Number(btn.dataset.rate))));

    $("#start-quiz-btn").addEventListener("click", startQuiz);

    // Modal
    $("#deck-modal-close").addEventListener("click", () => { $("#deck-modal").hidden = true; });
    $("#deck-cancel-btn").addEventListener("click", () => { $("#deck-modal").hidden = true; });
    $("#deck-modal").addEventListener("click", (e) => { if (e.target.id === "deck-modal") $("#deck-modal").hidden = true; });
    $("#deck-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const id = $("#deck-id").value;
      const payload = {
        title: $("#deck-title").value.trim(),
        emoji: $("#deck-emoji").value.trim() || "📘",
        description: $("#deck-desc").value.trim()
      };
      if (id) {
        const d = state.decks.find((x) => x.id === id);
        if (d) Object.assign(d, payload);
        showToast("Deck updated");
      } else {
        const nd = { id: uid(), ...payload, cards: [] };
        state.decks.push(nd);
        showToast("Deck created! Add cards inside Manage.");
      }
      saveState();
      $("#deck-modal").hidden = true;
      renderDecks();
    });
    $("#deck-delete-btn").addEventListener("click", () => {
      const id = $("#deck-id").value;
      state.decks = state.decks.filter((x) => x.id !== id);
      saveState();
      $("#deck-modal").hidden = true;
      renderDecks();
      showToast("Deck deleted");
    });
    $("#add-card-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const deck = state.decks.find((x) => x.id === $("#deck-id").value);
      if (!deck) return;
      deck.cards.push(makeCard($("#new-front").value.trim(), $("#new-back").value.trim()));
      $("#new-front").value = "";
      $("#new-back").value = "";
      saveState();
      renderDeckCardsList(deck);
      renderDecks();
    });

    // Settings
    $("#export-json-btn").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "studyforge-decks.json";
      a.click();
      showToast("Decks exported");
    });
    $("#import-json-input").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const p = JSON.parse(String(reader.result));
          if (!Array.isArray(p.decks)) throw new Error("Invalid");
          state = { theme: p.theme || state.theme, reviewedToday: p.reviewedToday || 0, decks: p.decks };
          saveState();
          applyTheme();
          renderDecks();
          showToast("Decks imported!");
        } catch {
          showToast("Invalid JSON file");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    });
    $("#load-sample-btn").addEventListener("click", () => {
      if (!confirm("Replace decks with sample decks?")) return;
      state = defaultState();
      saveState();
      applyTheme();
      renderDecks();
      showToast("Sample decks loaded");
    });
    $("#clear-all-btn").addEventListener("click", () => {
      if (!confirm("Delete all decks and flashcards?")) return;
      state.decks = [];
      state.reviewedToday = 0;
      saveState();
      renderDecks();
      showToast("All data cleared");
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") $("#deck-modal").hidden = true;
      if (e.key === " " && currentView === "study" && currentCard && $("#deck-modal").hidden) {
        e.preventDefault();
        $("#flashcard").classList.toggle("flipped");
        $("#rate-bar").hidden = !$("#flashcard").classList.contains("flipped");
      }
    });

    applyTheme();
    renderDecks();
  }

  init();
})();
