import { useParams } from "react-router-dom";
import { getDiagram } from "../../lib/content.ts";
import { ButtonLink, EmptyState } from "../../ui/index.ts";
import { DiagramList } from "./DiagramList.tsx";
import { DiagramViewer } from "./DiagramViewer.tsx";

/** Serves /diagrams (the list) and /diagrams/:diagramId (one diagram with its walkthrough). */
export function DiagramsPage() {
  const { diagramId } = useParams();
  if (diagramId === undefined) return <DiagramList />;

  const diagram = getDiagram(diagramId);
  if (!diagram) {
    return (
      // The id comes from the address bar and can be any length: it breaks where it has to, instead of pushing the page sideways on a phone.
      <EmptyState
        level={1}
        title="This diagram does not exist"
        action={
          <ButtonLink to="/diagrams" variant="primary">
            See all diagrams
          </ButtonLink>
        }
      >
        No diagram is called “<span className="wrap-anywhere">{diagramId}</span>”. It may have been renamed or removed. Pick one from the list instead.
      </EmptyState>
    );
  }

  // Keyed by id, so moving to another diagram starts its walkthrough from the whole diagram again.
  return <DiagramViewer key={diagram.id} diagram={diagram} />;
}
