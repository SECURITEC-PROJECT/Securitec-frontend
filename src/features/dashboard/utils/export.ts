import type { DashboardAnomaly, DashboardEvent, ReportResponse } from '../types'

const xml = (value: unknown) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')

const formatDateTime = (value: string) =>
  new Date(value).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })

const formatDate = (value: string) => new Date(value).toLocaleDateString('fr-FR', { dateStyle: 'long' })

const cell = (value: unknown, header = false) =>
  `<Cell${header ? ' ss:StyleID="header"' : ''}><Data ss:Type="String">${xml(value)}</Data></Cell>`

const row = (values: unknown[], header = false) => `<Row>${values.map((value) => cell(value, header)).join('')}</Row>`

const sheet = (name: string, headers: string[], rows: unknown[][]) =>
  `<Worksheet ss:Name="${xml(name)}"><Table>${row(headers, true)}${rows.map((values) => row(values)).join('')}</Table></Worksheet>`

const eventRows = (events: DashboardEvent[]) =>
  events.map((event) => [formatDateTime(event.occurredAt), event.typeLabel, event.postName, event.sheetName, event.agent ?? '', event.description])

const anomalyRows = (anomalies: DashboardAnomaly[]) =>
  anomalies.map((anomaly) => [
    formatDateTime(anomaly.occurredAt),
    anomaly.severityLabel,
    anomaly.statusLabel,
    anomaly.postName ?? '',
    anomaly.nature,
    anomaly.description,
    anomaly.responsibleName ?? '',
    anomaly.commentCount,
    anomaly.closedAt ? formatDateTime(anomaly.closedAt) : '',
  ])

/** Export Excel sans dépendance : classeur SpreadsheetML lu par Excel et LibreOffice. */
export function exportReportExcel(report: ReportResponse) {
  const summaryRows = [
    ['Site', report.report.site.name],
    ['Période', `${formatDate(report.report.from)} → ${formatDate(report.report.to)}`],
    ['Événements', report.summary.events],
    ['Rondes', report.summary.rounds],
    ['Incidents', report.summary.incidents],
    ['Anomalies', report.summary.anomalies],
    ['Anomalies ouvertes', report.summary.openAnomalies],
    ['Anomalies critiques', report.summary.criticalAnomalies],
    ['Délai moyen de traitement (minutes)', report.summary.averageHandlingMinutes ?? 'Non disponible'],
    ['Édité le', formatDateTime(report.report.generatedAt)],
  ]
  const typeRows = report.byType.map((entry) => [entry.label, entry.count])
  const postRows = report.byPost.map((entry) => [entry.name, entry.events, entry.rounds, entry.anomalies])
  const agentRows = report.byAgent.map((entry) => [entry.name, entry.count])

  const workbook = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="header"><Font ss:Bold="1"/><Interior ss:Color="#ECE4F7" ss:Pattern="Solid"/></Style>
 </Styles>
 ${sheet('Synthèse', ['Indicateur', 'Valeur'], summaryRows)}
 ${sheet('Par type', ['Type', 'Nombre'], typeRows)}
 ${sheet('Par poste', ['Poste', 'Événements', 'Rondes', 'Anomalies'], postRows)}
 ${sheet('Par agent', ['Agent', 'Événements'], agentRows)}
 ${sheet('Événements', ['Date', 'Type', 'Poste', 'Feuille', 'Agent', 'Description'], eventRows(report.events))}
 ${sheet('Anomalies', ['Date', 'Gravité', 'Statut', 'Poste', 'Nature', 'Description', 'Responsable', 'Commentaires', 'Clôturée le'], anomalyRows(report.anomalies))}
</Workbook>`

  const blob = new Blob([`\uFEFF${workbook}`], { type: 'application/vnd.ms-excel;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `rapport-${report.report.site.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${report.report.from.slice(0, 10)}-${report.report.to.slice(0, 10)}.xls`
  link.click()
  URL.revokeObjectURL(url)
}
