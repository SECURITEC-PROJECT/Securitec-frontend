import { Icon } from '../../../components/ui'
import type { IconName } from '../../../components/ui'
import type { DashboardKpis } from '../types'
import { formatDuration } from '../utils/format'
import styles from '../pages/Dashboard.module.css'

interface KpiCardsProps {
  kpis: DashboardKpis
  planningNote: string
}

interface KpiItem {
  label: string
  value: string
  hint: string
  icon: IconName
  tone: 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'neutral'
  title?: string
}

export function KpiCards({ kpis, planningNote }: KpiCardsProps) {
  const items: KpiItem[] = [
    {
      label: 'Postes couverts',
      value: `${kpis.coveredPosts} / ${kpis.posts}`,
      hint: kpis.posts === 0 ? 'Aucun poste actif' : 'Vacations en cours',
      icon: 'shield',
      tone: kpis.coveredPosts === 0 && kpis.posts > 0 ? 'warning' : 'success',
    },
    {
      label: 'Rondes du jour',
      value: `${kpis.roundsDoneToday} / ${kpis.roundsPlannedToday}`,
      hint: 'Réalisées / prévues',
      icon: 'route',
      tone: 'info',
      title: planningNote,
    },
    {
      label: 'Anomalies ouvertes',
      value: String(kpis.openAnomalies),
      hint: kpis.openAnomalies === 0 ? 'Aucune anomalie à traiter' : 'À suivre par le superviseur',
      icon: 'flag',
      tone: kpis.openAnomalies > 0 ? 'warning' : 'success',
    },
    {
      label: 'Anomalies critiques',
      value: String(kpis.criticalAnomalies),
      hint: kpis.criticalAnomalies === 0 ? 'Aucune urgence signalée' : 'Priorité absolue',
      icon: 'bell',
      tone: kpis.criticalAnomalies > 0 ? 'danger' : 'success',
    },
    {
      label: 'Délai moyen de traitement',
      value: formatDuration(kpis.averageHandlingMinutes),
      hint: kpis.averageHandlingMinutes === null ? 'Aucune anomalie résolue' : 'De l’événement à la clôture',
      icon: 'clock',
      tone: 'primary',
    },
    {
      label: 'Événements aujourd’hui',
      value: String(kpis.eventsToday),
      hint: 'Toutes feuilles du site',
      icon: 'history',
      tone: 'neutral',
    },
  ]

  return (
    <section className={styles.kpiGrid} aria-label="Indicateurs clés">
      {items.map((item) => (
        <article key={item.label} className={`${styles.kpiCard} ${styles[`kpi_${item.tone}`]}`} title={item.title}>
          <span className={styles.kpiIcon}>
            <Icon name={item.icon} size={20} />
          </span>
          <div className={styles.kpiBody}>
            <span className={styles.kpiLabel}>{item.label}</span>
            <strong className={styles.kpiValue}>{item.value}</strong>
            <span className={styles.kpiHint}>{item.hint}</span>
          </div>
        </article>
      ))}
    </section>
  )
}
