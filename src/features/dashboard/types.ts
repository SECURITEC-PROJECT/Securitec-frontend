export type DashboardTab = 'overview' | 'posts' | 'activity' | 'alerts' | 'rejections' | 'reports'
export type ReportPeriod = 'daily' | 'weekly' | 'monthly'
export type AnomalySeverity = 'INFO' | 'MINEUR' | 'MAJEUR' | 'CRITIQUE'
export type AnomalyStatus = 'NOUVELLE' | 'PRISE_EN_CHARGE' | 'RESOLUE'

export interface DashboardSite {
  id: string
  name: string
  type: 'USINE' | 'AGENCE'
  address: string
}

export interface DashboardKpis {
  posts: number
  coveredPosts: number
  roundsDoneToday: number
  roundsPlannedToday: number
  eventsToday: number
  openAnomalies: number
  criticalAnomalies: number
  averageHandlingMinutes: number | null
}

export interface DashboardPost {
  id: string
  name: string
  status: 'green' | 'orange' | 'red'
  statusLabel: string
  covered: boolean
  roundsToday: number
  plannedToday: number
  openAnomalies: number
  criticalAnomalies: number
  totalAnomalies: number
  agents: string[]
  lastEventAt: string | null
  lastEventLabel: string | null
  sheetCount: number
}

export type DashboardEventType = 'PRISE_POSTE' | 'RONDE' | 'INCIDENT' | 'VISITEUR' | 'VEHICULE' | 'FIN_POSTE' | 'AUTRE'

export interface DashboardEvent {
  id: string
  type: DashboardEventType
  typeLabel: string
  description: string
  postId: string
  postName: string
  sheetId: string
  sheetName: string
  agent: string | null
  agentId: string | null
  occurredAt: string
  createdAt: string
  source: string | null
  rowNumber: number | null
}

export interface AnomalyComment {
  id: string
  message: string
  author: string
  createdAt: string
}

export interface DashboardAnomaly {
  id: string
  description: string
  nature: string
  location: string
  measure: string
  severity: AnomalySeverity
  severityLabel: string
  status: AnomalyStatus
  statusLabel: string
  postId: string | null
  postName: string | null
  sheetId: string | null
  sheetName: string | null
  rowId: string | null
  responsibleId: string | null
  responsibleName: string | null
  acknowledgedAt: string | null
  acknowledgedBy: string | null
  closedAt: string | null
  closedBy: string | null
  occurredAt: string
  createdAt: string
  updatedAt: string
  comments: AnomalyComment[]
  commentCount: number
}

export interface AnomalySource {
  sheetName: string
  postName: string
  rowNumber: number | null
  values: { label: string; value: string }[]
}

export interface AnomalyDetail extends DashboardAnomaly {
  source: AnomalySource | null
}

export interface ImportRejection {
  id: string
  siteId: string
  postId: string | null
  postName: string | null
  sheetId: string | null
  sheetName: string
  sourceSheetName: string | null
  sourceRowIndex: number | null
  rawData: Record<string, string>
  reason: string
  importedBy: string | null
  importedAt: string
}

export interface DashboardOverview {
  site: DashboardSite
  generatedAt: string
  refreshSeconds: number
  kpis: DashboardKpis
  planningNote: string
  posts: DashboardPost[]
  anomalies: DashboardAnomaly[]
  events: DashboardEvent[]
  rejections: ImportRejection[]
  rejectionTotal: number
  agents: string[]
  users: { id: string; name: string }[]
}

export interface ReportSummary {
  events: number
  rounds: number
  incidents: number
  anomalies: number
  openAnomalies: number
  criticalAnomalies: number
  averageHandlingMinutes: number | null
}

export interface ReportBreakdown {
  key: string
  label: string
  count: number
}

export interface ReportPostBreakdown {
  id: string
  name: string
  events: number
  rounds: number
  anomalies: number
}

export interface ReportAgentBreakdown {
  name: string
  count: number
}

export interface ReportDayBreakdown {
  date: string
  label: string
  events: number
}

export interface ReportResponse {
  report: {
    site: DashboardSite
    from: string
    to: string
    period: ReportPeriod | 'custom'
    postId: string | null
    agent: string | null
    eventType: string | null
    generatedAt: string
  }
  summary: ReportSummary
  byType: ReportBreakdown[]
  byPost: ReportPostBreakdown[]
  byAgent: ReportAgentBreakdown[]
  byDay: ReportDayBreakdown[]
  anomalies: DashboardAnomaly[]
  events: DashboardEvent[]
}

export interface RejectionsResponse {
  site: DashboardSite
  total: number
  rejections: ImportRejection[]
  bySheet: { name: string; count: number }[]
}
