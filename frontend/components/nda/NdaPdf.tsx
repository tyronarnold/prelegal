import { Document, Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { NdaDocument, Paragraph } from "@/lib/nda/types";

const styles = StyleSheet.create({
  page: {
    paddingTop: 54,
    paddingBottom: 60,
    paddingHorizontal: 60,
    fontFamily: "Times-Roman",
    fontSize: 10.5,
    lineHeight: 1.4,
    color: "#18181b",
  },
  title: { fontSize: 16, fontFamily: "Times-Bold", textAlign: "center", marginBottom: 12 },
  paragraph: { marginBottom: 8 },
  heading: { fontFamily: "Times-Bold", marginTop: 4 },
  hint: { fontSize: 9, color: "#71717a" },
  bold: { fontFamily: "Times-Bold" },
  link: { color: "#18181b" },
  table: { marginTop: 4, borderTopWidth: 1, borderLeftWidth: 1, borderColor: "#a1a1aa" },
  row: { flexDirection: "row" },
  cell: { borderRightWidth: 1, borderBottomWidth: 1, borderColor: "#a1a1aa", padding: 5, minHeight: 26 },
  labelCell: { width: "26%", fontFamily: "Times-Bold" },
  valueCell: { width: "37%" },
  small: { fontSize: 8.5, color: "#52525b", marginTop: 10 },
  clause: { flexDirection: "row", marginBottom: 7 },
  clauseNumber: { width: 18 },
  clauseText: { flex: 1, textAlign: "justify" },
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
      case "field":
        return <Text key={i}>{run.text || `[${run.placeholder}]`}</Text>;
      default:
        return <Text key={i}>{run.text}</Text>;
    }
  });
}

function PageNumber() {
  return (
    <Text
      style={styles.pageNumber}
      fixed
      render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`}
    />
  );
}

/** The completed Mutual NDA as a PDF: the Cover Page, then the Standard Terms on a new page. */
export function NdaPdf({ doc }: { doc: NdaDocument }) {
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
        <PageNumber />
      </Page>

      <Page size="LETTER" style={styles.page}>
        <Text style={styles.title}>{doc.termsTitle}</Text>
        {doc.clauses.map((clause, i) => (
          <View key={i} style={styles.clause}>
            <Text style={styles.clauseNumber}>{i + 1}.</Text>
            <Text style={styles.clauseText}>
              <Runs runs={clause} />
            </Text>
          </View>
        ))}
        <Text style={styles.small}>
          <Runs runs={doc.termsFooter} />
        </Text>
        <PageNumber />
      </Page>
    </Document>
  );
}
