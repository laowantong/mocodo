'use strict';

// Open a generated URL without giving the new tab access to this page.
const openInNewTab = (href) => {
  const a = document.createElement("a");
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.href = href;
  a.style.display = "none";
  document.body.appendChild(a); // Append the link to the document
  a.click(); // Programmatically click the link
  document.body.removeChild(a); // Remove the link after clicking
};

// Notebook skeleton filled with the generated source and Mocodo options.
const basthon_template = JSON.stringify({
  cells: [
    {
      metadata: { trusted: true },
      cell_type: "code",
      source: "from mocodo.magic import mocodo",
      execution_count: null,
      outputs: [],
    },
    {
      metadata: { trusted: true },
      cell_type: "code",
      source: 'mocodo("""\n%%mocodo {options}\n{source}\n""")',
      execution_count: null,
      outputs: [],
    },
  ],
  metadata: {
    kernelspec: {
      name: "python3",
      display_name: "Python 3",
      language: "python",
    },
  },
  nbformat: 4,
  nbformat_minor: 2,
});

// Prevent overlapping requests from competing over the editor and output state.
var request_lock = false;
const draftStorageKey = "mocodo-draft";
var draftSaveTimer = null;

// Save the latest editor text after a short pause in typing.
function saveDraft() {
  if (draftSaveTimer !== null) clearTimeout(draftSaveTimer);
  draftSaveTimer = setTimeout(() => {
    localStorage.setItem(draftStorageKey, ace.edit("editor").getSession().getValue());
    draftSaveTimer = null;
  }, 500);
}

// Flush a pending draft save when the page is left.
function saveDraftImmediately() {
  if (draftSaveTimer === null) return;
  clearTimeout(draftSaveTimer);
  draftSaveTimer = null;
  localStorage.setItem(draftStorageKey, ace.edit("editor").getSession().getValue());
}

window.addEventListener("pagehide", saveDraftImmediately);

// Output formats and the metadata used to build their option controls.
var conversions = {
  "_url.url": {
    "default": true,
    "highlighting": "none",
    "title": "URL d&#39;une session Mocodo online pré-remplie avec le texte-source de votre MCD.",
    "name": "Lien de partage du MCD",
  },
  "_mld.mcd": {
    "default": false,
    "highlighting": "none",
    "title": "Résultat à réinjecter sous l&#39;onglet Entrée pour tracer un diagramme sagittal des relations.",
    "name": "Diagramme relationnel en Mocodo, clés étrangères&nbsp;&nbsp;",
  },
  "_mld.html": {
    "default": false,
    "highlighting": "markup",
    "title": "Affiché également au-dessous du diagramme conceptuel. Cliquez sur un schéma de relation pour faire apparaître une explication du passage du MCD au MLD.",
    "name": "Schéma relationnel expliqué",
  },
  "_prompt_for_types.md": {
    "default": false,
    "highlighting": "markdown",
    "title": "À copier-coller sous l&#39;IA conversationnelle de votre choix pour remplir les types des attributs.",
    "name": "Prompt de remplissage des types par IA",
    "advanced": false,
  },
  "_ddl.sql": {
    "default": false,
    "highlighting": "sql",
    "title": "DDL œcuménique, pour peu que vous utilisiez les types requis par le dialecte-cible (MySQL, SQLite, PostgreSQL, Oracle, SQL Server, etc.). Les libellés sont automatiquement privés de leurs accents et espaces pour éviter de polluer le code SQL avec des délimiteurs de chaînes, qui plus est non portables.",
    "name": "Script SQL de création des tables, libellés en&nbsp;&nbsp;",
  },
  "_prompt_for_cards.md": {
    "default": false,
    "highlighting": "markdown",
    "title": "À copier-coller sous l&#39;IA conversationnelle de votre choix pour ajouter les explications qui apparaîtront au survol des cardinalités.",
    "name": "Prompt d'explication des cardinalités par IA",
    "advanced": true,
  },
  "_data_dict_2.md": {
    "default": false,
    "highlighting": "markdown",
    "title": "Colonnes : attribut / descriptif.",
    "name": "Dictionnaire des données sur deux colonnes",
    "advanced": true,
  },
  "_data_dict_3.md": {
    "default": false,
    "highlighting": "markdown",
    "title": "Colonnes : entité ou association / attribut / type.",
    "name": "Dictionnaire des données sur trois colonnes",
    "advanced": true,
  },
  "_dependencies.gv": {
    "default": false,
    "highlighting": "graphviz",
    "title": "Vue simplifiée des contraintes de clés étrangères. Copiez-collez le résultat sur le site donné en lien pour visualiser le diagramme.",
    "name": "Graphe des dépendances pour <a href='https://dreampuf.github.io/GraphvizOnline/' target='_blank'>Graphviz</a>",
    "advanced": true,
  },
  "_mld.txt": {
    "default": false,
    "highlighting": "txt",
    "name": "Schéma relationnel en texte brut",
    "advanced": true,
  },
  "_mld.tex": {
    "default": false,
    "highlighting": "tex",
    "name": "Schéma relationnel en LaTeX",
    "advanced": true,
  },
  "_mld.md": {
    "default": false,
    "highlighting": "markdown",
    "name": "Schéma relationnel en Markdown",
    "advanced": true,
  },
  "_uml.puml": {
    "default": false,
    "highlighting": "none",
    "title": "Copiez-collez le résultat sur le site donné en lien pour visualiser le diagramme.",
    "name": "Diagramme de classes UML pour <a href='https://www.plantuml.com/plantuml/uml' target='_blank'>PlantUML</a>",
    "advanced": true,
  },
  "_ddl.dbml": {
    "default": false,
    "highlighting": "dbml",
    "title": "DBML (database markup language) est un langage dédié simple et lisible conçu pour définir des structures de base de données.",
    "name": "Définition de la base en <a href='https://dbdiagram.io/' target='_blank'>DBML</a>",
    "advanced": true,
  },
}

// Optional features exposed through the advanced settings controls.
var knowledge = {
  "advanced_tutorial": {
    "name": "Tutoriel (2/2)",
    "title": "Cochez pour remplacer la première partie du tutoriel par la seconde.",
    "default": false,
    "onchange": (checked) => setTutorialKnowledge(checked),
  },
  "weak": {
    "name": "Entité faible (ou identification relative), cardinalités notées&nbsp;&nbsp;",
    "title": "Cochez pour inclure des entités faibles dans les MCD aléatoires et certaines opérations de décomposition. Une entité faible est une entité dont l&#39;identifiant nécessite d&#39;être renforcé par une ou plusieurs entités dont elle dépend fonctionnellement. NB : laisser cette option non cochée ne vous empêchera pas de créer vous-même des entités faibles.",
    "default": false
  },
  "cluster": {
    "name": "Agrégation (ou pseudo-entité) / CIF",
    "title": "Cochez pour inclure une agrégation simple dans les MCD aléatoires et pour ajouter au menu « Révéler » une option permettant de la visualiser comme une Contrainte d&#39;intégrité fonctionnelle. Ces notions voisines traitent du cas où une des entités participant à une association est complètement déterminée par la connaissance d&#39;autres entités participantes : une ou plusieurs dans le cas général, toutes sous Mocodo.",
    "default": false,
    "onchange": (checked) => setClusterKnowledge(checked),
  },
  "constraints": {
    "name": "Contraintes d'unicité et d'optionalité",
    "title": "Cochez pour faire apparaître dans le schéma relationnel les contraintes d&#39unicité en exposant, d&#39optionalité comme des « ? », et de non-optionalité comme des « ! ». Ces notations sont non standard et peuvent gêner la lecture. NB : quel que soit votre choix, Mocodo ajoute systématiquement les contraintes UNIQUE, NULL ou NOT NULL appropriées dans le code SQL généré.",
    "default": false
  },
  "assoc_ids": {
    "name": "Autoriser les identifiants supplémentaires dans les associations",
    "title": "Cochez pour activer cette possibilité, non prévue par Merise, mais qui permet dans certains cas de produire un même schéma relationnel à partir d&#39un schéma conceptuel plus simple.",
    "default": false
  },
  "reproductibility": {
    "name": "Reproductibilité des tirages pseudo-aléatoires",
    "title": "Cochez pour que la longueur de la première ligne du texte-source soit prise comme germe du générateur pseudo-aléatoire. Ainsi, les algorithmes randomisés produiront toujours la même sortie sur un même texte-source.",
    "default": false
  },
  "random": {
    "name": "Masquage et génération aléatoire",
    "title": "Cochez pour ajouter un bouton donnant accès à des opérations de masquage des libellés et de génération d&#39exercices aléatoires.",
    "default": false,
    "onchange": (checked) => setRandomKnowledge(checked),
  },
  "decomposition": {
    "name": "Décomposition d'associations",
    "title": "Cochez pour ajouter un bouton donnant accès à des opérations de réécriture de certains types d&#39;associations.",
    "default": false,
    "onchange": (checked) => setDecompositionKnowledge(checked),
  },
}

// Initialize tab panels and delegate clicks within each tab list.
function createTabs() {
  document.querySelectorAll('ul.tabs').forEach((tabs) => {
    tabs.querySelectorAll('a:not(.active)').forEach((anchor) => {
      setTabContentVisibility(anchor, false);
    });

    tabs.addEventListener('click', (event) => {
      const anchor = event.target.closest('a');
      if (!anchor || !tabs.contains(anchor)) return;

      const active = tabs.querySelector('a.active');
      if (active) {
        active.classList.remove('active');
        setTabContentVisibility(active, false);
      }
      anchor.classList.add('active');
      setTabContentVisibility(anchor, true);
      event.preventDefault();
    });
  });
}

// Show or hide the panel referenced by a tab link.
function setTabContentVisibility(anchor, is_visible) {
  const content = document.querySelector(anchor.getAttribute('href'));
  if (content) {
    content.style.display = is_visible ? 'block' : 'none';
  }
}

// Switch tabs programmatically while keeping link and panel state in sync.
function activateTab(zone, target) {
  const active = document.querySelector(zone + ' a.active');
  const next = document.querySelector(target);
  if (!active || !next || active === next) return;

  active.classList.remove('active');
  setTabContentVisibility(active, false);
  next.classList.add('active');
  setTabContentVisibility(next, true);
}

// Append options to a select, marking the requested value as selected.
function createOptions(id, items, selected, on_demand_index) {
  const select = document.getElementById(id);
  items.forEach((elt) => {
    const option = document.createElement("option");
    option.value = elt;
    option.textContent = elt;
    option.selected = elt === selected;
    select.appendChild(option);
  });
}

// Build settings checkboxes, including advanced placement and change hooks.
function createCheckboxes(group, group_name) {
  const container = document.getElementById(group_name);
  const details = container.querySelector("details");
  Object.entries(group).forEach(([key, value]) => {
    const item = document.createElement("li");
    const wrapper = document.createElement("span");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.name = group_name + "[]";
    checkbox.id = key;
    checkbox.value = key;
    checkbox.defaultChecked = Boolean(value["default"]);
    checkbox.addEventListener("change", () => {
      markAsDirty();
      writeCookie();
      if (value["onchange"]) {
        value["onchange"](checkbox.checked);
      }
    });

    const label = document.createElement("label");
    label.htmlFor = key;
    if (value["title"]) {
      const titleTemplate = document.createElement("template");
      titleTemplate.innerHTML = value["title"];
      label.title = titleTemplate.content.textContent;
    }
    const nameTemplate = document.createElement("template");
    nameTemplate.innerHTML = value["name"];
    label.append(nameTemplate.content);
    wrapper.append(checkbox, " ", label);
    item.append(wrapper);

    if (value["advanced"]) {
      if (details) {
        details.append(item);
      }
    } else {
      if (details) {
        container.insertBefore(item, details);
      } else {
        container.append(item);
      }
    }
  });
}

// Move an existing menu beside the input that controls its formatting.
function appendMenuToInput(menuId, inputId) {
  document.getElementById(inputId).parentNode.appendChild(document.getElementById(menuId));
}

// Create a geometry field with the shared focus behavior used by adjustments.
function createGeometryInput(id, value, has_minimum = false) {
  const input = document.createElement("input");
  input.value = value;
  input.type = "text";
  input.name = id;
  input.id = id;
  input.addEventListener("focus", markAsMoved);
  if (has_minimum) {
    input.setAttribute("min", "0");
  }
  return input;
}

// Rebuild the crop-size fields from the latest geometry response.
function refreshSize(geo) {
  const row = document.createElement("div");
  const label = document.createElement("label");
  label.textContent = "\u00a0";
  row.append(
    label,
    " ",
    createGeometryInput("width", geo.width, true),
    " ",
    createGeometryInput("height", geo.height, true)
  );
  document.getElementById("size").replaceChildren(row);
}

// Rebuild editable center coordinates for every diagram box.
function refreshCoordinates(geo) {
  const rows = [];
  geo["cx"].forEach((item, i) => {
    const row = document.createElement("div");
    const label = document.createElement("label");
    label.textContent = item[0];
    row.append(
      label,
      " ",
      createGeometryInput("cx" + i, item[1], true),
      " ",
      createGeometryInput("cy" + i, geo["cy"][i][1], true)
    );
    rows.push(row);
  });
  document.getElementById("coords").replaceChildren(...rows);
}

// Rebuild editable cardinality-offset fields from the geometry response.
function refreshCardinalities(geo) {
  const rows = [];
  geo["shift"].forEach((item, i) => {
    const id = "shift" + i;
    const row = document.createElement("div");
    const label = document.createElement("label");
    label.htmlFor = id;
    label.textContent = item[0];
    row.append(label, " ", createGeometryInput(id, item[1]));
    rows.push(row);
  });
  document.getElementById("cards").replaceChildren(...rows);
}

// Rebuild editable association-arrow position fields.
function refreshArrows(geo) {
  const rows = [];
  geo["ratio"].forEach((item, i) => {
    const id = "ratio" + i;
    const row = document.createElement("div");
    const label = document.createElement("label");
    label.htmlFor = id;
    label.textContent = item[0];
    row.append(label, " ", createGeometryInput(id, item[1]));
    rows.push(row);
  });
  document.getElementById("arrows").replaceChildren(...rows);
}

// Insert the generated SVG, fit it to its container, and reset paging markers.
function refreshDiagram(result) {
  const container = document.getElementById("diagramOutput");
  container.innerHTML = result["svg"];
  const svg = container.querySelector("svg");
  const containerWidth = container.clientWidth;
  if (svg && containerWidth) {
    const { width: svgWidth, height: svgHeight } = svg.getBoundingClientRect();
    if (svgWidth > containerWidth) {
      const scale = containerWidth / svgWidth;
      svg.setAttribute("width", svgWidth * scale);
      svg.setAttribute("height", svgHeight * scale);
    }
  }
  // switch to last page
  container.querySelectorAll(".diagram_page").forEach((page) => {
    page.setAttribute("visibility", "visible");
  });
  container.querySelectorAll(".pager_dot").forEach((dot) => {
    dot.setAttribute("fill", "gray");
  });
}

// Render conversion outputs, their copy actions, and the relational supplement.
function refreshConvertOutput(result) {
  const output = document.getElementById("convertOutput");
  const fragment = document.createDocumentFragment();
  let supplement = "";
  result["conversions"].forEach((item, i) => {
    const conversion = conversions[item[0]];
    const name = conversion["name"].replace(/,.*$/, "");
    const fieldset = document.createElement("fieldset");
    fieldset.className = "listing";

    const legend = document.createElement("legend");
    const nameTemplate = document.createElement("template");
    nameTemplate.innerHTML = name;
    legend.append("⧉ ", nameTemplate.content);

    const pre = document.createElement("pre");
    const code = document.createElement("code");
    code.className = "language-" + conversion["highlighting"];
    code.id = "code-" + i;
    code.textContent = item[1];
    pre.append(code);
    fieldset.append(legend, pre);
    fragment.append(fieldset);

    legend.addEventListener("click", (event) => {
      if (event.target.closest("a")) return;
      navigator.clipboard.writeText(code.textContent + "\n");
      highlightCode(code);
    });

    if (item[0] == "_mld.html") {
      supplement = item[1].replace(/&lt;/g, "<");
    }
  });
  output.replaceChildren(fragment);
  document.getElementById("diagramOutputSupplement").innerHTML = supplement;
}

// Briefly highlight copied code unless the user prefers reduced motion.
function highlightCode(element) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  playCssAnimation(element, "code-highlight", "code-highlight");
}

// Cancel transient animations before applying an explicit display state.
function setElementDisplay(element, display) {
  element.onanimationend = null;
  element.getAnimations().forEach((animation) => animation.cancel());
  element.classList.remove("fade-out", "code-highlight", "toolbar-appearing", "toolbar-reflow");
  element.style.removeProperty("--toolbar-reflow-offset");
  element.style.display = display;
}

// Run a CSS animation class and remove it when that animation finishes.
function playCssAnimation(element, className, animationName, onFinish = () => {}) {
  element.classList.remove(className);
  void element.offsetWidth;
  element.onanimationend = (event) => {
    if (event.target !== element || event.animationName !== animationName) return;
    element.classList.remove(className);
    element.onanimationend = null;
    onFinish();
  };
  element.classList.add(className);
}

// Fade an element out, falling back to an immediate hide for reduced motion.
function fadeOutElement(element) {
  if (getComputedStyle(element).display === "none") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    setElementDisplay(element, "none");
    return;
  }
  playCssAnimation(element, "fade-out", "fade-out", () => {
    element.style.display = "none";
  });
}

// Serialize successful form controls into the ordered name/value shape used by PHP.
function serializeForm(form) {
  const data = [];
  for (const [name, value] of new FormData(form)) {
    if (typeof value === "string") {
      data.push({ name, value });
    }
  }
  return data;
}

// Encode ordered form pairs using the server's URL-encoded POST format.
function encodeFormData(data) {
  return new URLSearchParams(data.map(({ name, value }) => [name, String(value)])).toString();
}

// Send a URL-encoded POST and return its response body as text.
function postUrlEncoded(url, data = "") {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
    body: data,
  }).then((response) => {
    if (!response.ok) {
      throw new Error(`Request failed with status ${response.status}`);
    }
    return response.text();
  });
}

// Generate a notebook URL from the current diagram and its selected options.
function sendToBasthon() {
  var text = ace.edit("editor").getSession().getValue();
  document.querySelector('textarea[name="text"]').value = text;

  var data = serializeForm(document.getElementById("mainForm"));
  data.push({ name: "basthon", value: true });

  // Use the source length as a deterministic seed when reproducibility is enabled.
  if (document.getElementById("reproductibility").checked) {
    data.push({ name: "seed", value: text.indexOf("\n") });
  };

  if (document.getElementById("constraints").checked) {
    data.push({ name: "with_constraints", value: true })
  };

  postUrlEncoded("web/generate.php", encodeFormData(data))
    .then((result) => {
      result = JSON.parse(result);
      let ipynb = basthon_template;
      // if the source consists in only blank characters, replace %%mocodo by %mocodo
      if (/^\s*$/.test(result["source"])) {
        ipynb = ipynb.replace("%%mocodo", "%mocodo");
      }
      ipynb = ipynb.replace("{options}", result["options"]);
      ipynb = ipynb.replace("{source}", result["source"].replaceAll("\r", "").replaceAll("\n", "\\n"));
      ipynb = encodeURIComponent(ipynb);
      const url = new URL("https://notebook.basthon.fr");
      url.searchParams.set("ipynb", ipynb);
      openInNewTab(url.href);
    })
    .catch((error) => console.error(error));
};

// Generate the diagram and all requested outputs from the current form state.
function generate() {
  // Ignore overlapping refreshes while the current request owns the UI lock.
  if (request_lock) return;
  request_lock = true;
  setElementDisplay(document.getElementById("refreshButton"), "none");
  setElementDisplay(document.getElementById("rotatingButton"), "");
  var text = ace.edit("editor").getSession().getValue();
  document.querySelector('textarea[name="text"]').value = text;

  var data = serializeForm(document.getElementById("mainForm"));
  if (document.getElementById("reproductibility").checked) {
    data.push({ name: "seed", value: text.indexOf("\n") });
  };

  if (document.getElementById("constraints").checked) {
    data.push({ name: "with_constraints", value: true })
  };

  postUrlEncoded("web/generate.php", encodeFormData(data))
    .then((result) => {
      result = JSON.parse(result);
      if (result.hasOwnProperty("err")) {
        const errorOutput = document.createElement("pre");
        errorOutput.textContent = result["err"];
        document.getElementById("errorOutput").replaceChildren(errorOutput);
        document.getElementById("errorTab").style.display = "inline";
        return;
      }
      var geo = JSON.parse(result["geo"]);

      refreshSize(geo);
      refreshCoordinates(geo);
      refreshCardinalities(geo);
      refreshArrows(geo);

      document.getElementById("diagramOutput").classList.remove('never_refreshed');
      document.getElementById("convertOutput").classList.remove('never_refreshed');
      refreshDiagram(result);
      refreshConvertOutput(result);

      document.getElementById("title").value = result["title"];
      document.getElementById("downloadButton").href = result["zipURL"];
      document.getElementById("downloadButton").download = result["zipName"];
      if (document.getElementById("errorTab").classList.contains('active')) {
        activateTab("#outputZone", "#diagramTab");
      }
      fadeOutElement(document.getElementById("errorTab"));
      markAsReady();

      // suppress the sessions older than 24 hours
      postUrlEncoded("web/purge.php").catch((error) => console.error(error));
    })
    .catch((error) => {
      console.error(error);
    })
    .finally(() => {
      setElementDisplay(document.getElementById("refreshButton"), "");
      setElementDisplay(document.getElementById("rotatingButton"), "none");
      request_lock = false;
    });
};

// Apply a rewrite operation, then regenerate the diagram from the returned source.
function rewrite(args) {
  if (request_lock) return;
  request_lock = true;
  setElementDisplay(document.getElementById("rotatingButton"), "");
  setElementDisplay(document.getElementById("refreshButton"), "none");
  setElementDisplay(document.getElementById("downloadButton"), "none");
  document.getElementById("editor").classList.add("flash");

  if (args.includes("arrange")) {
    args = args.replace("arrange,", "arrange:");
  }

  if (args.includes("explode")) {
    args = document.getElementById("weak").checked
      ? args.replace(":", ":weak,")
      : args.replace("weak,", "");
  }

  if (args.includes("grow")) {
    args = document.getElementById("weak").checked
      ? args.replace(":", ":_11-*N=1,")
      : args.replace("_11-*N=1,", "");
    args = document.getElementById("cluster").checked
      ? args.replace(":", ":/*N-*N=1,")
      : args.replace("/*N-*N=1,", "");
  }

  var text = ace.edit("editor").getSession().getValue();
  document.querySelector('textarea[name="text"]').value = text;

  if (document.getElementById("reproductibility").checked) {
    args += " --seed=" + text.indexOf("\n");
  }

  return postUrlEncoded("web/rewrite.php", encodeFormData([
    { name: "args", value: args },
    { name: "text", value: text },
  ]))
    .then((result) => {
      result = JSON.parse(result);
      if (result.hasOwnProperty("err")) {
        const errorOutput = document.createElement("pre");
        errorOutput.textContent = result["err"];
        document.getElementById("errorOutput").replaceChildren(errorOutput);
        document.getElementById("errorTab").style.display = "inline";
        return;
      }

      setEditorContent(result["text"]);
      request_lock = false;
      generate();
    })
    .catch((error) => console.error(error))
    .finally(() => {
      setElementDisplay(document.getElementById("refreshButton"), "");
      setElementDisplay(document.getElementById("rotatingButton"), "none");
      document.getElementById("editor").classList.remove("flash");
      request_lock = false;
    });
}

// Load a matching diagram from the configured remote library, if available.
function get_from_lib() {
  if (request_lock) return;
  request_lock = true;
  postUrlEncoded("web/get_from_lib.php", encodeFormData([
    { name: "title", value: document.getElementById("title").value },
    { name: "lib", value: document.getElementById("lib").value },
  ]))
    .then((result) => {
      if (result) {
        setEditorContent(result);
        request_lock = false;
        generate();
      }
    })
    .catch((error) => console.error(error))
    .finally(() => {
      request_lock = false;
    });
};

// Keep hover listeners paired so they can be removed when a feature is enabled.
const pulsatingButtonHoverHandlers = new WeakMap();

// Toggle a toolbar button and animate the layout shift of following controls.
function setToolbarButtonVisibility(button, is_visible, shouldAnimate = true) {
  const was_visible = getComputedStyle(button).display !== "none";
  if (was_visible === is_visible) return;

  const followingButtons = [];

  // Measure before toggling display so following controls can animate the layout shift.
  for (let sibling = button.nextElementSibling; sibling; sibling = sibling.nextElementSibling) {
    followingButtons.push({ element: sibling, top: sibling.getBoundingClientRect().top });
  }

  button.onanimationend = null;
  button.classList.remove("toolbar-appearing", "toolbar-reflow");
  button.style.removeProperty("--toolbar-reflow-offset");
  button.style.display = is_visible ? "" : "none";

  if (!shouldAnimate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  followingButtons.forEach(({ element, top }) => {
    const offset = top - element.getBoundingClientRect().top;
    if (offset) {
      element.style.setProperty("--toolbar-reflow-offset", `${offset}px`);
      playCssAnimation(element, "toolbar-reflow", "toolbar-reflow", () => {
        element.style.removeProperty("--toolbar-reflow-offset");
      });
    }
  });

  if (is_visible) {
    playCssAnimation(button, "toolbar-appearing", "toolbar-appearing");
  }
}

// Show feature buttons persistently when enabled, or preview them on hover.
function setPulsatingButton(is_visible, checkbox, button, shouldAnimate = true) {
  const previousHandlers = pulsatingButtonHoverHandlers.get(checkbox);
  if (previousHandlers) {
    checkbox.removeEventListener("mouseenter", previousHandlers.show);
    checkbox.removeEventListener("mouseleave", previousHandlers.hide);
    pulsatingButtonHoverHandlers.delete(checkbox);
  }

  if (is_visible) {
    setToolbarButtonVisibility(button, true, shouldAnimate);
    button.classList.remove("pulsating");
    return;
  }

  setToolbarButtonVisibility(button, false, shouldAnimate);
  button.classList.add("pulsating");
  const handlers = {
    show: () => { setToolbarButtonVisibility(button, true); },
    hide: () => { setToolbarButtonVisibility(button, false); },
  };
  checkbox.addEventListener("mouseenter", handlers.show);
  checkbox.addEventListener("mouseleave", handlers.hide);
  pulsatingButtonHoverHandlers.set(checkbox, handlers);
};

// Connect the decomposition setting to its toolbar button.
function setDecompositionKnowledge(is_visible, shouldAnimate = true) {
  const checkbox = document.getElementById("decomposition");
  const button = document.getElementById("explodeButton");
  setPulsatingButton(is_visible, checkbox.parentElement, button, shouldAnimate);
};

// Connect the randomization setting to its toolbar button.
function setRandomKnowledge(is_visible, shouldAnimate = true) {
  const checkbox = document.getElementById("random");
  const button = document.getElementById("jokerButton");
  setPulsatingButton(is_visible, checkbox.parentElement, button, shouldAnimate);
};

// Reveal or hide the command for creating CIFs from aggregations.
function setClusterKnowledge(is_visible) {
  document.getElementById("createCifs").style.display = is_visible ? "" : "none";
};

// Ordered tutorial topics; the first segment is the basic tutorial.
var tutorialOptions = [
  "Tutoriel interactif (1/2)",
  "Entité",
  "Identifiant et attributs d'entité",
  "Identifiant composite",
  "Association",
  "Cardinalités",
  "Attribut d'association",
  "Association de dépendance fonctionnelle",
  "Association réflexive",
  "Schéma relationnel",
  "Rôles",
  "Diagramme relationnel (1)",
  "Diagramme relationnel (2)",
  "Inférence de types",
  "Génération du DDL",
  "Schéma sur plusieurs rangées",
  "Réarrangement automatique",
  "Réarrangement automatique avec contraintes",
  "Entraînement au passage au relationnel",
  "Pour aller plus loin...",
  "Tutoriel interactif (2/2)",
  "Entité faible (ou identification relative)",
  "Entité faible sans identifiant",
  "Identifiants candidats",
  "Héritage (ou spécialisation)",
  "Agrégation (ou pseudo-entité)",
  "Agrégation et contraintes d'unicité",
  "Agrégation multiple",
  "Contrainte d'intégrité fonctionnelle (CIF)",
  "Autres contraintes sur associations",
  "Explication interactive d'une contrainte",
  "Explication interactive des cardinalités",
  "Flèche sur une patte",
  "Dévoilement progressif du schéma",
  "Boîtes homonymes",
  "Vue en extension",
  "Décomposition des associations ternaires (1)",
  "Décomposition des associations ternaires (2)",
  "Pour aller plus loin...",
];
var basicTutorialLimit = 20;

// Populate the tutorial selector with the basic or advanced topic segment.
function setTutorialKnowledge(is_advanced) {
  document.getElementById("tutorial").replaceChildren();
  if (is_advanced) {
    createOptions("tutorial", tutorialOptions.slice(basicTutorialLimit))
  } else {
    createOptions("tutorial", tutorialOptions.slice(0, basicTutorialLimit));
  }
}

// Replace editor contents without treating the replacement as a user edit.
function setEditorContent(text) {
  var editor = ace.edit("editor");
  editor.session.off('change', markAsDirty);
  editor.setValue(text + (text.slice(-1) == "\n" ? "" : "\n"));
  editor.session.on('change', markAsDirty);
  editor.selection.moveCursorFileStart();
};

// Mark the diagram stale after the source or generation options change.
function markAsDirty() {
  fadeOutElement(document.getElementById("geoTab"));
  fadeOutElement(document.getElementById("downloadButton"));
  document.getElementById("state").value = "dirty";
};

// Derive the tutorial filename from the selected topic and tutorial segment.
function changeTitleToNthTuto() {
  var index = document.getElementById("tutorial").selectedIndex;
  if (document.getElementById("advanced_tutorial").checked) {
    index += basicTutorialLimit;
  }
  document.getElementById("title").value = "tuto-" + ("000" + index).slice(-4);
}

// Mark geometry edits so the next request preserves manual adjustments.
function markAsMoved() {
  document.getElementById("state").value = "moved";
};

// Restore controls and record that the displayed diagram matches current input.
function markAsReady() {
  setElementDisplay(document.getElementById("geoTab"), "inline");
  setElementDisplay(document.getElementById("downloadButton"), "inline-block");
  document.getElementById("state").value = "ready";
};

// Restore an input's default text when it is left blank.
function onBlur(elt) {
  if (/^ *$/i.test(elt.value)) {
    elt.value = elt.defaultValue;
  }
}

// Clear placeholder-like default text when its input receives focus.
function onFocus(elt) {
  if (elt.value == elt.defaultValue) {
    elt.value = '';
  }
}

// Persist successful settings controls in the long-lived options cookie.
function writeCookie() {
  const controls = document.querySelectorAll("#paramContents input, #paramContents select, #paramContents textarea, #paramContents button");
  const objects = [];
  controls.forEach((control) => {
    if (!control.name || control.matches(":disabled")) return;
    if (["submit", "button", "image", "reset", "file"].includes(control.type)) return;
    if (["checkbox", "radio"].includes(control.type) && !control.checked) return;

    const values = control instanceof HTMLSelectElement && control.multiple
      ? Array.from(control.selectedOptions, (option) => option.value)
      : [control.value];
    values.forEach((value) => {
      objects.push({ name: control.name, value: value.replace(/\r?\n/g, "\r\n") });
    });
  });
  Cookies.set('mocodo-options', JSON.stringify(objects), { expires: 365 });
}

// Restore saved settings while retaining the mandatory SVG output option.
function readCookie() {
  var options = Cookies.get('mocodo-options');
  if (options) {
    var objects = JSON.parse(options);
    const container = document.getElementById("paramContents");
    const controls = Array.from(container.querySelectorAll("input, select, textarea, button"));
    controls
      .filter((control) => control.type === "checkbox")
      .forEach((checkbox) => {
      // Clear live and default state so stored preferences can uncheck defaults.
        checkbox.checked = false;
        checkbox.defaultChecked = false;
        checkbox.removeAttribute("checked");
      });
    document.getElementById("svg").checked = true;

    objects.forEach((object) => {
      const matching = controls.filter((control) => control.name === object.name);
      if (!matching.length) return;
      switch (matching[0].type) {
        case 'checkbox':
          matching
            .filter((checkbox) => checkbox.value === object.value)
            .forEach((checkbox) => {
              checkbox.checked = true;
            });
          break;
        default:
          matching.forEach((control) => {
            control.value = object.value;
          });
      }
    });
  }
}

var clickTimer = null;
var currentPopup = null;

// Distinguish a menu-opening click from a double-click rewrite command.
function handleClick(element, rewrite_operation) {
  if (clickTimer != null) { // a double-click: call the default rewriting and close the popup menu if needed.
    if (currentPopup) {
      currentPopup.style.display = "none";
      currentPopup = null;
    };
    clearTimeout(clickTimer);
    clickTimer = null;
    rewrite(rewrite_operation);
  } else { // may be a simple click: if eventually so, switch the popup menu visibility.
    clickTimer = setTimeout(function () {
      clickTimer = null;
      if (currentPopup) {
        currentPopup.style.display = "none";
        currentPopup = null;
      } else {
        currentPopup = element.nextElementSibling;
        currentPopup.style.display = "block";
      }
    }, 350);
  }
}

// Hide the currently open toolbar popup and clear its tracked reference.
function closePopup() {
  if (currentPopup) {
    currentPopup.style.display = "none";
  };
  currentPopup = null;
}

// Prevent Enter from submitting the form except when editing a textarea.
document.addEventListener("keypress", (event) => {
  if (event.key === "Enter" && event.target.nodeName !== "TEXTAREA") {
    event.preventDefault();
    event.stopPropagation();
  };
});

// Enable or disable dirty-state tracking for Ace editor changes.
function make_editor_react_on_change(flag) {
  var editor = ace.edit("editor");
  if (flag) {
    editor.session.on('change', markAsDirty);
  } else {
    editor.session.off('change', markAsDirty);
  }
}

// Set up the editor, controls, saved preferences, and initial feature states.
function initializeEditor() {
  createTabs();
  var editor = ace.edit("editor");

  // Server-provided text takes precedence over the local starter file.
  var text = document.querySelector('textarea[name="text"]').value;
  if (text) {
    editor.setValue(text);
    editor.selection.moveCursorFileStart();
  } else {
    var draft = localStorage.getItem(draftStorageKey);
    if (draft !== null) {
      editor.setValue(draft);
      editor.selection.moveCursorFileStart();
    } else {
      // if it is launched from localhost, use the local pristine sandbox
      if (location.hostname == "localhost") {
        var pristine_sandbox = "mocodo/resources/pristine_sandbox.mcd"; // relative to index.php, wherever the project is served
      }
      else {
        var pristine_sandbox = "resources/pristine_sandbox.mcd";
      }

      fetch(pristine_sandbox)
        .then((response) => {
          if (!response.ok) {
            throw new Error(`Request failed with status ${response.status}`);
          }
          return response.text();
        })
        .then((data) => {
          editor.setValue(data);
          editor.selection.moveCursorFileStart();
        })
        .catch((error) => console.error(error));
    }
  };
  editor.session.on('change', markAsDirty);
  editor.session.on('change', saveDraft);
  editor.session.setMode("ace/mode/mocodo");
  editor.setTheme("ace/theme/chrome");
  editor.setOptions({
    enableAutoIndent: false,
    showPrintMargin: false,
    showGutter: false,
    enableLiveAutocompletion: true,
  });
  editor.renderer.updateFull();

  var default_color = "brewer" + "+-"[Math.floor(Math.random() * 2)] + (Math.floor(Math.random() * 9) + 1);
  createOptions(
    "colors",
    [
      "blank", "bw", "bw-alpha", "desert", "dark", "dark-desert", "dark-ocean", "dark-pond",
      "keepsake", "mondrian", "ocean", "pond", "wb", "xinnian",
      "brewer+1", "brewer-1", "brewer+2", "brewer-2", "brewer+3", "brewer-3",
      "brewer+4", "brewer-4", "brewer+5", "brewer-5", "brewer+6", "brewer-6",
      "brewer+7", "brewer-7", "brewer+8", "brewer-8", "brewer+9", "brewer-9",
    ],
    default_color
  );
  createOptions("shapes", ["arial", "copperplate", "georgia", "mondrian", "sans", "serif", "times", "trebuchet", "verdana", "xinnian"], "verdana");

  createCheckboxes(conversions, "conversions");
  createCheckboxes(knowledge, "knowledge");

  appendMenuToInput("sql_case", "_ddl.sql");
  appendMenuToInput("fk_format", "_mld.mcd");
  appendMenuToInput("strengthen_card", "weak");
  readCookie();

  // The URL-provided library overrides the saved preference.
  const initialLibrary = document.getElementById("lib").dataset.initialValue;
  if (initialLibrary) {
    document.getElementById("lib").value = initialLibrary;
  }
  setTutorialKnowledge(document.getElementById("advanced_tutorial").checked)
  setDecompositionKnowledge(document.getElementById("decomposition").checked, false);
  setRandomKnowledge(document.getElementById("random").checked, false);
  setClusterKnowledge(document.getElementById("cluster").checked);
}

// Run once the DOM is usable, including when this script loads after DOMContentLoaded.
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initializeEditor, { once: true });
} else {
  initializeEditor();
}
