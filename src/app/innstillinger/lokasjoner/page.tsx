'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/layout/PageHeader';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { usePlantsStore } from '@/lib/store/plantsStore';
import { Location, Zone, LightCondition } from '@/lib/types';
import { callGemini } from '@/lib/gemini/client';
import { buildZoneRecommendationsPrompt } from '@/lib/gemini/prompts';
import { parseGeminiJSON, ZoneRecommendationsResponse, PlantRecommendation } from '@/lib/gemini/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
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
import {
  ChevronDown,
  ChevronUp,
  Pencil,
  Trash2,
  Plus,
  Sprout,
  Loader2,
} from 'lucide-react';
import { PlantThumbnail } from '@/components/plants/PlantThumbnail';

const LIGHT_LABELS: Record<LightCondition, string> = {
  'full-sol': 'Full sol',
  halvskygge: 'Halvskygge',
  skygge: 'Skygge',
};

function Switch({
  checked,
  onChange,
  id,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  id?: string;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plant-primary ${
        checked ? 'bg-plant-primary' : 'bg-plant-border'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

type LocationFormData = {
  name: string;
  description: string;
  isOutdoor: boolean;
  tempSummerAvg: string;
  tempWinterAvg: string;
};

type ZoneFormData = {
  name: string;
  lightCondition: LightCondition;
  isRainExposed: boolean;
  hasGrowLight: boolean;
  hasHeatMat: boolean;
  description: string;
  windowDirection: 'N' | 'NØ' | 'Ø' | 'SØ' | 'S' | 'SV' | 'V' | 'NV' | '';
  distanceToWindowM: string;
  luxSummer: string;
  luxWinter: string;
};

const emptyLocationForm = (): LocationFormData => ({
  name: '',
  description: '',
  isOutdoor: false,
  tempSummerAvg: '',
  tempWinterAvg: '',
});

const emptyZoneForm = (): ZoneFormData => ({
  name: '',
  lightCondition: 'halvskygge',
  isRainExposed: false,
  hasGrowLight: false,
  hasHeatMat: false,
  description: '',
  windowDirection: '',
  distanceToWindowM: '',
  luxSummer: '',
  luxWinter: '',
});

export default function LokasjonsPage() {
  const { locations, settings, addLocation, updateLocation, deleteLocation, addZone, updateZone, deleteZone } =
    useSettingsStore();
  const { plants } = usePlantsStore();

  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const [locationSheetOpen, setLocationSheetOpen] = useState(false);
  const [editingLocation, setEditingLocation] = useState<Location | null>(null);
  const [locationForm, setLocationForm] = useState<LocationFormData>(emptyLocationForm());

  const [deleteLocationId, setDeleteLocationId] = useState<string | null>(null);

  const [zoneSheetOpen, setZoneSheetOpen] = useState(false);
  const [zoneParentId, setZoneParentId] = useState<string | null>(null);
  const [editingZone, setEditingZone] = useState<Zone | null>(null);
  const [zoneForm, setZoneForm] = useState<ZoneFormData>(emptyZoneForm());

  const [deleteZoneTarget, setDeleteZoneTarget] = useState<{ locationId: string; zoneId: string } | null>(null);

  const [recommendationsSheetOpen, setRecommendationsSheetOpen] = useState(false);
  const [recommendationsMinimized, setRecommendationsMinimized] = useState(false);
  const [recommendationsLoading, setRecommendationsLoading] = useState(false);
  const [recommendationsError, setRecommendationsError] = useState<string | null>(null);
  const [recommendationsResult, setRecommendationsResult] = useState<ZoneRecommendationsResponse | null>(null);
  const [recommendationsZoneName, setRecommendationsZoneName] = useState('');

  function minimizeRecommendations() {
    setRecommendationsSheetOpen(false);
    setRecommendationsMinimized(true);
  }

  function restoreRecommendations() {
    setRecommendationsMinimized(false);
    setRecommendationsSheetOpen(true);
  }

  function closeRecommendations() {
    setRecommendationsSheetOpen(false);
    setRecommendationsMinimized(false);
  }

  const [addLocationDialogOpen, setAddLocationDialogOpen] = useState(false);
  const [addLocationForm, setAddLocationForm] = useState<LocationFormData>(emptyLocationForm());

  const [justCreatedFromPlantForm, setJustCreatedFromPlantForm] = useState(false);

  // Landed here from the ny/rediger plant-form after creating a new
  // location/zone inline — jump straight into editing it and explain why.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const newId = params.get('ny');
    const type = params.get('type');
    if (!newId || !type) return;

    if (type === 'location') {
      const loc = useSettingsStore.getState().locations.find((l) => l.id === newId);
      if (loc) {
        setExpanded((prev) => ({ ...prev, [loc.id]: true }));
        openEditLocation(loc);
        setJustCreatedFromPlantForm(true);
      }
    } else if (type === 'zone') {
      const parentId = params.get('loc');
      const parent = useSettingsStore.getState().locations.find((l) => l.id === parentId);
      const zone = parent?.zones.find((z) => z.id === newId);
      if (parent && zone) {
        setExpanded((prev) => ({ ...prev, [parent.id]: true }));
        openEditZone(parent.id, zone);
        setJustCreatedFromPlantForm(true);
      }
    }

    window.history.replaceState(null, '', window.location.pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggleExpanded(id: string) {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function openAddLocation() {
    setAddLocationForm(emptyLocationForm());
    setAddLocationDialogOpen(true);
  }

  function parseLocationForm(form: LocationFormData) {
    return {
      name: form.name,
      description: form.description,
      isOutdoor: form.isOutdoor,
      tempSummerAvg: form.tempSummerAvg !== '' ? parseFloat(form.tempSummerAvg) : undefined,
      tempWinterAvg: form.tempWinterAvg !== '' ? parseFloat(form.tempWinterAvg) : undefined,
    };
  }

  function submitAddLocation() {
    if (!addLocationForm.name.trim()) return;
    addLocation({ ...parseLocationForm(addLocationForm), zones: [] });
    setAddLocationDialogOpen(false);
  }

  function openEditLocation(loc: Location) {
    setEditingLocation(loc);
    setLocationForm({
      name: loc.name,
      description: loc.description,
      isOutdoor: loc.isOutdoor,
      tempSummerAvg: loc.tempSummerAvg != null ? String(loc.tempSummerAvg) : '',
      tempWinterAvg: loc.tempWinterAvg != null ? String(loc.tempWinterAvg) : '',
    });
    setLocationSheetOpen(true);
  }

  function submitEditLocation() {
    if (!editingLocation || !locationForm.name.trim()) return;
    updateLocation(editingLocation.id, parseLocationForm(locationForm));
    setLocationSheetOpen(false);
  }

  function confirmDeleteLocation(id: string) {
    setDeleteLocationId(id);
  }

  function doDeleteLocation() {
    if (deleteLocationId) {
      deleteLocation(deleteLocationId);
      setDeleteLocationId(null);
    }
  }

  function openAddZone(locationId: string) {
    setZoneParentId(locationId);
    setEditingZone(null);
    setZoneForm(emptyZoneForm());
    setZoneSheetOpen(true);
  }

  function openEditZone(locationId: string, zone: Zone) {
    setZoneParentId(locationId);
    setEditingZone(zone);
    setZoneForm({
      name: zone.name,
      lightCondition: zone.lightCondition,
      isRainExposed: zone.isRainExposed,
      hasGrowLight: zone.hasGrowLight,
      hasHeatMat: zone.hasHeatMat,
      description: zone.description ?? '',
      windowDirection: zone.windowDirection ?? '',
      distanceToWindowM: zone.distanceToWindowM != null ? String(zone.distanceToWindowM) : '',
      luxSummer: zone.luxSummer != null ? String(zone.luxSummer) : '',
      luxWinter: zone.luxWinter != null ? String(zone.luxWinter) : '',
    });
    setZoneSheetOpen(true);
  }

  function submitZoneForm() {
    if (!zoneParentId || !zoneForm.name.trim()) return;
    const zoneData = {
      name: zoneForm.name,
      lightCondition: zoneForm.lightCondition,
      isRainExposed: zoneForm.isRainExposed,
      hasGrowLight: zoneForm.hasGrowLight,
      hasHeatMat: zoneForm.hasHeatMat,
      description: zoneForm.description,
      windowDirection: zoneForm.windowDirection || undefined,
      distanceToWindowM: zoneForm.distanceToWindowM !== '' ? parseFloat(zoneForm.distanceToWindowM) : undefined,
      luxSummer: zoneForm.luxSummer !== '' ? parseFloat(zoneForm.luxSummer) : undefined,
      luxWinter: zoneForm.luxWinter !== '' ? parseFloat(zoneForm.luxWinter) : undefined,
    } satisfies Omit<Zone, 'id'>;
    if (editingZone) {
      updateZone(zoneParentId, editingZone.id, zoneData);
    } else {
      addZone(zoneParentId, zoneData);
    }
    setZoneSheetOpen(false);
  }

  function confirmDeleteZone(locationId: string, zoneId: string) {
    setDeleteZoneTarget({ locationId, zoneId });
  }

  function doDeleteZone() {
    if (deleteZoneTarget) {
      deleteZone(deleteZoneTarget.locationId, deleteZoneTarget.zoneId);
      setDeleteZoneTarget(null);
    }
  }

  async function openZoneRecommendations(loc: Location, zone: Zone) {
    setRecommendationsZoneName(zone.name);
    setRecommendationsResult(null);
    setRecommendationsError(null);
    setRecommendationsSheetOpen(true);
    setRecommendationsLoading(true);
    try {
      const prompt = buildZoneRecommendationsPrompt({
        zoneName: zone.name,
        locationName: loc.name,
        isOutdoor: loc.isOutdoor,
        lightCondition: zone.lightCondition,
        luxSummer: zone.luxSummer,
        luxWinter: zone.luxWinter,
        windowDirection: zone.windowDirection,
        distanceToWindowM: zone.distanceToWindowM,
        hasGrowLight: zone.hasGrowLight,
        hasHeatMat: zone.hasHeatMat,
        isRainExposed: zone.isRainExposed,
        city: settings.city,
        today: new Date().toISOString().slice(0, 10),
        tempSummerAvg: loc.tempSummerAvg,
        tempWinterAvg: loc.tempWinterAvg,
      });
      const text = await callGemini(prompt, settings.geminiModel);
      const parsed = parseGeminiJSON<ZoneRecommendationsResponse>(text);
      setRecommendationsResult(parsed);
    } catch (err) {
      setRecommendationsError(err instanceof Error ? err.message : 'Ukjent feil');
    } finally {
      setRecommendationsLoading(false);
    }
  }

  function plantsInLocation(locationId: string) {
    return plants.filter((p) => p.locationId === locationId);
  }

  return (
    <>
      <PageHeader title="Lokasjoner og soner" backHref="/innstillinger" />

      <div className="p-4 pb-24 space-y-3 max-w-lg mx-auto">
        {locations.length === 0 && (
          <p className="text-center text-plant-muted py-8">Ingen lokasjoner ennå.</p>
        )}

        {locations.map((loc) => (
          <div key={loc.id} className="bg-white rounded-xl border border-plant-border shadow-sm overflow-hidden">
            <div className="flex items-center gap-3 px-4 py-3">
              <button
                className="flex-1 min-w-0 text-left"
                aria-expanded={!!expanded[loc.id]}
                onClick={() => toggleExpanded(loc.id)}
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-plant-primary truncate">{loc.name}</span>
                  <Badge variant="outline" className="text-[10px]">
                    {loc.isOutdoor ? 'Ute' : 'Inne'}
                  </Badge>
                </div>
                {loc.description && (
                  <p className="text-xs text-plant-muted mt-0.5 line-clamp-1">{loc.description}</p>
                )}
              </button>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => openEditLocation(loc)}
                  className="p-1.5 rounded-lg hover:bg-plant-bg text-plant-muted hover:text-plant-primary transition-colors"
                  aria-label="Rediger lokasjon"
                >
                  <Pencil size={15} />
                </button>
                <button
                  onClick={() => confirmDeleteLocation(loc.id)}
                  className="p-1.5 rounded-lg hover:bg-red-50 text-plant-muted hover:text-red-500 transition-colors"
                  aria-label="Slett lokasjon"
                >
                  <Trash2 size={15} />
                </button>
                <button
                  onClick={() => toggleExpanded(loc.id)}
                  className="p-1.5 rounded-lg hover:bg-plant-bg text-plant-muted transition-colors"
                  aria-label={expanded[loc.id] ? 'Kollaps' : 'Ekspander'}
                >
                  {expanded[loc.id] ? (
                    <ChevronUp size={18} />
                  ) : (
                    <ChevronDown size={18} />
                  )}
                </button>
              </div>
            </div>

            {expanded[loc.id] && (
              <div className="border-t border-plant-border">
                {loc.zones.map((zone) => (
                  <div key={zone.id} className="flex items-center gap-2 px-4 py-2.5 border-b border-plant-border last:border-b-0">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-medium text-plant-primary truncate">{zone.name}</span>
                        {zone.isRainExposed && (
                          <Badge variant="secondary" className="text-[10px]">Regnutsatt</Badge>
                        )}
                        <Badge variant="outline" className="text-[10px]">
                          {LIGHT_LABELS[zone.lightCondition]}
                        </Badge>
                        {(zone.luxSummer || zone.luxWinter) && (
                          <Badge variant="outline" className="text-[10px]">Lux</Badge>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => openZoneRecommendations(loc, zone)}
                      className="p-1.5 rounded-lg hover:bg-[#F0F4EC] text-plant-muted hover:text-[#7BAE4F] transition-colors"
                      aria-label="Hva kan vokse her?"
                      title="Hva kan vokse her?"
                    >
                      <Sprout size={14} />
                    </button>
                    <button
                      onClick={() => openEditZone(loc.id, zone)}
                      className="p-1.5 rounded-lg hover:bg-plant-bg text-plant-muted hover:text-plant-primary transition-colors"
                      aria-label="Rediger sone"
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      onClick={() => confirmDeleteZone(loc.id, zone.id)}
                      className="p-1.5 rounded-lg hover:bg-red-50 text-plant-muted hover:text-red-500 transition-colors"
                      aria-label="Slett sone"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}

                {loc.zones.length === 0 && (
                  <p className="px-4 py-2 text-xs text-plant-muted">Ingen soner ennå.</p>
                )}

                <div className="px-4 py-2.5">
                  <button
                    onClick={() => openAddZone(loc.id)}
                    className="flex items-center gap-1.5 text-sm text-plant-accent font-medium hover:text-plant-primary transition-colors"
                  >
                    <Plus size={15} />
                    Legg til sone
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      <button
        onClick={openAddLocation}
        className="fixed bottom-20 right-4 w-14 h-14 rounded-full bg-plant-primary text-white shadow-lg flex items-center justify-center hover:bg-plant-primary/90 transition-colors z-30"
        aria-label="Legg til lokasjon"
      >
        <Plus size={24} />
      </button>

      <Dialog open={addLocationDialogOpen} onOpenChange={setAddLocationDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Legg til lokasjon</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="add-loc-name">Navn *</Label>
              <Input
                id="add-loc-name"
                placeholder="f.eks. Balkong"
                value={addLocationForm.name}
                onChange={(e) => setAddLocationForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="add-loc-desc">Beskrivelse</Label>
              <Input
                id="add-loc-desc"
                placeholder="Kort beskrivelse"
                value={addLocationForm.description}
                onChange={(e) => setAddLocationForm((f) => ({ ...f, description: e.target.value }))}
              />
            </div>
            <div className="flex items-center justify-between">
              <Label htmlFor="add-loc-outdoor">Er ute?</Label>
              <Switch
                id="add-loc-outdoor"
                checked={addLocationForm.isOutdoor}
                onChange={(v) => setAddLocationForm((f) => ({ ...f, isOutdoor: v }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="add-loc-temp-summer">Temperatur sommer (mai–sept, °C)</Label>
              <Input
                id="add-loc-temp-summer"
                type="number"
                step={0.5}
                placeholder="f.eks. 21"
                value={addLocationForm.tempSummerAvg}
                onChange={(e) => setAddLocationForm((f) => ({ ...f, tempSummerAvg: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="add-loc-temp-winter">Temperatur vinter (okt–apr, °C)</Label>
              <Input
                id="add-loc-temp-winter"
                type="number"
                step={0.5}
                placeholder="f.eks. 18"
                value={addLocationForm.tempWinterAvg}
                onChange={(e) => setAddLocationForm((f) => ({ ...f, tempWinterAvg: e.target.value }))}
              />
              <p className="text-xs text-[#8FA882]">
                Hentes automatisk via{' '}
                <Link href="/innstillinger/netatmo" className="underline text-[#7BAE4F]">
                  Netatmo i innstillinger
                </Link>
                , eller skriv inn manuelt.
              </p>
            </div>
          </div>
          <p className="text-xs text-[#8FA882]">* Obligatorisk felt</p>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Avbryt</DialogClose>
            <Button
              className="bg-plant-primary text-white hover:bg-plant-primary/90"
              onClick={submitAddLocation}
            >
              Legg til
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Sheet
        open={locationSheetOpen}
        onOpenChange={(o) => {
          setLocationSheetOpen(o);
          if (!o) setJustCreatedFromPlantForm(false);
        }}
      >
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>Rediger lokasjon</SheetTitle>
          </SheetHeader>
          {justCreatedFromPlantForm && (
            <p className="mx-4 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-700">
              Lagt til fra planteskjemaet — fyll gjerne inn flere detaljer her.
            </p>
          )}
          <div className="flex-1 overflow-y-auto px-4 space-y-4 py-4">
            <div className="space-y-1.5">
              <Label htmlFor="edit-loc-name">Navn *</Label>
              <Input
                id="edit-loc-name"
                value={locationForm.name}
                onChange={(e) => setLocationForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-loc-desc">Beskrivelse</Label>
              <Input
                id="edit-loc-desc"
                value={locationForm.description}
                onChange={(e) => setLocationForm((f) => ({ ...f, description: e.target.value }))}
              />
            </div>
            <div className="flex items-center justify-between">
              <Label htmlFor="edit-loc-outdoor">Er ute?</Label>
              <Switch
                id="edit-loc-outdoor"
                checked={locationForm.isOutdoor}
                onChange={(v) => setLocationForm((f) => ({ ...f, isOutdoor: v }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-loc-temp-summer">Temperatur sommer (mai–sept, °C)</Label>
              <Input
                id="edit-loc-temp-summer"
                type="number"
                step={0.5}
                placeholder="f.eks. 21"
                value={locationForm.tempSummerAvg}
                onChange={(e) => setLocationForm((f) => ({ ...f, tempSummerAvg: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-loc-temp-winter">Temperatur vinter (okt–apr, °C)</Label>
              <Input
                id="edit-loc-temp-winter"
                type="number"
                step={0.5}
                placeholder="f.eks. 18"
                value={locationForm.tempWinterAvg}
                onChange={(e) => setLocationForm((f) => ({ ...f, tempWinterAvg: e.target.value }))}
              />
              <p className="text-xs text-[#8FA882]">
                Hentes automatisk via{' '}
                <Link href="/innstillinger/netatmo" className="underline text-[#7BAE4F]">
                  Netatmo i innstillinger
                </Link>
                , eller skriv inn manuelt.
              </p>
            </div>
          </div>
          <p className="text-xs text-[#8FA882] px-4 pb-2">* Obligatorisk felt</p>
          <SheetFooter>
            <SheetClose render={<Button variant="outline" />}>Avbryt</SheetClose>
            <Button
              className="bg-plant-primary text-white hover:bg-plant-primary/90"
              onClick={submitEditLocation}
            >
              Lagre
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Sheet
        open={zoneSheetOpen}
        onOpenChange={(o) => {
          setZoneSheetOpen(o);
          if (!o) setJustCreatedFromPlantForm(false);
        }}
      >
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>{editingZone ? 'Rediger sone' : 'Legg til sone'}</SheetTitle>
          </SheetHeader>
          {justCreatedFromPlantForm && (
            <p className="mx-4 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-700">
              Lagt til fra planteskjemaet — fyll gjerne inn flere detaljer her.
            </p>
          )}
          <div className="flex-1 overflow-y-auto px-4 space-y-4 py-4">
            <div className="space-y-1.5">
              <Label htmlFor="zone-name">Navn *</Label>
              <Input
                id="zone-name"
                placeholder="f.eks. Vindu vest"
                value={zoneForm.name}
                onChange={(e) => setZoneForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="zone-light">Lysforhold</Label>
              <Select
                value={zoneForm.lightCondition}
                onValueChange={(v) => setZoneForm((f) => ({ ...f, lightCondition: v as LightCondition }))}
              >
                <SelectTrigger id="zone-light" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="full-sol">Full sol</SelectItem>
                  <SelectItem value="halvskygge">Halvskygge</SelectItem>
                  <SelectItem value="skygge">Skygge</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between">
              <Label htmlFor="zone-rain">Regnutsatt</Label>
              <Switch
                id="zone-rain"
                checked={zoneForm.isRainExposed}
                onChange={(v) => setZoneForm((f) => ({ ...f, isRainExposed: v }))}
              />
            </div>
            <div className="flex items-center justify-between">
              <Label htmlFor="zone-growlight">Grolys</Label>
              <Switch
                id="zone-growlight"
                checked={zoneForm.hasGrowLight}
                onChange={(v) => setZoneForm((f) => ({ ...f, hasGrowLight: v }))}
              />
            </div>
            <div className="flex items-center justify-between">
              <Label htmlFor="zone-heatmat">Varmematte</Label>
              <Switch
                id="zone-heatmat"
                checked={zoneForm.hasHeatMat}
                onChange={(v) => setZoneForm((f) => ({ ...f, hasHeatMat: v }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="zone-desc">Beskrivelse</Label>
              <Input
                id="zone-desc"
                placeholder="Tilleggsinformasjon"
                value={zoneForm.description}
                onChange={(e) => setZoneForm((f) => ({ ...f, description: e.target.value }))}
              />
            </div>
            {locations.find((l) => l.id === zoneParentId)?.isOutdoor === false && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="zone-window-dir">Vindusretning</Label>
                  <Select
                    value={zoneForm.windowDirection}
                    onValueChange={(v) => setZoneForm((f) => ({ ...f, windowDirection: v as ZoneFormData['windowDirection'] }))}
                  >
                    <SelectTrigger id="zone-window-dir" className="w-full">
                      <SelectValue placeholder="Velg retning…" />
                    </SelectTrigger>
                    <SelectContent>
                      {(['N', 'NØ', 'Ø', 'SØ', 'S', 'SV', 'V', 'NV'] as const).map((dir) => (
                        <SelectItem key={dir} value={dir}>{dir}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="zone-distance">Avstand til vindu (m)</Label>
                  <Input
                    id="zone-distance"
                    type="number"
                    step={0.1}
                    min={0}
                    placeholder="f.eks. 1.5"
                    value={zoneForm.distanceToWindowM}
                    onChange={(e) => setZoneForm((f) => ({ ...f, distanceToWindowM: e.target.value }))}
                  />
                </div>
              </>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="zone-lux-summer">Lux sommer (mai–sept)</Label>
              <Input
                id="zone-lux-summer"
                type="number"
                min={0}
                placeholder="f.eks. 5000"
                value={zoneForm.luxSummer}
                onChange={(e) => setZoneForm((f) => ({ ...f, luxSummer: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="zone-lux-winter">Lux vinter (okt–apr)</Label>
              <Input
                id="zone-lux-winter"
                type="number"
                min={0}
                placeholder="f.eks. 1000"
                value={zoneForm.luxWinter}
                onChange={(e) => setZoneForm((f) => ({ ...f, luxWinter: e.target.value }))}
              />
              <p className="text-xs text-plant-muted mt-1 whitespace-pre-line">{`< 500 lux: Dypt skygge\n500–2 500: Halvskygge\n2 500–10 000: Lyst, indirekte sol\n> 10 000: Direkte sol`}</p>
            </div>
          </div>
          <p className="text-xs text-[#8FA882] px-4 pb-2">* Obligatorisk felt</p>
          <SheetFooter>
            <SheetClose render={<Button variant="outline" />}>Avbryt</SheetClose>
            <Button
              className="bg-plant-primary text-white hover:bg-plant-primary/90"
              onClick={submitZoneForm}
            >
              {editingZone ? 'Lagre' : 'Legg til'}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Dialog open={deleteLocationId !== null} onOpenChange={(o) => !o && setDeleteLocationId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Slett lokasjon?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-plant-muted">
            {deleteLocationId && plantsInLocation(deleteLocationId).length > 0
              ? `Denne lokasjonen har ${plantsInLocation(deleteLocationId).length} plante(r) tilknyttet. Er du sikker på at du vil slette den?`
              : 'Er du sikker på at du vil slette denne lokasjonen?'}
          </p>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Avbryt</DialogClose>
            <Button variant="destructive" onClick={doDeleteLocation}>
              Slett
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteZoneTarget !== null} onOpenChange={(o) => !o && setDeleteZoneTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Slett sone?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-plant-muted">Er du sikker på at du vil slette denne sonen?</p>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Avbryt</DialogClose>
            <Button variant="destructive" onClick={doDeleteZone}>
              Slett
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Sheet open={recommendationsSheetOpen} onOpenChange={(open) => { if (!open) minimizeRecommendations(); }}>
        <SheetContent side="bottom" showCloseButton={false}>
          <SheetHeader className="relative">
            <SheetTitle className="flex items-center gap-2 text-plant-primary pr-10">
              <Sprout size={18} className="text-[#7BAE4F] shrink-0" />
              Hva kan vokse i {recommendationsZoneName}?
            </SheetTitle>
            <button
              type="button"
              onClick={minimizeRecommendations}
              className="absolute top-0 right-0 p-1.5 rounded-lg text-[#8FA882] hover:text-[#2D5016] hover:bg-[#F0F4EC] transition-colors"
              aria-label="Minimer"
            >
              <ChevronDown size={18} />
            </button>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 max-h-[60vh]">
            {recommendationsLoading && (
              <div className="flex items-center justify-center gap-2 py-8 text-plant-muted">
                <Loader2 size={20} className="animate-spin" />
                <span className="text-sm">Henter anbefalinger fra Gemini…</span>
              </div>
            )}

            {recommendationsError && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-600">
                {recommendationsError}
              </div>
            )}

            {recommendationsResult && (
              <>
                {recommendationsResult.notes && (
                  <div className="rounded-lg border border-[#D4E0CC] bg-white px-4 py-3">
                    <p className="text-xs font-medium text-[#2D5016] mb-1">Generelle råd</p>
                    <p className="text-xs text-[#8FA882] leading-relaxed">{recommendationsResult.notes}</p>
                  </div>
                )}

                <div className="space-y-2">
                  {recommendationsResult.recommendations.map((plant: PlantRecommendation, i: number) => (
                    <div
                      key={i}
                      className="rounded-lg border border-[#D4E0CC] bg-[#F0F4EC] p-3 flex gap-3"
                    >
                      <PlantThumbnail latinName={plant.latinName} />
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-start gap-2 flex-wrap">
                          <span className="font-medium text-[#2D5016] text-sm">{plant.name}</span>
                          {plant.latinName && (
                            <span className="text-xs text-[#8FA882] italic truncate">{plant.latinName}</span>
                          )}
                          <Badge
                            variant="outline"
                            className={`text-[10px] ml-auto shrink-0 ${
                              plant.type === 'staude'
                                ? 'border-[#7BAE4F] text-[#2D5016]'
                                : 'border-[#D4E0CC] text-[#8FA882]'
                            }`}
                          >
                            {plant.type === 'staude' ? 'Staude' : 'Ettårig'}
                          </Badge>
                        </div>
                        <p className="text-xs text-[#8FA882] leading-relaxed">{plant.why}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
          <SheetFooter className="flex-row justify-end gap-2">
            <Button variant="outline" onClick={closeRecommendations}>Lukk</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {recommendationsMinimized && (
        <div className="fixed bottom-20 left-0 right-0 z-50 px-4">
          <button
            type="button"
            onClick={restoreRecommendations}
            className="w-full bg-white border border-[#D4E0CC] rounded-xl shadow-lg px-4 py-3 flex items-center gap-3 hover:bg-[#F0F4EC] transition-colors"
          >
            <Sprout size={16} className="text-[#7BAE4F] shrink-0" />
            <span className="text-sm font-medium text-[#2D5016] flex-1 text-left truncate">
              Hva kan vokse i {recommendationsZoneName}?
            </span>
            {recommendationsLoading && (
              <Loader2 size={14} className="text-[#7BAE4F] animate-spin shrink-0" />
            )}
            <ChevronUp size={16} className="text-[#8FA882] shrink-0" />
          </button>
        </div>
      )}
    </>
  );
}
