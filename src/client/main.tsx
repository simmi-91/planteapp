import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider, createBrowserRouter } from 'react-router';
import { Layout } from './Layout';
import { DiagnosePage } from './pages/Diagnose';
import { PlantDetailPage } from './pages/PlantDetail';
import { registerServiceWorker } from './lib/push';
import { watchSystemTheme } from './lib/theme';
import { PlantFormPage } from './pages/PlantForm';
import { PlantsPage } from './pages/Plants';
import { SettingsPage } from './pages/Settings';
import { FertilizersPage } from './pages/settings/Fertilizers';
import { LocationsPage } from './pages/settings/Locations';
import { NetatmoPage } from './pages/settings/Netatmo';
import { PotsPage } from './pages/settings/Pots';
import { TodayPage } from './pages/Today';
import './styles.css';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true } },
});

registerServiceWorker(queryClient);
watchSystemTheme();

const router = createBrowserRouter([
  {
    path: '/',
    Component: Layout,
    children: [
      { index: true, Component: TodayPage },
      { path: 'planter', Component: PlantsPage },
      { path: 'planter/ny', Component: PlantFormPage },
      { path: 'planter/:id', Component: PlantDetailPage },
      { path: 'planter/:id/rediger', Component: PlantFormPage },
      { path: 'planter/:id/diagnose', Component: DiagnosePage },
      { path: 'innstillinger', Component: SettingsPage },
      { path: 'innstillinger/steder', Component: LocationsPage },
      { path: 'innstillinger/potter', Component: PotsPage },
      { path: 'innstillinger/gjodsel', Component: FertilizersPage },
      { path: 'innstillinger/netatmo', Component: NetatmoPage },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
