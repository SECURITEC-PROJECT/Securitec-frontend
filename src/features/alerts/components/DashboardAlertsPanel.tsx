import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '../../../components/ui'
import { formatDateTime } from '../../dashboard/utils/format'
import { AlertDetailModal } from './AlertDetailModal'
import { AlertList } from './AlertList'
import { fetchAlerts } from '../services/alerts'
import type { AlertsResponse } from '../types'
import styles from '../pages/Alerts.module.css'

/** Vue condensée des alertes dans le tableau de bord : chiffres clés, dernières anomalies et accès à la gestion complète. */
export function DashboardAlertsPanel({ siteId, canUpdate, desktop = false }: { siteId: string; canUpdate: boolean; desktop?: boolean }) {
  const [data, setData] = useState<AlertsResponse | null>(null)
  const [error, setError] = useState('')
  const [detailId, setDetailId] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setData(await fetchAlerts(siteId, { limit: 30 }))
      setError('')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Chargement des alertes impossible.')
    }
  }, [siteId])

  useEffect(() => {
    let cancelled = false
    fetchAlerts(siteId, { limit: 30 })
      .then((response) => {
        if (!cancelled) setData(response)
      })
      .catch((failure) => {
        if (!cancelled) setError(failure instanceof Error ? failure.message : 'Chargement des alertes impossible.')
      })
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, 30_000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [siteId, load])

  const open = (data?.alerts ?? []).filter((alert) => alert.status !== 'RESOLUE').slice(0, 8)

  return (
    <div className={`${styles.dashboardPanel} ${desktop ? styles.dashboardPanelDesktop : ''}`}>
      <div className={styles.dashboardSummary}>
        <div className={`${styles.summaryCard} ${styles.summaryDanger}`}>
          <span>Critiques</span>
          <strong>{data?.summary.bySeverity.CRITIQUE ?? 0}</strong>
        </div>
        <div className={`${styles.summaryCard} ${styles.summaryWarning}`}>
          <span>Majeures</span>
          <strong>{data?.summary.bySeverity.MAJEUR ?? 0}</strong>
        </div>
        <div className={`${styles.summaryCard} ${styles.summaryAttention}`}>
          <span>Mineures</span>
          <strong>{data?.summary.bySeverity.MINEUR ?? 0}</strong>
        </div>
        <div className={styles.summaryCard}>
          <span>En attente</span>
          <strong>{data?.summary.byStatus.NOUVELLE ?? 0}</strong>
        </div>
        <div className={styles.summaryCard}>
          <span>Dernière détection</span>
          <strong className={styles.summaryDate}>{data?.scan.at ? formatDateTime(data.scan.at) : '—'}</strong>
        </div>
      </div>

      <div className={styles.dashboardToolbar}>
        <div>
          <h3>Alertes à traiter</h3>
          <p>Détection automatique des postes non pris, rondes manquées, silences, incidents et rejets d’import.</p>
        </div>
        <div className={styles.dashboardActions}>
          {data?.settings.simulationMode && <Badge tone="warning" size="sm">Mode simulation</Badge>}
          <Link to={`/sites/${siteId}/alertes`} className={styles.linkButton}>
            Gérer les alertes
          </Link>
        </div>
      </div>

      {error && <p className={styles.inlineError}>{error}</p>}
      {!data ? (
        <p className={styles.empty}>Chargement des alertes...</p>
      ) : (
        <AlertList
          alerts={open}
          compact
          onOpen={setDetailId}
          emptyText="Aucune anomalie en attente : les postes, rondes et saisies sont conformes. Les nouvelles alertes apparaîtront ici automatiquement."
        />
      )}

      <AlertDetailModal
        alertId={detailId}
        open={detailId !== null}
        canUpdate={canUpdate}
        onClose={() => setDetailId(null)}
        onChanged={load}
      />
    </div>
  )
}
