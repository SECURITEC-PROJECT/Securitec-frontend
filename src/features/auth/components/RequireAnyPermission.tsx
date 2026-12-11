import type { ReactNode } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { usePermissions } from '../hooks/useAuth'

/**
 * Réserve une page à ceux qui détiennent au moins une des permissions.
 * Les autres retournent à l'accueil du site s'ils y travaillent, sinon à la liste des sites.
 */
export function RequireAnyPermission({ permissions, children }: { permissions: string[]; children: ReactNode }) {
  const { canAny } = usePermissions()
  const { siteId } = useParams()
  return canAny(permissions) ? children : <Navigate to={siteId ? `/sites/${siteId}` : '/sites'} replace />
}
