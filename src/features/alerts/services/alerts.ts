import { api } from '../../../lib/api'
import type {
  AlertDetail,
  AlertLogEntry,
  AlertRuleMeta,
  AlertsResponse,
  AlertSettingsResponse,
  AlertSeverity,
  AlertStatus,
  GlobalAlertSettings,
} from '../types'

const path = (...parts: string[]) => `/alerts${parts.length ? `/${parts.join('/')}` : ''}`
const query = (values: Record<string, string | number | undefined>) => {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) if (value !== undefined && value !== '') params.set(key, String(value))
  const text = params.toString()
  return text ? `?${text}` : ''
}

export interface AlertFilters {
  severity?: AlertSeverity | ''
  status?: AlertStatus | ''
  rule?: string
  postId?: string
  from?: string
  to?: string
  limit?: number
}

export const fetchAlerts = (siteId: string, filters: AlertFilters = {}) =>
  api<AlertsResponse>(
    `${path()}${query({
      siteId,
      severity: filters.severity,
      status: filters.status,
      rule: filters.rule,
      postId: filters.postId,
      from: filters.from,
      to: filters.to,
      limit: filters.limit,
    })}`,
  )

export const fetchAlertDetail = async (id: string) => (await api<{ alert: AlertDetail }>(path(id))).alert

export const acknowledgeAlert = async (id: string) =>
  (await api<{ alert: AlertDetail }>(path(id, 'acknowledge'), { method: 'POST' })).alert

export const resolveAlert = async (id: string, message = '') =>
  (await api<{ alert: AlertDetail }>(path(id, 'resolve'), { method: 'POST', body: { message } })).alert

export const commentAlert = async (id: string, message: string) =>
  (await api<{ action: AlertDetail['actions'][number] }>(path(id, 'comment'), { method: 'POST', body: { message } })).action

export const fetchAlertLog = (siteId: string, filters: { channel?: string; status?: string; rule?: string; from?: string; to?: string } = {}) =>
  api<{ logs: AlertLogEntry[] }>(`${path('log')}${query({ siteId, ...filters })}`)

export const fetchAlertRules = () => api<{ rules: AlertRuleMeta[] }>(path('rules'))

export const fetchAlertSettings = (siteId: string) => api<AlertSettingsResponse>(`${path('settings')}${query({ siteId })}`)

export const fetchGlobalAlertSettings = () => api<{ settings: GlobalAlertSettings }>(`${path('settings')}${query({})}`)

export const saveAlertSettings = (siteId: string, payload: Record<string, unknown>) =>
  api<{ settings: unknown }>(path('settings'), { method: 'PUT', body: { scope: 'site', siteId, ...payload } })

export const saveGlobalAlertSettings = (payload: Record<string, unknown>) =>
  api<{ settings: unknown }>(path('settings'), { method: 'PUT', body: { scope: 'global', ...payload } })

export const runAlertScan = (siteId: string, tasks: { fallback?: boolean; escalation?: boolean; dailySummary?: boolean } = {}) =>
  api<{ scan: { detected: number; notified: number; suppressed: number; error: string | null }; smsFallbacks?: number; escalated?: number; summaries?: number }>(path('scan'), {
    method: 'POST',
    body: { siteId, ...tasks },
  })
