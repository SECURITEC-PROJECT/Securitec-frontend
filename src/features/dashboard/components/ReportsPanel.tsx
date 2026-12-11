import { useEffect, useMemo, useState } from 'react'
import { Button, Icon } from '../../../components/ui'
import { fetchReport } from '../services/dashboard'
import type { DashboardPost, ReportPeriod, ReportResponse } from '../types'
import { exportReportExcel } from '../utils/export'
import { formatDate, formatDateTime, formatDuration, todayInputValue } from '../utils/format'
import styles from '../pages/Dashboard.module.css'

interface ReportsPanelProps {
  siteId: string
  posts: DashboardPost[]
  agents: string[]
  defaultDate?: string
}

const PERIODS: { value: ReportPeriod; label: string }[] = [
  { value: 'daily', label: 'Journalier' },
  { value: 'weekly', label: 'Hebdomadaire' },
  { value: 'monthly', label: 'Mensuel' },
]

const EVENT_TYPE_OPTIONS = [
  { value: '', label: 'Tous les événements' },
  { value: 'PRISE_POSTE', label: 'Prise de poste' },
  { value: 'RONDE', label: 'Ronde' },
  { value: 'INCIDENT', label: 'Incident' },
  { value: 'VISITEUR', label: 'Visiteur' },
  { value: 'VEHICULE', label: 'Véhicule' },
  { value: 'FIN_POSTE', label: 'Fin de poste' },
  { value: 'AUTRE', label: 'Autre événement' },
]

export function ReportsPanel({ siteId, posts, agents, defaultDate }: ReportsPanelProps) {
  const [period, setPeriod] = useState<ReportPeriod>('monthly')
  const [date, setDate] = useState(defaultDate || todayInputValue())
  const [postId, setPostId] = useState('')
  const [agent, setAgent] = useState('')
  const [eventType, setEventType] = useState('')
  const [report, setReport] = useState<ReportResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      setLoading(true)
      setError('')
      try {
        const loaded = await fetchReport(siteId, { period, date, postId: postId || undefined, agent: agent || undefined, eventType: eventType || undefined })
        if (!cancelled) setReport(loaded)
      } catch (failure) {
        if (!cancelled) setError(failure instanceof Error ? failure.message : 'Construction du rapport impossible.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    run()
    return () => {
      cancelled = true
    }
  }, [siteId, period, date, postId, agent, eventType])

  const maxDay = useMemo(() => Math.max(1, ...(report?.byDay.map((entry) => entry.events) ?? [0])), [report])
  const maxType = useMemo(() => Math.max(1, ...(report?.byType.map((entry) => entry.count) ?? [0])), [report])

  const print = () => window.print()

  return (
    <div className={styles.tabPanel}>
      <div className={styles.sectionHead}>
        <div>
          <h2>Rapports de supervision</h2>
          <p>Synthèse par site, période, poste, agent et type d’événement. Les données proviennent uniquement des feuilles de saisie.</p>
        </div>
        <div className={styles.reportActions} data-print="hide">
          <Button variant="outline" className={styles.inlineButton} disabled={!report} onClick={print}>
            <Icon name="print" size={16} /> PDF
          </Button>
          <Button variant="secondary" className={styles.inlineButton} disabled={!report} onClick={() => report && exportReportExcel(report)}>
            <Icon name="save" size={16} /> Excel
          </Button>
        </div>
      </div>

      <div className={styles.reportFilters} data-print="hide">
        <div className={styles.chips} role="group" aria-label="Période du rapport">
          {PERIODS.map((entry) => (
            <button
              key={entry.value}
              type="button"
              className={`${styles.filterChip} ${period === entry.value ? styles.filterChipActive : ''}`}
              onClick={() => setPeriod(entry.value)}
            >
              {entry.label}
            </button>
          ))}
        </div>
        <label className={styles.dateField}>
          <span>Date de référence</span>
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </label>
        <label className={styles.dateField}>
          <span>Poste</span>
          <select value={postId} onChange={(event) => setPostId(event.target.value)}>
            <option value="">Tous les postes</option>
            {posts.map((post) => (
              <option key={post.id} value={post.id}>
                {post.name}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.dateField}>
          <span>Agent</span>
          <select value={agent} onChange={(event) => setAgent(event.target.value)}>
            <option value="">Tous les agents</option>
            {agents.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.dateField}>
          <span>Événement</span>
          <select value={eventType} onChange={(event) => setEventType(event.target.value)}>
            {EVENT_TYPE_OPTIONS.map((entry) => (
              <option key={entry.value} value={entry.value}>
                {entry.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && <p className={styles.inlineError}>{error}</p>}
      {loading && <p className={styles.empty}>Construction du rapport...</p>}

      {report && !loading && (
        <div className={styles.reportBody}>
          <div className={styles.reportTitle}>
            <div>
              <h3>{report.report.site.name}</h3>
              <p>
                Du {formatDate(report.report.from)} au {formatDate(report.report.to)} ·{' '}
                {report.report.period === 'daily' ? 'rapport journalier' : report.report.period === 'weekly' ? 'rapport hebdomadaire' : 'rapport mensuel'}
              </p>
            </div>
            <span className={styles.reportStamp}>Édité le {formatDateTime(report.report.generatedAt)}</span>
          </div>

          <div className={styles.reportStats}>
            <ReportStat label="Événements" value={String(report.summary.events)} />
            <ReportStat label="Rondes" value={String(report.summary.rounds)} />
            <ReportStat label="Incidents" value={String(report.summary.incidents)} />
            <ReportStat label="Anomalies" value={String(report.summary.anomalies)} />
            <ReportStat label="Anomalies critiques" value={String(report.summary.criticalAnomalies)} danger={report.summary.criticalAnomalies > 0} />
            <ReportStat label="Délai moyen" value={formatDuration(report.summary.averageHandlingMinutes)} />
          </div>

          <div className={styles.reportGrid}>
            <section className={styles.reportCard}>
              <h4>Répartition par type</h4>
              <div className={styles.barChart}>
                {report.byType.map((entry) => (
                  <div key={entry.key} className={styles.barRow}>
                    <span>{entry.label}</span>
                    <span className={styles.barTrack}>
                      <span className={styles.barFill} style={{ width: `${(entry.count / maxType) * 100}%` }} />
                    </span>
                    <strong>{entry.count}</strong>
                  </div>
                ))}
              </div>
            </section>

            <section className={styles.reportCard}>
              <h4>Activité par jour</h4>
              {report.byDay.length === 0 ? (
                <p className={styles.muted}>Aucune journée dans la période.</p>
              ) : (
                <div className={styles.dayChart}>
                  {report.byDay.map((entry) => (
                    <div key={entry.date} className={styles.dayBar} title={`${entry.label} : ${entry.events} événement(s)`}>
                      <span style={{ height: `${Math.max(4, (entry.events / maxDay) * 100)}%` }} />
                      <small>{entry.label}</small>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className={styles.reportCard}>
              <h4>Par poste de garde</h4>
              {report.byPost.length === 0 ? (
                <p className={styles.muted}>Aucune activité sur la période.</p>
              ) : (
                <table className={styles.miniTable}>
                  <thead>
                    <tr>
                      <th>Poste</th>
                      <th>Événements</th>
                      <th>Rondes</th>
                      <th>Anomalies</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.byPost.map((entry) => (
                      <tr key={entry.id}>
                        <td>{entry.name}</td>
                        <td>{entry.events}</td>
                        <td>{entry.rounds}</td>
                        <td>{entry.anomalies}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className={styles.reportCard}>
              <h4>Par agent</h4>
              {report.byAgent.length === 0 ? (
                <p className={styles.muted}>Aucun agent identifié dans les événements.</p>
              ) : (
                <ul className={styles.agentList}>
                  {report.byAgent.slice(0, 10).map((entry) => (
                    <li key={entry.name}>
                      <span>{entry.name}</span>
                      <strong>{entry.count}</strong>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className={styles.reportSection}>
            <h4>Anomalies de la période ({report.anomalies.length})</h4>
            {report.anomalies.length === 0 ? (
              <p className={styles.muted}>Aucune anomalie sur la période et les filtres choisis.</p>
            ) : (
              <div className={styles.reportAnomalies}>
                {report.anomalies.map((anomaly) => (
                  <div key={anomaly.id} className={styles.reportAnomaly}>
                    <span className={`${styles.severityPill} ${styles[`severity_${anomaly.severity}`]}`}>{anomaly.severityLabel}</span>
                    <div>
                      <strong>{anomaly.nature || 'Anomalie'}</strong>
                      <p>{anomaly.description.replace(/\s+/g, ' ')}</p>
                      <small>
                        {formatDateTime(anomaly.occurredAt)} · {anomaly.postName ?? '—'} · {anomaly.statusLabel}
                        {anomaly.responsibleName ? ` · ${anomaly.responsibleName}` : ''}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className={styles.reportSection}>
            <h4>Événements détaillés ({report.events.length}{report.events.length > 100 ? ', 100 affichés' : ''})</h4>
            {report.events.length === 0 ? (
              <p className={styles.muted}>Aucun événement sur la période et les filtres choisis.</p>
            ) : (
              <div className={styles.eventTableWrap}>
                <table className={styles.eventTable}>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Type</th>
                      <th>Poste</th>
                      <th>Agent</th>
                      <th>Description</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.events.slice(0, 100).map((event) => (
                      <tr key={event.id}>
                        <td>{formatDateTime(event.occurredAt)}</td>
                        <td>{event.typeLabel}</td>
                        <td>{event.postName}</td>
                        <td>{event.agent ?? '—'}</td>
                        <td>{event.description.replace(/\s+/g, ' ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

function ReportStat({ label, value, danger = false }: { label: string; value: string; danger?: boolean }) {
  return (
    <article className={`${styles.reportStat} ${danger ? styles.reportStatDanger : ''}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  )
}
