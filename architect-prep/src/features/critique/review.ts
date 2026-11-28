import { critique, type PlanCritique } from "../../lib/content.ts";
import { completeCritique } from "./critiqueModel.ts";

/** The plan critique, ready to render. Null until content/plan-critique.json exists. */
export const review: PlanCritique | null = critique ? completeCritique(critique) : null;
