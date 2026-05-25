import { getUser } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { requirePermission } from '@/lib/rbac/route-guard'
import SettingsClient from './SettingsClient'

export default async function SettingsPage() {
  const access = await requirePermission('manage_settings')
  const user = await getUser()

  return <SettingsClient userEmail={user?.email} />
}
