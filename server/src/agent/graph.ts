import { END, START, StateGraph } from "@langchain/langgraph";
import { AgentState } from "./state.js";
import { planQuery, routeAfterPlanQuery, retrieveEvidence, synthesize } from "./nodes.js";

// retrieve -> verify against ClinVar -> synthesize. Literature retrieval
// and ClinVar verification run concurrently (via Promise.all inside
// retrieveEvidence, not as separate fanned-out graph nodes — see the
// comment on retrieveEvidence in nodes.ts for why: a fan-out/fan-in graph
// shape here triggered a real, repeatable double-execution bug in
// LangGraph's join semantics on a long-running compiled graph instance).
//
//        START
//          |
//      planQuery --(off-topic)--> END
//          |
//   retrieveEvidence  (PubMed+index+rank, and ClinVar, concurrently)
//          |
//      synthesize
//          |
//         END
const graph = new StateGraph(AgentState)
  .addNode("planQuery", planQuery)
  .addNode("retrieveEvidence", retrieveEvidence)
  .addNode("synthesize", synthesize)
  .addEdge(START, "planQuery")
  .addConditionalEdges("planQuery", routeAfterPlanQuery, ["retrieveEvidence", END])
  .addEdge("retrieveEvidence", "synthesize")
  .addEdge("synthesize", END);

export const researchAgent = graph.compile();
