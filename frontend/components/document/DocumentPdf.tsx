import { Document, Font, Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { PDF_DRAFT_NOTICE } from "@/lib/document/disclaimer";
import { PDF_FONT } from "@/lib/document/pdfFont";
import type { Clause, LegalDocument, Paragraph } from "@/lib/document/types";

let fontRegistered = false;

/**
 * Registers the PDF font. Call it once before rendering. `locate` turns a font file name into
 * an absolute URL in the browser, or a file path on the server.
 */
export function registerPdfFont(locate: (file: string) => string) {
  if (fontRegistered) return;
  Font.register({
    family: PDF_FONT.family,
    fonts: [{ src: locate(PDF_FONT.regular) }, { src: locate(PDF_FONT.bold), fontWeight: "bold" }],
  });
  fontRegistered = true;
}

const styles = StyleSheet.create({
  page: {
    paddingTop: 54,
    paddingBottom: 72,
    paddingHorizontal: 60,
    fontFamily: PDF_FONT.family,
    fontSize: 10,
    lineHeight: 1.4,
    color: "#18181b",
  },
  title: { fontSize: 16, fontWeight: "bold", textAlign: "center", marginBottom: 12 },
  paragraph: { marginBottom: 8 },
  heading: { fontWeight: "bold", marginTop: 4 },
  hint: { fontSize: 9, color: "#71717a" },
  bold: { fontWeight: "bold" },
  link: { color: "#18181b" },
  table: { marginTop: 4, borderTopWidth: 1, borderLeftWidth: 1, borderColor: "#a1a1aa" },
  row: { flexDirection: "row" },
  cell: { borderRightWidth: 1, borderBottomWidth: 1, borderColor: "#a1a1aa", padding: 5, minHeight: 26 },
  labelCell: { width: "26%", fontWeight: "bold" },
  valueCell: { width: "37%" },
  small: { fontSize: 8.5, color: "#52525b", marginTop: 10 },
  sectionHeading: { fontWeight: "bold", marginTop: 6, marginBottom: 5 },
  clause: { flexDirection: "row", marginBottom: 6 },
  clauseNumber: { width: 30 },
  clauseText: { flex: 1, textAlign: "justify" },
  draftNotice: {
    position: "absolute",
    bottom: 44,
    left: 60,
    right: 60,
    textAlign: "center",
    fontSize: 7.5,
    color: "#71717a",
  },
  pageNumber: {
    position: "absolute",
    bottom: 30,
    left: 0,
    right: 0,
    textAlign: "center",
    fontSize: 8.5,
    color: "#71717a",
  },
});

function Runs({ runs }: { runs: Paragraph }) {
  return runs.map((run, i) => {
    switch (run.kind) {
      case "bold":
        return (
          <Text key={i} style={styles.bold}>
            {run.text}
          </Text>
        );
      case "link":
        return (
          <Link key={i} src={run.href} style={styles.link}>
            {run.text}
          </Link>
        );
      case "term":
        return (
          <Text key={i} style={run.bold ? styles.bold : undefined}>
            {run.text}
          </Text>
        );
      case "field":
        return <Text key={i}>{run.text || `[${run.placeholder}]`}</Text>;
      default:
        return <Text key={i}>{run.text}</Text>;
    }
  });
}

/** The foot of every page: the reminder that this is a draft, and the page number. */
function PageFooter() {
  return (
    <>
      <Text style={styles.draftNotice} fixed>
        {PDF_DRAFT_NOTICE}
      </Text>
      <Text
        style={styles.pageNumber}
        fixed
        render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`}
      />
    </>
  );
}

/** Sub-clauses are indented under their parent: "(a)" under "1.1", "(i)" under "(a)". */
const NESTED_INDENT = [0, 0, 30, 60];

/**
 * Clauses as a flat list of rows, so pages can break between any two of them. A top-level clause
 * with a title is a section heading, kept with the lines after it.
 */
function ClauseRows({ clauses, depth = 0 }: { clauses: Clause[]; depth?: number }) {
  return clauses.map((clause) => (
    <View key={clause.label}>
      {depth === 0 && clause.title !== undefined ? (
        <Text style={styles.sectionHeading} minPresenceAhead={36}>
          {clause.label} {clause.title}
          {clause.text.length > 0 && (
            <Text style={{ fontWeight: "normal" }}>
              {" "}
              <Runs runs={clause.text} />
            </Text>
          )}
        </Text>
      ) : (
        <View style={[styles.clause, { marginLeft: NESTED_INDENT[depth] ?? 60 }]}>
          <Text style={styles.clauseNumber}>{clause.label}</Text>
          <Text style={styles.clauseText}>
            {clause.title && <Text style={styles.bold}>{clause.title} </Text>}
            <Runs runs={clause.text} />
          </Text>
        </View>
      )}
      <ClauseRows clauses={clause.children} depth={depth + 1} />
    </View>
  ));
}

/** A completed agreement as a PDF: the Cover Page, then the Standard Terms on a new page. */
export function DocumentPdf({ doc }: { doc: LegalDocument }) {
  return (
    <Document title={doc.title} creator="Prelegal" producer="Prelegal">
      <Page size="LETTER" style={styles.page}>
        <Text style={styles.title}>{doc.title}</Text>
        <Text style={styles.paragraph}>
          <Runs runs={doc.intro} />
        </Text>

        {doc.sections.map((section) => (
          // Sections may break across pages so long user text is never cut off;
          // minPresenceAhead keeps each heading on the same page as its first lines.
          <View key={section.heading} style={styles.paragraph}>
            <Text style={styles.heading} minPresenceAhead={36}>
              {section.heading}
            </Text>
            {section.hint && <Text style={styles.hint}>{section.hint}</Text>}
            {section.paragraphs.map((paragraph, i) => (
              <Text key={i}>
                <Runs runs={paragraph} />
              </Text>
            ))}
          </View>
        ))}

        <Text style={styles.paragraph}>
          <Runs runs={doc.signingStatement} />
        </Text>

        <View style={styles.table}>
          <View style={styles.row} wrap={false}>
            <Text style={[styles.cell, styles.labelCell]} />
            {doc.partyColumns.map((column) => (
              <Text key={column} style={[styles.cell, styles.valueCell, styles.bold, { textAlign: "center" }]}>
                {column}
              </Text>
            ))}
          </View>
          {doc.partyRows.map((row) => (
            <View key={row.label} style={styles.row} wrap={false}>
              <Text style={[styles.cell, styles.labelCell]}>{row.label}</Text>
              {row.values.map((value, i) => (
                <Text key={i} style={[styles.cell, styles.valueCell]}>
                  {value}
                </Text>
              ))}
            </View>
          ))}
        </View>

        <Text style={styles.small}>
          <Runs runs={doc.coverFooter} />
        </Text>
        <PageFooter />
      </Page>

      <Page size="LETTER" style={styles.page}>
        <Text style={styles.title}>{doc.termsTitle}</Text>
        <ClauseRows clauses={doc.clauses} />
        {doc.termsFooter && (
          <Text style={styles.small}>
            <Runs runs={doc.termsFooter} />
          </Text>
        )}
        <PageFooter />
      </Page>
    </Document>
  );
}
