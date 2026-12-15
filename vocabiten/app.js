// ==========================================
// 1. CONFIGURATION SUPABASE & LANGUES
// ==========================================
const SUPABASE_URL = "https://zugowxfbpbpcbqhznaeb.supabase.co";
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inp1Z293eGZicGJwY2JxaHpuYWViIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ4Njg0MjAsImV4cCI6MjEwMDQ0NDQyMH0.TUmghp2tmqWeXoK8x1P_wbC5ARMeMQ3Npw_AwN8dGb4';

const supabaseClient = (SUPABASE_URL.startsWith("https://") && !SUPABASE_URL.includes("TON_PROJET"))
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

const LANG_CONFIG = {
    it: {
        code: "it",
        table: "vocabit",
        wordColumn: "italian_word",
        speechLang: "it-IT",
        themeColor: "#009246",
        flagLeftClass: "bg-italia-green",
        flagRightClass: "bg-italia-red",
        accentTextClass: "text-italia-green",
        accentBgClass: "bg-italia-green",
        accentLightBgClass: "bg-italia-greenLight",
        borderClass: "border-italia-green/20",
        labelLang: "Italiano",
        labelExample: "Esempio",
        touchHint: "Toucher pour voir l'italien",
        emptyTitle: "Ottimo lavoro !",
        emptyDesc: "Tu as révisé tous les mots italiens prévus pour aujourd'hui.",
        statsTitle: "Statistiche — Italiano",
        sourceTag: "De Mauro",
        fallback: [
            { id: 1, italian_word: "abitudine", pos: "s.f.", french_translation: "habitude", example_sentence: "Leggere ogni sera è una buona abitudine.", leitner_score: 1, ok_count: 0, ko_count: 0, difficulty_score: 0 },
            { id: 2, italian_word: "sbagliare", pos: "v.intr.", french_translation: "se tromper", example_sentence: "Sbagliando s'impara sempre qualcosa di nuovo.", leitner_score: 1, ok_count: 1, ko_count: 4, difficulty_score: 80.00 }
        ]
    },
    en: {
        code: "en",
        table: "vocaben",
        wordColumn: "english_word",
        speechLang: "en-GB",
        themeColor: "#012169",
        flagLeftClass: "bg-uk-navy",
        flagRightClass: "bg-uk-red",
        accentTextClass: "text-uk-navy",
        accentBgClass: "bg-uk-navy",
        accentLightBgClass: "bg-uk-navyLight",
        borderClass: "border-uk-navy/20",
        labelLang: "English",
        labelExample: "Example",
        touchHint: "Toucher pour voir l'anglais",
        emptyTitle: "Well done!",
        emptyDesc: "Tu as révisé tous les mots anglais prévus pour aujourd'hui.",
        statsTitle: "Statistics — English",
        sourceTag: "Oxford 5000",
        fallback: [
            { id: 1, english_word: "accomplish", pos: "v. B2", french_translation: "accomplir, réaliser", example_sentence: "She worked hard to accomplish her goals.", leitner_score: 1, ok_count: 0, ko_count: 0, difficulty_score: 0 },
            { id: 2, english_word: "reluctant", pos: "adj. C1", french_translation: "réticent, peu disposé", example_sentence: "He was reluctant to admit his mistake.", leitner_score: 1, ok_count: 1, ko_count: 4, difficulty_score: 80.00 }
        ]
    }
};

// ==========================================
// 2. RÈGLES LEITNER (Jours par niveau 1 à 7)
// ==========================================
const LEITNER_INTERVALS = {
    1: 1,
    2: 2,
    3: 4,
    4: 7,
    5: 12,
    6: 25,
    7: 50
};

let currentLang = localStorage.getItem("vocab_active_lang") || "it";
if (!LANG_CONFIG[currentLang]) currentLang = "it";

let activeTab = "study"; // 'study' | 'deepen' | 'stats'

// État Réviser
let reviewQueue = [];
let currentIndex = 0;
let isFlipped = false;
let totalSessionCards = 0;

// État Approfondir (Mots critiques > 75% KO + Signet numérique)
let deepenQueue = [];
let deepenIndex = 0;
let isDeepenFlipped = false;

// ==========================================
// 3. INITIALISATION & SÉLECTEUR DE LANGUE
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
    setupLanguageSwitch();
    setupNavigation();
    setupCardInteractions();
    setupDeepenInteractions();
    applyLanguageTheme(currentLang);
    loadDueCards();
});

function setupLanguageSwitch() {
    document.getElementById("lang-btn-it").addEventListener("click", () => switchLanguage("it"));
    document.getElementById("lang-btn-en").addEventListener("click", () => switchLanguage("en"));
}

function switchLanguage(lang) {
    if (lang === currentLang) return;
    window.speechSynthesis?.cancel();
    currentLang = lang;
    localStorage.setItem("vocab_active_lang", lang);
    applyLanguageTheme(lang);

    if (activeTab === "study") {
        loadDueCards();
    } else if (activeTab === "deepen") {
        loadDeepenCards();
    } else if (activeTab === "stats") {
        loadDueCards();
        loadStatistics();
    }
}

function applyLanguageTheme(lang) {
    const cfg = LANG_CONFIG[lang];
    const btnIt = document.getElementById("lang-btn-it");
    const btnEn = document.getElementById("lang-btn-en");

    if (lang === "it") {
        btnIt.className = "px-3 py-1 rounded-lg text-xs font-bold transition-all bg-white text-italia-green shadow-sm";
        btnEn.className = "px-3 py-1 rounded-lg text-xs font-bold transition-all text-slate-500 hover:text-slate-800";
    } else {
        btnEn.className = "px-3 py-1 rounded-lg text-xs font-bold transition-all bg-white text-uk-navy shadow-sm";
        btnIt.className = "px-3 py-1 rounded-lg text-xs font-bold transition-all text-slate-500 hover:text-slate-800";
    }

    // Liseré tricolore & couleur barre d'état PWA
    document.getElementById("flag-left").className = `w-1/3 ${cfg.flagLeftClass} transition-colors duration-300`;
    document.getElementById("flag-right").className = `w-1/3 ${cfg.flagRightClass} transition-colors duration-300`;
    document.getElementById("meta-theme-color")?.setAttribute("content", cfg.themeColor);

    // Vue Réviser
    document.getElementById("session-progress").className = `${cfg.accentBgClass} h-full transition-all duration-300`;
    document.getElementById("loading-spinner").className = `animate-spin rounded-full h-10 w-10 border-b-2 ${lang === "it" ? "border-italia-green" : "border-uk-navy"} mx-auto mb-3`;
    document.getElementById("touch-hint").textContent = cfg.touchHint;
    document.getElementById("target-lang-badge").textContent = cfg.labelLang;
    document.getElementById("target-lang-badge").className = `text-xs font-semibold px-2.5 py-1 rounded-lg ${cfg.accentLightBgClass} ${cfg.accentTextClass}`;
    document.getElementById("word-target").className = `text-3xl font-bold ${cfg.accentTextClass} mb-1`;
    document.getElementById("example-label").textContent = cfg.labelExample;
    document.getElementById("card-back-face").className = `card-face card-back bg-white rounded-3xl p-6 shadow-lg shadow-slate-200/60 border-2 ${cfg.borderClass} flex flex-col justify-between`;
    document.getElementById("empty-title").textContent = cfg.emptyTitle;
    document.getElementById("empty-desc").textContent = cfg.emptyDesc;

    // Vue Approfondir
    document.getElementById("deepen-target-badge").textContent = cfg.labelLang;
    document.getElementById("deepen-target-badge").className = `text-xs font-semibold px-2.5 py-1 rounded-lg ${cfg.accentLightBgClass} ${cfg.accentTextClass}`;
    document.getElementById("deepen-word-target").className = `text-3xl font-bold ${cfg.accentTextClass} mb-1`;
    document.getElementById("deepen-example-label").textContent = cfg.labelExample;
    document.getElementById("deepen-back-face").className = `card-face card-back bg-white rounded-3xl p-6 shadow-lg shadow-slate-200/60 border-2 ${cfg.borderClass} flex flex-col justify-between`;

    // Vue Statistiques
    document.getElementById("stats-title").textContent = cfg.statsTitle;
    document.getElementById("stats-source-tag").textContent = cfg.sourceTag;

    updateNavColors();
}

function updateNavColors() {
    const cfg = LANG_CONFIG[currentLang];
    const navStudy = document.getElementById("nav-study");
    const navDeepen = document.getElementById("nav-deepen");
    const navStats = document.getElementById("nav-stats");

    const activeClass = `flex flex-col items-center justify-center py-1 ${cfg.accentTextClass} font-semibold`;
    const inactiveClass = "flex flex-col items-center justify-center py-1 text-slate-400 hover:text-slate-600 font-medium";

    navStudy.className = activeTab === "study" ? activeClass : inactiveClass;
    navDeepen.className = activeTab === "deepen" ? activeClass : inactiveClass;
    navStats.className = activeTab === "stats" ? activeClass : inactiveClass;
}

function setupNavigation() {
    const navStudy = document.getElementById("nav-study");
    const navDeepen = document.getElementById("nav-deepen");
    const navStats = document.getElementById("nav-stats");

    const viewStudy = document.getElementById("view-study");
    const viewDeepen = document.getElementById("view-deepen");
    const viewStats = document.getElementById("view-stats");

    function showTab(tab) {
        activeTab = tab;
        window.speechSynthesis?.cancel();
        viewStudy.classList.toggle("hidden", tab !== "study");
        viewDeepen.classList.toggle("hidden", tab !== "deepen");
        viewStats.classList.toggle("hidden", tab !== "stats");
        updateNavColors();

        if (tab === "study") {
            updateDueBadge();
        } else if (tab === "deepen") {
            loadDeepenCards();
        } else if (tab === "stats") {
            loadStatistics();
        }
    }

    navStudy.addEventListener("click", () => showTab("study"));
    navDeepen.addEventListener("click", () => showTab("deepen"));
    navStats.addEventListener("click", () => showTab("stats"));
}

// ==========================================
// 4. VUE 1 : RÉVISER (LEITNER)
// ==========================================
async function loadDueCards(practiceExtra = false) {
    const cfg = LANG_CONFIG[currentLang];
    showLoading(true);
    const today = new Date().toISOString().split("T")[0];

    if (!supabaseClient) {
        reviewQueue = [...cfg.fallback];
        initSession();
        return;
    }

    let query = supabaseClient
        .from(cfg.table)
        .select("*");

    if (!practiceExtra) {
        query = query.lte("next_review_date", today);
    }

    const { data, error } = await query
        .order("leitner_score", { ascending: true })
        .order("difficulty_score", { ascending: false })
        .limit(30);

    if (error) {
        console.error("Erreur Supabase :", error);
        showLoading(false);
        return;
    }

    reviewQueue = data || [];
    initSession();
}

function initSession() {
    showLoading(false);
    currentIndex = 0;
    totalSessionCards = reviewQueue.length;
    updateDueBadge();
    renderCurrentCard();
}

function updateDueBadge() {
    const badge = document.getElementById("due-badge");
    if (activeTab === "deepen") {
        badge.textContent = deepenQueue.length > 0 ? `${deepenQueue.length} critiques` : "0 critique";
        return;
    }
    const remaining = Math.max(0, totalSessionCards - currentIndex);
    badge.textContent = remaining > 0 ? `${remaining} à réviser` : "À jour";
    
    const progressPct = totalSessionCards > 0 ? (currentIndex / totalSessionCards) * 100 : 100;
    document.getElementById("session-progress").style.width = `${progressPct}%`;
}

function renderCurrentCard() {
    const cfg = LANG_CONFIG[currentLang];
    const flashcard = document.getElementById("flashcard");
    const emptyState = document.getElementById("empty-state");
    const actionButtons = document.getElementById("action-buttons");

    if (currentIndex >= reviewQueue.length) {
        flashcard.classList.add("hidden");
        emptyState.classList.remove("hidden");
        actionButtons.classList.add("opacity-40", "pointer-events-none");
        updateDueBadge();
        return;
    }

    emptyState.classList.add("hidden");
    flashcard.classList.remove("hidden");

    isFlipped = false;
    flashcard.classList.remove("is-flipped");
    actionButtons.classList.add("opacity-40", "pointer-events-none");

    const word = reviewQueue[currentIndex];
    const targetWordText = word[cfg.wordColumn] || "";

    document.getElementById("word-french").textContent = word.french_translation;
    document.getElementById("word-pos-front").textContent = word.pos || "";
    document.getElementById("badge-leitner-front").textContent = `Boîte ${word.leitner_score}/7`;
    document.getElementById("badge-diff-front").textContent = `Difficulté : ${Math.round(word.difficulty_score)}%`;

    document.getElementById("word-target").textContent = targetWordText;
    document.getElementById("word-pos-back").textContent = word.pos || "";
    document.getElementById("word-example").textContent = word.example_sentence;

    const nextScoreOk = Math.min(7, word.leitner_score + 1);
    const nextScoreKo = Math.max(1, word.leitner_score - 1);
    document.getElementById("hint-ok").textContent = `Boîte ${nextScoreOk} (+${LEITNER_INTERVALS[nextScoreOk]}j)`;
    document.getElementById("hint-ko").textContent = `Boîte ${nextScoreKo} (+${LEITNER_INTERVALS[nextScoreKo]}j)`;

    updateDueBadge();
}

function setupCardInteractions() {
    const flashcard = document.getElementById("flashcard");
    const actionButtons = document.getElementById("action-buttons");
    const btnSpeak = document.getElementById("btn-speak");
    const btnOk = document.getElementById("btn-ok");
    const btnKo = document.getElementById("btn-ko");
    const btnExtra = document.getElementById("btn-practice-extra");

    flashcard.addEventListener("click", () => {
        isFlipped = !isFlipped;
        flashcard.classList.toggle("is-flipped", isFlipped);

        if (isFlipped) {
            actionButtons.classList.remove("opacity-40", "pointer-events-none");
        }
    });

    btnSpeak.addEventListener("click", (e) => {
        e.stopPropagation();
        const cfg = LANG_CONFIG[currentLang];
        const currentWord = reviewQueue[currentIndex];
        if (!currentWord) return;
        speakTarget(currentWord[cfg.wordColumn], currentWord.example_sentence, cfg.speechLang);
    });

    btnOk.addEventListener("click", () => {
        navigator.vibrate?.(15);
        handleAnswer(true);
    });

    btnKo.addEventListener("click", () => {
        navigator.vibrate?.([20, 30, 20]);
        handleAnswer(false);
    });

    btnExtra.addEventListener("click", () => loadDueCards(true));
}

async function handleAnswer(isOk) {
    const cfg = LANG_CONFIG[currentLang];
    const word = reviewQueue[currentIndex];

    const newLeitner = isOk
        ? Math.min(7, word.leitner_score + 1)
        : Math.max(1, word.leitner_score - 1);

    const newOk = word.ok_count + (isOk ? 1 : 0);
    const newKo = word.ko_count + (isOk ? 0 : 1);
    const totalAttempts = newOk + newKo;
    const newDifficulty = totalAttempts > 0 ? Number(((newKo / totalAttempts) * 100).toFixed(2)) : 0;

    const daysToAdd = LEITNER_INTERVALS[newLeitner];
    const nextDate = new Date();
    nextDate.setDate(nextDate.getDate() + daysToAdd);
    const nextDateStr = nextDate.toISOString().split("T")[0];

    word.leitner_score = newLeitner;
    word.ok_count = newOk;
    word.ko_count = newKo;
    word.difficulty_score = newDifficulty;

    if (supabaseClient) {
        const { error } = await supabaseClient
            .from(cfg.table)
            .update({
                leitner_score: newLeitner,
                ok_count: newOk,
                ko_count: newKo,
                difficulty_score: newDifficulty,
                next_review_date: nextDateStr
            })
            .eq("id", word.id);

        if (error) console.error("Erreur lors de la sauvegarde :", error);
    }

    currentIndex++;
    renderCurrentCard();
}

// ==========================================
// 5. VUE 2 : APPROFONDIR (MOTS CRITIQUES + SWIPE + SIGNET)
// ==========================================
function getBookmarkKey(lang) {
    return `vocab_deepen_bookmark_${lang}`;
}

function saveDeepenBookmark() {
    if (deepenQueue.length === 0) return;
    const currentWord = deepenQueue[deepenIndex];
    const bookmarkData = {
        index: deepenIndex,
        wordId: currentWord?.id ?? null,
        updatedAt: Date.now()
    };
    localStorage.setItem(getBookmarkKey(currentLang), JSON.stringify(bookmarkData));
}

function restoreDeepenBookmark(wordsList) {
    if (!wordsList || wordsList.length === 0) return 0;
    try {
        const raw = localStorage.getItem(getBookmarkKey(currentLang));
        if (!raw) return 0;
        const saved = JSON.parse(raw);

        // Priorité à l'ID exact du mot mémorisé (même si la liste a évolué)
        if (saved.wordId !== null && saved.wordId !== undefined) {
            const foundIdx = wordsList.findIndex(w => w.id === saved.wordId);
            if (foundIdx !== -1) return foundIdx;
        }
        // Sinon repli sur l'index mémorisé borné
        if (typeof saved.index === "number" && saved.index >= 0) {
            return Math.min(saved.index, wordsList.length - 1);
        }
    } catch (_) {
        // Ignorer un signet corrompu
    }
    return 0;
}

async function loadDeepenCards() {
    const cfg = LANG_CONFIG[currentLang];
    const loadingEl = document.getElementById("deepen-loading");
    const emptyEl = document.getElementById("deepen-empty");
    const cardEl = document.getElementById("deepen-flashcard");
    const navBar = document.getElementById("deepen-nav-bar");

    loadingEl.classList.remove("hidden");
    emptyEl.classList.add("hidden");
    cardEl.classList.add("hidden");
    navBar.classList.add("opacity-40", "pointer-events-none");

    let criticalWords = [];

    if (!supabaseClient) {
        criticalWords = cfg.fallback.filter(w => ((w.ok_count || 0) + (w.ko_count || 0)) > 0 && w.difficulty_score > 75);
    } else {
        let fetched = [];
        let from = 0;
        const step = 1000;
        let hasMore = true;

        // Récupération exacte de la catégorie "Critiques (> 75% KO)"
        while (hasMore) {
            const { data, error } = await supabaseClient
                .from(cfg.table)
                .select("*")
                .gt("difficulty_score", 75)
                .order("difficulty_score", { ascending: false })
                .order("id", { ascending: true })
                .range(from, from + step - 1);

            if (error || !data || data.length === 0) {
                hasMore = false;
            } else {
                fetched = fetched.concat(data);
                from += step;
                if (data.length < step) hasMore = false;
            }
        }
        criticalWords = fetched.filter(w => ((w.ok_count || 0) + (w.ko_count || 0)) > 0);
    }

    loadingEl.classList.add("hidden");
    deepenQueue = criticalWords;
    updateDueBadge();

    if (deepenQueue.length === 0) {
        emptyEl.classList.remove("hidden");
        document.getElementById("deepen-counter").textContent = "0 / 0";
        document.getElementById("deepen-progress").style.width = "0%";
        return;
    }

    // Reprise automatique à la position du signet numérique
    deepenIndex = restoreDeepenBookmark(deepenQueue);
    navBar.classList.remove("opacity-40", "pointer-events-none");
    renderDeepenCard(0);
}

function renderDeepenCard(slideDirection = 0) {
    const cfg = LANG_CONFIG[currentLang];
    const cardEl = document.getElementById("deepen-flashcard");
    const total = deepenQueue.length;

    if (total === 0) return;

    // Boucle circulaire fluide si on dépasse les bornes
    if (deepenIndex < 0) deepenIndex = total - 1;
    if (deepenIndex >= total) deepenIndex = 0;

    // Sauvegarde immédiate du signet numérique
    saveDeepenBookmark();

    const word = deepenQueue[deepenIndex];
    const targetWordText = word[cfg.wordColumn] || "";

    isDeepenFlipped = false;
    cardEl.classList.remove("hidden", "is-flipped");

    // Animation d'entrée lors du glissement
    if (slideDirection !== 0) {
        cardEl.style.transition = "none";
        cardEl.style.transform = `translateX(${slideDirection * 70}px) rotate(${slideDirection * 3}deg)`;
        cardEl.style.opacity = "0.4";
        requestAnimationFrame(() => {
            cardEl.style.transition = "transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.25s ease";
            cardEl.style.transform = "";
            cardEl.style.opacity = "1";
            setTimeout(() => {
                cardEl.style.transition = "";
            }, 300);
        });
    } else {
        cardEl.style.transform = "";
        cardEl.style.opacity = "1";
    }

    // Mise à jour compteur, barre & signet
    document.getElementById("deepen-counter").textContent = `${deepenIndex + 1} / ${total}`;
    const pct = ((deepenIndex + 1) / total) * 100;
    document.getElementById("deepen-progress").style.width = `${pct}%`;
    document.getElementById("deepen-bookmark-badge").textContent = `🔖 Signet #${deepenIndex + 1}`;
    document.getElementById("deepen-diff-badge").textContent = `Difficulté : ${Math.round(word.difficulty_score)}%`;

    // Recto : Français
    document.getElementById("deepen-word-french").textContent = word.french_translation;
    document.getElementById("deepen-word-pos-front").textContent = word.pos || "";

    // Verso : Langue cible + Exemple
    document.getElementById("deepen-word-target").textContent = targetWordText;
    document.getElementById("deepen-word-pos-back").textContent = word.pos || "";
    document.getElementById("deepen-word-example").textContent = word.example_sentence;
}

function setupDeepenInteractions() {
    const cardEl = document.getElementById("deepen-flashcard");
    const btnSpeak = document.getElementById("btn-deepen-speak");
    const btnPrev = document.getElementById("btn-deepen-prev");
    const btnNext = document.getElementById("btn-deepen-next");
    const btnReset = document.getElementById("btn-deepen-reset");

    let startX = 0;
    let startY = 0;
    let currentX = 0;
    let isDragging = false;
    let wasSwiped = false;

    // Gestion du glissement tactile (Swipe gauche / droite)
    cardEl.addEventListener("touchstart", (e) => {
        if (e.touches.length !== 1) return;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        currentX = startX;
        isDragging = true;
        wasSwiped = false;
        cardEl.style.transition = "none";
    }, { passive: true });

    cardEl.addEventListener("touchmove", (e) => {
        if (!isDragging) return;
        currentX = e.touches[0].clientX;
        const deltaX = currentX - startX;
        const deltaY = e.touches[0].clientY - startY;

        // Déplacement visuel si mouvement principalement horizontal
        if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 10) {
            wasSwiped = true;
            const flipDeg = isDeepenFlipped ? 180 : 0;
            const tilt = deltaX * 0.04;
            cardEl.style.transform = `translateX(${deltaX}px) rotate(${tilt}deg) rotateY(${flipDeg}deg)`;
        }
    }, { passive: true });

    cardEl.addEventListener("touchend", () => {
        if (!isDragging) return;
        isDragging = false;
        const deltaX = currentX - startX;
        const swipeThreshold = 55;

        cardEl.style.transition = "";
        cardEl.style.transform = "";

        if (Math.abs(deltaX) >= swipeThreshold) {
            window.speechSynthesis?.cancel();
            navigator.vibrate?.(10);
            if (deltaX < 0) {
                // Glissement vers la gauche -> carte suivante
                deepenIndex++;
                renderDeepenCard(1);
            } else {
                // Glissement vers la droite -> carte précédente
                deepenIndex--;
                renderDeepenCard(-1);
            }
        }
    });

    // Retournement de la carte au clic (uniquement si pas de swipe)
    cardEl.addEventListener("click", () => {
        if (wasSwiped) {
            wasSwiped = false;
            return;
        }
        isDeepenFlipped = !isDeepenFlipped;
        cardEl.classList.toggle("is-flipped", isDeepenFlipped);
    });

    // Audio manuel sur le haut-parleur
    btnSpeak.addEventListener("click", (e) => {
        e.stopPropagation();
        const cfg = LANG_CONFIG[currentLang];
        const currentWord = deepenQueue[deepenIndex];
        if (!currentWord) return;
        speakTarget(currentWord[cfg.wordColumn], currentWord.example_sentence, cfg.speechLang);
    });

    // Boutons Précédent / Suivant
    btnPrev.addEventListener("click", () => {
        if (deepenQueue.length === 0) return;
        window.speechSynthesis?.cancel();
        deepenIndex--;
        renderDeepenCard(-1);
    });

    btnNext.addEventListener("click", () => {
        if (deepenQueue.length === 0) return;
        window.speechSynthesis?.cancel();
        deepenIndex++;
        renderDeepenCard(1);
    });

    // Bouton réinitialisation du signet au début (carte #1)
    btnReset.addEventListener("click", () => {
        if (deepenQueue.length === 0) return;
        window.speechSynthesis?.cancel();
        deepenIndex = 0;
        renderDeepenCard(-1);
    });

    // Sauvegarde de sécurité du signet avant fermeture ou mise en arrière-plan
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden" && activeTab === "deepen") {
            saveDeepenBookmark();
        }
    });
    window.addEventListener("beforeunload", () => {
        if (activeTab === "deepen") {
            saveDeepenBookmark();
        }
    });
}

// ==========================================
// 6. SYNTHÈSE VOCALE (it-IT / en-GB)
// ==========================================
function speakTarget(word, sentence, langCode) {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();

    const utterWord = new SpeechSynthesisUtterance(word);
    utterWord.lang = langCode;
    utterWord.rate = 0.9;

    const utterSentence = new SpeechSynthesisUtterance(sentence);
    utterSentence.lang = langCode;
    utterSentence.rate = 0.95;

    window.speechSynthesis.speak(utterWord);
    window.speechSynthesis.speak(utterSentence);
}

// ==========================================
// 7. VUE 3 : STATISTIQUES PAR LANGUE & LISTE PAR DIFFICULTÉ
// ==========================================
function escapeHtml(str) {
    if (!str) return "";
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

async function loadStatistics() {
    const cfg = LANG_CONFIG[currentLang];
    let allWords = cfg.fallback;

    if (supabaseClient) {
        let fetched = [];
        let from = 0;
        const step = 1000;
        let hasMore = true;

        while (hasMore) {
            const { data, error } = await supabaseClient
                .from(cfg.table)
                .select(`${cfg.wordColumn}, pos, french_translation, example_sentence, leitner_score, difficulty_score, ok_count, ko_count`)
                .range(from, from + step - 1);

            if (error || !data || data.length === 0) {
                hasMore = false;
            } else {
                fetched = fetched.concat(data);
                from += step;
                if (data.length < step) hasMore = false;
            }
        }
        if (fetched.length > 0) allWords = fetched;
    }

    const total = allWords.length;
    const learned = allWords.filter(w => w.leitner_score >= 2).length;
    const learnedPct = total > 0 ? Math.round((learned / total) * 100) : 0;

    document.getElementById("stat-total").textContent = total.toLocaleString("fr-FR");
    document.getElementById("stat-learned").textContent = learned.toLocaleString("fr-FR");
    document.getElementById("stat-learned-pct").textContent = `${learnedPct}%`;

    const leitnerCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 };
    allWords.forEach(w => {
        if (leitnerCounts[w.leitner_score] !== undefined) leitnerCounts[w.leitner_score]++;
    });

    const leitnerContainer = document.getElementById("leitner-chart");
    leitnerContainer.innerHTML = "";
    for (let level = 1; level <= 7; level++) {
        const count = leitnerCounts[level];
        const pct = total > 0 ? ((count / total) * 100).toFixed(1) : 0;
        const days = LEITNER_INTERVALS[level];

        leitnerContainer.innerHTML += `
            <div>
                <div class="flex justify-between text-xs mb-1">
                    <span class="font-semibold text-slate-700">Niveau ${level} <span class="text-slate-400 font-normal">(${days}j)</span></span>
                    <span class="text-slate-600 font-medium">${count} <span class="text-slate-400">(${pct}%)</span></span>
                </div>
                <div class="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div class="${cfg.accentBgClass} h-full rounded-full transition-all duration-300" style="width: ${pct}%"></div>
                </div>
            </div>
        `;
    }

    const diffBuckets = [
        { id: "unrated", label: "Non évalués (0 essai)", words: [], color: "bg-slate-300", defaultOpen: false },
        { id: "easy", label: "Faciles (0% – 25% KO)", words: [], color: "bg-ok-green", defaultOpen: false },
        { id: "medium", label: "Moyens (26% – 50% KO)", words: [], color: "bg-amber-400", defaultOpen: false },
        { id: "hard", label: "Difficiles (51% – 75% KO)", words: [], color: "bg-orange-500", defaultOpen: true },
        { id: "critical", label: "Critiques (> 75% KO)", words: [], color: "bg-italia-red", defaultOpen: true }
    ];

    allWords.forEach(w => {
        const attempts = (w.ok_count || 0) + (w.ko_count || 0);
        if (attempts === 0) {
            diffBuckets[0].words.push(w);
        } else if (w.difficulty_score <= 25) {
            diffBuckets[1].words.push(w);
        } else if (w.difficulty_score <= 50) {
            diffBuckets[2].words.push(w);
        } else if (w.difficulty_score <= 75) {
            diffBuckets[3].words.push(w);
        } else {
            diffBuckets[4].words.push(w);
        }
    });

    diffBuckets.forEach(bucket => {
        bucket.words.sort((a, b) => {
            if (b.difficulty_score !== a.difficulty_score) {
                return b.difficulty_score - a.difficulty_score;
            }
            return (a[cfg.wordColumn] || "").localeCompare(b[cfg.wordColumn] || "");
        });
    });

    const diffContainer = document.getElementById("difficulty-chart");
    diffContainer.innerHTML = "";

    diffBuckets.forEach(bucket => {
        const count = bucket.words.length;
        const pct = total > 0 ? ((count / total) * 100).toFixed(1) : 0;
        const isOpen = bucket.defaultOpen && count > 0;

        const visibleWords = bucket.words.slice(0, 200);
        let wordsHtml = "";

        if (count === 0) {
            wordsHtml = `<p class="text-xs text-slate-400 italic py-2 px-1">Aucun mot dans cette catégorie.</p>`;
        } else {
            wordsHtml = visibleWords.map(w => {
                const targetWord = w[cfg.wordColumn] || "";
                const frenchWord = w.french_translation || "";
                const example = w.example_sentence || "";
                const pos = w.pos ? `<span class="text-[11px] font-normal text-slate-400 ml-1">(${escapeHtml(w.pos)})</span>` : "";
                const diffBadge = ((w.ok_count || 0) + (w.ko_count || 0)) > 0
                    ? `<span class="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-600">${Math.round(w.difficulty_score)}% KO</span>`
                    : "";

                return `
                    <div class="p-3 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-1">
                        <div class="flex items-start justify-between gap-2">
                            <div>
                                <span class="font-bold text-sm ${cfg.accentTextClass}">${escapeHtml(targetWord)}</span>${pos}
                                <span class="text-slate-400 mx-1.5">→</span>
                                <span class="font-semibold text-sm text-slate-800">${escapeHtml(frenchWord)}</span>
                            </div>
                            <div class="flex items-center gap-1.5 shrink-0">
                                ${diffBadge}
                                <button type="button"
                                    class="btn-stat-speak p-1.5 rounded-full bg-white border border-slate-200 text-slate-600 active:scale-90 transition"
                                    data-word="${escapeHtml(targetWord)}"
                                    data-sentence="${escapeHtml(example)}"
                                    title="Écouter">
                                    <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                                    </svg>
                                </button>
                            </div>
                        </div>
                        <p class="text-xs text-slate-600 leading-relaxed italic">« ${escapeHtml(example)} »</p>
                    </div>
                `;
            }).join("");

            if (count > 200) {
                wordsHtml += `<p class="text-[11px] text-center text-slate-400 pt-1">Affichage des 200 premiers mots sur ${count.toLocaleString("fr-FR")}.</p>`;
            }
        }

        const wrapper = document.createElement("div");
        wrapper.className = "border-b border-slate-100 last:border-b-0 pb-3 last:pb-0";
        wrapper.innerHTML = `
            <button type="button" class="diff-toggle w-full text-left py-1 focus:outline-none">
                <div class="flex justify-between items-center text-xs mb-1.5">
                    <span class="font-semibold text-slate-700 flex items-center gap-1.5">
                        <span class="chevron inline-block transition-transform duration-200 text-slate-400 ${isOpen ? "rotate-90" : ""}">▶</span>
                        ${bucket.label}
                    </span>
                    <span class="text-slate-600 font-medium">${count.toLocaleString("fr-FR")} <span class="text-slate-400">(${pct}%)</span></span>
                </div>
                <div class="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div class="${bucket.color} h-full rounded-full transition-all duration-300" style="width: ${pct}%"></div>
                </div>
            </button>
            <div class="diff-word-list ${isOpen ? "" : "hidden"} mt-3 space-y-2 max-h-80 overflow-y-auto pr-1">
                ${wordsHtml}
            </div>
        `;

        const toggleBtn = wrapper.querySelector(".diff-toggle");
        const listDiv = wrapper.querySelector(".diff-word-list");
        const chevron = wrapper.querySelector(".chevron");

        toggleBtn.addEventListener("click", () => {
            const nowHidden = listDiv.classList.toggle("hidden");
            chevron.classList.toggle("rotate-90", !nowHidden);
        });

        diffContainer.appendChild(wrapper);
    });

    diffContainer.querySelectorAll(".btn-stat-speak").forEach(btn => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            speakTarget(btn.dataset.word, btn.dataset.sentence, cfg.speechLang);
        });
    });
}

function showLoading(isLoading) {
    document.getElementById("loading-state").classList.toggle("hidden", !isLoading);
    if (isLoading) {
        document.getElementById("flashcard").classList.add("hidden");
        document.getElementById("empty-state").classList.add("hidden");
    }
}

// ==========================================
// 8. ENREGISTREMENT PWA
// ==========================================
if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch((err) => {
            console.warn("Service Worker non enregistré :", err);
        });
    });
}

let deferredPrompt;
const installBtn = document.getElementById("btn-install-pwa");

window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn) installBtn.classList.remove("hidden");
});

if (installBtn) {
    installBtn.addEventListener("click", async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === "accepted") {
            installBtn.classList.add("hidden");
        }
        deferredPrompt = null;
    });
}