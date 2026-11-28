import { Suspense, lazy, type ComponentType } from "react";
import { Route, Routes } from "react-router-dom";
import { Shell } from "./app/Shell.tsx";
import { HomePage } from "./features/home/HomePage.tsx";
import { ButtonLink, EmptyState } from "./ui/index.ts";

/**
 * Every page but the plan loads when it is first opened, so the charts, the diagram canvas
 * and the Mermaid renderer are not downloaded before they are needed.
 */
function page<Name extends string>(load: () => Promise<Record<NoInfer<Name>, ComponentType>>, name: Name) {
  const Page = lazy<ComponentType>(() => load().then((module) => ({ default: module[name] })));
  return (
    <Suspense fallback={<p className="shell__loading my-8 text-sm text-ink-2">Opening the sheet</p>}>
      <Page />
    </Suspense>
  );
}

const critique = page(() => import("./features/critique/CritiquePage.tsx"), "CritiquePage");
const section = page(() => import("./features/reader/SectionPage.tsx"), "SectionPage");
const moduleExample = page(() => import("./features/reader/ModuleExamplePage.tsx"), "ModuleExamplePage");
const quiz = page(() => import("./features/quiz/QuizPage.tsx"), "QuizPage");
const diagrams = page(() => import("./features/diagrams/DiagramsPage.tsx"), "DiagramsPage");
const factCheck = page(() => import("./features/factcheck/FactCheckPage.tsx"), "FactCheckPage");
const practiceHub = page(() => import("./features/practice/PracticeHubPage.tsx"), "PracticeHubPage");
const baseline = page(() => import("./features/practice/questions/BaselinePage.tsx"), "BaselinePage");
const scoreboard = page(() => import("./features/practice/questions/ScoreboardPage.tsx"), "ScoreboardPage");
const reask = page(() => import("./features/practice/questions/ReaskPage.tsx"), "ReaskPage");
const designRound = page(() => import("./features/practice/design/DesignRoundPage.tsx"), "DesignRoundPage");
const critiqueDrill = page(() => import("./features/practice/design/CritiqueDrillPage.tsx"), "CritiqueDrillPage");
const stories = page(() => import("./features/practice/story/StoriesPage.tsx"), "StoriesPage");
const mocks = page(() => import("./features/practice/story/MockLoopsPage.tsx"), "MockLoopsPage");
const builds = page(() => import("./features/practice/story/BuildsPage.tsx"), "BuildsPage");

function NotFound() {
  return (
    <EmptyState level={1} title="This page does not exist" action={<ButtonLink to="/" variant="primary">Go to the 12-week plan</ButtonLink>}>
      The address may be mistyped, or the page may have moved.
    </EmptyState>
  );
}

export function App() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<HomePage />} />
        <Route path="critique" element={critique} />
        <Route path="handbook/:sectionId" element={section} />
        <Route path="module-example" element={moduleExample} />
        <Route path="quiz" element={quiz} />
        <Route path="practice" element={practiceHub} />
        <Route path="practice/baseline" element={baseline} />
        <Route path="practice/scoreboard" element={scoreboard} />
        <Route path="practice/re-ask" element={reask} />
        <Route path="practice/design-round" element={designRound} />
        <Route path="practice/critique-drill" element={critiqueDrill} />
        <Route path="practice/stories" element={stories} />
        <Route path="practice/mocks" element={mocks} />
        <Route path="practice/builds" element={builds} />
        <Route path="fact-check" element={factCheck} />
        <Route path="diagrams" element={diagrams} />
        <Route path="diagrams/:diagramId" element={diagrams} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
