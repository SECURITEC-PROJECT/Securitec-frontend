import type { DashboardPost } from '../types'
import { relative } from '../utils/format'
import styles from '../pages/Dashboard.module.css'

interface PostStatusGridProps {
  posts: DashboardPost[]
  selectedPostId: string | null
  onSelect: (postId: string | null) => void
}

const STATUS_TEXT = {
  green: 'Poste sous contrôle',
  orange: 'Vigilance',
  red: 'Situation critique',
}

export function PostStatusGrid({ posts, selectedPostId, onSelect }: PostStatusGridProps) {
  if (posts.length === 0) {
    return <p className={styles.empty}>Aucun poste de garde actif sur ce site.</p>
  }

  return (
    <div className={styles.postGrid}>
      {posts.map((post) => {
        const selected = selectedPostId === post.id
        return (
          <button
            key={post.id}
            type="button"
            className={`${styles.postCard} ${styles[`post_${post.status}`]} ${selected ? styles.postSelected : ''}`}
            aria-pressed={selected}
            onClick={() => onSelect(selected ? null : post.id)}
          >
            <span className={styles.postTop}>
              <span className={styles.postName}>{post.name}</span>
              <span className={`${styles.statusDot} ${styles[`dot_${post.status}`]}`} aria-label={STATUS_TEXT[post.status]} />
            </span>
            <span className={styles.postStatus}>{post.statusLabel}</span>
            <span className={styles.postMeta}>
              <span className={post.covered ? styles.covered : styles.uncovered}>{post.covered ? 'Couvert' : 'Non couvert'}</span>
              <span>{post.sheetCount} feuille{post.sheetCount > 1 ? 's' : ''}</span>
            </span>
            <span className={styles.postStats}>
              <span>
                <strong>{post.roundsToday}</strong> ronde{post.roundsToday > 1 ? 's' : ''} / {post.plannedToday} prévue{post.plannedToday > 1 ? 's' : ''}
              </span>
              <span className={post.criticalAnomalies > 0 ? styles.criticalText : post.openAnomalies > 0 ? styles.warningText : undefined}>
                <strong>{post.openAnomalies}</strong> anomalie{post.openAnomalies > 1 ? 's' : ''} ouverte{post.openAnomalies > 1 ? 's' : ''}
                {post.criticalAnomalies > 0 && ` · ${post.criticalAnomalies} critique${post.criticalAnomalies > 1 ? 's' : ''}`}
              </span>
            </span>
            <span className={styles.postFooter}>
              <span>{post.agents.length > 0 ? post.agents.slice(0, 3).join(', ') : 'Aucun agent affecté'}</span>
              <span>{relative(post.lastEventAt)}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
