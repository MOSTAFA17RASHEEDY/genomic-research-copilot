import { END, START, StateGraph } from "@langchain/langgraph";
import { AgentState } from "./state.js";
import {
  planQuery,
  routeAfterPlanQuery,
  retrieveLiterature,
  verifyClinVar,
  retrieveRelevantPassages,
  synthesize,
} from "./nodes.js";

// retrieve -> verify against ClinVar -> synthesize, with literature
// retrieval and ClinVar verification running in parallel (both are
// independent lookups that only need the plan step's output) before
// joining at synthesis.
//
//        START
//          |
//      planQuery --(off-topic)--> END
//          |
//   (continue: fan out)
//      /        \
// retrieveLit  verifyClinVar
//      |             \
// retrievePassages     \
//      \               /
//       \             /
//        synthesize (fan in)
//             |
//            END
const graph = new StateGraph(AgentState)
  .addNode("planQuery", planQuery)
  .addNode("retrieveLiterature", retrieveLiterature)
  .addNode("verifyClinVar", verifyClinVar)
  .addNode("retrieveRelevantPassages", retrieveRelevantPassages)
  .addNode("synthesize", synthesize)
  .addEdge(START, "planQuery")
  .addConditionalEdges("planQuery", routeAfterPlanQuery, [
    "retrieveLiterature",
    "verifyClinVar",
    END,
  ])
  .addEdge("retrieveLiterature", "retrieveRelevantPassages")
  .addEdge("retrieveRelevantPassages", "synthesize")
  .addEdge("verifyClinVar", "synthesize")
  .addEdge("synthesize", END);

export const researchAgent = graph.compile();
