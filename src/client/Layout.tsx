import { Home, Leaf, Settings } from 'lucide-react';
import { NavLink, Outlet } from 'react-router';
import { useMe } from './lib/hooks';
import { LoginPage } from './pages/Login';

const tabs = [
  { to: '/', label: 'I dag', icon: Home, end: true },
  { to: '/planter', label: 'Planter', icon: Leaf, end: false },
  { to: '/innstillinger', label: 'Innstillinger', icon: Settings, end: false },
];

export function Layout() {
  const me = useMe();
  if (me.isPending) return null;
  if (!me.data?.user) return <LoginPage />;

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl md:max-w-3xl lg:max-w-4xl flex-col">
      <main className="flex-1 px-4 pt-6 pb-28">
        <Outlet />
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-10 bg-accent pb-[env(safe-area-inset-bottom)]">
        <ul className="mx-auto flex max-w-xl justify-around py-2">
          {tabs.map(({ to, label, icon: Icon, end }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                aria-label={label}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-0.5 rounded-full px-5 py-1.5 text-xs ${isActive ? 'bg-muted font-semibold' : ''}`
                }
              >
                <Icon size={22} aria-hidden />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
