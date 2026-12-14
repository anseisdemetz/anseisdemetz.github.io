// ==========================================
// 1. CONFIGURATION SUPABASE
// ==========================================
const SUPABASE_URL = "https://zugowxfbpbpcbqhznaeb.supabase.co";
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inp1Z293eGZicGJwY2JxaHpuYWViIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ4Njg0MjAsImV4cCI6MjEwMDQ0NDQyMH0.TUmghp2tmqWeXoK8x1P_wbC5ARMeMQ3Npw_AwN8dGb4';

const supabaseClient = (SUPABASE_URL.startsWith("https://") && !SUPABASE_URL.includes("TON_PROJET"))
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

const TABLES = {
    it: { table: "vocabit", wordCol: "italian_word", speechLang: "it-IT", badgeLabel: "IT" },
    en: { table: "vocaben", wordCol: "english_word", speechLang: "en-GB", badgeLabel: "EN" }
};

let allItems = [];
let filteredItems = [];
let activeFilter = "all"; // 'all' | 'it' | 'en'
let searchQuery = "";
let visibleLimit = 60;
let modalLang = "it";
let isEditMode = false;

// ==========================================
// 2. INITIALISATION
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
    setupSearchAndFilters();
    setupModalEvents();
    fetchAllWords();
});

// ==========================================
// 3. LECTURE (READ) DES DEUX TABLES SUPABASE
// ==========================================
async function fetchTablePaged(langKey) {
    const cfg = TABLES[langKey];
    if (!supabaseClient) return [];

    let rows = [];
    let from = 0;
    const step = 1000;
    let hasMore = true;

    while (hasMore) {
        const { data, error } = await supabaseClient
            .from(cfg.table)
            .select(`id, ${cfg.wordCol}, pos, french_translation, example_sentence, leitner_score, difficulty_score, ok_count, ko_count`)
            .order(cfg.wordCol, { ascending: true })
            .range(from, from + step - 1);

        if (error || !data || data.length === 0) {
            hasMore = false;
        } else {
            rows = rows.concat(data.map(item => ({
                id: item.id,
                lang: langKey,
                target_word: item[cfg.wordCol] || "",
                pos: item.pos || "",
                french_translation: item.french_translation || "",
                example_sentence: item.example_sentence || "",
                leitner_score: item.leitner_score || 1,
                difficulty_score: item.difficulty_score || 0,
                ok_count: item.ok_count || 0,
                ko_count: item.ko_count || 0
            })));
            from += step;
            if (data.length < step) hasMore = false;
        }
    }
    return rows;
}

async function fetchAllWords() {
    document.getElementById("loading-state").classList.remove("hidden");
    document.getElementById("words-list").innerHTML = "";

    if (!supabaseClient) {
        allItems = [
            { id: 1, lang: "it", target_word: "abitudine", pos: "s.f.", french_translation: "habitude", example_sentence: "Leggere ogni sera è una buona abitudine.", leitner_score: 1, difficulty_score: 0 },
            { id: 2, lang: "en", target_word: "accomplish", pos: "v. B2", french_translation: "accomplir, réaliser", example_sentence: "She worked hard to accomplish her goals.", leitner_score: 2, difficulty_score: 25 }
        ];
    } else {
        const [itWords, enWords] = await Promise.all([
            fetchTablePaged("it"),
            fetchTablePaged("en")
        ]);
        allItems = [...itWords, ...enWords].sort((a, b) =>
            a.target_word.localeCompare(b.target_word, "fr", { sensitivity: "base" })
        );
    }

    document.getElementById("loading-state").classList.add("hidden");
    applyFiltersAndRender();
}

// ==========================================
// 4. RECHERCHE MULTI-LANGUE & FILTRAGE
// ==========================================
function normalizeStr(str) {
    return (str || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

function setupSearchAndFilters() {
    const searchInput = document.getElementById("search-input");
    const clearBtn = document.getElementById("btn-clear-search");
    const filterBtns = document.querySelectorAll(".filter-btn");
    const loadMoreBtn = document.getElementById("btn-load-more");

    searchInput.addEventListener("input", (e) => {
        searchQuery = e.target.value.trim();
        clearBtn.classList.toggle("hidden", searchQuery.length === 0);
        visibleLimit = 60;
        applyFiltersAndRender();
    });

    clearBtn.addEventListener("click", () => {
        searchInput.value = "";
        searchQuery = "";
        clearBtn.classList.add("hidden");
        visibleLimit = 60;
        applyFiltersAndRender();
        searchInput.focus();
    });

    filterBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            activeFilter = btn.dataset.filter;
            filterBtns.forEach(b => {
                const isSelected = b.dataset.filter === activeFilter;
                b.className = isSelected
                    ? "filter-btn py-1.5 rounded-lg text-xs font-bold bg-white text-slate-900 shadow-xs transition"
                    : "filter-btn py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-800 transition";
            });
            visibleLimit = 60;
            applyFiltersAndRender();
        });
    });

    loadMoreBtn.addEventListener("click", () => {
        visibleLimit += 60;
        renderList();
    });
}

function applyFiltersAndRender() {
    const q = normalizeStr(searchQuery);

    filteredItems = allItems.filter(item => {
        if (activeFilter !== "all" && item.lang !== activeFilter) return false;
        if (!q) return true;

        // Recherche simultanée sur le mot (IT ou EN), le français et la phrase d'exemple
        return (
            normalizeStr(item.target_word).includes(q) ||
            normalizeStr(item.french_translation).includes(q) ||
            normalizeStr(item.example_sentence).includes(q)
        );
    });

    // Prioriser les correspondances exactes ou commençant par la recherche
    if (q) {
        filteredItems.sort((a, b) => {
            const aStarts = normalizeStr(a.target_word).startsWith(q) || normalizeStr(a.french_translation).startsWith(q);
            const bStarts = normalizeStr(b.target_word).startsWith(q) || normalizeStr(b.french_translation).startsWith(q);
            if (aStarts && !bStarts) return -1;
            if (!aStarts && bStarts) return 1;
            return a.target_word.localeCompare(b.target_word);
        });
    }

    const total = filteredItems.length;
    document.getElementById("results-count").textContent = `${total.toLocaleString("fr-FR")} mot${total > 1 ? "s" : ""}`;
    renderList();
}

function escapeHtml(str) {
    return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function renderList() {
    const listEl = document.getElementById("words-list");
    const emptyEl = document.getElementById("empty-state");
    const loadMoreBtn = document.getElementById("btn-load-more");

    if (filteredItems.length === 0) {
        listEl.innerHTML = "";
        emptyEl.classList.remove("hidden");
        loadMoreBtn.classList.add("hidden");
        return;
    }

    emptyEl.classList.add("hidden");
    const slice = filteredItems.slice(0, visibleLimit);

    listEl.innerHTML = slice.map(item => {
        const isIt = item.lang === "it";
        const badgeStyle = isIt
            ? "bg-italia-greenLight text-italia-green"
            : "bg-uk-navyLight text-uk-navy";
        const wordColor = isIt ? "text-italia-green" : "text-uk-navy";
        const posHtml = item.pos ? `<span class="text-xs font-normal text-slate-400">(${escapeHtml(item.pos)})</span>` : "";

        return `
            <div class="word-card bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs space-y-1.5 active:bg-slate-50 transition cursor-pointer"
                 data-id="${item.id}" data-lang="${item.lang}">
                <div class="flex items-start justify-between gap-2">
                    <div class="flex items-center gap-2 flex-wrap">
                        <span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${badgeStyle}">${isIt ? "IT" : "EN"}</span>
                        <span class="font-bold text-base ${wordColor}">${escapeHtml(item.target_word)}</span>
                        ${posHtml}
                    </div>
                    <div class="flex items-center gap-1.5 shrink-0">
                        <span class="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">B${item.leitner_score}</span>
                        <button type="button" class="btn-speak-row p-1.5 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 active:scale-90 transition"
                            data-word="${escapeHtml(item.target_word)}"
                            data-sentence="${escapeHtml(item.example_sentence)}"
                            data-speech="${TABLES[item.lang].speechLang}"
                            title="Écouter">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                            </svg>
                        </button>
                    </div>
                </div>
                <p class="text-sm font-semibold text-slate-800">${escapeHtml(item.french_translation)}</p>
                <p class="text-xs text-slate-500 italic leading-relaxed">« ${escapeHtml(item.example_sentence)} »</p>
            </div>
        `;
    }).join("");

    // Écouteurs audio sur chaque ligne
    listEl.querySelectorAll(".btn-speak-row").forEach(btn => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            speakText(btn.dataset.word, btn.dataset.sentence, btn.dataset.speech);
        });
    });

    // Écouteurs d'édition au clic sur la carte
    listEl.querySelectorAll(".word-card").forEach(card => {
        card.addEventListener("click", () => {
            const id = Number(card.dataset.id);
            const lang = card.dataset.lang;
            const item = allItems.find(w => w.id === id && w.lang === lang);
            if (item) openEditModal(item);
        });
    });

    loadMoreBtn.classList.toggle("hidden", filteredItems.length <= visibleLimit);
}

function speakText(word, sentence, langCode) {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u1 = new SpeechSynthesisUtterance(word);
    u1.lang = langCode;
    u1.rate = 0.9;
    const u2 = new SpeechSynthesisUtterance(sentence);
    u2.lang = langCode;
    u2.rate = 0.95;
    window.speechSynthesis.speak(u1);
    window.speechSynthesis.speak(u2);
}

// ==========================================
// 5. CRÉATION (CREATE), ÉDITION (UPDATE) & SUPPRESSION (DELETE)
// ==========================================
function setupModalEvents() {
    document.getElementById("btn-add-word").addEventListener("click", openCreateModal);
    document.getElementById("btn-close-modal").addEventListener("click", closeModal);
    document.getElementById("word-modal").addEventListener("click", (e) => {
        if (e.target.id === "word-modal") closeModal();
    });

    document.querySelectorAll(".modal-lang-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            if (isEditMode) return; // Langue non modifiable en édition (tables distinctes)
            setModalLanguage(btn.dataset.lang);
        });
    });

    document.getElementById("word-form").addEventListener("submit", handleSaveWord);
    document.getElementById("btn-delete-word").addEventListener("click", handleDeleteWord);
}

function setModalLanguage(lang) {
    modalLang = lang;
    const btnIt = document.querySelector('.modal-lang-btn[data-lang="it"]');
    const btnEn = document.querySelector('.modal-lang-btn[data-lang="en"]');
    const labelTarget = document.getElementById("label-target-word");
    const inputTarget = document.getElementById("field-target");

    if (lang === "it") {
        btnIt.className = "modal-lang-btn py-2.5 px-3 rounded-xl border-2 border-italia-green bg-italia-greenLight text-italia-green font-bold text-xs transition";
        btnEn.className = "modal-lang-btn py-2.5 px-3 rounded-xl border border-slate-200 bg-white text-slate-500 font-semibold text-xs transition";
        labelTarget.textContent = "Mot italien *";
        inputTarget.placeholder = "ex: accogliere";
    } else {
        btnEn.className = "modal-lang-btn py-2.5 px-3 rounded-xl border-2 border-uk-navy bg-uk-navyLight text-uk-navy font-bold text-xs transition";
        btnIt.className = "modal-lang-btn py-2.5 px-3 rounded-xl border border-slate-200 bg-white text-slate-500 font-semibold text-xs transition";
        labelTarget.textContent = "Mot anglais *";
        inputTarget.placeholder = "ex: accomplish";
    }
}

function openCreateModal() {
    isEditMode = false;
    document.getElementById("modal-title").textContent = "Ajouter un mot";
    document.getElementById("field-id").value = "";
    document.getElementById("field-target").value = "";
    document.getElementById("field-pos").value = "";
    document.getElementById("field-french").value = "";
    document.getElementById("field-example").value = "";
    document.getElementById("reset-leitner-box").classList.add("hidden");
    document.getElementById("btn-delete-word").classList.add("hidden");

    const defaultLang = activeFilter === "en" ? "en" : "it";
    setModalLanguage(defaultLang);
    document.getElementById("modal-lang-selector").classList.remove("opacity-60", "pointer-events-none");
    document.getElementById("word-modal").classList.remove("hidden");
}

function openEditModal(item) {
    isEditMode = true;
    document.getElementById("modal-title").textContent = "Modifier le mot";
    document.getElementById("field-id").value = item.id;
    document.getElementById("field-target").value = item.target_word;
    document.getElementById("field-pos").value = item.pos;
    document.getElementById("field-french").value = item.french_translation;
    document.getElementById("field-example").value = item.example_sentence;

    setModalLanguage(item.lang);
    document.getElementById("modal-lang-selector").classList.add("opacity-60", "pointer-events-none");

    document.getElementById("reset-leitner-box").classList.remove("hidden");
    document.getElementById("field-reset-leitner").checked = false;
    document.getElementById("current-leitner-info").textContent =
        `Boîte ${item.leitner_score}/7 • Difficulté ${Math.round(item.difficulty_score)}%`;

    document.getElementById("btn-delete-word").classList.remove("hidden");
    document.getElementById("word-modal").classList.remove("hidden");
}

function closeModal() {
    document.getElementById("word-modal").classList.add("hidden");
}

async function handleSaveWord(e) {
    e.preventDefault();
    const cfg = TABLES[modalLang];
    const idVal = document.getElementById("field-id").value;
    const targetWord = document.getElementById("field-target").value.trim();
    const pos = document.getElementById("field-pos").value.trim();
    const french = document.getElementById("field-french").value.trim();
    const example = document.getElementById("field-example").value.trim();
    const resetLeitner = document.getElementById("field-reset-leitner").checked;

    if (!targetWord || !french || !example) return;

    const saveBtn = document.getElementById("btn-save-word");
    saveBtn.disabled = true;
    saveBtn.textContent = "Enregistrement...";

    const today = new Date().toISOString().split("T")[0];
    const payload = {
        [cfg.wordCol]: targetWord,
        pos: pos,
        french_translation: french,
        example_sentence: example
    };

    if (!isEditMode || resetLeitner) {
        payload.leitner_score = 1;
        payload.ok_count = 0;
        payload.ko_count = 0;
        payload.difficulty_score = 0.00;
        payload.next_review_date = today;
    }

    if (supabaseClient) {
        if (isEditMode) {
            const { error } = await supabaseClient
                .from(cfg.table)
                .update(payload)
                .eq("id", Number(idVal));

            if (error) {
                alert("Erreur lors de la mise à jour : " + error.message);
                saveBtn.disabled = false;
                saveBtn.textContent = "Enregistrer";
                return;
            }
        } else {
            const { error } = await supabaseClient
                .from(cfg.table)
                .insert([payload]);

            if (error) {
                alert("Erreur lors de l'ajout : " + error.message);
                saveBtn.disabled = false;
                saveBtn.textContent = "Enregistrer";
                return;
            }
        }
    }

    saveBtn.disabled = false;
    saveBtn.textContent = "Enregistrer";
    closeModal();
    await fetchAllWords();
}

async function handleDeleteWord() {
    const idVal = Number(document.getElementById("field-id").value);
    const targetWord = document.getElementById("field-target").value;
    const cfg = TABLES[modalLang];

    if (!confirm(`Supprimer définitivement « ${targetWord} » ?`)) return;

    if (supabaseClient) {
        const { error } = await supabaseClient
            .from(cfg.table)
            .delete()
            .eq("id", idVal);

        if (error) {
            alert("Erreur lors de la suppression : " + error.message);
            return;
        }
    }

    closeModal();
    await fetchAllWords();
}

// ==========================================
// 6. SERVICE WORKER PWA
// ==========================================
if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
}