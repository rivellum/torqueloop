'use client'

import { useRouter } from 'next/navigation'
import { WorkspaceSwitcher } from './workspace-switcher'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet'
import { Menu, LogOut, LayoutDashboard, Film, Megaphone, Globe, Users, CheckCircle, Settings, Target, Briefcase, Shield } from 'lucide-react'
import { createSupabaseBrowserClient } from '@/lib/supabase-browser'
import type { NavItem } from './sidebar'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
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

const defaultNavItems: NavItem[] = [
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

interface TopbarProps {
  userEmail?: string
  userAvatar?: string | null
  navItems?: NavItem[]
}

export function Topbar({ userEmail, userAvatar, navItems }: TopbarProps) {
  const router = useRouter()
  const pathname = usePathname()
  const items = navItems ?? defaultNavItems

  async function handleSignOut() {
    const supabase = createSupabaseBrowserClient()
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const initials = userEmail
    ? userEmail.substring(0, 2).toUpperCase()
    : 'TL'

  return (
    <header className="flex h-16 items-center justify-between border-b px-4 lg:px-6">
      <div className="flex items-center gap-2">
        {/* Mobile hamburger */}
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="lg:hidden">
              <Menu className="h-5 w-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-64 p-0">
            <div className="flex h-16 items-center gap-2 border-b px-6">
              <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center">
                <span className="text-primary-foreground font-bold text-sm">TL</span>
              </div>
              <span className="font-semibold text-lg">TorqueLoop</span>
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
          </SheetContent>
        </Sheet>

        <WorkspaceSwitcher />
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="relative h-9 w-9 rounded-full">
            <Avatar className="h-9 w-9">
              {userAvatar && <AvatarImage src={userAvatar} alt={userEmail ?? ''} />}
              <AvatarFallback className="text-xs">{initials}</AvatarFallback>
            </Avatar>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <div className="px-2 py-1.5 text-sm text-muted-foreground">
            {userEmail}
          </div>
          <DropdownMenuItem onClick={handleSignOut} className="cursor-pointer text-destructive">
            <LogOut className="mr-2 h-4 w-4" />
            Cerrar sesión
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  )
}
