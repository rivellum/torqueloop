'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LayoutDashboard, Film, Megaphone, Globe, Users, CheckCircle, Settings, Target, Briefcase, Shield } from 'lucide-react'
import { cn } from '@/lib/utils'

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  Film,
  Megaphone,
  Globe,
  Users,
  CheckCircle,
  Settings,
  Target,
  Briefcase,
  Shield,
}

export interface NavItem {
  href: string
  label: string
  icon: string
}

export function Sidebar({ navItems }: { navItems?: NavItem[] }) {
  const pathname = usePathname()

  const items: NavItem[] = navItems ?? [
    { href: '/dashboard', label: 'Resumen', icon: 'LayoutDashboard' },
    { href: '/dashboard/creatives', label: 'Creativos', icon: 'Film' },
    { href: '/dashboard/campaigns', label: 'Campañas', icon: 'Megaphone' },
    { href: '/dashboard/landing-pages', label: 'Landing Pages', icon: 'Globe' },
    { href: '/dashboard/leads', label: 'Leads', icon: 'Users' },
    { href: '/dashboard/approvals', label: 'Aprobaciones', icon: 'CheckCircle' },
    { href: '/dashboard/proposals', label: 'Proposal Factory', icon: 'Briefcase' },
    { href: '/dashboard/growth-loop', label: 'Growth Loop', icon: 'Target' },
    { href: '/dashboard/settings', label: 'Configuración', icon: 'Settings' },
  ]

  return (
    <aside className="hidden lg:flex h-screen w-64 flex-col border-r bg-background">
      <div className="flex h-16 items-center gap-2 border-b px-6">
        <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center">
          <span className="text-primary-foreground font-bold text-sm">VS</span>
        </div>
        <span className="font-semibold text-lg">Volt Studios</span>
      </div>
      <nav className="flex-1 space-y-1 px-3 py-4">
        {items.map((item) => {
          const isActive = item.href === '/dashboard'
            ? pathname === '/dashboard'
            : pathname.startsWith(item.href)
          const Icon = iconMap[item.icon]
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              {Icon && <Icon className="h-5 w-5" />}
              {item.label}
            </Link>
          )
        })}
      </nav>
    </aside>
  )
}
