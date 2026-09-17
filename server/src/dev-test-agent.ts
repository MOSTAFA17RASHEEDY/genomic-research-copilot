import { researchAgent } from "./agent/graph.js";

const question = process.argv[2] ?? "Is BRCA1 c.68_69delAG pathogenic?";
console.log("Question:", question);

const result = await researchAgent.invoke({ question });
console.log(JSON.stringify(result.finalAnswer, null, 2));
console.log(
  "\nTrace steps:",
  result.trace.map((t: { step: string; summary: string }) => `${t.step}: ${t.summary}`),
);
