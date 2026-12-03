const STORAGE_KEY_API = "llm_council_api_key";
const STORAGE_KEY_HISTORY = "llm_council_history";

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
const statusBar = document.getElementById("statusBar");
const debateFeed = document.getElementById("debateFeed");
const verdictContainer = document.getElementById("verdictContainer");
const verdictContent = document.getElementById("verdictContent");
const exportMdBtn = document.getElementById("exportMdBtn");
const historyList = document.getElementById("historyList");

// Initialisation
window.addEventListener("DOMContentLoaded", () => {
  const savedKey = localStorage.getItem(STORAGE_KEY_API);
  if (savedKey) {
    apiKeyInput.value = savedKey;
    loadMammouthModels(savedKey);
  }
  renderHistory();
});

saveKeyBtn.addEventListener("click", () => {
  const key = apiKeyInput.value.trim();
  localStorage.setItem(STORAGE_KEY_API, key);
  updateStatus("Clé API enregistrée. Chargement des modèles Mammouth...");
  if (key) loadMammouthModels(key);
});

document.getElementById("retryChairBtn").addEventListener("click", async () => {
  const apiKey = apiKeyInput.value.trim();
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

stopBtn.addEventListener("click", () => {
  if (abortController) abortController.abort();
  isRunning = false;
  toggleControls(false);
  updateStatus("Débat interrompu par l'utilisateur.");
});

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

  try {
    // Boucle des rounds de débat
    for (let round = 1; round <= totalRounds; round++) {
      for (const agent of COUNCIL_AGENTS) {
        if (!isRunning) return;
        updateStatus(`Round ${round}/${totalRounds} — ${agent.icon} ${agent.name} réfléchit...`);

        const prompt = buildAgentPrompt(topic, transcript, round, totalRounds);
        const reply = await callMammouth(apiKey, agent.systemPrompt, prompt, 0.7, 2048, agent.model);

        transcript.push({ round, agent: agent.name, icon: agent.icon, model: agent.model, text: reply });
        appendAgentCard(agent, round, reply);
      }
    }

    // Mémorisation pour le bouton "Régénérer"
    lastTopic = topic;
    lastTranscript = transcript;

    // Synthèse du Président de séance selon le profil sélectionné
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

function getActiveChair() {
  const profileKey = profileSelect ? profileSelect.value : "product";
  return CHAIR_AGENTS[profileKey] || CHAIR_AGENTS.product;
}

async function loadMammouthModels(apiKey) {
  try {
    const res = await fetch("https://api.mammouth.ai/v1/models", {
      headers: { "Authorization": `Bearer ${apiKey}` }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    availableModels = (data.data || []).map(m => m.id).sort();
    if (!availableModels.length) return;

    modelSelect.innerHTML = `<option value="mix">🎭 Mode Karpathy (Mix Multi-LLM auto)</option>`;
    availableModels.forEach(id => {
      const opt = document.createElement("option");
      opt.value = id;
      opt.textContent = id;
      modelSelect.appendChild(opt);
    });

    assignModelsToCouncil(availableModels);
    updateStatus(`${availableModels.length} modèles Mammouth chargés et prêts.`);
  } catch (err) {
    console.error("Erreur chargement modèles :", err);
    updateStatus(`Impossible de lister les modèles Mammouth (${err.message}).`);
  }
}

function assignModelsToCouncil(models) {
  // Exclut les modèles bloqués par guardrails ou les alias expérimentaux instables
  const safeModels = models.filter(m => {
    const lower = m.toLowerCase();
    return !lower.includes("deepseek") &&
           !lower.includes("grok") &&
           !lower.includes("qwen") &&
           !lower.includes("fable");
  });
  const pool = safeModels.length ? safeModels : models;

  const findBest = (keywords) => pool.find(m => keywords.some(k => m.toLowerCase().includes(k))) || pool[0];

  const mapping = {
    optimiste: findBest(["gemini-2.5-flash", "gemini", "gpt-4.1", "gpt-4o"]),
    architecte: findBest(["claude-3-7-sonnet", "claude-sonnet-4", "claude-3-5-sonnet", "gpt-4o"]),
    etranger: findBest(["mistral-large", "mistral", "gemini-2.5-flash-lite", "gpt-4o-mini"]),
    contradicteur: findBest(["o3-mini", "o1", "claude-3-7-sonnet", "mistral-large"]),
    executant: findBest(["gpt-4o", "gpt-4.1", "claude-3-5-sonnet"])
  };

  COUNCIL_AGENTS.forEach(agent => {
    agent.model = mapping[agent.id] || pool[0];
  });

  const chairModel = findBest(["claude-3-7-sonnet", "claude-sonnet-4", "gpt-4o", "gemini-2.5-pro"]) || pool[0];
  Object.values(CHAIR_AGENTS).forEach(chair => {
    chair.model = chairModel;
  });
}

function buildAgentPrompt(topic, transcript, currentRound, totalRounds) {
  const isNovel = profileSelect && profileSelect.value === "novel";
  const isPreMortem = document.getElementById("premortemCheck")?.checked;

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

  // Injection d'UNE SEULE règle méthodologique par round (placée à la fin pour un impact maximal)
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
  const selectedMode = modelSelect.value;
  const safeFallback = availableModels.find(m =>
    (m.includes("gpt-4o") || m.includes("gemini-2.5-flash") || m.includes("mistral")) && !m.includes("fable")
  ) || availableModels[0] || selectedMode;

  const model = retryCount > 0 ? safeFallback : ((selectedMode === "mix") ? (agentModel || safeFallback) : selectedMode);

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
        { role: "system", content: systemInstruction },
        { role: "user", content: userText }
      ],
      temperature: temperature,
      max_tokens: maxTokens
    })
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    const errMsg = errData.error?.message || `HTTP ${response.status}`;

    // Gestion automatique des guardrails, rate limits (429) ou cooldowns temporaires
    if (retryCount < 2 && (response.status === 404 || response.status === 429 || response.status === 503 || errMsg.includes("guardrail") || errMsg.includes("cooldown"))) {
      updateStatus(`⏳ Modèle ${model} indisponible (${errMsg.slice(0, 40)}...). Bascule dans 6s sur ${safeFallback}...`);
      await new Promise(resolve => setTimeout(resolve, 6000));
      return callMammouth(apiKey, systemInstruction, userText, temperature, maxTokens, safeFallback, retryCount + 1);
    }
    throw new Error(errMsg);
  }

  const data = await response.json();
  const text = data.choices?.[0]?.message?.content || "";

  if (!text) {
    throw new Error("Réponse vide reçue de l'API Mammouth.");
  }

  return text;
}

function appendAgentCard(agent, round, markdownText) {
  const card = document.createElement("div");
  card.className = "agent-card";
  card.style.setProperty("--agent-color", agent.color);
  const usedModel = modelSelect.value === "mix" ? (agent.model || availableModels[0] || "") : modelSelect.value;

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
  startBtn.disabled = running;
  stopBtn.classList.toggle("hidden", !running);
}

function updateStatus(msg) {
  statusBar.textContent = msg;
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