import { describe, expect, it } from "vitest";
import { parseInline } from "./parseInline";

describe("parseInline", () => {
  it("splits bold, term references, links, placeholders and plain text", () => {
    expect(
      parseInline(
        'See **MNDA** for the <span class="coverpage_link">Purpose</span>, [v1](https://x.test) and [1 year(s)].',
      ),
    ).toEqual([
      { kind: "text", text: "See " },
      { kind: "bold", text: "MNDA" },
      { kind: "text", text: " for the " },
      { kind: "term", text: "Purpose" },
      { kind: "text", text: ", " },
      { kind: "link", text: "v1", href: "https://x.test" },
      { kind: "text", text: " and " },
      { kind: "field", text: "", placeholder: "1 year(s)" },
      { kind: "text", text: "." },
    ]);
  });

  it("returns plain text unchanged", () => {
    expect(parseInline("No markup here.")).toEqual([{ kind: "text", text: "No markup here." }]);
  });

  it("recognises every kind of term link, with or without an id", () => {
    const runs = parseInline(
      '<span class="keyterms_link">General Cap Amount</span> <span class="orderform_link" id="3.2.a">Uptime Credit</span>' +
        ' <span class="sow_link">Fees</span> <span class="businessterms_link">Territory</span>',
    );
    expect(runs.filter((run) => run.kind === "term").map((run) => run.text)).toEqual([
      "General Cap Amount",
      "Uptime Credit",
      "Fees",
      "Territory",
    ]);
  });

  it("keeps term references inside bold text, marked bold", () => {
    expect(
      parseInline('**Liability is capped at the <span class="keyterms_link">General Cap Amount</span>.**'),
    ).toEqual([
      { kind: "bold", text: "Liability is capped at the " },
      { kind: "term", text: "General Cap Amount", bold: true },
      { kind: "bold", text: "." },
    ]);
  });

  it("drops anchor spans but keeps their text, including bold inside them", () => {
    expect(parseInline('<span id="5.3.a">if</span> the other party')).toEqual([
      { kind: "text", text: "if the other party" },
    ]);
    expect(parseInline('<span id="13.1">**"Affiliate"**</span> means')).toEqual([
      { kind: "bold", text: '"Affiliate"' },
      { kind: "text", text: " means" },
    ]);
    expect(parseInline('<span id="8.2"></span>Each party')).toEqual([{ kind: "text", text: "Each party" }]);
  });

  it("turns autolinks and links without a scheme into absolute links", () => {
    expect(parseInline("at <https://commonpaper.com/standards/sla/2.0/>.")).toEqual([
      { kind: "text", text: "at " },
      { kind: "link", text: "https://commonpaper.com/standards/sla/2.0/", href: "https://commonpaper.com/standards/sla/2.0/" },
      { kind: "text", text: "." },
    ]);
    expect(parseInline("[here](commonpaper.com/x)")).toEqual([
      { kind: "link", text: "here", href: "https://commonpaper.com/x" },
    ]);
  });

  it("removes invisible direction marks", () => {
    expect(parseInline("Section ‎18")).toEqual([{ kind: "text", text: "Section 18" }]);
  });
});
