import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useCurrentSite } from '../../../components/layout/SiteLayout/useCurrentSite'
import { usePrintTitle } from '../../../components/layout/PrintHeader'
import { Badge, Button } from '../../../components/ui'
import { ActionList, FilterList, WorkspaceLayout, WorkspaceSidebar } from '../../../components/workspace'
import { usePermissions } from '../../auth'
import { DashboardAlertsPanel } from '../../alerts'
import { ActivityFeed } from '../components/ActivityFeed'
import { AnomalyDetailModal } from '../components/AnomalyDetailModal'
import { AnomalyQueue } from '../components/AnomalyQueue'
import { KpiCards } from '../components/KpiCards'
import { PostStatusGrid } from '../components/PostStatusGrid'
import { RejectionsPanel } from '../components/RejectionsPanel'
import { ReportsPanel } from '../components/ReportsPanel'
import { fetchDashboardOverview } from '../services/dashboard'
import type { DashboardOverview, DashboardTab } from '../types'
import { inputDate } from '../utils/format'
import styles from './Dashboard.module.css'

const TABS: { value: DashboardTab; label: string }[] = [
  { value: 'overview', label: 'Synthèse' },
  { value: 'alerts', label: 'Alertes' },
  { value: 'rejections', label: 'Rejets d’import' },
  { value: 'reports', label: 'Rapports' },
]

export function DashboardPage() {
  const site = useCurrentSite()
  const { canAny } = usePermissions()
  const canUpdate = canAny(['sheets.update', 'administration.update'])
  const [tab, setTab] = useState<DashboardTab>('overview')
  const [data, setData] = useState<DashboardOverview | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null)
  const [detail, setDetail] = useState<{ siteId: string; anomalyId: string } | null>(null)
  const requestSeq = useRef(0)

  // Les données d'un autre site ne sont jamais affichées le temps du chargement.
  const overview = data && data.site.id === site.id ? data : null
  const detailId = detail?.siteId === site.id ? detail.anomalyId : null

  usePrintTitle(
    tab === 'reports' ? 'Rapports de supervision' : tab === 'alerts' ? 'Alertes et surveillance' : tab === 'rejections' ? 'Rejets d’import' : 'Tableau de bord',
  )

  const load = useCallback(
    async (quiet = false) => {
      const sequence = ++requestSeq.current
      if (quiet) setRefreshing(true)
      else setRefreshing(false)
      setError('')
      try {
        const loaded = await fetchDashboardOverview(site.id)
        if (sequence === requestSeq.current) setData(loaded)
      } catch (failure) {
        if (sequence === requestSeq.current) setError(failure instanceof Error ? failure.message : 'Chargement du tableau de bord impossible.')
      } finally {
        if (sequence === requestSeq.current) setRefreshing(false)
      }
    },
    [site.id],
  )

  useEffect(() => {
    const run = async () => {
      setSelectedPostId(null)
      setDetail(null)
      await load()
    }
    run()
  }, [load])

  // Les 50 derniers événements se rafraîchissent seuls pendant la consultation de la synthèse.
  useEffect(() => {
    if (tab !== 'overview') return
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load(true)
    }, 20_000)
    return () => window.clearInterval(timer)
  }, [tab, load])

  const selectedPost = useMemo(() => overview?.posts.find((post) => post.id === selectedPostId) ?? null, [overview, selectedPostId])
  const activePostId = selectedPost?.id ?? null
  const events = useMemo(() => (overview?.events ?? []).filter((event) => !activePostId || event.postId === activePostId), [overview, activePostId])
  const anomalies = useMemo(() => (overview?.anomalies ?? []).filter((anomaly) => !activePostId || anomaly.postId === activePostId), [overview, activePostId])
  const openAnomalies = anomalies.filter((anomaly) => anomaly.status !== 'RESOLUE').length
  const reportDate = overview?.events[0]?.occurredAt ? inputDate(overview.events[0].occurredAt) : undefined

  if (!overview && !error) return <p className={styles.pageStatus}>Chargement du tableau de bord...</p>
  if (error && !overview) {
    return (
      <div className={styles.pageStatus}>
        <p className={styles.inlineError}>{error}</p>
        <Button variant="outline" className={styles.inlineButton} onClick={() => load()}>
          Réessayer
        </Button>
      </div>
    )
  }

  const activeSection = TABS.find((entry) => entry.value === tab)?.label ?? 'Synthèse'

  return (
    <WorkspaceLayout
      variant="desktop"
      sidebar={
        <WorkspaceSidebar title="Tableau de bord" subtitle={site.name} variant="desktop">
          <nav aria-label="Sections du tableau de bord" data-print="hide">
            <FilterList
              items={[
                { key: 'overview', label: 'Synthèse', count: overview?.posts.length ?? 0 },
                { key: 'alerts', label: 'Alertes' },
                { key: 'rejections', label: 'Rejets d’import', count: overview?.rejectionTotal ?? 0 },
                { key: 'reports', label: 'Rapports' },
              ]}
              value={tab}
              onChange={setTab}
            />
          </nav>
          <div data-print="hide">
            <ActionList
              actions={[
                { icon: 'history', color: 'var(--color-info)', label: refreshing ? 'Actualisation...' : 'Actualiser', onClick: () => void load(true) },
                { icon: 'print', color: 'var(--color-muted)', label: 'Imprimer', onClick: () => window.print() },
              ]}
            />
          </div>
        </WorkspaceSidebar>
      }
    >
      <div className={`${styles.page} ${tab === 'overview' ? styles.pageOverview : ''}`}>
        <header className={styles.titleBar}>
          <div>
            <h1 className={styles.title}>{activeSection}</h1>
            <p className={styles.subtitle}>Supervision de {site.name} : couverture des postes, rondes, anomalies, alertes et rapports.</p>
          </div>
        </header>

        {error && <p className={styles.inlineError}>{error}</p>}

        {tab === 'overview' && overview && (
          <div className={styles.overview}>
            <KpiCards kpis={overview.kpis} planningNote={overview.planningNote} />

            <div className={styles.dashboardGrid}>
              <section className={styles.section}>
                <div className={styles.sectionHead}>
                  <div>
                    <h2>État des postes</h2>
                    <p>Un poste est vert s’il est couvert et sans anomalie ouverte, orange en vigilance, rouge en cas d’anomalie critique.</p>
                  </div>
                  {selectedPost && (
                    <button type="button" className={styles.clearFilter} onClick={() => setSelectedPostId(null)}>
                      Poste : {selectedPost.name} ×
                    </button>
                  )}
                </div>
                <PostStatusGrid posts={overview.posts} selectedPostId={activePostId} onSelect={setSelectedPostId} />
              </section>

              <section className={styles.panel}>
                <div className={styles.panelHead}>
                  <div>
                    <h2>File des anomalies</h2>
                    <p>Gravité, statut, responsable, commentaires et actions de suivi.</p>
                  </div>
                  <Badge tone={openAnomalies > 0 ? 'warning' : 'success'} size="sm">
                    {openAnomalies} ouverte{openAnomalies > 1 ? 's' : ''}
                  </Badge>
                </div>
                <AnomalyQueue anomalies={anomalies} canUpdate={canUpdate} postFilterName={selectedPost?.name ?? null} onOpen={(anomalyId) => setDetail({ siteId: site.id, anomalyId })} onChanged={() => load(true)} />
              </section>

              <section className={`${styles.panel} ${styles.activityPanel}`}>
                <div className={styles.panelHead}>
                  <div>
                    <h2>Événements récents et suivi des activités</h2>
                    <p>50 événements les plus récents, toutes feuilles du site.</p>
                  </div>
                  <Badge tone="info" size="sm">
                    {events.length} affiché{events.length > 1 ? 's' : ''}
                  </Badge>
                </div>
                <ActivityFeed
                  events={events}
                  generatedAt={overview.generatedAt}
                  refreshSeconds={overview.refreshSeconds}
                  selectedPostName={selectedPost?.name ?? null}
                  onClearPost={() => setSelectedPostId(null)}
                />
              </section>
            </div>
          </div>
        )}

        {tab === 'alerts' && <DashboardAlertsPanel siteId={site.id} canUpdate={canUpdate} desktop />}

        {tab === 'rejections' && <RejectionsPanel siteId={site.id} onOpenReports={() => setTab('reports')} />}

        {tab === 'reports' && overview && (
          <ReportsPanel siteId={site.id} posts={overview.posts} agents={overview.agents} defaultDate={reportDate} />
        )}

        <AnomalyDetailModal
          anomalyId={detailId}
          open={detailId !== null}
          canUpdate={canUpdate}
          users={overview?.users ?? []}
          onClose={() => setDetail(null)}
          onChanged={() => load(true)}
        />
      </div>
    </WorkspaceLayout>
  )
}
