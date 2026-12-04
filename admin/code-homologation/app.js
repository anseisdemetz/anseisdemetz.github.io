/* =====================================================================
   Registre des Codes d'Homologation — CompaRecycle
   Données persistées dans localStorage
===================================================================== */

const STORE_KEY = 'homologation_codes_v1';
const RULES_KEY = 'homologation_rules_v1';
const AFFILIATES = ['Auchan', 'Carrefour', 'Orange', 'Blooo'];
const CATEGORIES = ['Mobile', 'Tablette', 'Écouteur', 'Ordinateur', 'Appareil photo'];
const LANGS = [
  { key: 'fr', label: 'Français (défaut)' },
  { key: 'en', label: 'English' },
  { key: 'de', label: 'Deutsch' },
  { key: 'nl', label: 'Nederlands' },
  { key: 'sv', label: 'Svenska' },
  { key: 'fi', label: 'Suomi' },
];
const COMBINAISON_DEFAUT = 'BBAAA'; // 5 positions

let codes = (JSON.parse(localStorage.getItem(STORE_KEY)) || seedData()).map(migrerAncienFormat);
let rules = JSON.parse(localStorage.getItem(RULES_KEY)) || {}; // rules[affilié][catégorie][idCode] = {exclClient, exclAI}

function renderImpactCell(code) {
  const result = calculerCombinaison(migrerAncienFormat(code));
  return [...result].map(c =>
    `<span class="impact-badge impact-${c}">${c}</span>`
  ).join(' ');
}

function migrerAncienFormat(code) {
  // Normalise les anciennes catégories (cat: chaîne) vers le format multi-catégorie.
  const categoriesExistantes = Array.isArray(code.categories) ? code.categories : [code.cat];
  code.categories = [...new Set(categoriesExistantes
    .filter(categorie => typeof categorie === 'string' && CATEGORIES.includes(categorie)))];
  if (!code.categories.length) code.categories = [CATEGORIES[0]];
  // `cat` est conservé comme alias de compatibilité pour les anciennes intégrations.
  code.cat = code.categories[0];

  // Les anciens enregistrements stockaient parfois une chaîne de 5 lettres.
  if (typeof code.impact === 'string' && /^[ABCD]{5}$/.test(code.impact)) {
    code.impacts = [...code.impact].map((valeur, i) => ({ position: i + 1, valeur }))
      .filter(im => im.valeur !== COMBINAISON_DEFAUT[im.position - 1]);
    delete code.impact;
  } else if (!Array.isArray(code.impacts)) {
    code.impacts = [];
    delete code.impact;
  }
  return code;
}

function seedData() {
  const raw = [
    [4002,'1010 - Pièce d\'identité manquante ou illisible','Administratif','Missing or illegible identity document','Fehlender oder unleserlicher Identitätsnachweis','Fehlender oder unleserlicher Ausweis','BBAAA','Non','Non'],
    [4006,'1050 - Contrefaçon','Pré-diagnostic','Counterfeit','Fälschung','Vervalst','DDDDD','Oui','Oui'],
    [4007,'1060 - Réception non conforme (objet autre que le produit attendu, colis vide)','Pré-diagnostic','Non-compliant delivery (item other than the expected product, empty package)','Nicht konforme Lieferung','Niet-conforme ontvangst','DDDDD','Oui','Oui'],
    [4008,'1070 - Produit factice','Pré-diagnostic','Fake product','Gefälschtes Produkt','Nepproduct','DDDDD','Oui','Oui'],
    [4009,'1080 - Produit jailbreaké','Pré-diagnostic','Jailbroken product','Jailbreaktes Produkt','Gejailbreakt product','DDDDD','Oui','Oui'],
    [4010,'1090 - Bloqué MDM Flotte entreprise','Pré-diagnostic','Blocked MDM Company fleet','Gesperrt MDM Unternehmensflotte','Geblokkeerd MDM-bedrijfswagenpark','DDDDD','Oui','Oui'],
    [4011,'1100 - Compte Google / IOS actif / Code de verrouillage actif - Activation impossible','Pré-diagnostic','Active Google/iOS account/active lock code - Activation not possible','Aktives Google-/iOS-Konto','Actief Google-/IOS-account','DDDDD','Oui','Oui'],
    [4013,'1130 - Produit Blacklisté / Volé','Pré-diagnostic','Blacklisted/Stolen Product','Produkt auf der schwarzen Liste / gestohlen','Product op zwarte lijst / gestolen','DDDDD','Oui','Oui'],
    [4014,'5010 - Produit différent','Pré-diagnostic','Different product','Anderes Produkt','Ander product','BBAAA','Oui','Non'],
    [4015,'5020 - IMEI / N° de série différent','Pré-diagnostic','Different IMEI / Serial number','IMEI / Seriennummer anders','Ander IMEI/serienummer','BBAAA','Oui','Non'],
    [4018,'2010 - Écran - Micro rayure(s) invisible(s) à plus de 20cm et non sensible(s)','Pré-diagnostic','Screen - Micro scratches invisible from more than 20cm','Mikro-Kratzer nicht sichtbar','Microkrasjes onzichtbaar','BBBAA','Oui','Non'],
    [4019,'2020 - Écran - Rayure(s)/Impact(s) visible(s) à plus de 20cm et sensible(s)','Pré-diagnostic','Screen - Scratches visible from more than 20cm','Kratzer sichtbar','Krassen zichtbaar','BBCAA','Oui','Non'],
    [4020,'2030 - Écran - Très abimé / Cassé','Pré-diagnostic','Screen – Heavily damaged / Broken','Stark beschädigt / Zerbrochen','Zwaar beschadigd','BBDAA','Oui','Non'],
    [4049,'3010 - Le produit ne s\'allume pas','Diagnostic','The product does not switch on','Lässt sich nicht einschalten','Schakelt niet in','DBAAA','Non','Non'],
    [4050,'3020 - Connecteur de charge défectueux','Diagnostic','Defective charging connector','Defekter Ladeanschluss','Defecte oplaadconnector','DBAAA','Non','Non'],
    [4064,'3160 - Touch ID/Face ID défectueux','Diagnostic','Defective Touch ID/Face ID','Touch ID/Face ID defekt','Touch ID/Face ID defect','DBAAA','Oui','Non'],
    [4104,'1170 - Jumelage actif / Jumelage impossible','Pré-diagnostic','Active pairing / Pairing not possible','Aktive Partnerschaft','Actieve koppeling','DDDDD','Oui','Oui'],
    [4117,'1150 - Compte Marque actif ou SIMLOCK Opérateur','Pré-diagnostic','Active brand account or SIMLOCK Operator','Konto Marke aktiv oder SIMLOCK','Actief merkaccount of SIMLOCK','DDDDD','Oui','Oui'],
    [4119,'1000 - Batterie gonflée / DEEE','Pré-diagnostic','Swollen battery / WEEE','Aufgeblähte Batterie / WEEE','Opgezwollen batterij','DDDDD','Oui','Non'],
    [4126,'3502 - Touche(s) manquante(s)','Diagnostic','Missing key(s)','Fehlende Taste(n)','Ontbrekende toets(en)','BBADA','Non','Non'],
  ];
  return raw.map(r => ({
    id: r[0], code: r[1],
    groupe: mapGroupe(r[2]),
    categories: [mapCategorie(r[0], r[1])],
    fr: r[1].split(' - ').slice(1).join(' - ') || r[1],
    en: r[3], de: r[4], nl: r[5], sv: '', fi: '',
    impacts: [...(r[6] || COMBINAISON_DEFAUT)].map((valeur, i) => ({ position: i + 1, valeur }))
      .filter(im => im.valeur !== COMBINAISON_DEFAUT[im.position - 1]),
    photo: r[7], quarantaine: r[8],
  }));
}

function mapGroupe(type) {
  if (type === 'Administratif') return 'Administratif';
  if (type === 'Pré-diagnostic') return 'Cosmétique';
  return 'Fonctionnel'; // Diagnostic
}

function mapCategorie(id, code) {
  const n = parseInt(code);
  if (n >= 3000 && n < 3500) return 'Mobile';
  if (n >= 2000 && n < 3000) return 'Ordinateur';
  if (n >= 1000 && n < 2000) return 'Mobile';
  return 'Mobile';
}

function normaliserCategories(code) {
  if (!Array.isArray(code.categories)) {
    code.categories = typeof code.cat === 'string' ? [code.cat] : [];
  }
  code.categories = [...new Set(code.categories.filter(categorie => CATEGORIES.includes(categorie)))];
  if (!code.categories.length && CATEGORIES.includes(code.cat)) code.categories = [code.cat];
  if (!code.categories.length) code.categories = [CATEGORIES[0]];
  code.cat = code.categories[0];
  return code.categories;
}

function getSelectedCategories() {
  return [...(document.getElementById('categoryCheckboxes')?.querySelectorAll('input[type="checkbox"]') || [])]
    .filter(input => input.checked).map(input => input.value);
}

function setSelectedCategories(selected) {
  const selection = Array.isArray(selected) ? selected : [selected];
  document.querySelectorAll('#categoryCheckboxes input[type="checkbox"]').forEach(input => {
    input.checked = selection.includes(input.value);
  });
}

function buildCategoryCheckboxes() {
  const oldSelect = document.getElementById('cCat');
  if (!oldSelect) return;
  const wrap = document.createElement('div');
  wrap.id = 'categoryCheckboxes';
  wrap.className = 'grid grid-cols-2 gap-x-4 gap-y-2 mt-2';
  wrap.setAttribute('role', 'group');
  wrap.setAttribute('aria-label', 'Catégories associées');
  wrap.innerHTML = CATEGORIES.map((categorie, index) => `
    <label class="flex items-center gap-2 text-sm">
      <input type="checkbox" class="checkbox category-checkbox" value="${categorie}"
             id="cCategory${index}" aria-label="${categorie}">
      <span>${categorie}</span>
    </label>`).join('');
  oldSelect.replaceWith(wrap);
  setSelectedCategories([CATEGORIES[0]]);
}

function buildLanguageTabs() {
  const fields = LANGS.map(l => document.getElementById('c' + l.key.toUpperCase()))
    .filter(Boolean);
  if (fields.length < 2) return;

  // Chaque champ de langue : on remonte au conteneur qui l'englobe (label/div)
  let wrappers = fields.map(f => f.closest('label, div') || f);

  // Dédoublonnage : plusieurs champs peuvent partager le même conteneur
  wrappers = [...new Set(wrappers)];

  // 1) Conteneur dédié aux langues, en colonne, pleine largeur
  const langContainer = document.createElement('div');
  langContainer.id = 'langFieldsContainer';
  langContainer.className = 'col-span-2 flex flex-col';

  // 2) Barre d'onglets
  const bar = document.createElement('div');
  bar.id = 'langTabs';
  bar.className = 'flex flex-wrap gap-1 border-b border-slate-200 mb-3';
  bar.setAttribute('role', 'tablist');
  bar.innerHTML = LANGS.map((l, i) => `
    <button type="button" role="tab" data-lang="${l.key}"
            class="lang-tab px-3 py-1.5 text-sm font-medium rounded-t-lg border-b-2
                   ${i === 0
                     ? 'border-primary-600 text-primary-700 bg-primary-50'
                     : 'border-transparent text-slate-500 hover:text-slate-700'}">
      ${l.label}</button>`).join('');
  langContainer.appendChild(bar);

  // 3) Les champs de langue sont déplacés DANS le conteneur dédié
  wrappers.forEach(w => langContainer.appendChild(w));

  // 4) Le conteneur est inséré juste avant le bloc des catégories
  const catBlock = document.getElementById('categoryCheckboxes');
  if (catBlock) {
    // On remonte au conteneur de plus haut niveau du bloc catégories
    const catAnchor = catBlock.closest('label, div') || catBlock;
    catAnchor.parentNode.insertBefore(langContainer, catAnchor);
  } else {
    langContainer.parentNode; // sécurité
    wrappers[0].parentNode.insertBefore(langContainer, wrappers[0]);
  }

  function showLang(key) {
    LANGS.forEach(l => {
      const field = document.getElementById('c' + l.key.toUpperCase());
      const wrap = field?.closest('label, div');
      if (wrap) wrap.classList.toggle('hidden', l.key !== key);
    });
    bar.querySelectorAll('.lang-tab').forEach(tab => {
      const active = tab.dataset.lang === key;
      tab.className = 'lang-tab px-3 py-1.5 text-sm font-medium rounded-t-lg border-b-2 ' +
        (active
          ? 'border-primary-600 text-primary-700 bg-primary-50'
          : 'border-transparent text-slate-500 hover:text-slate-700');
    });
  }

  bar.addEventListener('click', e => {
    const tab = e.target.closest('.lang-tab');
    if (tab) showLang(tab.dataset.lang);
  });

  showLang('fr');
}

function save() {
  localStorage.setItem(STORE_KEY, JSON.stringify(codes));
  localStorage.setItem(RULES_KEY, JSON.stringify(rules));
}

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(t._t);
  t._t = setTimeout(() => t.classList.add('hidden'), 2500);
}

function openModal(id) { document.getElementById(id).classList.remove('hidden'); }
function closeModal(id) { document.getElementById(id).classList.add('hidden'); }
document.querySelectorAll('.modal').forEach(m => m.addEventListener('click', e => { if (e.target === m) m.classList.add('hidden'); }));

function getFiltered() {
  const q = fSearch.value.toLowerCase();
  const g = fGroup.value, c = fCat.value, p = fPhoto.value, qu = fQuar.value;
  return codes.filter(x =>
    (!q || x.code.toLowerCase().includes(q) || x.fr.toLowerCase().includes(q) || String(x.id).includes(q)) &&
    (!g || x.groupe === g) && (!c || normaliserCategories(x).includes(c)) &&
    (!p || x.photo === p) && (!qu || x.quarantaine === qu)
  ).sort((a, b) => a.code.localeCompare(b.code));
}

function renderTable() {
  const list = getFiltered();
  document.getElementById('count').textContent = `${list.length} code(s)`;
  tbody.innerHTML = list.map(x => `
    <tr class="hover:bg-slate-50">
      <td class="px-4 py-2 text-slate-400">${x.id}</td>
      <td class="px-4 py-2 font-mono font-medium">${x.code.split(' - ')[0]}</td>
      <td class="px-4 py-2 max-w-xs">${x.fr}</td>
      <td class="px-4 py-2">${groupBadge(x.groupe)}</td>
      <td class="px-4 py-2 text-slate-500">${normaliserCategories(x).join(', ')}</td>
      <td class="px-4 py-2">${renderImpactCell(x)}</td>
      <td class="px-4 py-2 text-center">${x.photo === 'Oui' ? '✅' : '—'}</td>
      <td class="px-4 py-2 text-center">${x.quarantaine === 'Oui'
        ? '<span class="text-rose-600 font-semibold">🔒</span>' : '—'}</td>
      <td class="px-4 py-2 text-right whitespace-nowrap">
        <button onclick="editCode(${x.id})" class="text-primary-600 hover:text-primary-800 mr-3" title="Modifier">✏️</button>
        <button onclick="deleteCode(${x.id})" class="text-rose-500 hover:text-rose-700" title="Supprimer">🗑️</button>
      </td>
    </tr>`).join('');
}

function groupBadge(g) {
  const map = { 'Administratif':'bg-slate-100 text-slate-600', 'Cosmétique':'bg-violet-100 text-violet-700', 'Fonctionnel':'bg-teal-100 text-teal-700' };
  return `<span class="px-2 py-0.5 rounded text-xs font-semibold ${map[g]}">${g}</span>`;
}

function openCodeModal() {
  modalCodeTitle.textContent = 'Nouveau code d\'homologation';
  formCode.reset();
  setSelectedCategories([CATEGORIES[0]]);
  cIdManuel.value = Math.max(0, ...codes.map(c => c.id)) + 1;
  document.querySelectorAll('.impact-sel').forEach((select, i) => {
    select.value = COMBINAISON_DEFAUT[i];
  });
  updateCombPreview();
  cPhoto.checked = false; cQuar.checked = false;
  openModal('modalCode');
}

function editCode(id) {
  const x = codes.find(c => c.id === id);
  if (!x) return;
  migrerAncienFormat(x);
  const combination = calculerCombinaison(x);
  modalCodeTitle.textContent = 'Modifier le code ' + x.code;
  cIdManuel.value = x.id; cIdManuel.disabled = true;
  cCode.value = x.code; cGroupe.value = x.groupe;
  setSelectedCategories(normaliserCategories(x));
  cFR.value = x.fr; cEN.value = x.en; cDE.value = x.de; cNL.value = x.nl; cSV.value = x.sv; cFI.value = x.fi;
  [...document.querySelectorAll('.impact-sel')].forEach((select, i) => {
    select.value = combination[i];
  });
  updateCombPreview();
  cPhoto.checked = x.photo === 'Oui'; cQuar.checked = x.quarantaine === 'Oui';
  openModal('modalCode');
}

formCode.addEventListener('submit', e => {
  e.preventDefault();
  const selectedCategories = getSelectedCategories();
  if (!selectedCategories.length) {
    toast('❌ Sélectionnez au moins une catégorie');
    document.getElementById('categoryCheckboxes')?.querySelector('input')?.focus();
    return;
  }
  const id = parseInt(cIdManuel.value);
  const rec = {
    id, code: cCode.value.trim(), groupe: cGroupe.value,
    categories: getSelectedCategories(),
    fr: cFR.value.trim(), en: cEN.value.trim(), de: cDE.value.trim(),
    nl: cNL.value.trim(), sv: cSV.value.trim(), fi: cFI.value.trim(),
    impacts: combinationToImpacts([...document.querySelectorAll('.impact-sel')].map(select => select.value).join('')),
    photo: cPhoto.checked ? 'Oui' : 'Non',
    quarantaine: cQuar.checked ? 'Oui' : 'Non',
  };
  if (!cIdManuel.disabled) {
    if (codes.some(c => c.id === id)) return toast('❌ ID déjà utilisé');
    codes.push(rec);
  } else {
    codes = codes.map(c => c.id === id ? rec : c);
  }
  save(); renderTable(); closeModal('modalCode');
  cIdManuel.disabled = false;
  toast('✅ Code enregistré');
});

function deleteCode(id) {
  if (!confirm('Supprimer ce code d\'homologation ?')) return;
  codes = codes.filter(c => c.id !== id);
  save(); renderTable(); toast('Code supprimé');
}

function openAffiliates() { openModal('modalAff'); renderAffRules(); }

function getRule(aff, cat, codeId) {
  return (rules[aff]?.[cat]?.[codeId]) || { exclClient: 'Non', exclAI: 'Non' };
}

function renderAffRules() {
  const aff = affSelect.value, cat = affCat.value;
  ensureBulkApplyUI();
  affBody.innerHTML = codes.filter(c => normaliserCategories(c).includes(cat)).map(c => {
    const r = getRule(aff, cat, c.id);
    return `
    <tr class="hover:bg-slate-50">
      <td class="px-3 py-2 font-mono">${c.code.split(' - ')[0]}</td>
      <td class="px-3 py-2 max-w-sm">${c.fr}</td>
      <td class="px-3 py-2">${groupBadge(c.groupe)}</td>
      <td class="px-3 py-2 text-center">
        <select onchange="setRule('${aff}','${cat}',${c.id},'exclClient',this.value)"
                class="input w-20 mx-auto text-xs ${r.exclClient==='Oui'?'!bg-amber-50 !border-amber-300':''}">
          <option ${r.exclClient==='Non'?'selected':''}>Non</option>
          <option ${r.exclClient==='Oui'?'selected':''}>Oui</option>
        </select>
      </td>
      <td class="px-3 py-2 text-center">
        <select onchange="setRule('${aff}','${cat}',${c.id},'exclAI',this.value)"
                class="input w-20 mx-auto text-xs ${r.exclAI==='Oui'?'!bg-amber-50 !border-amber-300':''}">
          <option ${r.exclAI==='Non'?'selected':''}>Non</option>
          <option ${r.exclAI==='Oui'?'selected':''}>Oui</option>
        </select>
      </td>
    </tr>`;
  }).join('');
}

/** Ajoute le panneau d'application en masse dans la modale des règles. */
function ensureBulkApplyUI() {
  if (document.getElementById('bulkApplyBlock')) return;
  const table = affBody?.closest('.overflow-auto');
  if (!table) return;
  const block = document.createElement('section');
  block.id = 'bulkApplyBlock';
  block.className = 'flex flex-wrap items-end gap-3 mb-4 p-3 rounded-lg border border-sky-200 bg-sky-50';
  block.innerHTML = `
    <div class="font-semibold text-sky-900 w-full">Appliquer en masse</div>
    <label class="text-sm">Paramètre
      <select id="bulkRuleField" class="input ml-2">
        <option value="exclClient">Exclus prix client/affilié</option>
        <option value="exclAI">Exclus prix AI Vision</option>
      </select>
    </label>
    <label class="text-sm">Valeur
      <select id="bulkRuleValue" class="input ml-2">
        <option value="Oui">Oui</option><option value="Non">Non</option>
      </select>
    </label>
    <button type="button" class="btn-primary" onclick="applyBulkRule()">Appliquer à la catégorie</button>`;
  table.parentNode.insertBefore(block, table);
}

function applyBulkRule() {
  const aff = affSelect.value, cat = affCat.value;
  const field = document.getElementById('bulkRuleField')?.value;
  const value = document.getElementById('bulkRuleValue')?.value;
  if (!['exclClient', 'exclAI'].includes(field) || !['Oui', 'Non'].includes(value)) return;
  rules[aff] = rules[aff] || {};
  rules[aff][cat] = rules[aff][cat] || {};
  codes.filter(code => normaliserCategories(code).includes(cat)).forEach(code => {
    rules[aff][cat][code.id] = { ...getRule(aff, cat, code.id), [field]: value };
  });
  save(); renderAffRules();
  toast(`Application en masse : ${aff} / ${cat}`);
}

function setRule(aff, cat, codeId, field, val) {
  rules[aff] = rules[aff] || {};
  rules[aff][cat] = rules[aff][cat] || {};
  rules[aff][cat][codeId] = { ...getRule(aff, cat, codeId), [field]: val };
  save(); toast(`Règle mise à jour : ${aff} / ${cat}`);
}

function resetAffCat() {
  const aff = affSelect.value, cat = affCat.value;
  if (rules[aff]?.[cat]) { delete rules[aff][cat]; save(); renderAffRules(); toast('↺ Vue réinitialisée'); }
}

function calculerCombinaison(code, base = COMBINAISON_DEFAUT) {
  const chars = base.split('');
  (code.impacts || []).forEach(({ position, valeur }) => {
    const i = position - 1;
    if (i >= 0 && i < 5) chars[i] = valeur;
  });
  return chars.join('');
}

/** Combination résultante quand PLUSIEURS codes s'appliquent au même produit. */
function calculerCombinaisonGlobale(listeCodes) {
  const chars = COMBINAISON_DEFAUT.split('');
  listeCodes.forEach(c =>
    (c.impacts || []).forEach(({ position, valeur }) => {
      const i = position - 1;
      if (i >= 0 && i < 5) chars[i] = valeur;
    })
  );
  return chars.join('');
}

/** Points d'impact dégradés (valeur ≠ valeur de défaut à cette position). */
function positionsImpacted(code) {
  const defaut = COMBINAISON_DEFAUT.split('');
  return (code.impacts || [])
    .filter(im => im.valeur !== defaut[im.position - 1])
    .map(im => im.position);
}

/** Convertit une combinaison complète en règles d'impact par position. */
function combinationToImpacts(combination) {
  return [...combination].map((valeur, i) => ({ position: i + 1, valeur }))
    .filter(im => im.valeur !== COMBINAISON_DEFAUT[im.position - 1]);
}

function updateCombPreview() {
  const combination = [...document.querySelectorAll('.impact-sel')]
    .map(select => select.value).join('');
  const preview = document.getElementById('combPreview');
  if (preview) preview.textContent = combination;
}

/** Construit les cinq sélecteurs alignés correspondant à BBAAA. */
function buildImpactSelectors() {
  const wrap = document.getElementById('impactRules');
  if (!wrap) return;
  wrap.className = 'flex flex-nowrap items-center gap-2';
  wrap.innerHTML = Array.from({ length: 5 }, (_, i) => `
    <select class="input impact-sel w-16 text-center" aria-label="Valeur de la position ${i + 1}">
      ${['A', 'B', 'C', 'D'].map(value => `<option value="${value}">${value}</option>`).join('')}
    </select>`).join('');
  wrap.querySelectorAll('.impact-sel').forEach((select, i) => {
    select.value = COMBINAISON_DEFAUT[i];
    select.addEventListener('change', updateCombPreview);
  });

  // Retire l'ancien bouton d'ajout de règle resté dans le HTML compagnon.
  const legacyButton = wrap.nextElementSibling;
  if (legacyButton?.matches('button[onclick="addImpactRule()"]')) legacyButton.remove();
  updateCombPreview();
}

/* ---------- Init ---------- */
buildCategoryCheckboxes();
buildLanguageTabs();
buildImpactSelectors();
renderTable();

