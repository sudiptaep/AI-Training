import { createContext, isValidElement, useContext, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import { Link, useLocation } from "react-router-dom";
import remarkGfm from "remark-gfm";
import { slugify } from "../lib/slug.ts";
import { MermaidDiagram } from "./MermaidDiagram.tsx";

export { slugify };

function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement(node)) return textOf((node.props as { children?: ReactNode }).children);
  return "";
}

export type OutlineItem = { level: 2 | 3; text: string; id: string };

/** The ## and ### headings of a Markdown document, for an on-page contents list. */
export function extractOutline(markdown: string): OutlineItem[] {
  const outline: OutlineItem[] = [];
  let inFence = false;
  for (const line of markdown.split("\n")) {
    if (/^\s*```/.test(line)) inFence = !inFence;
    if (inFence) continue;
    const match = /^(##|###)\s+(.+?)\s*$/.exec(line);
    if (match) {
      const text = match[2]!.replace(/[`*_]/g, "");
      outline.push({ level: match[1] === "##" ? 2 : 3, text, id: slugify(text) });
    }
  }
  return outline;
}

/** True while the text is still arriving. Read where it matters, so the components below never change identity. */
const StreamingContext = createContext(false);

const heading =
  (Tag: "h1" | "h2" | "h3" | "h4"): Components["h2"] =>
  ({ node: _node, children, ...props }) => (
    <Tag id={slugify(textOf(children))} {...props}>
      {children}
    </Tag>
  );

/**
 * A link to another page of the app. It goes through the router, so the page does not reload.
 * While the quiz is on screen it opens in a new tab: a run lives in the quiz page's state, and leaving the page would discard it.
 */
function AppLink({ to, children }: { to: string; children?: ReactNode }) {
  const onQuiz = useLocation().pathname === "/quiz";
  return (
    <Link to={to} {...(onQuiz ? { target: "_blank", rel: "noopener" } : {})}>
      {children}
    </Link>
  );
}

/** Defined once: a new function here would make React replace every heading, table, link and code block it renders. */
const COMPONENTS: Components = {
  h1: heading("h1"),
  h2: heading("h2"),
  h3: heading("h3"),
  h4: heading("h4"),
  pre: function Pre({ node: _node, children, ...props }) {
    const streaming = useContext(StreamingContext);
    const child = Array.isArray(children) ? children[0] : children;
    if (isValidElement(child)) {
      const childProps = child.props as { className?: string; children?: ReactNode };
      // A half-written diagram cannot be parsed, so it stays as code until the answer is complete.
      if (/\blanguage-mermaid\b/.test(childProps.className ?? "") && !streaming) {
        return <MermaidDiagram source={textOf(childProps.children)} title="Diagram" />;
      }
    }
    return <pre {...props}>{children}</pre>;
  },
  table({ node: _node, children, ...props }) {
    return (
      <div className="md__table">
        <table {...props}>{children}</table>
      </div>
    );
  },
  a({ node: _node, children, href, ...props }) {
    if (href?.startsWith("/") && !href.startsWith("//")) return <AppLink to={href}>{children}</AppLink>;
    const samePage = href?.startsWith("#");
    return (
      <a href={href} {...props} {...(samePage ? {} : { target: "_blank", rel: "noreferrer noopener" })}>
        {children}
      </a>
    );
  },
  // No picture is fetched. An image address in an answer from Claude could point at any host, and the browser
  // would request it as soon as the answer rendered. The description is shown in its place.
  img({ alt }) {
    return alt?.trim() ? <span>{alt}</span> : null;
  },
};

const REMARK_PLUGINS = [remarkGfm];

/**
 * Renders Markdown (GitHub flavour: tables, task lists, strikethrough). Raw HTML in the source is not rendered,
 * and images are not loaded: only their descriptions are shown.
 * Fenced `mermaid` blocks become diagrams. `streaming` keeps them as code while the text is still arriving.
 */
export function Markdown({ children, compact, streaming = false }: { children: string; compact?: boolean; streaming?: boolean }) {
  return (
    <div className={`md${compact ? " md--compact" : ""}`}>
      <StreamingContext value={streaming}>
        <ReactMarkdown remarkPlugins={REMARK_PLUGINS} components={COMPONENTS}>
          {children}
        </ReactMarkdown>
      </StreamingContext>
    </div>
  );
}
