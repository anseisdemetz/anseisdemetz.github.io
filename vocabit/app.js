// ==========================================
// 1. CONFIGURATION SUPABASE
// ==========================================
const SUPABASE_URL = "https://zugowxfbpbpcbqhznaeb.supabase.co";
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inp1Z293eGZicGJwY2JxaHpuYWViIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ4Njg0MjAsImV4cCI6MjEwMDQ0NDQyMH0.TUmghp2tmqWeXoK8x1P_wbC5ARMeMQ3Npw_AwN8dGb4';

// Initialisation du client Supabase
const supabaseClient = (SUPABASE_URL.startsWith("https://") && !SUPABASE_URL.includes("TON_PROJET"))
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

// ==========================================
// 2. RÈGLES LEITNER (Jours par niveau 1 à 7)
// ==========================================
const LEITNER_INTERVALS = {
    1: 1,   // Tous les jours
    2: 2,   // Tous les 2 jours
    3: 4,   // Tous les 4 jours
    4: 7,   // Tous les 7 jours
    5: 12,  // Tous les 12 jours
    6: 25,  // Tous les 25 jours
    7: 50   // Tous les 50 jours
};

// Données de démonstration si Supabase n'est pas encore configuré
const FALLBACK_WORDS = [
    { id: 1, italian_word: "abitudine", pos: "s.f.", french_translation: "habitude", example_sentence: "Leggere ogni sera è una buona abitudine.", leitner_score: 1, ok_count: 0, ko_count: 0, difficulty_score: 0 },
    { id: 2, italian_word: "accogliere", pos: "v.tr.", french_translation: "accueillir", example_sentence: "La famiglia accoglie gli ospiti con gioia.", leitner_score: 2, ok_count: 2, ko_count: 1, difficulty_score: 33.33 },
    { id: 3, italian_word: "sbagliare", pos: "v.intr.", french_translation: "se tromper", example_sentence: "Sbagliando s'impara sempre qualcosa di nuovo.", leitner_score: 1, ok_count: 1, ko_count: 3, difficulty_score: 75.00 }
];

// État global de l'application
let reviewQueue = [];
let currentIndex = 0;
let isFlipped = false;
let totalSessionCards = 0;

// ==========================================
// 3. INITIALISATION & NAVIGATION
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
    setupNavigation();
    setupCardInteractions();
    loadDueCards();
});

function setupNavigation() {
    const navStudy = document.getElementById("nav-study");
    const navStats = document.getElementById("nav-stats");
    const viewStudy = document.getElementById("view-study");
    const viewStats = document.getElementById("view-stats");

    navStudy.addEventListener("click", () => {
        viewStudy.classList.remove("hidden");
        viewStats.classList.add("hidden");
        navStudy.classList.replace("text-slate-400", "text-italia-green");
        navStats.classList.replace("text-italia-green", "text-slate-400");
    });

    navStats.addEventListener("click", () => {
        viewStudy.classList.add("hidden");
        viewStats.classList.remove("hidden");
        navStats.classList.replace("text-slate-400", "text-italia-green");
        navStudy.classList.replace("text-italia-green", "text-slate-400");
        loadStatistics();
    });
}

// ==========================================
// 4. CHARGEMENT DES CARTES (LEITNER)
// ==========================================
async function loadDueCards(practiceExtra = false) {
    showLoading(true);
    const today = new Date().toISOString().split("T")[0];

    if (!supabaseClient) {
        console.warn("Supabase non configuré : utilisation des données de démonstration.");
        reviewQueue = [...FALLBACK_WORDS];
        initSession();
        return;
    }

    let query = supabaseClient
        .from("vocabit")
        .select("*");

    if (!practiceExtra) {
        // Sélectionne les mots à réviser aujourd'hui ou en retard
        query = query.lte("next_review_date", today);
    }

    // Priorité aux scores Leitner bas et aux mots les plus difficiles (max 30 par session mobile)
    const { data, error } = await query
        .order("leitner_score", { ascending: true })
        .order("difficulty_score", { ascending: false })
        .limit(30);

    if (error) {
        console.error("Erreur Supabase :", error);
        alert("Erreur de connexion à Supabase. Vérifie ton URL et ta clé dans app.js.");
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
    const remaining = Math.max(0, totalSessionCards - currentIndex);
    const badge = document.getElementById("due-badge");
    badge.textContent = remaining > 0 ? `${remaining} à réviser` : "À jour";
    
    const progressPct = totalSessionCards > 0 ? (currentIndex / totalSessionCards) * 100 : 100;
    document.getElementById("session-progress").style.width = `${progressPct}%`;
}

// ==========================================
// 5. AFFICHAGE & INTERACTION FLASHCARD
// ==========================================
function renderCurrentCard() {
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

    // Réinitialiser le retournement (toujours Français au recto - A06)
    isFlipped = false;
    flashcard.classList.remove("is-flipped");
    actionButtons.classList.add("opacity-40", "pointer-events-none");

    const word = reviewQueue[currentIndex];

    // Remplissage Recto (Français)
    document.getElementById("word-french").textContent = word.french_translation;
    document.getElementById("word-pos-front").textContent = word.pos || "";
    document.getElementById("badge-leitner-front").textContent = `Boîte ${word.leitner_score}/7`;
    document.getElementById("badge-diff-front").textContent = `Difficulté : ${Math.round(word.difficulty_score)}%`;

    // Remplissage Verso (Italien + Exemple)
    document.getElementById("word-italian").textContent = word.italian_word;
    document.getElementById("word-pos-back").textContent = word.pos || "";
    document.getElementById("word-example").textContent = word.example_sentence;

    // Aperçu des prochains intervalles sur les boutons OK / KO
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

    // Clic sur la carte -> Retournement + Prononciation italienne (A07)
    flashcard.addEventListener("click", () => {
        isFlipped = !isFlipped;
        flashcard.classList.toggle("is-flipped", isFlipped);

        if (isFlipped) {
            actionButtons.classList.remove("opacity-40", "pointer-events-none");
            const currentWord = reviewQueue[currentIndex];
            speakItalian(currentWord.italian_word, currentWord.example_sentence);
        }
    });

    // Clic sur le bouton haut-parleur (sans retourner la carte)
    btnSpeak.addEventListener("click", (e) => {
        e.stopPropagation();
        const currentWord = reviewQueue[currentIndex];
        speakItalian(currentWord.italian_word, currentWord.example_sentence);
    });

    // Clic sur OK (A08 & A10)
    btnOk.addEventListener("click", () => handleAnswer(true));

    // Clic sur KO (A09 & A10)
    btnKo.addEventListener("click", () => handleAnswer(false));

    // Révision supplémentaire si quota du jour atteint
    btnExtra.addEventListener("click", () => loadDueCards(true));
}

// ==========================================
// 6. SYNTHÈSE VOCALE ITALIENNE (A07)
// ==========================================
function speakItalian(word, sentence) {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();

    const utterWord = new SpeechSynthesisUtterance(word);
    utterWord.lang = "it-IT";
    utterWord.rate = 0.9;

    const utterSentence = new SpeechSynthesisUtterance(sentence);
    utterSentence.lang = "it-IT";
    utterSentence.rate = 0.95;

    window.speechSynthesis.speak(utterWord);
    window.speechSynthesis.speak(utterSentence);
}

// ==========================================
// 7. CALCUL SCORE LEITNER & DIFFICULTÉ (A08-A10)
// ==========================================
async function handleAnswer(isOk) {
    const word = reviewQueue[currentIndex];

    // 1. Mise à jour du score Leitner (borné entre 1 et 7)
    const newLeitner = isOk
        ? Math.min(7, word.leitner_score + 1)
        : Math.max(1, word.leitner_score - 1);

    // 2. Comptabilisation OK / KO et calcul du pourcentage de difficulté
    const newOk = word.ok_count + (isOk ? 1 : 0);
    const newKo = word.ko_count + (isOk ? 0 : 1);
    const totalAttempts = newOk + newKo;
    const newDifficulty = totalAttempts > 0 ? Number(((newKo / totalAttempts) * 100).toFixed(2)) : 0;

    // 3. Calcul de la prochaine date de révision selon le niveau atteint
    const daysToAdd = LEITNER_INTERVALS[newLeitner];
    const nextDate = new Date();
    nextDate.setDate(nextDate.getDate() + daysToAdd);
    const nextDateStr = nextDate.toISOString().split("T")[0];

    // Mise à jour locale immédiate
    word.leitner_score = newLeitner;
    word.ok_count = newOk;
    word.ko_count = newKo;
    word.difficulty_score = newDifficulty;

    // Sauvegarde dans Supabase
    if (supabaseClient) {
        const { error } = await supabaseClient
            .from("vocabit")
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

    // Passage au mot suivant
    currentIndex++;
    renderCurrentCard();
}

// ==========================================
// 8. PAGE STATISTIQUES (A11)
// ==========================================
async function loadStatistics() {
    let allWords = FALLBACK_WORDS;

    if (supabaseClient) {
        // Récupération des scores de tous les mots par pagination pour couvrir les ~7000 mots
        let fetched = [];
        let from = 0;
        const step = 1000;
        let hasMore = true;

        while (hasMore) {
            const { data, error } = await supabaseClient
                .from("vocabit")
                .select("leitner_score, difficulty_score, ok_count, ko_count")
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
    // Un mot est considéré comme "appris/en cours d'acquisition" dès qu'il dépasse la boîte 1
    const learned = allWords.filter(w => w.leitner_score >= 2).length;
    const learnedPct = total > 0 ? Math.round((learned / total) * 100) : 0;

    document.getElementById("stat-total").textContent = total.toLocaleString("fr-FR");
    document.getElementById("stat-learned").textContent = learned.toLocaleString("fr-FR");
    document.getElementById("stat-learned-pct").textContent = `${learnedPct}%`;

    // 1. Spectre Leitner (1 à 7)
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
                    <div class="bg-italia-green h-full rounded-full" style="width: ${pct}%"></div>
                </div>
            </div>
        `;
    }

    // 2. Répartition de la difficulté
    const diffBuckets = [
        { label: "Non évalués (0 essai)", count: 0, color: "bg-slate-300" },
        { label: "Faciles (0% – 25% KO)", count: 0, color: "bg-italia-green" },
        { label: "Moyens (26% – 50% KO)", count: 0, color: "bg-amber-400" },
        { label: "Difficiles (51% – 75% KO)", count: 0, color: "bg-orange-500" },
        { label: "Critiques (> 75% KO)", count: 0, color: "bg-italia-red" }
    ];

    allWords.forEach(w => {
        const attempts = (w.ok_count || 0) + (w.ko_count || 0);
        if (attempts === 0) {
            diffBuckets[0].count++;
        } else if (w.difficulty_score <= 25) {
            diffBuckets[1].count++;
        } else if (w.difficulty_score <= 50) {
            diffBuckets[2].count++;
        } else if (w.difficulty_score <= 75) {
            diffBuckets[3].count++;
        } else {
            diffBuckets[4].count++;
        }
    });

    const diffContainer = document.getElementById("difficulty-chart");
    diffContainer.innerHTML = "";
    diffBuckets.forEach(bucket => {
        const pct = total > 0 ? ((bucket.count / total) * 100).toFixed(1) : 0;
        diffContainer.innerHTML += `
            <div>
                <div class="flex justify-between text-xs mb-1">
                    <span class="font-medium text-slate-700">${bucket.label}</span>
                    <span class="text-slate-600 font-medium">${bucket.count} <span class="text-slate-400">(${pct}%)</span></span>
                </div>
                <div class="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div class="${bucket.color} h-full rounded-full" style="width: ${pct}%"></div>
                </div>
            </div>
        `;
    });
}

function showLoading(isLoading) {
    document.getElementById("loading-state").classList.toggle("hidden", !isLoading);
    if (isLoading) {
        document.getElementById("flashcard").classList.add("hidden");
        document.getElementById("empty-state").classList.add("hidden");
    }
}