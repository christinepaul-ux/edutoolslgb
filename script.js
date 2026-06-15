/**
 * ECOLINT – Outils éducatifs LGB
 * script.js
 *
 * ⚠️  AVANT DE DÉPLOYER : remplacer SHEET_CSV_URL par l'URL
 *    obtenue via Fichier > Publier sur le web > CSV dans Google Sheets.
 *    Elle ressemble à :
 *    https://docs.google.com/spreadsheets/d/VOTRE_ID/export?format=csv&gid=0
 */

const SHEET_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vSu6GUPSHrFVcgjHQmm9hbP8N4S-hTrmz6FKG6t5NWhgTnfoR_6A9ZI4sbySTkt1bx80i7Op5scR88r/pub?gid=507466166&single=true&output=csv";

// ─── ÉTAT GLOBAL ─────────────────────────────────────────────────────────────
let allTools   = [];
let lang       = "fr";   // "fr" | "en"
let activeFilters = { matiere: null, cycle: null, prix: null, langue: null };
let searchQuery   = "";

// Ordre souhaité des matières
const MATIERE_ORDER = [
  "Mathématiques","FLE","Anglais","Espagnol","Italien","Allemand",
  "Humanités","Sciences","Programmation"
];

// ─── BOOT ─────────────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  loadData();
  document.getElementById("langToggle").addEventListener("click", toggleLang);
  document.getElementById("searchInput").addEventListener("input", e => {
    searchQuery = e.target.value.trim().toLowerCase();
    render();
  });
  document.getElementById("resetFilters").addEventListener("click", resetAll);
});

// ─── CHARGEMENT CSV ───────────────────────────────────────────────────────────
async function loadData() {
  try {
    const res  = await fetch(SHEET_CSV_URL);
    const text = await res.text();
    allTools   = parseCSV(text);
    document.getElementById("loadingState").hidden = true;
    buildFilters();
    render();
  } catch (err) {
    document.getElementById("loadingState").innerHTML =
      `<p style="color:var(--red)">⚠️ Impossible de charger les données.<br><small>${err.message}</small></p>`;
  }
}

// ─── PARSEUR CSV ROBUSTE ──────────────────────────────────────────────────────
function parseCSV(text) {
  const lines  = text.trim().split("\n");
  const header = splitCSVLine(lines[0]);
  const idx    = {};
  header.forEach((h, i) => { idx[h.trim()] = i; });

  return lines.slice(1).map(line => {
    const cols = splitCSVLine(line);
    const get  = key => (cols[idx[key]] || "").trim().replace(/^"|"$/g, "");
    return {
      nom:      get("Nom"),
      url:      get("URL"),
      descFr:   get("Description FR"),
      descEn:   get("Description EN"),
      cycle:    get("Cycle"),
      langue:   get("Langue"),
      prix:     get("Prix"),
      matiere:  get("Matière"),
      actif:    get("Lien actif"),
      tags:     get("Tags"),
      verifie:  get("Source vérifiée"),
    };
  }).filter(t => t.nom && t.url);
}

function splitCSVLine(line) {
  const result = [];
  let current  = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i+1] === '"') { current += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(current); current = "";
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

// ─── CONSTRUCTION DES FILTRES ─────────────────────────────────────────────────
function buildFilters() {
  // Matières — ordre fixe
  const matieres = MATIERE_ORDER.filter(m =>
    allTools.some(t => t.tags.split(";").map(s => s.trim()).includes(m) || t.matiere === m)
  );
  buildPillGroup("filterMatiere", matieres, "matiere");

  // Cycles — extraire les valeurs uniques
  const cycles = [...new Set(allTools.map(t => t.cycle).filter(Boolean))].sort();
  buildPillGroup("filterCycle", cycles, "cycle");

  // Prix
  const prix = ["Gratuit","Freemium","Payant"];
  buildPillGroup("filterPrix", prix, "prix");

  // Langues
  const langues = [...new Set(allTools.map(t => t.langue).filter(Boolean))].sort();
  buildPillGroup("filterLangue", langues, "langue");
}

function buildPillGroup(containerId, values, filterKey) {
  const container = document.getElementById(containerId);
  container.innerHTML = "";
  values.forEach(val => {
    const btn = document.createElement("button");
    btn.className    = "pill";
    btn.textContent  = val;
    btn.dataset.value = val;
    btn.setAttribute("role", "checkbox");
    btn.setAttribute("aria-checked", "false");
    btn.addEventListener("click", () => {
      const isActive = activeFilters[filterKey] === val;
      activeFilters[filterKey] = isActive ? null : val;
      // Mise à jour visuelle de tous les pills du groupe
      container.querySelectorAll(".pill").forEach(p => {
        const active = p.dataset.value === activeFilters[filterKey];
        p.classList.toggle("active", active);
        p.setAttribute("aria-checked", active ? "true" : "false");
      });
      render();
    });
    container.appendChild(btn);
  });
}

// ─── FILTRAGE ─────────────────────────────────────────────────────────────────
function getFiltered() {
  return allTools.filter(tool => {
    // Recherche texte
    if (searchQuery) {
      const haystack = [tool.nom, tool.descFr, tool.descEn, tool.matiere, tool.tags]
        .join(" ").toLowerCase();
      if (!haystack.includes(searchQuery)) return false;
    }

    // Filtre Matière — cherche dans Tags (multi-domaines) ET Matière principale
    if (activeFilters.matiere) {
      const toolTags = tool.tags.split(";").map(s => s.trim());
      if (!toolTags.includes(activeFilters.matiere) && tool.matiere !== activeFilters.matiere)
        return false;
    }

    // Filtre Cycle — correspondance partielle
    if (activeFilters.cycle && tool.cycle !== activeFilters.cycle) return false;

    // Filtre Prix
    if (activeFilters.prix &&
        tool.prix.toLowerCase() !== activeFilters.prix.toLowerCase()) return false;

    // Filtre Langue
    if (activeFilters.langue && tool.langue !== activeFilters.langue) return false;

    return true;
  });
}

// ─── RENDU ────────────────────────────────────────────────────────────────────
function render() {
  const filtered = getFiltered();
  const grid     = document.getElementById("cardsGrid");
  const empty    = document.getElementById("emptyState");
  const count    = document.getElementById("resultsCount");

  if (filtered.length === 0) {
    grid.innerHTML = "";
    empty.hidden   = false;
    count.textContent = "";
  } else {
    empty.hidden   = true;
    count.textContent = lang === "fr"
      ? `${filtered.length} outil${filtered.length > 1 ? "s" : ""}`
      : `${filtered.length} tool${filtered.length > 1 ? "s" : ""}`;
    grid.innerHTML = filtered.map(renderCard).join("");
  }

  // Mettre à jour les textes bilingues
  updateLangTexts();
}

function renderCard(tool) {
  const desc   = lang === "fr" ? tool.descFr : (tool.descEn || tool.descFr);
  const status = cardStatus(tool.actif);
  const prixClass = "tag-prix-" + tool.prix.toLowerCase();

  // Tags matières (depuis la colonne Tags, pas juste Matière)
  const matieres = tool.tags
    ? tool.tags.split(";").map(s => s.trim()).filter(Boolean)
    : [tool.matiere];

  const matiereTags = matieres
    .map(m => `<span class="tag tag-matiere">${m}</span>`)
    .join("");

  return `
    <article class="card">
      <div class="card-top">
        <h2 class="card-name">${esc(tool.nom)}</h2>
        <span class="card-status ${status.cls}" title="${status.label}" aria-label="${status.label}"></span>
      </div>
      <p class="card-desc">${esc(desc)}</p>
      <div class="card-meta">
        ${matiereTags}
        <span class="tag tag-cycle">${esc(tool.cycle)}</span>
        <span class="tag ${prixClass}">${esc(tool.prix)}</span>
        <span class="tag tag-langue">${esc(tool.langue)}</span>
      </div>
      <a class="card-link" href="${esc(tool.url)}" target="_blank" rel="noopener noreferrer">
        ${lang === "fr" ? "Accéder" : "Open"}
      </a>
    </article>
  `;
}

function cardStatus(actif) {
  if (actif === "TRUE" || actif === "true" || actif === true)
    return { cls: "ok",      label: lang === "fr" ? "Lien actif" : "Link active" };
  if (actif === "BLOQUÉ")
    return { cls: "blocked", label: lang === "fr" ? "Non vérifiable" : "Unverifiable" };
  if (actif === "FALSE" || actif === "false" || actif === false)
    return { cls: "dead",    label: lang === "fr" ? "Lien mort" : "Dead link" };
  return { cls: "unknown",   label: lang === "fr" ? "Statut inconnu" : "Unknown status" };
}

function esc(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ─── LANGUE ───────────────────────────────────────────────────────────────────
function toggleLang() {
  lang = lang === "fr" ? "en" : "fr";

  const btn = document.getElementById("langToggle");
  btn.querySelector(".lang-active").textContent = lang.toUpperCase();
  btn.querySelector(".lang-other").textContent  = lang === "fr" ? "EN" : "FR";

  // Placeholder de la recherche
  const input = document.getElementById("searchInput");
  input.placeholder = lang === "fr"
    ? input.dataset.placeholderFr
    : input.dataset.placeholderEn;

  updateLangTexts();
  render();
}

function updateLangTexts() {
  document.querySelectorAll("[data-fr]").forEach(el => {
    el.textContent = lang === "fr" ? el.dataset.fr : el.dataset.en;
  });
}

// ─── RESET ────────────────────────────────────────────────────────────────────
function resetAll() {
  activeFilters  = { matiere: null, cycle: null, prix: null, langue: null };
  searchQuery    = "";
  document.getElementById("searchInput").value = "";
  document.querySelectorAll(".pill.active").forEach(p => {
    p.classList.remove("active");
    p.setAttribute("aria-checked", "false");
  });
  render();
}
