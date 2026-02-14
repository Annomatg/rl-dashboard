import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  FlaskConical,
  Play,
  Image,
  Download,
  Zap,
  Plus,
  BarChart3,
  Layers,
  GitCompare,
  Target,
  TrendingUp,
} from 'lucide-react'

const navItems = [
  { path: '/', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/experiments', label: 'Experiments', icon: FlaskConical },
  { path: '/experiment-sets', label: 'Experiment Sets', icon: GitCompare },
  { path: '/refinement', label: 'Refinement', icon: Target },
  { path: '/refinement-sets', label: 'Refinement Sets', icon: Layers },
  { path: '/refinement-sets/create', label: 'Create Refinement Set', icon: Plus },
  { path: '/top-refinement-sets', label: 'Top Refinements', icon: TrendingUp },
  { path: '/new-training', label: 'New Training', icon: Plus },
  { path: '/batch-experiments', label: 'Run Experiments', icon: Layers },
  { path: '/batch-experiment-sets', label: 'Run Batch Sets', icon: GitCompare },
  { path: '/test-runner', label: 'Test Runner', icon: Play },
  { path: '/images', label: 'Image Gallery', icon: Image },
  { path: '/export', label: 'Export', icon: Download },
]

function Sidebar() {
  return (
    <aside className="w-64 bg-surface flex flex-col h-screen fixed left-0 top-0">
      {/* Logo/Title */}
      <div className="p-6 border-b border-surface-light">
        <div className="flex items-center gap-3">
          <BarChart3 className="w-8 h-8 text-primary" />
          <div>
            <h1 className="font-bold text-lg">Protocar RL</h1>
            <p className="text-text-secondary text-sm">Dashboard</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-4">
        <ul className="space-y-2">
          {navItems.map(({ path, label, icon: Icon }) => (
            <li key={path}>
              <NavLink
                to={path}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-4 py-3 rounded-lg transition-colors focus-ring
                  ${isActive
                    ? 'bg-primary text-white'
                    : 'text-text-secondary hover:bg-surface-light hover:text-text-primary'
                  }`
                }
              >
                <Icon className="w-5 h-5" />
                <span>{label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      {/* Footer */}
      <div className="p-4 border-t border-surface-light text-text-secondary text-sm">
        <p>Local Development Tool</p>
      </div>
    </aside>
  )
}

function Layout({ children }) {
  return (
    <div className="min-h-screen bg-background">
      <Sidebar />
      <main className="ml-64 min-h-screen">
        <div className="p-8">
          {children}
        </div>
      </main>
    </div>
  )
}

export default Layout
