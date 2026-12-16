import type { SubmissionType } from "./ficha-payload.js";

const SVG_NS = "http://www.w3.org/2000/svg";

/** Same type icons the catalog web uses in its resource cards. */
export function createTypeIcon(
  doc: Document,
  type: SubmissionType,
): SVGSVGElement {
  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "ms-preview-type-icon");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");

  const paths =
    type === "plugin"
      ? [
          "M9 4a2 2 0 0 1 4 0v1h4v4h1a2 2 0 0 1 0 4h-1v4h-4v-1a2 2 0 0 0-4 0v1H5v-4h1a2 2 0 0 0 0-4H5V5h4z",
        ]
      : type === "audio"
        ? ["M9 18V5l12-2v13"]
        : type === "external"
          ? [
              "M15 3h6v6",
              "M10 14 21 3",
              "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6",
            ]
          : [];
  for (const d of paths) {
    const path = doc.createElementNS(SVG_NS, "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  if (type === "graphics") {
    const rect = doc.createElementNS(SVG_NS, "rect");
    rect.setAttribute("x", "3");
    rect.setAttribute("y", "4");
    rect.setAttribute("width", "18");
    rect.setAttribute("height", "16");
    rect.setAttribute("rx", "2");
    const circle = doc.createElementNS(SVG_NS, "circle");
    circle.setAttribute("cx", "8.5");
    circle.setAttribute("cy", "9.5");
    circle.setAttribute("r", "1.5");
    const shape = doc.createElementNS(SVG_NS, "path");
    shape.setAttribute("d", "M3 16l5-5 4 4 3-3 6 6");
    svg.append(rect, circle, shape);
  }
  if (type === "audio") {
    const first = doc.createElementNS(SVG_NS, "circle");
    first.setAttribute("cx", "6");
    first.setAttribute("cy", "18");
    first.setAttribute("r", "3");
    const second = doc.createElementNS(SVG_NS, "circle");
    second.setAttribute("cx", "18");
    second.setAttribute("cy", "16");
    second.setAttribute("r", "3");
    svg.append(first, second);
  }
  return svg;
}
