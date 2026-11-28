// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { svgFileText, svgNaturalSize } from "./svg.ts";

const rendered =
  '<svg id="mmd1" width="100%" xmlns="http://www.w3.org/2000/svg" class="flowchart" style="max-width: 812.5px;" viewBox="0 0 812.5 1040">' +
  '<g><svg viewBox="0 0 10 10"></svg></g></svg>';

/** A node the way Mermaid hands it back: the label is HTML, and its line break has no closing tag. */
const withLabel =
  '<svg id="mmd1" width="100%" xmlns="http://www.w3.org/2000/svg" class="flowchart" style="max-width: 320px;" viewBox="0 0 320 96">' +
  "<style>#mmd1 .node rect{fill:#fff;}#mmd1 .label>p{margin:0;}</style>" +
  '<g class="node default" id="mmd1-flowchart-new_version-0"><rect class="basic label-container" x="-76" y="-24" width="152" height="48"></rect>' +
  '<g class="label"><foreignObject width="120" height="48"><div style="display: table;" xmlns="http://www.w3.org/1999/xhtml">' +
  '<span class="nodeLabel"><p>New version<br>prompt +&nbsp;model</p></span></div></foreignObject></g></g></svg>';

const parse = (text: string) => new DOMParser().parseFromString(text, "image/svg+xml");

describe("svgNaturalSize", () => {
  it("reads the width and height from the root viewBox", () => {
    expect(svgNaturalSize(rendered)).toEqual({ width: 812.5, height: 1040 });
    expect(svgNaturalSize("<svg viewBox='-8,-8,416,216'></svg>")).toEqual({ width: 416, height: 216 });
  });

  it("returns null when there is no usable viewBox", () => {
    expect(svgNaturalSize("")).toBeNull();
    expect(svgNaturalSize('<svg width="100%"></svg>')).toBeNull();
    expect(svgNaturalSize('<svg viewBox="0 0 0 0"></svg>')).toBeNull();
    expect(svgNaturalSize('<svg viewBox="0 0 wide tall"></svg>')).toBeNull();
    expect(svgNaturalSize('<div><svg></svg><svg viewBox="0 0 5 5"></svg></div>')).toBeNull();
  });
});

describe("svgFileText", () => {
  it("adds the XML declaration and keeps markup that is already XML as it is", () => {
    expect(svgFileText(`  ${rendered}\n`)).toBe(`<?xml version="1.0" encoding="UTF-8"?>\n${rendered}\n`);
  });

  it("adds the SVG namespace when the root element has none", () => {
    expect(svgFileText('<svg viewBox="0 0 5 5"><path/></svg>')).toBe(
      '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 5 5"><path/></svg>\n',
    );
  });

  it("writes a file that opens: the HTML in the labels is made into XML", () => {
    // As Mermaid hands it back, an XML parser stops at the label's line break.
    expect(parse(`<?xml version="1.0" encoding="UTF-8"?>\n${withLabel}\n`).querySelector("parsererror")).not.toBeNull();

    const file = parse(svgFileText(withLabel));
    expect(file.querySelector("parsererror")).toBeNull();
    expect(file.documentElement.namespaceURI).toBe("http://www.w3.org/2000/svg");
    const label = file.querySelector("foreignObject p")!;
    expect(label.namespaceURI).toBe("http://www.w3.org/1999/xhtml");
    // The non-breaking space survives as a character.
    expect(label.textContent).toBe("New versionprompt +\u00a0model");
    expect(label.querySelectorAll("br")).toHaveLength(1);
    expect(file.querySelector("style")!.textContent).toBe("#mmd1 .node rect{fill:#fff;}#mmd1 .label>p{margin:0;}");
  });

  it("closes every HTML tag that has no closing tag, however it is written", () => {
    const body = (markup: string) => svgFileText(`<svg xmlns="http://www.w3.org/2000/svg">${markup}</svg>`).split("\n")[1];
    const wrapped = (markup: string) => `<svg xmlns="http://www.w3.org/2000/svg">${markup}</svg>`;
    expect(body("<p>a<br>b<br/>c<br />d</p>")).toBe(wrapped("<p>a<br/>b<br/>c<br/>d</p>"));
    expect(body('<img src="a.png" alt="more > less"><hr class="rule">')).toBe(wrapped('<img src="a.png" alt="more > less"/><hr class="rule"/>'));
    expect(body("a&nbsp;b&amp;c")).toBe(wrapped("a&#160;b&amp;c"));
  });

  it("leaves alone the elements whose names only start like one of those", () => {
    const markup =
      '<svg xmlns="http://www.w3.org/2000/svg"><metadata>m</metadata><linearGradient id="g"></linearGradient>' +
      "<table><colgroup><col></colgroup></table><br-like>x</br-like></svg>";
    expect(svgFileText(markup).split("\n")[1]).toBe(markup.replace("<col>", "<col/>"));
  });
});
