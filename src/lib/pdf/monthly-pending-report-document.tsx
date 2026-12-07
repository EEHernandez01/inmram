import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

import { formatCurrency, formatDate, formatDateRange } from "@/lib/format";

type PendingRow = {
  id: string;
  tenant: string;
  property: string;
  unit: string;
  period: Date;
  periodEnd: Date;
  dueDate: Date;
  total: number;
  paid: number;
  balance: number;
};

const styles = StyleSheet.create({
  page: { backgroundColor: "#FFFFFF", color: "#1C1917", fontFamily: "Helvetica", fontSize: 8, paddingHorizontal: 28, paddingTop: 30, paddingBottom: 38 },
  title: { color: "#1E3A5F", fontFamily: "Helvetica-Bold", fontSize: 17 },
  subtitle: { color: "#57534E", fontSize: 9, marginTop: 5 },
  summary: { backgroundColor: "#F5F5F4", flexDirection: "row", justifyContent: "space-between", marginTop: 16, padding: 10 },
  summaryLabel: { color: "#57534E", fontSize: 8 },
  summaryValue: { fontFamily: "Helvetica-Bold", fontSize: 12, marginTop: 3 },
  row: { alignItems: "center", borderBottomColor: "#E7E5E4", borderBottomWidth: 0.5, flexDirection: "row", minHeight: 26, paddingVertical: 5 },
  header: { backgroundColor: "#F5F5F4", color: "#57534E", fontFamily: "Helvetica-Bold", fontSize: 7, minHeight: 22 },
  colTenant: { width: "17%" },
  colProperty: { width: "21%" },
  colPeriod: { width: "17%" },
  colDue: { width: "13%" },
  colAmount: { textAlign: "right", width: "10%" },
  colPaid: { textAlign: "right", width: "10%" },
  colBalance: { color: "#B91C1C", fontFamily: "Helvetica-Bold", textAlign: "right", width: "12%" },
  footer: { bottom: 17, color: "#57534E", fontSize: 7, left: 28, position: "absolute", right: 28, textAlign: "center" },
  pageNumber: { bottom: 17, color: "#78716C", fontSize: 7, position: "absolute", right: 28 },
});

export function MonthlyPendingReportDocument({ data }: { data: { month: string; issuer: string; totalPending: number; rows: PendingRow[] } }) {
  return <Document title={`Saldos pendientes ${data.month}`} author={data.issuer}>
    <Page size="LETTER" orientation="landscape" style={styles.page} wrap>
      <Text style={styles.title}>REPORTE DE SALDOS PENDIENTES</Text>
      <Text style={styles.subtitle}>Vencimientos de {data.month} · {data.issuer}</Text>
      <View style={styles.summary}>
        <View><Text style={styles.summaryLabel}>RECIBOS CON SALDO</Text><Text style={styles.summaryValue}>{data.rows.length}</Text></View>
        <View><Text style={styles.summaryLabel}>TOTAL PENDIENTE</Text><Text style={styles.summaryValue}>{formatCurrency(data.totalPending)}</Text></View>
      </View>
      <View style={[styles.row, styles.header]}>
        <Text style={styles.colTenant}>Cliente</Text><Text style={styles.colProperty}>Inmueble / unidad</Text><Text style={styles.colPeriod}>Periodo cubierto</Text><Text style={styles.colDue}>Vencimiento</Text><Text style={styles.colAmount}>Total</Text><Text style={styles.colPaid}>Pagado</Text><Text style={styles.colBalance}>Saldo</Text>
      </View>
      {data.rows.map((row) => <View key={row.id} style={styles.row} wrap={false}>
        <Text style={styles.colTenant}>{row.tenant}</Text>
        <Text style={styles.colProperty}>{row.property} · {row.unit}</Text>
        <Text style={styles.colPeriod}>{formatDateRange(row.period, row.periodEnd)}</Text>
        <Text style={styles.colDue}>{formatDate(row.dueDate)}</Text>
        <Text style={styles.colAmount}>{formatCurrency(row.total)}</Text>
        <Text style={styles.colPaid}>{formatCurrency(row.paid)}</Text>
        <Text style={styles.colBalance}>{formatCurrency(row.balance)}</Text>
      </View>)}
      <Text style={styles.footer}>El saldo se calcula con los pagos registrados y no incluye recibos omitidos o en revisión.</Text>
      <Text style={styles.pageNumber} render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} fixed />
    </Page>
  </Document>;
}
