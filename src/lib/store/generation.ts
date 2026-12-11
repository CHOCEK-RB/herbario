import type { Branch, Brief, Candidate, Card, KnowledgeNode, Session } from "../types";
import { detectBrief } from "../brief";
import { card, node, uid } from "../data/factory";
import { buildStressSession, buildTreeDemoSession } from "../data/demos";
import { mergeGenerated, promptSpecies, titleFor } from "../engine/context";
import { buildContent, type Generated } from "../engine/generator";
import { generateWithLLM } from "../engine/llm";
import {
  app,
  setGenAbort,
  stopGeneration,
  stopTimer,
  streamingNode,
  toast,
} from "./state.svelte";
import {
  activeBranch,
  activeNode,
  branchOf,
  globalCards,
  inheritedCards,
  openNode,
  switchSession,
  syncUrl,
} from "./queries";
import { touch } from "./cards";

function applyGenerated(node: KnowledgeNode, content: Generated) {
  const hadContent = Boolean(node.esencia);
  const prevVersion = node.version;
  const prevActions = node.actions.length;
  const prevEsencia = node.esencia;

  if (content.title) node.title = content.title;
  if (content.task) node.brief = { ...(node.brief ?? {}), goal: content.task };
  node.esencia = content.esencia;
  node.terms = content.terms;
  node.actions = content.actions;
  node.params = content.params;
  node.sections = content.sections;
  node.candidates = content.candidates;
  node.followUpQuestions = content.followUpQuestions;
  node.milestones = content.milestones;
  node.species = content.species || node.species;
  node.speciesConfidence = content.speciesConfidence;
  node.visualObservations = content.visualObservations;
  node.cards = mergeGenerated(node.cards, content.cards);
  node.status = "lista";
  node.staleReason = undefined;
  if (hadContent) {
    const parts: string[] = [`v${prevVersion} → v${prevVersion + 1}`];
    if (prevEsencia !== content.esencia) parts.push("síntesis actualizada");
    if (prevActions !== content.actions.length) {
      parts.push(`${prevActions} → ${content.actions.length} pasos`);
    }
    node.changeNote = parts.join(" · ");
  }
  node.done = node.milestones.length;
  touch(node);
}

async function runLlmOrFallback(
  target: KnowledgeNode,
  input: string,
  branch: Branch,
  brief: Brief,
  parent?: KnowledgeNode,
  doneToast?: string,
) {
  stopTimer();
  const controller = new AbortController();
  setGenAbort(controller);
  target.status = "generando";
  target.done = 0;

  try {
    const activeCards = [
      ...globalCards(),
      ...inheritedCards(target),
      ...target.cards,
    ];
    const { generated, model } = await generateWithLLM({
      input,
      branch,
      brief,
      image: target.image,
      sessionId: app.sessionId,
      registry: app.registry,
      parent,
      activeCards,
      knownTerms: app.glossary.map((t) => t.word),
      signal: controller.signal,
      onPartial: ({ title, esencia, actions, cards, done }) => {
        if (controller.signal.aborted) return;
        if (title) target.title = title;
        if (esencia) target.esencia = esencia;
        if (actions?.length) target.actions = actions;
        if (cards?.length) target.cards = mergeGenerated(target.cards, cards);
        if (typeof done === "number" && done > target.done) {
          target.done = Math.min(done, Math.max(target.milestones.length - 1, 0));
        }
      },
    });
    if (controller.signal.aborted) return;
    if (!branch.species && generated.species && generated.species !== "Sin definir") {
      branch.species = generated.species;
    }
    if (branch.name === "Nueva planta") {
      if (generated.species && generated.species !== "Sin definir" && generated.species !== "Selección") {
        branch.name = generated.species.split(" (")[0].trim();
      } else if (generated.title) {
        branch.name = generated.title;
      }
    }
    if (generated.candidates?.length && !generated.title) target.title = "Tres opciones para elegir";
    target.model = model;
    applyGenerated(target, generated);
    toast(doneToast ?? `Lámina lista · ${model}`);
  } catch (err) {
    if (controller.signal.aborted || (err instanceof DOMException && err.name === "AbortError")) {
      return;
    }
    console.warn("[Herbario LLM] Fallback local:", err);
    const fallback = buildContent(input, branch, brief);
    if (!target.title) target.title = titleFor(input, brief);
    if (!branch.species && fallback.species) branch.species = fallback.species;
    if (fallback.candidates?.length) target.title = "Tres opciones para elegir";
    target.model = "motor-local (fallback)";
    applyGenerated(target, fallback);
    toast("Sin respuesta de API: usando motor local");
  } finally {
    setGenAbort(null);
  }
}

function parentOf(branch: Branch, node: KnowledgeNode): KnowledgeNode | undefined {
  return node.parentId
    ? branch.nodes.find((n) => n.id === node.parentId)
    : undefined;
}

export function regenerate(node: KnowledgeNode) {
  const branch = branchOf(node);
  if (!branch) return;
  toast("Generando otra versión…");
  void runLlmOrFallback(
    node,
    node.prompt || node.title,
    branch,
    node.brief ?? {},
    parentOf(branch, node),
    `Nueva versión lista · v${node.version + 1}`,
  );
}

export function recalc(node: KnowledgeNode) {
  const branch = branchOf(node);
  if (!branch) return;
  toast("Recalculando lámina…");
  void runLlmOrFallback(
    node,
    node.prompt || node.title,
    branch,
    node.brief ?? {},
    parentOf(branch, node),
    `Lámina recalculada · v${node.version + 1}`,
  );
}

export function reformulate(node: KnowledgeNode) {
  stopGeneration();
  app.composer = node.prompt;
  app.composerImage = node.image ?? "";
  app.brief = { ...(node.brief ?? {}) };
  app.forkFromId = node.id;
  app.activeNodeId = "";
  app.branchTarget = "new";
  app.newBranchName = "";
  app.assumptionEdits = {};
  app.assumptionOff = {};
  app.leftOpen = false;
  app.rightOpen = false;
  syncUrl();
  toast(
    "Consulta copiada. Al generarla se abre una línea nueva; la original no cambia.",
  );
}

/* ---------- reanudación ---------- */

export function resume(node: KnowledgeNode) {
  if (node.status !== "borrador") return;
  const branch = branchOf(node);
  if (!branch) return;
  toast("Reanudando consulta…");
  void runLlmOrFallback(
    node,
    node.prompt || node.title,
    branch,
    node.brief ?? {},
    parentOf(branch, node),
    "Lámina lista",
  );
}

export function discardDraft(node: KnowledgeNode) {
  stopTimer();
  const branch = branchOf(node);
  if (!branch) return;
  const index = branch.nodes.findIndex((n) => n.id === node.id);
  branch.nodes = branch.nodes.filter((n) => n.id !== node.id);
  if (!app.composer) app.composer = node.prompt || node.title;
  const neighbour =
    branch.nodes[Math.min(Math.max(index - 1, 0), branch.nodes.length - 1)];
  app.activeNodeId = neighbour?.id ?? "";
  app.branchTarget = neighbour ? "active" : "new";
  syncUrl(neighbour ? branch.id : undefined, neighbour?.id);
  toast("Borrador descartado. La consulta sigue en el composer.");
}

export function resetConsultationState() {
  stopGeneration();
  app.activeNodeId = "";
  app.forkFromId = "";
  app.composer = "";
  app.composerImage = "";
  app.brief = {};
  app.branchTarget = "new";
  app.newBranchName = "";
  app.assumptionEdits = {};
  app.assumptionOff = {};
  app.leftOpen = false;
  app.rightOpen = false;
}

export function newConsultation() {
  resetConsultationState();
  syncUrl();
}

async function enrichCandidateWithLlm(
  target: KnowledgeNode,
  branch: Branch,
  parent?: KnowledgeNode,
) {
  try {
    const activeCards = [
      ...globalCards(),
      ...inheritedCards(target),
      ...target.cards,
    ];
    const { generated, model } = await generateWithLLM({
      input: target.prompt,
      branch,
      brief: parent?.brief ?? { goal: "cuidar" },
      sessionId: app.sessionId,
      registry: app.registry,
      parent,
      activeCards,
      knownTerms: app.glossary.map((t) => t.word),
    });
    target.model = model;
    applyGenerated(target, generated);
    toast(`${branch.name}: guía ampliada · ${model}`);
  } catch {
    /* sin API disponible: conserva la lámina instantánea de la candidata */
  }
}

export function chooseCandidate(c: Candidate) {
  const parent = activeNode();
  const constraints =
    parent?.cards.filter((x) => x.type === "preferencia").map((x) => x.text) ??
    [];
  let branch = app.session.branches.find((b) => b.species === c.scientific);
  if (!branch) {
    app.session.branches.push({
      id: uid("b"),
      name: c.name,
      species: c.scientific,
      closed: false,
      nodes: [],
    });
    branch = app.session.branches[app.session.branches.length - 1];
  }
  branch.closed = false;
  const n = node({
    id: uid("n"),
    branchId: branch.id,
    parentId: parent?.id,
    title: `Ubicar y cuidar ${c.name}`,
    species: c.scientific,
    prompt: `Elegiste ${c.name}. ¿Cómo la ubico y la cuido en casa?`,
    esencia: `${c.name} encaja porque ${c.fit.toLowerCase()}. Al llegar a casa ubícala en su sitio, riégala solo si la tierra está seca y déjala unos días sin moverla.`,
    actions: [
      "Consigue maceta con drenaje y tierra suelta si la planta lo necesita",
      `Colócala en el lugar elegido (${c.light.toLowerCase()}), lejos de corrientes`,
      "Mete el dedo en la tierra y riégala por primera vez solo si está seca; vacía el plato",
      "Déjala en ese mismo lugar unos días para que se acostumbre",
    ],
    params: [
      { label: "Luz", value: c.light },
      { label: "Agua", value: c.water },
      { label: "Tamaño", value: c.size },
      { label: "Dificultad", value: "●".repeat(c.difficulty) },
    ],
    sections: [
      { title: "Por qué encaja", body: `${c.fit}. ${c.needs}.` },
      {
        title: "Rutina y qué vigilar",
        body:
          c.pets === "toxica"
            ? "Manténla fuera del alcance de mascotas y niños. Elige un día fijo a la semana para tocar la tierra antes de regar."
            : "Elige un día fijo a la semana para tocar la tierra y revisar hojas nuevas; riega solo si está seca.",
      },
    ],
    cards: [
      card("hecho", `Elegiste ${c.name} (${c.scientific})`, {
        scope: "hilo",
        source: "usuario",
      }),
      ...(constraints.length
        ? [
            card(
              "preferencia",
              `La elección debía cumplir: ${constraints.join(" · ")}`,
              { scope: "hilo", source: "usuario" },
            ),
          ]
        : []),
      card("supuesto", "La maceta tiene orificio de drenaje", {
        confidence: "alta",
        scope: "hilo",
        detail: "Confírmalo antes de dar por hecho el drenaje.",
      }),
    ],
    status: "lista",
    pinned: true,
    done: 3,
  });
  branch.nodes.push(n);
  const liveNode = branch.nodes[branch.nodes.length - 1];
  app.activeNodeId = liveNode.id;
  app.forkFromId = "";
  app.branchTarget = "active";
  app.newBranchName = "";
  app.leftOpen = false;
  app.rightOpen = false;
  syncUrl(branch.id, liveNode.id);
  toast(`${c.name} elegida: rama creada`);
  void enrichCandidateWithLlm(liveNode, branch, parent);
}

export const MAX_PROMPT_CHARS = 4000;

export function send(
  assumptions: { text: string; detail?: string }[] = [],
  opts: { newSpecies?: string } = {},
): boolean {
  const attachedImage = app.composerImage || undefined;
  const rawText = app.composer.trim();
  const text = rawText || (attachedImage ? "Analiza esta fotografía de mi planta." : "");
  if (!text) return false;
  if (text.length > MAX_PROMPT_CHARS) {
    toast(`Tu consulta supera el límite de ${MAX_PROMPT_CHARS} caracteres.`);
    return false;
  }
  if (streamingNode()) {
    stopGeneration();
    toast("Detén primero: revisa el borrador o empieza otra consulta.");
    return false;
  }

  const named = promptSpecies(text);
  const parent = activeNode();
  let branch = activeBranch();
  const wantsNew = app.branchTarget === "new" || !branch;
  const parentId = opts.newSpecies
    ? undefined
    : app.forkFromId || (!wantsNew ? parent?.id : undefined);

  if (opts.newSpecies) {
    branch =
      app.session.branches.find((b) => b.species === opts.newSpecies) ??
      undefined;
    if (!branch) {
      branch = {
        id: uid("b"),
        name: opts.newSpecies.split(" ")[0],
        species: opts.newSpecies,
        closed: false,
        nodes: [],
      };
      app.session.branches.push(branch);
    }
    branch.closed = false;
  } else if (
    !wantsNew &&
    branch?.species &&
    branch.species !== "Selección" &&
    named &&
    named !== branch.species
  ) {
    toast(
      `Estás en ${branch.species}. Abre una conversación de ${named} para no mezclar contextos.`,
    );
    return false;
  }

  if (wantsNew && !opts.newSpecies) {
    const name =
      app.newBranchName.trim() ||
      (named ? named.split(" ")[0] : "Nueva planta");
    branch = {
      id: uid("b"),
      name,
      species: named ?? "",
      closed: false,
      nodes: [],
    };
    app.session.branches.push(branch);
    branch = app.session.branches[app.session.branches.length - 1];
  } else if (branch?.closed) {
    toast("Esa conversación está cerrada. Reábrela o crea una nueva.");
    return false;
  }
  if (!branch) return false;

  const brief: Brief = { ...detectBrief(text), ...app.brief };
  const pre = assumptions.slice(0, 3).map((a) =>
    card("supuesto", a.text, {
      phase: "entrada",
      confidence: "media",
      detail:
        a.detail ??
        "Leído antes de generar. Si es falso, corrígelo: las láminas dependientes quedarán desactualizadas.",
    }),
  );
  const n = node({
    id: uid("n"),
    branchId: branch.id,
    parentId,
    title: "",
    species: branch.species || named || "",
    date: new Date().toISOString().slice(0, 10),
    prompt: text,
    image: attachedImage,
    esencia: "",
    terms: [],
    actions: [],
    params: [],
    sections: [],
    cards: pre,
    brief: { ...brief },
    status: "generando",
    milestones: ["Diagnóstico", "Acciones", "Parámetros"],
    done: 0,
    generatedAt: new Date().toISOString().slice(0, 16).replace("T", " "),
  });
  branch.nodes.push(n);
  const liveNode = branch.nodes[branch.nodes.length - 1];
  app.activeNodeId = liveNode.id;
  app.forkFromId = "";
  app.branchTarget = "active";
  app.newBranchName = "";
  app.composer = "";
  app.composerImage = "";
  app.brief = {};
  app.assumptionEdits = {};
  app.assumptionOff = {};
  app.rightOpen = false;
  syncUrl(branch.id, liveNode.id);
  toast("Consultando modelo…");
  void runLlmOrFallback(liveNode, text, branch, brief, parent);
  return true;
}

export function refineWithAnswers(
  sourceNode: KnowledgeNode,
  answers: { question: string; answer: string }[],
): boolean {
  const clean = answers
    .map((a) => ({ question: a.question.trim(), answer: a.answer.trim() }))
    .filter((a) => a.question && a.answer);
  if (!clean.length) return false;
  const branch = branchOf(sourceNode);
  if (!branch || branch.closed) return false;
  if (streamingNode()) {
    stopGeneration();
    toast("Detén primero la generación actual.");
    return false;
  }

  const prompt = clean.map((a) => `${a.question} → ${a.answer}`).join(" · ");
  const answerCards = clean.map((a) =>
    card("hecho", a.answer, {
      phase: "entrada",
      scope: "hilo",
      source: "usuario",
      sourceText: a.answer,
    }),
  );

  const n = node({
    id: uid("n"),
    branchId: branch.id,
    parentId: sourceNode.id,
    title: "",
    species: branch.species || sourceNode.species,
    date: new Date().toISOString().slice(0, 10),
    prompt,
    esencia: "",
    terms: [],
    actions: [],
    params: [],
    sections: [],
    cards: answerCards,
    brief: { ...(sourceNode.brief ?? {}) },
    model: "pendiente",
    status: "generando",
    milestones: ["Diagnóstico", "Acciones", "Parámetros"],
    done: 0,
  });
  branch.nodes.push(n);
  const liveNode = branch.nodes[branch.nodes.length - 1];
  app.activeNodeId = liveNode.id;
  app.forkFromId = "";
  app.branchTarget = "active";
  app.rightOpen = false;
  syncUrl(branch.id, liveNode.id);
  toast("Afinando respuesta con tus datos…");
  void runLlmOrFallback(liveNode, prompt, branch, liveNode.brief ?? {}, sourceNode);
  return true;
}

export function loadStressCase() {
  stopTimer();
  app.sessions = [buildStressSession()];
  app.sessionId = "stress";
  app.session = app.sessions[0];
  app.activeNodeId = "st-3-12";
  app.forkFromId = "";
  app.mode = "sesiones";
  app.mapZoom = "lejos";
  app.stress = true;
  app.leftOpen = false;
  app.rightOpen = false;
  toast("Caso de estrés: 200 láminas y 3.400 cartas");
}

export function loadTreeDemo() {
  stopTimer();
  const existing = app.sessions.find((s) => s.id === "tree-demo");
  if (!existing) {
    app.sessions.push(buildTreeDemoSession());
  }
  switchSession("tree-demo", "td-b2b1a");
  app.stress = false;
  app.mapOpen = true;
  toast("Ejemplo de árbol cargado: 35 consultas");
}
