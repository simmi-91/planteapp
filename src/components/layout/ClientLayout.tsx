'use client';

import { BottomNav } from './BottomNav';
import { ReactNode, useEffect, useState } from 'react';
import { usePlantsStore } from '@/lib/store/plantsStore';
import { useTasksStore } from '@/lib/store/tasksStore';
import { useSettingsStore } from '@/lib/store/settingsStore';

export function ClientLayout({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const setPlants = usePlantsStore((s) => s.setPlants);
  const setTasks = useTasksStore((s) => s.setTasks);
  const setAll = useSettingsStore((s) => s.setAll);

  useEffect(() => {
    Promise.all([
      fetch('/api/plants').then((r) => r.json()),
      fetch('/api/tasks').then((r) => r.json()),
      fetch('/api/settings').then((r) => r.json()),
    ])
      .then(([plants, tasks, settings]) => {
        setPlants(plants);
        setTasks(tasks);
        setAll(settings);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [setPlants, setTasks, setAll]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F0F4EC] flex items-center justify-center">
        <div role="status" aria-live="polite" className="text-plant-muted text-sm">Laster...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F0F4EC]">
      <main className="pb-20 max-w-lg mx-auto">{children}</main>
      <BottomNav />
    </div>
  );
}
