'use client';

import { useState } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { Pot } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from '@/components/ui/dialog';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetFooter,
  SheetClose,
} from '@/components/ui/sheet';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Plus, Trash2, Palmtree } from 'lucide-react';
import { usePlantsStore } from '@/lib/store/plantsStore';
import { useTasksStore } from '@/lib/store/tasksStore';

type PotFormData = {
  name: string;
  sizeLiters: string;
  locationId: string;
  zoneId: string;
};

const emptyForm = (): PotFormData => ({
  name: '',
  sizeLiters: '',
  locationId: '',
  zoneId: '',
});

export default function PotterPage() {
  const { pots, locations, addPot, updatePot, deletePot } = useSettingsStore();
  const plants = usePlantsStore((s) => s.plants);
  const { tasks, completeTask } = useTasksStore();

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingPot, setEditingPot] = useState<Pot | null>(null);
  const [form, setForm] = useState<PotFormData>(emptyForm());
  const [deleteId, setDeleteId] = useState<string | null>(null);

  function getLocationName(locationId: string) {
    return locations.find((l) => l.id === locationId)?.name ?? '—';
  }

  function getZoneName(locationId: string, zoneId: string) {
    const loc = locations.find((l) => l.id === locationId);
    return loc?.zones.find((z) => z.id === zoneId)?.name ?? '—';
  }

  function zonesForLocation(locationId: string) {
    return locations.find((l) => l.id === locationId)?.zones ?? [];
  }

  function openAdd() {
    setEditingPot(null);
    setForm(emptyForm());
    setSheetOpen(true);
  }

  function openEdit(pot: Pot) {
    setEditingPot(pot);
    setForm({
      name: pot.name,
      sizeLiters: String(pot.sizeLiters),
      locationId: pot.locationId,
      zoneId: pot.zoneId,
    });
    setSheetOpen(true);
  }

  function submitForm() {
    if (!form.name.trim() || !form.locationId || !form.zoneId) return;
    const data = {
      name: form.name.trim(),
      sizeLiters: parseFloat(form.sizeLiters) || 0,
      locationId: form.locationId,
      zoneId: form.zoneId,
    };
    if (editingPot) {
      updatePot(editingPot.id, data);
    } else {
      addPot(data);
    }
    setSheetOpen(false);
  }

  async function toggleVacation(pot: Pot) {
    if (pot.onVacation) {
      await updatePot(pot.id, { onVacation: false });
      const potPlants = plants.filter((p) => p.potId === pot.id);
      const openWatering = tasks.filter(
        (t) => potPlants.some((p) => p.id === t.plantId) && t.type === 'vanning' && !t.completedAt
      );
      for (const task of openWatering) {
        const plant = potPlants.find((p) => p.id === task.plantId)!;
        await completeTask(task.id, plant);
      }
    } else {
      await updatePot(pot.id, { onVacation: true });
    }
  }

  function doDelete() {
    if (deleteId) {
      deletePot(deleteId);
      setDeleteId(null);
    }
  }

  return (
    <>
      <PageHeader title="Potter" backHref="/innstillinger" />

      <div className="p-4 pb-24 space-y-3 max-w-lg mx-auto">
        {pots.length === 0 && (
          <p className="text-center text-plant-muted py-8">Ingen potter ennå.</p>
        )}

        {pots.map((pot) => (
          <div
            key={pot.id}
            className="bg-white rounded-xl border border-plant-border shadow-sm px-4 py-3 flex items-center gap-3 hover:border-plant-accent transition-colors"
          >
            <button
              onClick={() => openEdit(pot)}
              className="flex-1 min-w-0 text-left"
            >
              <p className="font-medium text-plant-primary truncate">{pot.name}</p>
              <p className="text-xs text-plant-muted mt-0.5">
                {pot.sizeLiters} liter · {getLocationName(pot.locationId)},{' '}
                {getZoneName(pot.locationId, pot.zoneId)}
              </p>
            </button>
            <button
              onClick={() => toggleVacation(pot)}
              className={`p-1.5 rounded-lg transition-colors shrink-0 ${
                pot.onVacation
                  ? 'bg-amber-100 text-amber-600 hover:bg-amber-200'
                  : 'text-plant-muted hover:bg-amber-50 hover:text-amber-500'
              }`}
              aria-label={pot.onVacation ? 'Skru av ferie' : 'Skru på ferie'}
              title={pot.onVacation ? 'Ferie av' : 'Ferie på'}
            >
              <Palmtree size={16} />
            </button>
            <button
              onClick={() => setDeleteId(pot.id)}
              className="p-1.5 rounded-lg hover:bg-red-50 text-plant-muted hover:text-red-500 transition-colors shrink-0"
              aria-label="Slett potte"
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
      </div>

      {/* FAB */}
      <button
        onClick={openAdd}
        className="fixed bottom-20 right-4 w-14 h-14 rounded-full bg-plant-primary text-white shadow-lg flex items-center justify-center hover:bg-plant-primary/90 transition-colors z-30"
        aria-label="Legg til potte"
      >
        <Plus size={24} />
      </button>

      {/* Sheet */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>{editingPot ? 'Rediger potte' : 'Legg til potte'}</SheetTitle>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto px-4 space-y-4 py-4">
            <div className="space-y-1.5">
              <Label htmlFor="pot-name">Potte-navn *</Label>
              <Input
                id="pot-name"
                placeholder="f.eks. Stor terrakottapotte"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pot-size">Størrelse (liter)</Label>
              <Input
                id="pot-size"
                type="number"
                min="0"
                step="0.1"
                placeholder="f.eks. 5"
                value={form.sizeLiters}
                onChange={(e) => setForm((f) => ({ ...f, sizeLiters: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pot-location">Lokasjon *</Label>
              <Select
                value={form.locationId}
                onValueChange={(v) => setForm((f) => ({ ...f, locationId: v ?? '', zoneId: '' }))}
                items={Object.fromEntries(locations.map((l) => [l.id, l.name]))}
              >
                <SelectTrigger id="pot-location" className="w-full">
                  <SelectValue placeholder="Velg lokasjon" />
                </SelectTrigger>
                <SelectContent>
                  {locations.map((loc) => (
                    <SelectItem key={loc.id} value={loc.id}>
                      {loc.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pot-zone">Sone *</Label>
              <Select
                value={form.zoneId}
                onValueChange={(v) => setForm((f) => ({ ...f, zoneId: v ?? '' }))}
                disabled={!form.locationId}
                items={Object.fromEntries(zonesForLocation(form.locationId).map((z) => [z.id, z.name]))}
              >
                <SelectTrigger id="pot-zone" className="w-full">
                  <SelectValue placeholder="Velg sone" />
                </SelectTrigger>
                <SelectContent>
                  {zonesForLocation(form.locationId).map((zone) => (
                    <SelectItem key={zone.id} value={zone.id}>
                      {zone.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <p className="text-xs text-[#8FA882] px-4 pb-2">* Obligatorisk felt</p>
          <SheetFooter>
            <SheetClose render={<Button variant="outline" />}>Avbryt</SheetClose>
            <Button
              className="bg-plant-primary text-white hover:bg-plant-primary/90"
              onClick={submitForm}
            >
              {editingPot ? 'Lagre' : 'Legg til'}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Delete confirmation */}
      <Dialog open={deleteId !== null} onOpenChange={(o) => !o && setDeleteId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Slett potte?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-plant-muted">Er du sikker på at du vil slette denne potten?</p>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Avbryt</DialogClose>
            <Button variant="destructive" onClick={doDelete}>
              Slett
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
