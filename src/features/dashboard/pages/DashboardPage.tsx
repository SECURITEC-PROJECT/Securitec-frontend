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
  { value: 'posts', label: 'État des postes' },
  { value: 'activity', label: 'Activité récente' },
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
  const [postGuardFilterId, setPostGuardFilterId] = useState('')
  const [detail, setDetail] = useState<{ siteId: string; anomalyId: string } | null>(null)
  const requestSeq = useRef(0)

  // Les données d'un autre site ne sont jamais affichées le temps du chargement.
  const overview = data && data.site.id === site.id ? data : null
  const detailId = detail?.siteId === site.id ? detail.anomalyId : null

  usePrintTitle(
    tab === 'reports'
      ? 'Rapports de supervision'
      : tab === 'activity'
        ? 'Activité récente'
        : tab === 'posts'
          ? 'État des postes'
        : tab === 'alerts'
          ? 'Alertes et surveillance'
          : tab === 'rejections'
            ? 'Rejets d’import'
            : 'Tableau de bord',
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
      setPostGuardFilterId('')
      setDetail(null)
      await load()
    }
    run()
  }, [load])

  // Les 50 derniers événements se rafraîchissent seuls dans la synthèse et la vue d’activité.
  useEffect(() => {
    if (tab !== 'overview' && tab !== 'activity') return
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load(true)
    }, 20_000)
    return () => window.clearInterval(timer)
  }, [tab, load])

  const selectedPost = useMemo(
    () => overview?.posts.find((post) => post.id === (postGuardFilterId || selectedPostId)) ?? null,
    [overview, postGuardFilterId, selectedPostId],
  )
  const activePostId = selectedPost?.id ?? null
  const events = useMemo(() => (overview?.events ?? []).filter((event) => !activePostId || event.postId === activePostId), [overview, activePostId])
  const anomalies = useMemo(() => (overview?.anomalies ?? []).filter((anomaly) => !activePostId || anomaly.postId === activePostId), [overview, activePostId])
  const openAnomalies = anomalies.filter((anomaly) => anomaly.status !== 'RESOLUE').length
  const newAnomalies = anomalies.filter((anomaly) => anomaly.status === 'NOUVELLE').length
  const criticalOpenAnomalies = anomalies.filter((anomaly) => anomaly.severity === 'CRITIQUE' && anomaly.status !== 'RESOLUE').length
  const unassignedOpenAnomalies = anomalies.filter((anomaly) => anomaly.status !== 'RESOLUE' && !anomaly.responsibleId).length
  const visibleKpis = selectedPost && overview
    ? {
        ...overview.kpis,
        posts: 1,
        coveredPosts: selectedPost.covered ? 1 : 0,
        roundsDoneToday: selectedPost.roundsToday,
        roundsPlannedToday: selectedPost.plannedToday,
        openAnomalies,
        criticalAnomalies: criticalOpenAnomalies,
      }
    : overview?.kpis
  const reportDate = overview?.events[0]?.occurredAt ? inputDate(overview.events[0].occurredAt) : undefined

  if (!overview && !error) return (
    <div className={styles.pageStatus} role="status" aria-live="polite">
      <span className={styles.loader} aria-hidden="true" />
      <p>Chargement du tableau de bord...</p>
    </div>
  )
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
                { key: 'posts', label: 'État des postes', count: overview?.posts.length ?? 0 },
                { key: 'activity', label: 'Activité récente', count: overview?.events.length ?? 0 },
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
          {(tab === 'overview' || tab === 'activity') && (
            <select
              className={styles.compactSelect}
              value={postGuardFilterId || selectedPostId || ''}
              onChange={(event) => {
                setSelectedPostId(null)
                setPostGuardFilterId(event.target.value)
              }}
              aria-label="Filtrer les anomalies par poste de garde"
              title="Filtrer les anomalies par poste de garde"
            >
              <option value="">Tous les postes</option>
              {[...(overview?.posts ?? [])].sort((left, right) => left.name.localeCompare(right.name, 'fr')).map((post) => (
                <option key={post.id} value={post.id}>{post.name}</option>
              ))}
            </select>
          )}
        </header>

        {error && <p className={styles.inlineError}>{error}</p>}

        {tab === 'overview' && overview && (
          <div className={styles.overview}>
            <KpiCards kpis={visibleKpis ?? overview.kpis} planningNote={overview.planningNote} />

            <section className={`${styles.panel} ${styles.priorityPanel}`} aria-labelledby="supervisor-anomalies-heading">
              <div className={styles.panelHead}>
                <div>
                  <h2 id="supervisor-anomalies-heading">Anomalies à examiner par le superviseur</h2>
                  <p>Les situations urgentes et sans responsable apparaissent en premier. Ouvrez le suivi pour attribuer, commenter ou mettre à jour le statut.</p>
                </div>
                {selectedPost && (
                  <button type="button" className={styles.clearFilter} onClick={() => setSelectedPostId(null)}>
                    Poste : {selectedPost.name} ×
                  </button>
                )}
                <Badge tone={openAnomalies > 0 ? 'warning' : 'success'} size="sm">
                  {openAnomalies} à traiter
                </Badge>
              </div>
              <div className={styles.prioritySummary} aria-label="Résumé du triage des anomalies">
                <div className={styles.priorityMetric}>
                  <span>Nouvelles</span>
                  <strong>{newAnomalies}</strong>
                </div>
                <div className={`${styles.priorityMetric} ${styles.priorityMetricDanger}`}>
                  <span>Critiques ouvertes</span>
                  <strong>{criticalOpenAnomalies}</strong>
                </div>
                <div className={`${styles.priorityMetric} ${styles.priorityMetricWarning}`}>
                  <span>Sans responsable</span>
                  <strong>{unassignedOpenAnomalies}</strong>
                </div>
              </div>
              <AnomalyQueue
                anomalies={anomalies}
                postGuardFilterId={postGuardFilterId}
                canUpdate={canUpdate}
                postFilterName={selectedPost?.name ?? null}
                onOpen={(anomalyId) => setDetail({ siteId: site.id, anomalyId })}
                onChanged={() => load(true)}
              />
            </section>

          </div>
        )}

        {tab === 'posts' && overview && (
          <section className={`${styles.section} ${styles.postsPage}`} aria-labelledby="posts-heading">
            <div className={styles.sectionHead}>
              <div>
                <h2 id="posts-heading">État des postes</h2>
                <p>Couverture, rondes, anomalies ouvertes, agents affectés et dernière activité. Sélectionnez un poste pour filtrer les anomalies et événements des autres vues.</p>
              </div>
              {selectedPost && (
                <button type="button" className={styles.clearFilter} onClick={() => setSelectedPostId(null)}>
                  Effacer le filtre : {selectedPost.name} ×
                </button>
              )}
            </div>
            <PostStatusGrid
              posts={overview.posts}
              selectedPostId={activePostId}
              onSelect={(postId) => {
                setPostGuardFilterId('')
                setSelectedPostId(postId)
              }}
            />
          </section>
        )}

        {tab === 'activity' && overview && (
          <section className={`${styles.panel} ${styles.activityPanel} ${styles.activityPage}`} aria-labelledby="activity-heading">
            <div className={styles.panelHead}>
              <div>
                <h2 id="activity-heading">Journal des événements</h2>
                <p>Les 50 événements les plus récents, avec leur poste, feuille source et agent associé.</p>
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
