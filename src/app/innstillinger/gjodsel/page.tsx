'use client';

import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { Fertilizer, FertilizerType, Composition, ReleaseSpeed, Role } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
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
import { Plus, Trash2, ToggleLeft, ToggleRight, Star } from 'lucide-react';

const TYPE_LABELS: Record<FertilizerType, string> = {
  granulat: 'Granulat',
  flytende: 'Flytende',
  annet: 'Annet',
};

const TYPE_ORDER: FertilizerType[] = ['flytende', 'granulat', 'annet'];

const ROLE_LABELS: Record<Role, string> = {
  hovednæring: 'Hovednæring',
  biostimulant: 'Biostimulant',
  jordforbedrer: 'Jordforbedrer',
  supplement: 'Supplement',
  kalsiumkilde: 'Kalsiumkilde',
};

const RELEASE_LABELS: Record<ReleaseSpeed, string> = {
  rask: 'Rask',
  langsom: 'Langsom',
  'svært langsom': 'Svært langsom',
};

type FertilizerFormData = {
  name: string;
  type: FertilizerType;
  composition: Composition;
  npkRatio: string;
  role: Role;
  releaseSpeed: ReleaseSpeed;
  frequency: string;
  minIntervalWeeks: string;
  dose: string;
  application: string;
  bestFor: string;
  avoidFor: string;
  warnings: string;
  quantityNote: string;
  active: boolean;
};

const emptyForm = (): FertilizerFormData => ({
  name: '',
  type: 'flytende',
  composition: 'mineralsk',
  npkRatio: '',
  role: 'hovednæring',
  releaseSpeed: 'rask',
  frequency: '',
  minIntervalWeeks: '1',
  dose: '',
  application: '',
  bestFor: '',
  avoidFor: '',
  warnings: '',
  quantityNote: '',
  active: true,
});

function splitLines(s: string): string[] {
  return s.split('\n').map((l) => l.trim()).filter(Boolean);
}

export default function GjodselPage() {
  const { fertilizers, addFertilizer, updateFertilizer, deleteFertilizer, settings, updateSettings } = useSettingsStore();

  const sortedFertilizers = useMemo(() => {
    return [...fertilizers].sort((a, b) => {
      const typeDiff = TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type);
      if (typeDiff !== 0) return typeDiff;
      const activeDiff = Number(b.active) - Number(a.active);
      if (activeDiff !== 0) return activeDiff;
      return a.name.localeCompare(b.name, 'nb');
    });
  }, [fertilizers]);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingFert, setEditingFert] = useState<Fertilizer | null>(null);
  const [form, setForm] = useState<FertilizerFormData>(emptyForm());
  const [deleteId, setDeleteId] = useState<string | null>(null);

  function openAdd() {
    setEditingFert(null);
    setForm(emptyForm());
    setSheetOpen(true);
  }

  function openEdit(fert: Fertilizer) {
    setEditingFert(fert);
    setForm({
      name: fert.name,
      type: fert.type,
      composition: fert.composition,
      npkRatio: fert.npkRatio ?? '',
      role: fert.role,
      releaseSpeed: fert.releaseSpeed,
      frequency: fert.frequency,
      minIntervalWeeks: String(fert.minIntervalWeeks),
      dose: fert.dose,
      application: fert.application,
      bestFor: fert.bestFor.join('\n'),
      avoidFor: fert.avoidFor.join('\n'),
      warnings: fert.warnings.join('\n'),
      quantityNote: fert.quantityNote ?? '',
      active: fert.active,
    });
    setSheetOpen(true);
  }

  function submitForm() {
    if (!form.name.trim()) return;
    const data: Omit<Fertilizer, 'id'> = {
      name: form.name.trim(),
      type: form.type,
      composition: form.composition,
      npkRatio: form.npkRatio.trim() || undefined,
      role: form.role,
      releaseSpeed: form.releaseSpeed,
      frequency: form.frequency.trim(),
      minIntervalWeeks: parseInt(form.minIntervalWeeks, 10) || 0,
      dose: form.dose.trim(),
      application: form.application.trim(),
      bestFor: splitLines(form.bestFor),
      avoidFor: splitLines(form.avoidFor),
      warnings: splitLines(form.warnings),
      quantityNote: form.quantityNote.trim() || undefined,
      active: form.active,
    };
    if (editingFert) {
      updateFertilizer(editingFert.id, data);
    } else {
      addFertilizer(data);
    }
    setSheetOpen(false);
  }

  function doDelete() {
    if (deleteId) {
      deleteFertilizer(deleteId);
      if (settings.defaultFertilizerId === deleteId) {
        updateSettings({ defaultFertilizerId: null });
      }
      setDeleteId(null);
    }
  }

  function toggleDefault(fertId: string) {
    updateSettings({
      defaultFertilizerId: settings.defaultFertilizerId === fertId ? null : fertId,
    });
  }

  return (
    <>
      <PageHeader title="Gjødsel" backHref="/innstillinger" />

      <div className="p-4 pb-24 space-y-3 max-w-lg mx-auto">
        {fertilizers.length === 0 && (
          <p className="text-center text-plant-muted py-8">Ingen gjødsel lagt til ennå.</p>
        )}

        {sortedFertilizers.map((fert) => (
          <div
            key={fert.id}
            className={`bg-white rounded-xl border shadow-sm px-4 py-3 flex items-center gap-3 transition-colors ${
              fert.active === false
                ? 'border-plant-border opacity-50'
                : 'border-plant-border hover:border-plant-accent'
            }`}
          >
            <button onClick={() => openEdit(fert)} className="flex-1 min-w-0 text-left">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="font-medium text-plant-primary truncate">{fert.name}</p>
                <Badge variant="secondary" className="text-[10px]">
                  {TYPE_LABELS[fert.type]}
                </Badge>
                {!fert.active && (
                  <Badge variant="secondary" className="text-[10px] bg-red-50 text-red-400">
                    Tom / inaktiv
                  </Badge>
                )}
                {settings.defaultFertilizerId === fert.id && (
                  <Badge variant="secondary" className="text-[10px] bg-amber-50 text-amber-600">
                    Standard
                  </Badge>
                )}
              </div>
              {fert.npkRatio && (
                <p className="text-xs text-plant-muted mt-0.5">NPK: {fert.npkRatio}</p>
              )}
              <p className="text-xs text-plant-muted mt-0.5">
                {ROLE_LABELS[fert.role]} · {RELEASE_LABELS[fert.releaseSpeed]}
                {fert.quantityNote ? ` · ${fert.quantityNote}` : ''}
              </p>
            </button>
            <button
              onClick={() => toggleDefault(fert.id)}
              className="p-1.5 rounded-lg text-plant-muted hover:text-plant-primary transition-colors shrink-0"
              aria-label={settings.defaultFertilizerId === fert.id ? 'Fjern som standard gjødsel' : 'Sett som standard gjødsel'}
              title={settings.defaultFertilizerId === fert.id ? 'Standard gjødsel' : 'Sett som standard'}
            >
              <Star
                size={18}
                className={settings.defaultFertilizerId === fert.id ? 'fill-amber-400 text-amber-400' : ''}
              />
            </button>
            <button
              onClick={() => updateFertilizer(fert.id, { active: !fert.active })}
              className="p-1.5 rounded-lg text-plant-muted hover:text-plant-primary transition-colors shrink-0"
              aria-label={fert.active ? 'Deaktiver gjødsel' : 'Aktiver gjødsel'}
            >
              {fert.active
                ? <ToggleRight size={20} className="text-plant-accent" />
                : <ToggleLeft size={20} />
              }
            </button>
            <button
              onClick={() => setDeleteId(fert.id)}
              className="p-1.5 rounded-lg hover:bg-red-50 text-plant-muted hover:text-red-500 transition-colors shrink-0"
              aria-label="Slett gjødsel"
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
        aria-label="Legg til gjødsel"
      >
        <Plus size={24} />
      </button>

      {/* Sheet */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>{editingFert ? 'Rediger gjødsel' : 'Legg til gjødsel'}</SheetTitle>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto px-4 space-y-4 py-4">

            <div className="space-y-1.5">
              <Label htmlFor="fert-name">Navn *</Label>
              <Input
                id="fert-name"
                placeholder="f.eks. Blomstergjødsel"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fert-type">Type</Label>
              <Select value={form.type} onValueChange={(v) => setForm((f) => ({ ...f, type: v as FertilizerType }))}>
                <SelectTrigger id="fert-type" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="granulat">Granulat</SelectItem>
                  <SelectItem value="flytende">Flytende</SelectItem>
                  <SelectItem value="annet">Annet</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fert-composition">Sammensetning</Label>
              <Select value={form.composition} onValueChange={(v) => setForm((f) => ({ ...f, composition: v as Composition }))}>
                <SelectTrigger id="fert-composition" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="organisk">Organisk</SelectItem>
                  <SelectItem value="mineralsk">Mineralsk</SelectItem>
                  <SelectItem value="hjemmelaget">Hjemmelaget</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fert-npk">NPK-ratio</Label>
              <Input
                id="fert-npk"
                placeholder="eks. 7-3-6"
                value={form.npkRatio}
                onChange={(e) => setForm((f) => ({ ...f, npkRatio: e.target.value }))}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fert-role">Rolle</Label>
              <Select value={form.role} onValueChange={(v) => setForm((f) => ({ ...f, role: v as Role }))}>
                <SelectTrigger id="fert-role" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="hovednæring">Hovednæring</SelectItem>
                  <SelectItem value="biostimulant">Biostimulant</SelectItem>
                  <SelectItem value="jordforbedrer">Jordforbedrer</SelectItem>
                  <SelectItem value="supplement">Supplement</SelectItem>
                  <SelectItem value="kalsiumkilde">Kalsiumkilde</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fert-release">Frigivelseshastighet</Label>
              <Select value={form.releaseSpeed} onValueChange={(v) => setForm((f) => ({ ...f, releaseSpeed: v as ReleaseSpeed }))}>
                <SelectTrigger id="fert-release" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="rask">Rask</SelectItem>
                  <SelectItem value="langsom">Langsom</SelectItem>
                  <SelectItem value="svært langsom">Svært langsom</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fert-frequency">Frekvens</Label>
              <Input
                id="fert-frequency"
                placeholder="f.eks. 1 gang per sesong"
                value={form.frequency}
                onChange={(e) => setForm((f) => ({ ...f, frequency: e.target.value }))}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fert-interval">Min. uker mellom påføringer</Label>
              <Input
                id="fert-interval"
                type="number"
                min="0"
                placeholder="0"
                value={form.minIntervalWeeks}
                onChange={(e) => setForm((f) => ({ ...f, minIntervalWeeks: e.target.value }))}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fert-dose">Dose</Label>
              <Input
                id="fert-dose"
                placeholder="f.eks. 20 ml per liter vann"
                value={form.dose}
                onChange={(e) => setForm((f) => ({ ...f, dose: e.target.value }))}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fert-application">Påføring</Label>
              <Textarea
                id="fert-application"
                placeholder="Hvordan påføres den?"
                value={form.application}
                onChange={(e) => setForm((f) => ({ ...f, application: e.target.value }))}
                className="min-h-16 resize-none text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fert-bestfor">Passer til (én per linje)</Label>
              <Textarea
                id="fert-bestfor"
                placeholder="tomat&#10;bladplanter&#10;spirer"
                value={form.bestFor}
                onChange={(e) => setForm((f) => ({ ...f, bestFor: e.target.value }))}
                className="min-h-16 resize-none text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fert-avoidfor">Unngå for (én per linje)</Label>
              <Textarea
                id="fert-avoidfor"
                placeholder="bønner/erter&#10;planter på vei mot dvale"
                value={form.avoidFor}
                onChange={(e) => setForm((f) => ({ ...f, avoidFor: e.target.value }))}
                className="min-h-16 resize-none text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fert-warnings">Advarsler (én per linje)</Label>
              <Textarea
                id="fert-warnings"
                placeholder="Langtidsvirkende — ikke bruk hyppig&#10;Hold unna røtter"
                value={form.warnings}
                onChange={(e) => setForm((f) => ({ ...f, warnings: e.target.value }))}
                className="min-h-16 resize-none text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fert-qty">Tilgjengelig mengde</Label>
              <Input
                id="fert-qty"
                placeholder="f.eks. Snart tom"
                value={form.quantityNote}
                onChange={(e) => setForm((f) => ({ ...f, quantityNote: e.target.value }))}
              />
            </div>

          </div>
          <p className="text-xs text-[#8FA882] px-4 pb-2">* Obligatorisk felt</p>
          <SheetFooter>
            <SheetClose render={<Button variant="outline" />}>Avbryt</SheetClose>
            <Button
              className="bg-plant-primary text-white hover:bg-plant-primary/90"
              onClick={submitForm}
            >
              {editingFert ? 'Lagre' : 'Legg til'}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Delete confirmation */}
      <Dialog open={deleteId !== null} onOpenChange={(o) => !o && setDeleteId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Slett gjødsel?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-plant-muted">Er du sikker på at du vil slette denne gjødselen?</p>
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
