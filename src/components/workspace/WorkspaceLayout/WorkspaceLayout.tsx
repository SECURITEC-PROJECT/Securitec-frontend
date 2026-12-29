import type { ReactNode } from 'react'
import styles from './WorkspaceLayout.module.css'

interface WorkspaceLayoutProps {
  sidebar: ReactNode
  children: ReactNode
  /** Volet de détail à droite (facultatif). */
  aside?: ReactNode
  /** Habillage de bureau classique, réservé aux espaces qui le demandent. */
  variant?: 'default' | 'desktop'
}

/** Gabarit des pages de travail : panneau à gauche, contenu au centre, volet de détail à droite. */
export function WorkspaceLayout({ sidebar, children, aside, variant = 'default' }: WorkspaceLayoutProps) {
  return (
    <div className={`${styles.layout} ${variant === 'desktop' ? styles.desktop : ''}`}>
      {sidebar}
      <main className={styles.main}>{children}</main>
      {aside}
    </div>
  )
}
