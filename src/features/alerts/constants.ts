import type { AlertSeverity, AlertStatus } from './types'

export const SEVERITY_TONE: Record<AlertSeverity, 'danger' | 'warning' | 'attention' | 'info'> = {
  CRITIQUE: 'danger',
  MAJEUR: 'warning',
  MINEUR: 'attention',
  INFO: 'info',
}

export const STATUS_TONE: Record<AlertStatus, 'primary' | 'info' | 'success'> = {
  NOUVELLE: 'primary',
  PRISE_EN_CHARGE: 'info',
  RESOLUE: 'success',
}
