import { useCallback, useEffect, useState } from 'react'
import { PageHeader } from '../../../components/layout/PageHeader'
import { useCurrentSite } from '../../../components/layout/SiteLayout/useCurrentSite'
import { usePrintTitle } from '../../../components/layout/PrintHeader'
import { Badge, Button, Icon } from '../../../components/ui'
import { useAuth, usePermissions } from '../../../features/auth'
import { formatDateTime } from '../../dashboard/utils/format'
import { AlertDetailModal } from '../components/AlertDetailModal'
import { AlertList } from '../components/AlertList'
import { AlertSettingsPanel } from '../components/AlertSettingsPanel'
import { fetchAlertLog, fetchAlerts, runAlertScan } from '../services/alerts'
import type { AlertLogEntry, AlertsResponse, AlertSeverity, AlertStatus } from '../types'
import styles from './Alerts.module.css'

type Tab = 'alerts' | 'log' | 'settings'

const RULES: { key: string; label: string }[] = [
  { key: 'POSTE_NON_PRIS', label: 'Poste non pris' },
  { key: 'RONDE_MANQUEE', label: 'Ronde manquée' },
  { key: 'SILENCE_POSTE', label: 'Silence du poste' },
  { key: 'INCIDENT_CRITIQUE', label: 'Incident critique' },
  { key: 'MOTS_CLES_SENSIBLES', label: 'Mots-clés sensibles' },
  { key: 'FIN_POSTE_ABSENTE', label: 'Fin de poste absente' },
  { key: 'REJETS_IMPORT', label: 'Rejets d’importation' },
]

const SEVERITY_FILTERS: { value: '' | AlertSeverity; label: string }[] = [
  { value: '', label: 'Toutes' },
  { value: 'CRITIQUE', label: 'Critiques' },
  { value: 'MAJEUR', label: 'Majeures' },
  { value: 'MINEUR', label: 'Mineures' },
  { value: 'INFO', label: 'Info' },
]

const DELIVERY_TONE: Record<string, 'success' | 'warning' | 'danger' | 'info' | 'neutral'> = {
  LIVRE: 'success',
  ENVOYE: 'success',
  SIMULE: 'info',
  EN_ATTENTE: 'warning',
  ECHEC: 'danger',
  NON_CONFIGURE: 'neutral',
}

const inputDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

export function AlertsPage() {
  const site = useCurrentSite()
  const { user } = useAuth()
  const { can } = usePermissions()
  const canUpdate = can('alerts.update')
  const canConfigure = can('alerts.configure')

  const [tab, setTab] = useState<Tab>('alerts')
  const [data, setData] = useState<AlertsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [detailId, setDetailId] = useState<string | null>(null)
  const [scanning, setScanning] = useState(false)
  const [filters, setFilters] = useState({ severity: '' as '' | AlertSeverity, status: '' as '' | AlertStatus, rule: '', postId: '', from: '', to: '' })

  usePrintTitle('Alertes et surveillance')

  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) setLoading(true)
      setError('')
      try {
        const response = await fetchAlerts(site.id, { ...filters, limit: 200 })
        setData(response)
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : 'Chargement des alertes impossible.')
      } finally {
        setLoading(false)
      }
    },
    [site.id, filters],
  )

  useEffect(() => {
    const run = async () => {
      await load()
    }
    void run()
  }, [load])

  useEffect(() => {
    if (tab !== 'alerts') return
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load(true)
    }, 30_000)
    return () => window.clearInterval(timer)
  }, [tab, load])

  const scan = async () => {
    setScanning(true)
    setNotice('')
    setError('')
    try {
      const result = await runAlertScan(site.id)
      setNotice(
        `Détection terminée : ${result.scan.detected} anomalie(s), ${result.scan.notified} notification(s), ${result.scan.suppressed} retenue(s) par l’anti-spam.`,
      )
      await load(true)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Détection impossible.')
    } finally {
      setScanning(false)
    }
  }

  const resetFilters = () => setFilters({ severity: '', status: '', rule: '', postId: '', from: '', to: '' })
  const summary = data?.summary
  const today = new Date()

  return (
    <div className={styles.page}>
      <PageHeader
        title="Alertes et surveillance"
        subtitle={`Détection automatique des anomalies de ${site.name} : postes non pris, rondes, silences, incidents et rejets d’import.`}
        actions={
          <>
            <Button variant="outline" className={styles.inlineButton} onClick={() => load(true)} disabled={loading}>
              <Icon name="history" size={16} /> Actualiser
            </Button>
            {canConfigure && (
              <Button variant="outline" className={styles.inlineButton} onClick={scan} disabled={scanning}>
                <Icon name="shield" size={16} /> {scanning ? 'Détection...' : 'Lancer une détection'}
              </Button>
            )}
            <Button variant="outline" className={styles.inlineButton} onClick={() => window.print()}>
              <Icon name="print" size={16} /> Imprimer
            </Button>
          </>
        }
      />

      <div className={styles.tabs} role="tablist" aria-label="Vues des alertes" data-print="hide">
        {[
          { value: 'alerts' as const, label: 'Alertes', icon: 'bell' as const, count: summary?.open ?? 0 },
          { value: 'log' as const, label: 'Journal des notifications', icon: 'send' as const, count: 0 },
          { value: 'settings' as const, label: 'Paramètres', icon: 'settings' as const, count: 0 },
        ].map((entry) => (
          <button
            key={entry.value}
            type="button"
            role="tab"
            aria-selected={tab === entry.value}
            className={`${styles.tab} ${tab === entry.value ? styles.tabActive : ''}`}
            onClick={() => setTab(entry.value)}
          >
            <Icon name={entry.icon} size={16} />
            {entry.label}
            {entry.count > 0 && <span className={styles.tabCount}>{entry.count}</span>}
          </button>
        ))}
      </div>

      {error && <p className={styles.inlineError}>{error}</p>}
      {notice && <p className={styles.notice}>{notice}</p>}

      {data?.settings.simulationMode && tab !== 'settings' && (
        <div className={styles.simulationBanner} data-print="hide">
          <Icon name="eye" size={18} />
          <div>
            <strong>Mode simulation actif</strong>
            <span>Les règles fonctionnent et les alertes sont visibles ici, mais aucun WhatsApp, SMS ou e-mail n’est envoyé.</span>
          </div>
          {canConfigure && (
            <button type="button" className={styles.bannerLink} onClick={() => setTab('settings')}>
              Désactiver
            </button>
          )}
        </div>
      )}

      {tab === 'alerts' && (
        <div className={styles.alertsView}>
          <div className={styles.kpiGrid}>
            <div className={`${styles.kpiCard} ${styles.kpiDanger}`}>
              <Icon name="shield" size={22} />
              <div><span>Critiques ouvertes</span><strong>{summary?.bySeverity.CRITIQUE ?? 0}</strong></div>
            </div>
            <div className={`${styles.kpiCard} ${styles.kpiWarning}`}>
              <Icon name="flag" size={22} />
              <div><span>Majeures ouvertes</span><strong>{summary?.bySeverity.MAJEUR ?? 0}</strong></div>
            </div>
            <div className={`${styles.kpiCard} ${styles.kpiAttention}`}>
              <Icon name="list" size={22} />
              <div><span>Mineures ouvertes</span><strong>{summary?.bySeverity.MINEUR ?? 0}</strong></div>
            </div>
            <div className={`${styles.kpiCard} ${styles.kpiPrimary}`}>
              <Icon name="bell" size={22} />
              <div><span>En attente</span><strong>{summary?.byStatus.NOUVELLE ?? 0}</strong></div>
            </div>
            <div className={`${styles.kpiCard} ${styles.kpiInfo}`}>
              <Icon name="done" size={22} />
              <div><span>Prises en charge</span><strong>{summary?.byStatus.PRISE_EN_CHARGE ?? 0}</strong></div>
            </div>
          </div>

          <div className={styles.filters}>
            <div className={styles.chips} role="group" aria-label="Filtrer par gravité">
              {SEVERITY_FILTERS.map((filter) => (
                <button
                  key={filter.value}
                  type="button"
                  className={`${styles.filterChip} ${filters.severity === filter.value ? styles.filterChipActive : ''}`}
                  onClick={() => setFilters({ ...filters, severity: filter.value })}
                >
                  {filter.label}
                  <span>{filter.value ? data?.summary.bySeverity[filter.value] ?? 0 : data?.summary.open ?? 0}</span>
                </button>
              ))}
            </div>
            <div className={styles.selects}>
              <select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value as '' | AlertStatus })} aria-label="Statut">
                <option value="">Tous les statuts</option>
                <option value="NOUVELLE">Nouvelles</option>
                <option value="PRISE_EN_CHARGE">Prises en charge</option>
                <option value="RESOLUE">Résolues</option>
              </select>
              <select value={filters.rule} onChange={(event) => setFilters({ ...filters, rule: event.target.value })} aria-label="Règle">
                <option value="">Toutes les règles</option>
                {RULES.map((rule) => <option key={rule.key} value={rule.key}>{rule.label}</option>)}
              </select>
              <select value={filters.postId} onChange={(event) => setFilters({ ...filters, postId: event.target.value })} aria-label="Poste">
                <option value="">Tous les postes</option>
                {(data?.posts ?? []).map((post) => <option key={post.id} value={post.id}>{post.name}</option>)}
              </select>
              <label className={styles.dateField}>
                Du
                <input type="date" value={filters.from} max={filters.to || inputDate(today)} onChange={(event) => setFilters({ ...filters, from: event.target.value })} />
              </label>
              <label className={styles.dateField}>
                Au
                <input type="date" value={filters.to} min={filters.from} max={inputDate(today)} onChange={(event) => setFilters({ ...filters, to: event.target.value })} />
              </label>
              <button type="button" className={styles.resetButton} onClick={resetFilters}>Réinitialiser</button>
            </div>
          </div>

          <div className={styles.scanLine}>
            <span>
              {data?.scan.at ? `Dernière détection : ${formatDateTime(data.scan.at)} · ${data.scan.trigger}` : 'Aucune détection enregistrée depuis le démarrage.'}
            </span>
            <span>{data?.alerts.length ?? 0} alerte(s) affichée(s)</span>
          </div>

          {loading && !data ? (
            <p className={styles.empty}>Chargement des alertes...</p>
          ) : (
            <AlertList alerts={data?.alerts ?? []} onOpen={setDetailId} emptyText="Aucune alerte sur ce site pour les filtres choisis. Les anomalies sont détectées après chaque import et toutes les 5 minutes." />
          )}
        </div>
      )}

      {tab === 'log' && <NotificationLogPanel siteId={site.id} />}

      {tab === 'settings' && <AlertSettingsPanel siteId={site.id} isAdmin={user?.profile === 1} canConfigure={canConfigure} onSettingsSaved={() => void load(true)} />}

      <AlertDetailModal
        alertId={detailId}
        open={detailId !== null}
        canUpdate={canUpdate}
        onClose={() => setDetailId(null)}
        onChanged={() => load(true)}
      />
    </div>
  )
}

function NotificationLogPanel({ siteId }: { siteId: string }) {
  const [logs, setLogs] = useState<AlertLogEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filters, setFilters] = useState({ channel: '', status: '' })

  useEffect(() => {
    let cancelled = false
    fetchAlertLog(siteId, filters)
      .then((response) => {
        if (!cancelled) setLogs(response.logs)
      })
      .catch((failure) => {
        if (!cancelled) setError(failure instanceof Error ? failure.message : 'Chargement du journal impossible.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [siteId, filters])

  return (
    <div className={styles.logPanel}>
      <div className={styles.filters}>
        <div className={styles.selects}>
          <select value={filters.channel} onChange={(event) => setFilters({ ...filters, channel: event.target.value })} aria-label="Canal">
            <option value="">Tous les canaux</option>
            <option value="WHATSAPP">WhatsApp</option>
            <option value="SMS">SMS</option>
            <option value="EMAIL">E-mail</option>
            <option value="DASHBOARD">Dashboard</option>
          </select>
          <select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })} aria-label="Statut de livraison">
            <option value="">Tous les statuts</option>
            <option value="EN_ATTENTE">En attente</option>
            <option value="ENVOYE">Envoyé</option>
            <option value="LIVRE">Livré</option>
            <option value="ECHEC">Échec</option>
            <option value="SIMULE">Simulé</option>
            <option value="NON_CONFIGURE">Non configuré</option>
          </select>
        </div>
        <span className={styles.muted}>{logs.length} entrée(s) — règle, destinataire, canal, date et statut de livraison.</span>
      </div>
      {error && <p className={styles.inlineError}>{error}</p>}
      {loading ? (
        <p className={styles.empty}>Chargement du journal...</p>
      ) : logs.length === 0 ? (
        <p className={styles.empty}>Aucune notification enregistrée pour ces filtres.</p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.logTable}>
            <thead>
              <tr>
                <th>Date</th>
                <th>Canal</th>
                <th>Destinataire</th>
                <th>Règle</th>
                <th>Statut</th>
                <th>Alerte</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td>{formatDateTime(log.createdAt)}</td>
                  <td>{log.channelLabel}</td>
                  <td>
                    <strong>{log.recipientName}</strong>
                    <span className={styles.logSub}>{log.recipientKindLabel}{log.recipientAddress ? ` · ${log.recipientAddress}` : ''}</span>
                    {log.error && <span className={styles.logError}>{log.error}</span>}
                  </td>
                  <td>{log.ruleLabel}</td>
                  <td><Badge tone={DELIVERY_TONE[log.status] ?? 'neutral'} size="sm">{log.statusLabel}</Badge>{log.simulated && <span className={styles.logSub}>Simulation</span>}</td>
                  <td>{log.alertTitle ?? `${log.siteName ?? 'Site'} · récapitulatif`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
