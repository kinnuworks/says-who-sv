// Real AI answers, saved as returned and checked by Says Who. Nothing here is edited by hand.
// News answers: an AI model with live web search (scripts/ask-ai-search.mts, then scripts/check-saved.mts).
// The paper answer: an open-weight model without web search, from the real AI references test
// (scripts/ai-references.mts, evidence/ai-references-v5-round3-recheck.jsonl).
import type { AnswerCheck } from "@/lib/check/run";
import la from "./example.json";
import climate from "./climate.json";
import measles from "./measles.json";
import euai from "./euai.json";
import housing from "./housing.json";
import papers from "./papers.json";

export type Example = { topic: string; question: string; model: string; askedAt: string; answer: string; result: AnswerCheck };

export const EXAMPLES: Example[] = [
  { topic: "LA fires recovery", ...la },
  { topic: "COP31 climate talks", ...climate },
  { topic: "US measles cases", ...measles },
  { topic: "EU AI Act rules", ...euai },
  { topic: "Mortgage rates", ...housing },
  { topic: "Papers: blue light and sleep", ...papers },
] as Example[];
