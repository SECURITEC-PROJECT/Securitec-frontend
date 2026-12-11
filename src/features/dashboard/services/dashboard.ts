import { api } from '../../../lib/api'
import type { AnomalyDetail, AnomalySeverity, AnomalyStatus, DashboardOverview, ReportPeriod, ReportResponse, RejectionsResponse } from '../types'

const path = (...parts: string[]) => `/dashboard${parts.length ? `/${parts.join('/')}` : ''}`
const query = (values: Record<string, string | undefined>) => {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) if (value) params.set(key, value)
  const text = params.toString()
  return text ? `?${text}` : ''
}

export const fetchDashboardOverview = (siteId: string) => api<DashboardOverview>(`${path('overview')}${query({ siteId })}`)

export const fetchReport = (
  siteId: string,
  filters: { period: ReportPeriod; date: string; postId?: string; agent?: string; eventType?: string },
) =>
  api<ReportResponse>(
    `${path('reports')}${query({
      siteId,
      period: filters.period,
      date: filters.date,
      postId: filters.postId,
      agent: filters.agent,
      eventType: filters.eventType,
    })}`,
  )

export const fetchRejections = (siteId: string, filters: { from?: string; to?: string; postId?: string } = {}) =>
  api<RejectionsResponse>(`${path('rejections')}${query({ siteId, ...filters })}`)

export const fetchAnomalyDetail = async (id: string) => (await api<{ anomaly: AnomalyDetail }>(path('anomalies', id))).anomaly

export const updateAnomaly = async (
  id: string,
  changes: { status?: AnomalyStatus; severity?: AnomalySeverity; responsibleId?: string | null; responsibleName?: string | null; measure?: string },
) => (await api<{ anomaly: AnomalyDetail }>(path('anomalies', id), { method: 'PATCH', body: changes })).anomaly

export const addAnomalyComment = async (id: string, message: string) =>
  (await api<{ comment: { id: string; message: string; author: string; createdAt: string } }>(path('anomalies', id, 'comments'), { method: 'POST', body: { message } })).comment
