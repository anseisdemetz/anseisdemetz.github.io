const STORAGE_KEY_API = "llm_council_api_key";
const STORAGE_KEY_HISTORY = "llm_council_history";

const BANNED_MODELS = [
  "deepseek", "grok", "qwen", "fable", "gemini-2.5-flash", "haiku",
  "dall-e", "flux", "midjourney", "stable-diffusion", "whisper",
  "tts", "embedding", "moderation", "imagen", "veo", "sora"
];

const LENS_INSTRUCTIONS = {
  spoz: `PRISME FORCÉ — S'POZE ("ET SI...") : Chaque intervenant doit formuler ou exploiter une hypothèse contre-factuelle radicale ("Et si la contrainte principale disparaissait ? Et si le volume était x100 ?") pour sortir du cadre habituel.`,
  hologram: `PRISME FORCÉ — HOLOGRAM THEORY : Considérez le problème exposé comme un fragment révélateur de tout le système. Déduisez les dysfonctionnements structurels de l'organisation ou de l'architecture globale à partir des détails visibles.`,
  solution_box: `PRISME FORCÉ — THE SOLUTION BOX : Tracez explicitement les parois de la boîte à solutions (contraintes non négociables vs hypothèses modifiables) et indiquez s'il faut optimiser à l'intérieur ou redessiner la boîte.`,
  stages: `PRISME FORCÉ — STAGES OF AN ENTERPRISE : Évaluez chaque proposition à l'aune du stade de maturité réel de l'entreprise (Pionnier/Émergence vs Croissance/Structuration vs Maturité) pour éviter toute sur-ingénierie ou sous-dimensionnement.`,
  dikw: `PRISME FORCÉ — DATA -> INFORMATION -> KNOWLEDGE : Auditez la chaîne de décision : quelles données brutes (Data) manquent, comment les contextualiser (Information) et quelle règle d'action (Knowledge) en découle ?`
};

let isRunning = false;
let abortController = null;
let currentDebateMarkdown = "";
let lastTopic = "";
let lastTranscript = [];
let availableModels = [];

// Éléments DOM
const apiKeyInput = document.getElementById("apiKeyInput");
const saveKeyBtn = document.getElementById("saveKeyBtn");
const modelSelect = document.getElementById("modelSelect");
const profileSelect = document.getElementById("profileSelect");
const topicInput = document.getElementById("topicInput");
const roundsSelect = document.getElementById("roundsSelect");
const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");
const retryChairBtn = document.getElementById("retryChairBtn");
const statusBar = document.getElementById("statusBar");
const debateFeed = document.getElementById("debateFeed");
const verdictContainer = document.getElementById("verdictContainer");
const verdictContent = document.getElementById("verdictContent");
const exportMdBtn = document.getElementById("exportMdBtn");
const historyList = document.getElementById("historyList");

// Initialisation
window.addEventListener("DOMContentLoaded", () => {
  const savedKey = localStorage.getItem(STORAGE_KEY_API);
  if (savedKey && apiKeyInput) {
    apiKeyInput.value = savedKey;
    loadMammouthModels(savedKey);
  }
  renderHistory();
});

if (saveKeyBtn) {
  saveKeyBtn.addEventListener("click", () => {
    const key = apiKeyInput ? apiKeyInput.value.trim() : "";
    localStorage.setItem(STORAGE_KEY_API, key);
    updateStatus("Clé API enregistrée. Chargement des modèles Mammouth...");
    if (key) loadMammouthModels(key);
  });
}

if (retryChairBtn) {
  retryChairBtn.addEventListener("click", async () => {
    const apiKey = apiKeyInput ? apiKeyInput.value.trim() : "";
    if (!apiKey || !lastTranscript.length) return;

    const activeChair = getActiveChair();
    abortController = new AbortController();
    updateStatus(`⚖️ Régénération de la synthèse (${activeChair.name})...`);

    try {
      const chairPrompt = buildChairPrompt(lastTopic, lastTranscript);
      const finalVerdict = await callMammouth(apiKey, activeChair.systemPrompt, chairPrompt, 0.3, 8192, activeChair.model);
      verdictContent.innerHTML = marked.parse(finalVerdict);
      currentDebateMarkdown = formatFullMarkdown(lastTopic, lastTranscript, finalVerdict);
      saveToHistory(lastTopic, lastTranscript, finalVerdict);
      updateStatus("Synthèse régénérée avec succès.");
    } catch (err) {
      updateStatus(`Erreur : ${err.message}`);
    }
  });
}

if (stopBtn) {
  stopBtn.addEventListener("click", () => {
    if (abortController) abortController.abort();
    isRunning = false;
    toggleControls(false);
    updateStatus("Débat interrompu par l'utilisateur.");
  });
}

if (exportMdBtn) {
  exportMdBtn.addEventListener("click", () => {
    if (!currentDebateMarkdown) return;
    const blob = new Blob([currentDebateMarkdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `conseil-ia-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  });
}

if (startBtn) {
  startBtn.addEventListener("click", async () => {
    const apiKey = apiKeyInput ? apiKeyInput.value.trim() : "";
    const topic = topicInput ? topicInput.value.trim() : "";
    const totalRounds = roundsSelect ? parseInt(roundsSelect.value, 10) : 2;

    if (!apiKey) return alert("Renseigne ta clé API Mammouth en haut à droite.");
    if (!topic) return alert("Décris d'abord le sujet du débat.");

    isRunning = true;
    abortController = new AbortController();
    toggleControls(true);
    debateFeed.innerHTML = "";
    verdictContainer.classList.add("hidden");
    verdictContent.innerHTML = "";

    const transcript = [];
    const currentProfile = document.getElementById("profileSelect")?.value || "product";
    const isTechSystemic = currentProfile === "tech_systemic";
    const activeAgents = COUNCIL_AGENTS.filter(agent => !agent.techOnly || isTechSystemic);

    try {
      for (let round = 1; round <= totalRounds; round++) {
        for (const agent of activeAgents) {
          if (!isRunning) return;
          updateStatus(`Round ${round}/${totalRounds} — ${agent.icon} ${agent.name} réfléchit...`);

          const prompt = buildAgentPrompt(topic, transcript, round, totalRounds);
          const reply = await callMammouth(apiKey, agent.systemPrompt, prompt, 0.7, 2048, agent.model);

          transcript.push({ round, agent: agent.name, icon: agent.icon, model: agent.model, text: reply });
          appendAgentCard(agent, round, reply);
        }
      }

      lastTopic = topic;
      lastTranscript = transcript;

      if (!isRunning) return;
      const activeChair = getActiveChair();
      updateStatus(`⚖️ ${activeChair.name} analyse les échanges et rédige le livrable final...`);

      const chairPrompt = buildChairPrompt(topic, transcript);
      const finalVerdict = await callMammouth(apiKey, activeChair.systemPrompt, chairPrompt, 0.3, 8192, activeChair.model);

      verdictContent.innerHTML = marked.parse(finalVerdict);
      verdictContainer.classList.remove("hidden");
      verdictContainer.scrollIntoView({ behavior: "smooth" });

      currentDebateMarkdown = formatFullMarkdown(topic, transcript, finalVerdict);
      saveToHistory(topic, transcript, finalVerdict);
      updateStatus("Conseil terminé. Livrable prêt.");
    } catch (err) {
      if (err.name !== "AbortError") {
        updateStatus(`Erreur : ${err.message}`);
        console.error(err);
      }
    } finally {
      isRunning = false;
      toggleControls(false);
    }
  });
}

function getActiveChair() {
  const profileKey = document.getElementById("profileSelect")?.value || "product";
  return CHAIR_AGENTS[profileKey] || CHAIR_AGENTS.product;
}

async function loadMammouthModels(apiKey) {
  try {
    const res = await fetch("https://api.mammouth.ai/v1/models", {
      headers: { "Authorization": `Bearer ${apiKey}` }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    availableModels = (data.data || [])
      .map(m => m.id)
      .filter(id => !BANNED_MODELS.some(banned => id.toLowerCase().includes(banned)))
      .sort();

    if (!availableModels.length) return;

    modelSelect.innerHTML = `<option value="mix">🎭 Mode Karpathy (Mix Multi-LLM auto)</option>`;
    availableModels.forEach(id => {
      const opt = document.createElement("option");
      opt.value = id;
      opt.textContent = id;
      modelSelect.appendChild(opt);
    });

    assignModelsToCouncil(availableModels);
    updateStatus(`${availableModels.length} modèles Mammouth actifs chargés.`);
  } catch (err) {
    console.error("Erreur chargement modèles :", err);
    updateStatus(`Impossible de lister les modèles Mammouth (${err.message}).`);
  }
}

function assignModelsToCouncil(models) {
  const safeModels = models.filter(m => !BANNED_MODELS.some(b => m.toLowerCase().includes(b)));
  const pool = safeModels.length ? safeModels : models;

  const findBest = (keywords) =>
    pool.find(m => keywords.some(k => m.toLowerCase().includes(k))) || pool[0];

  const mapping = {
    analyste: findBest(["gpt-4.1", "gpt-4o", "gemini-3", "claude-sonnet-4"]),
    optimiste: findBest(["gemini-3", "gemini-2.5-pro", "gemini", "gpt-4.1", "gpt-4o"]),
    architecte: findBest(["claude-sonnet-4", "claude-3-7-sonnet", "claude", "gpt-4.1"]),
    etranger: findBest(["mistral-large", "mistral", "gpt-4o-mini", "gpt-4.1-mini"]),
    contradicteur: findBest(["o3", "o4", "o1", "claude-sonnet-4", "mistral-large"]),
    executant: findBest(["gpt-4.1", "gpt-4o", "gpt-5", "claude-sonnet-4"])
  };

  COUNCIL_AGENTS.forEach(agent => {
    agent.model = mapping[agent.id] || pool[0];
  });

  const chairModel = findBest(["claude-sonnet-4", "claude-3-7-sonnet", "gpt-4.1", "gemini-3"]) || pool[0];
  Object.values(CHAIR_AGENTS).forEach(chair => {
    chair.model = chairModel;
  });
}

function buildAgentPrompt(topic, transcript, currentRound, totalRounds) {
  const mode = document.getElementById("profileSelect")?.value || "product";
  const isNovel = mode === "novel";
  const isTechSystemic = mode === "tech_systemic";
  const isPreMortem = document.getElementById("premortemCheck")?.checked;
  const selectedLens = document.getElementById("lensSelect")?.value || "auto";

  let context = `SUJET SOUMIS AU CONSEIL :\n${topic}\n\n`;

  if (isNovel) {
    context += `CONSIGNE DE TONALITÉ IMPÉRATIVE : Il s'agit d'un roman introspectif et sensoriel, PAS d'un thriller ni d'une histoire à suspense/twist. Ne propose aucune mécanique de film d'action, d'enquête ou d'angoisse type "L'Échelle de Jacob". Respecte le rythme contemplatif et le cheminement intérieur du personnage.\n\n`;
  }

  if (transcript.length === 0) {
    context += `Tu es le premier à ouvrir le débat.\n`;
  } else {
    context += `HISTORIQUE DES ÉCHANGES PRÉCÉDENTS :\n`;
    transcript.forEach(entry => {
      context += `\n--- [Round ${entry.round}] ${entry.agent} ---\n${entry.text}\n`;
    });
  }

  // Protocole spécifique au mode Architecture & Décision Tech (Scan -> Focus -> Act)
  if (isTechSystemic) {
    if (currentRound === 1) {
      context += `\nPROTOCOLE ROUND 1/${totalRounds} — PHASE SCAN (EXPLORER LE "REAL CAT") :
- Objectif : Cartographier le terrain réel, les frontières du problème (Context) et les signaux faibles (Hologram Theory) sans chercher à verrouiller une solution prématurée.
- Applique tes outils méthodologiques spécifiques sur les faits, les angles morts cognitifs et les opportunités latentes, sans répéter ce qui a déjà été dit.`;
    } else if (currentRound === 2 && totalRounds >= 3) {
      context += `\nPROTOCOLE ROUND 2/${totalRounds} — PHASE FOCUS (MODÉLISER LE "CONCEPT CAT") :
- Objectif : Converger vers une architecture conceptuelle claire (Model/Concept), explorer une rupture (S'poze / Vantage points) et la soumettre au stress-test (Worst case, Solution box, Stages of enterprise).
- Challenge directement les propositions du Round 1 selon ton rôle.`;
    } else {
      context += `\nPROTOCOLE ROUND ${currentRound}/${totalRounds} — PHASE FOCUS -> ACT (DU "CONCEPT CAT" AU "MECHANICAL CAT") :
- Objectif : Challenger les options émergées (Inversion / Worst Case / Solution Box), puis définir le "Mechanical Cat" minimal (POC, ADR, première action testable en boucle Design -> Build -> Use) sans trahir l'intention initiale.`;
    }

    if (selectedLens !== "auto" && LENS_INSTRUCTIONS[selectedLens]) {
      context += `\n\n${LENS_INSTRUCTIONS[selectedLens]}`;
    }

    return context;
  }

  // Protocole pour les modes "Produit" et "Comité Éditorial"
  if (currentRound === 1) {
    context += `\nPROTOCOLE ROUND 1/${totalRounds} — FIRST PRINCIPLES (OUT OF THE BOX) :
- Règle d'or : Il est STRICTEMENT INTERDIT de normaliser le sujet, de le comparer aux standards du marché ou d'invoquer le "réalisme" pour le brider.
- Décompose le problème en vérités fondamentales (matière, temps, coût réel, psychologie brute) en ignorant les habitudes du secteur.
- Pousse l'hypothèse soumise — même si elle semble farfelue — jusqu'à son plein potentiel logique selon ton rôle, sans répéter ce qui a déjà été dit.`;
  } else if (isPreMortem && currentRound === totalRounds) {
    context += `\nPROTOCOLE ROUND ${currentRound}/${totalRounds} — PRE-MORTEM DE GARY KLEIN :
- Projette-toi 6 mois après le lancement/la publication : imagine que ce projet ou ce texte ait échoué à atteindre son but exact.
- En restant fidèle à ton rôle, identifie les 2 ou 3 causes précises de cet échec (ex: perte d'authenticité, faille opérationnelle, trahison de l'intention initiale) et propose le "Cheval de Troie" (la plus petite action concrète) pour le prévenir dès maintenant.`;
  } else {
    context += `\nPROTOCOLE ROUND ${currentRound}/${totalRounds} — INVERSION & CHEVAL DE TROIE :
- Ne cherche pas à "adoucir" ou banaliser ce qui a été imaginé au Round 1.
- Applique l'Inversion : identifie ce qui ferait échouer cette vision radicale dans le réel, puis conçois le "Cheval de Troie" (la première action concrète, minimale et viable) permettant de la lancer sans dénaturer son ADN.`;
  }

  return context;
}

function buildChairPrompt(topic, transcript) {
  let prompt = `SUJET INITIAL :\n${topic}\n\nINTÉGRALITÉ DU DÉBAT DU CONSEIL :\n`;
  transcript.forEach(entry => {
    prompt += `\n### [Round ${entry.round}] ${entry.agent}\n${entry.text}\n`;
  });
  prompt += `\nRédige maintenant la synthèse finale arbitrée et le plan d'action complet.`;
  return prompt;
}

async function callMammouth(apiKey, systemInstruction, userText, temperature, maxTokens = 2048, agentModel = null, retryCount = 0) {
  const selectedMode = modelSelect ? modelSelect.value : "mix";
  const backups = availableModels.filter(m => !BANNED_MODELS.some(b => m.toLowerCase().includes(b)));

  let model = retryCount > 0
    ? backups[retryCount % backups.length]
    : (selectedMode === "mix" ? (agentModel || backups[0]) : selectedMode);

  if (!model || BANNED_MODELS.some(b => model.toLowerCase().includes(b))) {
    model = backups[0] || "gpt-4.1";
  }

  const safeSystem = (typeof systemInstruction === "string" && systemInstruction.trim())
    ? systemInstruction.trim()
    : "Tu es un expert participant à un comité d'analyse stratégique.";
  const safeUser = (typeof userText === "string" && userText.trim())
    ? userText.trim()
    : "Analyse le sujet proposé selon ton rôle.";

  console.log(`[LLM Council] Appel modèle : "${model}" (tentative ${retryCount + 1})`);

  const response = await fetch("https://api.mammouth.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`
    },
    signal: abortController.signal,
    body: JSON.stringify({
      model: model,
      messages: [
        { role: "system", content: safeSystem },
        { role: "user", content: safeUser }
      ],
      temperature: temperature,
      max_tokens: maxTokens
    })
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    const errMsg = errData.error?.message || `HTTP ${response.status}`;
    console.warn(`[LLM Council] Échec sur "${model}" :`, errMsg);

    if (
      retryCount < 3 &&
      (
        response.status === 400 ||
        response.status === 404 ||
        response.status === 429 ||
        response.status === 503 ||
        errMsg.includes("guardrail") ||
        errMsg.includes("cooldown") ||
        errMsg.includes("no longer available")
      )
    ) {
      const nextModel = backups[(retryCount + 1) % backups.length];
      updateStatus(`⏳ Modèle ${model} indisponible. Bascule sur ${nextModel}...`);
      await new Promise(resolve => setTimeout(resolve, 2000));
      return callMammouth(apiKey, safeSystem, safeUser, temperature, maxTokens, nextModel, retryCount + 1);
    }
    throw new Error(`[${model}] ${errMsg}`);
  }

  const data = await response.json();
  const text = data.choices?.[0]?.message?.content || "";
  if (!text) throw new Error("Réponse vide reçue de l'API Mammouth.");
  return text;
}

function appendAgentCard(agent, round, markdownText) {
  const card = document.createElement("div");
  card.className = "agent-card";
  card.style.setProperty("--agent-color", agent.color);
  const usedModel = modelSelect && modelSelect.value === "mix"
    ? (agent.model || availableModels[0] || "")
    : (modelSelect ? modelSelect.value : "");

  card.innerHTML = `
    <div class="agent-header">
      <span>${agent.icon} ${agent.name} <small style="opacity:0.6; font-weight:normal;">(${usedModel})</small></span>
      <span class="agent-round">Round ${round}</span>
    </div>
    <div class="markdown-body">${marked.parse(markdownText)}</div>
  `;

  debateFeed.appendChild(card);
  card.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function toggleControls(running) {
  if (startBtn) startBtn.disabled = running;
  if (stopBtn) stopBtn.classList.toggle("hidden", !running);
}

function updateStatus(msg) {
  if (statusBar) statusBar.textContent = msg;
}

function formatFullMarkdown(topic, transcript, verdict) {
  let md = `# Rapport du LLM Council\n\n**Sujet :** ${topic}\n\n---\n\n## Décision du Président de Séance\n\n${verdict}\n\n---\n\n## Transcription complète des débats\n\n`;
  transcript.forEach(t => {
    md += `### ${t.icon} ${t.agent} (Round ${t.round})\n\n${t.text}\n\n`;
  });
  return md;
}

function saveToHistory(topic, transcript, verdict) {
  const history = JSON.parse(localStorage.getItem(STORAGE_KEY_HISTORY) || "[]");
  history.unshift({
    id: Date.now(),
    date: new Date().toLocaleDateString("fr-FR"),
    topic,
    transcript,
    verdict
  });
  localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(history.slice(0, 15)));
  renderHistory();
}

function renderHistory() {
  if (!historyList) return;
  const history = JSON.parse(localStorage.getItem(STORAGE_KEY_HISTORY) || "[]");
  historyList.innerHTML = "";
  history.forEach(item => {
    const li = document.createElement("li");
    li.className = "history-item";
    li.textContent = `[${item.date}] ${item.topic}`;
    li.title = item.topic;
    li.addEventListener("click", () => {
      topicInput.value = item.topic;
      lastTopic = item.topic;
      lastTranscript = item.transcript;
      debateFeed.innerHTML = "";
      item.transcript.forEach(t => {
        const agentMeta = COUNCIL_AGENTS.find(a => a.name === t.agent) || { icon: t.icon, name: t.agent, color: "#64748b", model: t.model };
        appendAgentCard(agentMeta, t.round, t.text);
      });
      verdictContent.innerHTML = marked.parse(item.verdict);
      verdictContainer.classList.remove("hidden");
      currentDebateMarkdown = formatFullMarkdown(item.topic, item.transcript, item.verdict);
      updateStatus("Débat chargé depuis l'historique.");
    });
    historyList.appendChild(li);
  });
}