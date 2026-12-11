import { describe, expect, test } from "bun:test";
import { detectBrief, questionsFor } from "../src/lib/brief";
import { composeGuidedPrompt } from "../src/lib/data/onboarding";
import { buildContent } from "../src/lib/engine/generator";
import { parseLlmContent } from "../src/lib/engine/llm";
import type { Branch } from "../src/lib/types";

const emptyBranch: Branch = {
  id: "b1",
  name: "Nueva planta",
  species: "",
  closed: false,
  nodes: [],
};

describe("Adaptación a tareas de analisis-tareas.typ", () => {
  test("Tarea 1: detecta señales urgentes y caso normal de una hoja vieja", () => {
    const normalBrief = detectBrief("Solo se amarilleó una hoja vieja de abajo");
    expect(normalBrief.urgency).toBe("normal");
    const normalRes = buildContent("Solo se amarilleó una hoja vieja de abajo", emptyBranch, normalBrief);
    expect(normalRes.esencia.toLowerCase()).toContain("recambio natural");

    const urgentBrief = detectBrief("La tierra huele mal y el tallo blando me preocupa");
    expect(urgentBrief.urgency).toBe("grave");
    expect(urgentBrief.soil).toBe("mal_olor");
    const urgentRes = buildContent("La tierra huele mal y el tallo blando", emptyBranch, urgentBrief);
    expect(urgentRes.esencia.toLowerCase()).toContain("urgente");
  });

  test("Tarea 2: detecta planta regalada y salta búsqueda de candidatas", () => {
    const brief = detectBrief("Me regalaron una planta y no sé dónde ponerla");
    expect(brief.gifted).toBe("si");

    const res = buildContent("Me regalaron una planta", emptyBranch, { goal: "elegir", ...brief });
    expect(res.candidates).toBe(undefined);
    expect(res.actions.some((a) => a.toLowerCase().includes("acostumbre"))).toBe(true);
  });

  test("Tarea 2: prioriza mascotas o niños y preguntas de rutina", () => {
    const qs = questionsFor("Quiero elegir una planta para mi casa", { goal: "elegir" });
    expect(qs[0]?.id).toBe("pets");
    expect(qs.some((q) => q.id === "travel")).toBe(true);
  });

  test("Tarea 3: propone rutina semanal simple con prueba del dedo y ajuste único reversible", () => {
    const res = buildContent("Quiero una rutina para cuidar mi planta", emptyBranch, { goal: "cuidar" });
    expect(res.esencia.toLowerCase()).toContain("dedo");
    expect(res.actions.some((a) => a.toLowerCase().includes("día fijo"))).toBe(true);
    expect(res.actions.some((a) => a.toLowerCase().includes("1–2 semanas"))).toBe(true);
  });

  test("parseLlmContent oculta params en diagnosticar y los limita a 4 en cuidar", () => {
    const diag = parseLlmContent(
      JSON.stringify({
        task: "diagnosticar",
        title: "Hojas amarillas",
        species: "Sin definir",
        esencia: "Deja de regar una semana.",
        actions: ["Suspende el riego"],
        params: [
          { label: "Luz", value: "Indirecta" },
          { label: "Riego", value: "Nada" },
        ],
        sections: [],
        cards: [],
      }),
    );
    expect(diag.task).toBe("diagnosticar");
    expect(diag.params).toHaveLength(0);

    const care = parseLlmContent(
      JSON.stringify({
        task: "cuidar",
        title: "Rutina semanal",
        species: "Potos",
        esencia: "Revisa la tierra una vez por semana.",
        actions: ["Toca la tierra"],
        params: [
          { label: "Luz", value: "Indirecta" },
          { label: "Riego", value: "Semanal" },
          { label: "Tierra", value: "Suelta" },
          { label: "Plato", value: "Vacío" },
          { label: "Extra", value: "Sobraría" },
        ],
        sections: [],
        cards: [],
      }),
    );
    expect(care.task).toBe("cuidar");
    expect(care.params).toHaveLength(4);
  });

  test("composeGuidedPrompt construye prompts específicos por tarea y respeta omitir pasos", () => {
    const empty = composeGuidedPrompt("problema", {});
    expect(empty.answeredCount).toBe(0);
    expect(empty.brief.goal).toBe("diagnosticar");

    const diag = composeGuidedPrompt("problema", {
      sintoma: "varias_hojas",
      tierra: "humeda",
    });
    expect(diag.answeredCount).toBe(2);
    expect(diag.brief.urgency).toBe("varias");
    expect(diag.brief.soil).toBe("humeda");
    expect(diag.prompt.toLowerCase()).toContain("varias hojas amarillas");

    const choose = composeGuidedPrompt("elegir", {
      luz: "poca",
      convivencia: "si_mascotas",
      rutina: "pequeno_bajo",
    });
    expect(choose.answeredCount).toBe(3);
    expect(choose.brief.pets).toBe("mascotas");
    expect(choose.brief.light).toBe("poca");
    expect(choose.brief.space).toBe("pequeno");
  });
});
