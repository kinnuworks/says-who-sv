// Real answers from an AI model with live web search, saved as returned and checked by Says Who
// (scripts/ask-ai-search.mts, then scripts/check-saved.mts). Nothing here is edited by hand.
import type { AnswerCheck } from "@/lib/check/run";
import la from "./example.json";
import climate from "./climate.json";
import measles from "./measles.json";
import euai from "./euai.json";
import housing from "./housing.json";

export type Example = { topic: string; question: string; model: string; askedAt: string; answer: string; result: AnswerCheck };

export const EXAMPLES: Example[] = [
  { topic: "LA fires recovery", ...la },
  { topic: "COP31 climate talks", ...climate },
  { topic: "US measles cases", ...measles },
  { topic: "EU AI Act rules", ...euai },
  { topic: "Mortgage rates", ...housing },
] as Example[];
