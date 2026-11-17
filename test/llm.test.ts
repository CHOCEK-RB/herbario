import { describe, expect, test } from "bun:test";
import { buildLineageMessages, parseLlmContent } from "../src/lib/engine/llm";
import { node } from "../src/lib/data/factory";
import type { Branch } from "../src/lib/types";

describe("parseLlmContent", () => {
  test("parses JSON wrapped in markdown fences and normalizes cards", () => {
    const raw = `\`\`\`json
{
  "species": "Monstera deliciosa",
  "esencia": "Hojas amarillas abajo por exceso de humedad en poca luz.",
  "terms": [{ "word": "clorosis", "plain": "hoja amarilla", "def": "Pérdida de verde." }],
  "actions": ["Tocar el sustrato antes de regar"],
  "params": [{ "label": "Luz", "value": "Indirecta media" }],
  "sections": [{ "title": "Por qué pasa", "body": "Menos luz reduce el consumo de agua." }],
  "cards": [
    { "type": "hecho", "text": "Poca luz en el rincón", "source": "ia" },
    { "type": "supuesto", "text": "Maceta con drenaje", "confidence": "alta", "source": "ia" }
  ],
  "milestones": ["Diagnóstico", "Acciones"]
}
\`\`\``;

    const out = parseLlmContent(raw);
    expect(out.species).toBe("Monstera deliciosa");
    expect(out.esencia).toContain("Hojas amarillas");
    expect(out.terms).toHaveLength(1);
    expect(out.cards[0].source).toBe("usuario");
    expect(out.cards[1].source).toBe("ia");
    expect(out.cards[1].state).toBe("sin_confirmar");
    expect(out.cards[1].confidence).toBe("alta");
  });

  test("normalizes invalid candidate art and pets safely", () => {
    const raw = JSON.stringify({
      species: "Selección",
      esencia: "Tres opciones resistentes.",
      candidates: [
        {
          id: "asp",
          name: "Aspidistra",
          scientific: "Aspidistra elatior",
          art: "desconocido",
          pets: "desconocido",
          difficulty: 99,
        },
      ],
    });

    const out = parseLlmContent(raw);
    expect(out.candidates?.[0].art).toBe("upright");
    expect(out.candidates?.[0].pets).toBe("precaucion");
    expect(out.candidates?.[0].difficulty).toBe(2);
    expect(out.milestones).toEqual(["Diagnóstico", "Acciones", "Parámetros"]);
  });

  test("throws when esencia is missing or JSON is invalid", () => {
    expect(() => parseLlmContent("{}")).toThrow();
    expect(() => parseLlmContent("no es json")).toThrow();
  });
});

describe("buildLineageMessages", () => {
  test("builds ordered user/assistant turns from parentId chain up to maxTurns", () => {
    const n1 = node({ id: "n1", branchId: "b1", species: "Epipremnum aureum", title: "Luz", prompt: "¿Cuánta luz?", esencia: "Luz indirecta." });
    const n2 = node({ id: "n2", branchId: "b1", species: "Epipremnum aureum", parentId: "n1", title: "Riego", prompt: "¿Cada cuánto riego?", esencia: "Cada 7 días." });
    const n3 = node({ id: "n3", branchId: "b1", species: "Epipremnum aureum", parentId: "n2", title: "Abono", prompt: "¿Puedo abonar?", esencia: "Solo en primavera." });
    const branch: Branch = {
      id: "b1",
      name: "Potos",
      species: "Epipremnum aureum",
      closed: false,
      nodes: [n1, n2, n3],
    };

    const all = buildLineageMessages(branch, n3);
    expect(all.map((m) => m.role)).toEqual([
      "user",
      "assistant",
      "user",
      "assistant",
      "user",
      "assistant",
    ]);
    expect(all[0].content).toBe("¿Cuánta luz?");
    expect(all[4].content).toBe("¿Puedo abonar?");

    const capped = buildLineageMessages(branch, n3, 2);
    expect(capped).toHaveLength(4);
    expect(capped[0].content).toBe("¿Cada cuánto riego?");
  });
});
