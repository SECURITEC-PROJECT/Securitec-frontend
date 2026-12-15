export type AlertRuleKey =
  | 'POSTE_NON_PRIS'
  | 'RONDE_MANQUEE'
  | 'SILENCE_POSTE'
  | 'INCIDENT_CRITIQUE'
  | 'MOTS_CLES_SENSIBLES'
  | 'FIN_POSTE_ABSENTE'
  | 'REJETS_IMPORT'

export type AlertSeverity = 'INFO' | 'MINEUR' | 'MAJEUR' | 'CRITIQUE'
export type AlertStatus = 'NOUVELLE' | 'PRISE_EN_CHARGE' | 'RESOLUE'
export type NotificationChannel = 'WHATSAPP' | 'SMS' | 'EMAIL' | 'DASHBOARD'
export type DeliveryStatus = 'EN_ATTENTE' | 'ENVOYE' | 'LIVRE' | 'ECHEC' | 'SIMULE' | 'NON_CONFIGURE'
export type AlertActionType = 'DETECTION' | 'NOTIFICATION' | 'ESCALADE' | 'PRISE_EN_CHARGE' | 'RESOLUTION' | 'COMMENTAIRE' | 'RELANCE'

export interface AlertRuleMeta {
  key: AlertRuleKey
  label: string
  severity: AlertSeverity
  recipients: string[]
  delayKey: string | null
  delayDefault: number
  description: string
}

export interface DashboardAlert {
  id: string
  siteId: string
  siteName: string | null
  postId: string | null
  postName: string | null
  rule: AlertRuleKey
  ruleLabel: string
  severity: AlertSeverity
  severityLabel: string
  status: AlertStatus
  statusLabel: string
  title: string
  description: string
  metadata: Record<string, unknown>
  sourceRowId: string | null
  detectedAt: string
  occurredAt: string
  escalatedAt: string | null
  acknowledgedAt: string | null
  acknowledgedBy: string | null
  resolvedAt: string | null
  resolvedBy: string | null
  lastNotifiedAt: string | null
  notificationCount?: number
  actionCount?: number
  createdAt: string
}

export interface AlertAction {
  id: string
  type: AlertActionType
  message: string
  actor: string
  createdAt: string
}

export interface AlertNotification {
  id: string
  rule: AlertRuleKey | null
  ruleLabel: string
  channel: NotificationChannel
  channelLabel: string
  recipientKind: string
  recipientKindLabel: string
  recipientName: string
  recipientAddress: string
  status: DeliveryStatus
  statusLabel: string
  simulated: boolean
  providerRef: string | null
  error: string | null
  payload: string
  sentAt: string | null
  deliveredAt: string | null
  acknowledgedAt: string | null
  createdAt: string
}

export interface AlertDetail extends DashboardAlert {
  actions: AlertAction[]
  notifications: AlertNotification[]
}

export interface AlertSummary {
  bySeverity: Record<AlertSeverity, number>
  byStatus: Record<AlertStatus, number>
  open: number
  criticalOpen: number
  total: number
}

export interface ScanState {
  at: string | null
  trigger: string | null
  sites: number
  detected: number
  notified: number
  suppressed: number
  duration: number
  error: string | null
  scanning: boolean
}

export interface AlertsResponse {
  site: { id: string; name: string } | null
  generatedAt: string
  alerts: DashboardAlert[]
  posts: { id: string; name: string }[]
  summary: AlertSummary
  settings: { simulationMode: boolean; antiSpamMinutes: number; escalationMinutes: number }
  scan: ScanState
}

export interface AlertLogEntry extends AlertNotification {
  alertId: string | null
  alertTitle: string | null
  siteName: string | null
}

export interface AlertSettingsPayload {
  simulationMode: boolean
  inheritedSimulationMode: boolean
  rulesEnabled: Record<string, boolean>
  thresholds: {
    posteNonPrisMinutes: number
    rondeManqueeMinutes: number
    silencePosteMinutes: number
    finPosteMinutes: number
    rejetsSeuil: number
    rejetsPeriodeHeures: number
    motsCles: string[]
  }
  channels: Record<NotificationChannel, boolean>
  supervisorIds: string[]
  securityManagerIds: string[]
  roundTimes: string[]
  dailyEmailEnabled: boolean
  inheritedDailyEmailEnabled: boolean
  dailyEmailHour: number
  inheritedDailyEmailHour: boolean
  dailyEmailRecipients: string[]
  nightStartHour: number
  nightEndHour: number
  whatsappFallbackMinutes: number
  antiSpamMinutes: number
  escalationMinutes: number
}

export interface GlobalAlertSettings {
  simulationMode: boolean
  rulesEnabled: Record<string, boolean>
  thresholds: AlertSettingsPayload['thresholds']
  channels: Record<NotificationChannel, boolean>
  dailyEmailEnabled: boolean
  dailyEmailHour: number
  nightStartHour: number
  nightEndHour: number
  whatsappFallbackMinutes: number
  antiSpamMinutes: number
  escalationMinutes: number
}

export interface AlertSettingsResponse {
  site: { id: string; name: string } | null
  rules: AlertRuleMeta[]
  defaults: { roundTimes: string[] }
  settings: AlertSettingsPayload
  users: { id: string; name: string; profile: number; email: string; phone: string }[]
  configured: { whatsapp: boolean; sms: boolean; email: boolean }
}
