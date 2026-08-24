"use client";

import { use, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
    Leaf,
    Pencil,
    Trash2,
    Archive,
    Plus,
    Undo2,
    Sprout,
    Loader2,
    ChevronDown,
    ChevronUp,
    Palmtree,
    Moon,
    Copy,
    Camera,
    ImageIcon,
    ChevronLeft,
    ChevronRight,
} from "lucide-react";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { EventTypeCombobox } from "@/components/plants/EventTypeCombobox";
import { CheckInDialog } from "@/components/tasks/CheckInDialog";
import { PageHeader } from "@/components/layout/PageHeader";
import { GeminiPlanDisplay } from "@/components/plants/GeminiPlanDisplay";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { usePlantsStore } from "@/lib/store/plantsStore";
import { useTasksStore } from "@/lib/store/tasksStore";
import { useSettingsStore } from "@/lib/store/settingsStore";
import { callGemini } from "@/lib/gemini/client";
import { buildPlantPlacementPrompt } from "@/lib/gemini/prompts";
import { parseGeminiJSON, PlantPlacementResponse, PlantPlacement, GeminiDiagnoseResponse } from "@/lib/gemini/types";
import { toISODate, fromISODate, formatLifecycleDate, formatNorwegianDate, photoDateFromFilename } from "@/lib/utils/dates";
import { suggestWakeUpDate } from "@/lib/utils/plan";
import { TaskType, CareTask, LIFECYCLE_EVENT_LABELS, PlantLifecycleEvent } from "@/lib/types";
import { TASK_BADGE_STYLES, TASK_TYPE_LABELS as TASK_LABELS } from "@/lib/constants/taskStyles";

export default function PlanteDetaljPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const router = useRouter();

    const { plants, addPlant, updatePlant, updatePlantStatus, deletePlant, archivePlant } = usePlantsStore();
    const { tasks, addTask, deleteTask, deleteTasksForPlant, completeTask, doNowTask, uncompleteTask, setTasks, generateTasksForPlant } = useTasksStore();
    const { locations, pots, fertilizers, settings, updatePot } = useSettingsStore();

    const [deleteOpen, setDeleteOpen] = useState(false);
    const [uncompleteTarget, setUncompleteTarget] = useState<string | null>(null);
    const [historyDeleteTarget, setHistoryDeleteTarget] = useState<PlantLifecycleEvent | null>(null);
    const [archiveOpen, setArchiveOpen] = useState(false);
    const [dvaleOpen, setDvaleOpen] = useState(false);
    const [wakeUpDate, setWakeUpDate] = useState("");
    const [duplicateOpen, setDuplicateOpen] = useState(false);
    const [duplicating, setDuplicating] = useState<false | "plain" | "history">(false);
    const [doNowType, setDoNowType] = useState<TaskType>("vanning");
    const [doNowOpen, setDoNowOpen] = useState(false);
    const [archiveNote, setArchiveNote] = useState("");
    const [archiving, setArchiving] = useState(false);
    const [logEventOpen, setLogEventOpen] = useState(false);
    const [logEventType, setLogEventType] = useState("sådd-inne");
    const [logEventDate, setLogEventDate] = useState(() => toISODate(new Date()));
    const [logEventNote, setLogEventNote] = useState("");
    const [logEventSaving, setLogEventSaving] = useState(false);

    const [placementSheetOpen, setPlacementSheetOpen] = useState(false);
    const [placementMinimized, setPlacementMinimized] = useState(false);
    const [placementLoading, setPlacementLoading] = useState(false);
    const [placementError, setPlacementError] = useState<string | null>(null);
    const [placementResult, setPlacementResult] = useState<PlantPlacementResponse | null>(null);

    const [photoUploading, setPhotoUploading] = useState(false);
    const cameraInputRef = useRef<HTMLInputElement>(null);
    const galleryInputRef = useRef<HTMLInputElement>(null);
    const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

    const plant = plants.find((p) => p.id === id);

    if (!plant) {
        return (
            <>
                <PageHeader title="Plantedetaljer" onBack={() => router.back()} />
                <div className="p-4 text-center text-[#8FA882]">Planten ble ikke funnet.</div>
            </>
        );
    }

    const location = locations.find((l) => l.id === plant.locationId);
    const zone = location?.zones.find((z) => z.id === plant.zoneId);

    const todayISO = toISODate(new Date());
    const plantTasks = tasks
        .filter(
            (t) =>
                t.plantId === plant.id &&
                !t.completedAt &&
                (!t.snoozedUntil || t.snoozedUntil < todayISO)
        )
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .slice(0, 2);

    const pot = plant.potId ? pots.find((p) => p.id === plant.potId) : undefined;
    const onVacation = pot ? (pot.onVacation ?? false) : (plant.onVacation ?? false);

    async function toggleVacation() {
        const p = plant!;
        if (p.potId && pot) {
            if (pot.onVacation) {
                await updatePot(p.potId, { onVacation: false });
                const potPlants = plants.filter((pl) => pl.potId === p.potId);
                const openWatering = tasks.filter(
                    (t) => potPlants.some((pl) => pl.id === t.plantId) && t.type === "vanning" && !t.completedAt
                );
                for (const task of openWatering) {
                    const pp = potPlants.find((pl) => pl.id === task.plantId)!;
                    await completeTask(task.id, pp);
                }
            } else {
                await updatePot(p.potId, { onVacation: true });
            }
        } else {
            if (p.onVacation) {
                await updatePlant(p.id, { onVacation: false });
                const openWatering = tasks.filter(
                    (t) => t.plantId === p.id && t.type === "vanning" && !t.completedAt
                );
                for (const task of openWatering) {
                    await completeTask(task.id, p);
                }
            } else {
                await updatePlant(p.id, { onVacation: true });
            }
        }
    }

    function openDvaleDialog() {
        const p = plant!;
        setWakeUpDate(suggestWakeUpDate(p.geminiPlan?.annualPlan, new Date()) ?? "");
        setDvaleOpen(true);
    }

    async function handleConfirmDvale() {
        const p = plant!;
        await updatePlantStatus(p.id, "dvale");
        if (wakeUpDate) {
            await addTask({ plantId: p.id, type: "vekk-opp", dueDate: wakeUpDate });
        }
        setDvaleOpen(false);
        setWakeUpDate("");
    }

    async function handleReactivate() {
        const p = plant!;
        await updatePlantStatus(p.id, "aktiv");
        // Clean up any still-open wake-up reminder — reactivating manually
        // (rather than by completing the reminder) means it's no longer needed.
        const pendingWakeUp = tasks.filter(
            (t) => t.plantId === p.id && t.type === "vekk-opp" && !t.completedAt
        );
        for (const t of pendingWakeUp) {
            await deleteTask(t.id);
        }
    }

    async function handleDelete() {
        await deleteTasksForPlant(plant!.id);
        await deletePlant(plant!.id);
        router.replace("/planter");
    }

    async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;
        e.target.value = "";
        setPhotoUploading(true);
        try {
            const fd = new FormData();
            fd.append("photo", file);
            const res = await fetch(`/api/plants/${plant!.id}/photo`, {
                method: "POST",
                body: fd,
            });
            if (res.ok) {
                const { photo, photoHistory } = await res.json();
                await updatePlant(plant!.id, { photo, photoHistory });
            }
        } finally {
            setPhotoUploading(false);
        }
    }

    async function handleDuplicate(includeHistory: boolean) {
        const original = plant!;
        setDuplicating(includeHistory ? "history" : "plain");
        try {
            const newPlant = await addPlant({
                name: original.name,
                commonName: `${original.commonName ?? original.name} (kopi)`,
                latinName: original.latinName,
                type: original.type,
                status: original.status,
                locationId: original.locationId,
                zoneId: original.zoneId,
                potId: original.potId,
                inGround: original.inGround,
                potDiameterCm: original.potDiameterCm,
                potHeightCm: original.potHeightCm,
                photo: original.photo,
                lifecycleHistory: includeHistory ? original.lifecycleHistory : [],
                geminiPlan: original.geminiPlan,
                notes: original.notes,
            });

            if (includeHistory) {
                const completedLog = tasks.filter((t) => t.plantId === original.id && t.completedAt);
                if (completedLog.length > 0) {
                    const res = await fetch("/api/tasks", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(
                            completedLog.map((t) => ({
                                plantId: newPlant.id,
                                type: t.type,
                                dueDate: t.dueDate,
                                completedAt: t.completedAt,
                                note: t.note,
                                fertilizerUsed: t.fertilizerUsed,
                            }))
                        ),
                    });
                    const copiedTasks: CareTask[] = await res.json();
                    setTasks([...tasks, ...copiedTasks]);
                }
            }

            await generateTasksForPlant({ ...newPlant, geminiPlan: original.geminiPlan });
            setDuplicateOpen(false);
            router.push(`/planter/${newPlant.id}`);
        } finally {
            setDuplicating(false);
        }
    }

    async function handleDoNow(note?: string, fertilizerUsed?: string, date?: string, alsoWater?: boolean) {
        const existing = tasks.find(
            (t) => t.plantId === plant!.id && t.type === doNowType && !t.completedAt
        );
        if (existing) {
            await completeTask(existing.id, plant!, note, fertilizerUsed, date);
        } else {
            const dueDate = date ?? toISODate(new Date());
            const res = await fetch("/api/tasks", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ plantId: plant!.id, type: doNowType, dueDate }),
            });
            const newTask: CareTask = await res.json();
            setTasks([...tasks, newTask]);
            await completeTask(newTask.id, plant!, note, fertilizerUsed, date);
        }
        if (alsoWater) {
            await doNowTask(plant!, "vanning", undefined, undefined, date);
        }
    }

    async function handleLogEvent() {
        setLogEventSaving(true);
        try {
            const newEvent: PlantLifecycleEvent = {
                type: logEventType,
                date: logEventDate,
                datePrecision: "day",
                notes: logEventNote.trim() || undefined,
            };
            await updatePlant(plant!.id, {
                lifecycleHistory: [...(plant!.lifecycleHistory ?? []), newEvent],
            });
            setLogEventOpen(false);
            setLogEventNote("");
            setLogEventType("sådd-inne");
        } finally {
            setLogEventSaving(false);
        }
    }

    async function handleArchive() {
        setArchiving(true);
        try {
            await deleteTasksForPlant(plant!.id);
            await archivePlant(plant!.id, archiveNote.trim() || undefined);
            router.replace("/planter");
        } finally {
            setArchiving(false);
        }
    }

    async function openPlacement() {
        setPlacementResult(null);
        setPlacementError(null);
        setPlacementSheetOpen(true);
        setPlacementMinimized(false);
        setPlacementLoading(true);
        try {
            const prompt = buildPlantPlacementPrompt({
                plantName: plant!.name,
                latinName: plant!.latinName,
                plantType: plant!.type,
                city: settings.city,
                today: new Date().toISOString().slice(0, 10),
                locations: locations.map((loc) => ({
                    name: loc.name,
                    isOutdoor: loc.isOutdoor,
                    tempSummerAvg: loc.tempSummerAvg,
                    tempWinterAvg: loc.tempWinterAvg,
                    zones: loc.zones.map((z) => ({
                        name: z.name,
                        lightCondition: z.lightCondition,
                        luxSummer: z.luxSummer,
                        luxWinter: z.luxWinter,
                        windowDirection: z.windowDirection,
                        distanceToWindowM: z.distanceToWindowM,
                        hasGrowLight: z.hasGrowLight,
                        hasHeatMat: z.hasHeatMat,
                        isRainExposed: z.isRainExposed,
                    })),
                })),
            });
            const text = await callGemini(prompt, settings.geminiModel);
            setPlacementResult(parseGeminiJSON<PlantPlacementResponse>(text));
        } catch (err) {
            setPlacementError(err instanceof Error ? err.message : "Ukjent feil");
        } finally {
            setPlacementLoading(false);
        }
    }

    function minimizePlacement() {
        setPlacementSheetOpen(false);
        setPlacementMinimized(true);
    }

    function restorePlacement() {
        setPlacementMinimized(false);
        setPlacementSheetOpen(true);
    }

    function closePlacement() {
        setPlacementSheetOpen(false);
        setPlacementMinimized(false);
    }

    const allPhotos = [
        ...(plant.photo ? [{ photo: plant.photo, date: photoDateFromFilename(plant.photo), stage: undefined as string | undefined }] : []),
        ...plant.photoHistory,
    ].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));

    return (
        <>
            <PageHeader
                title={plant.commonName ?? plant.name}
                onBack={() => router.back()}
                action={
                    <Link href={`/planter/${plant.id}/rediger`} aria-label="Rediger plante">
                        <Pencil size={18} className="text-[#2D5016]" aria-hidden="true" />
                    </Link>
                }
            />

            <div className="pb-24 max-w-lg mx-auto">
                {/* Photo */}
                <div className="w-full aspect-square max-h-64 overflow-hidden bg-[#F0F4EC] flex items-center justify-center relative">
                    {plant.photo ? (
                        <img
                            src={plant.photo}
                            alt={plant.name}
                            className="w-full h-full object-cover"
                        />
                    ) : (
                        <Leaf size={64} className="text-[#7BAE4F]" />
                    )}
                    {photoUploading && (
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                            <Loader2 size={24} className="text-white animate-spin" />
                        </div>
                    )}
                </div>
                <div className="px-4 pt-3 flex gap-2">
                    <button
                        type="button"
                        onClick={() => cameraInputRef.current?.click()}
                        disabled={photoUploading}
                        className="flex-1 flex items-center justify-center gap-1.5 h-9 rounded-lg border border-[#D4E0CC] bg-[#F0F4EC] text-sm text-[#2D5016] font-medium hover:bg-[#E8F0E0] transition-colors disabled:opacity-50"
                    >
                        <Camera size={15} />
                        Ta bilde
                    </button>
                    <button
                        type="button"
                        onClick={() => galleryInputRef.current?.click()}
                        disabled={photoUploading}
                        className="flex-1 flex items-center justify-center gap-1.5 h-9 rounded-lg border border-[#D4E0CC] bg-white text-sm text-[#2D5016] hover:bg-[#F0F4EC] transition-colors disabled:opacity-50"
                    >
                        <ImageIcon size={15} />
                        Last opp fra galleri
                    </button>
                    <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" onChange={handlePhotoUpload} className="hidden" />
                    <input ref={galleryInputRef} type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                </div>

                <div className="px-4 py-4 flex flex-col gap-4">
                    {/* Name + Latin */}
                    <div>
                        <h1 className="text-xl font-bold text-[#2D5016]">
                            {plant.commonName ?? plant.name}
                        </h1>
                        {plant.latinName && (
                            <p className="text-sm italic text-[#8FA882]">{plant.latinName}</p>
                        )}
                    </div>

                    {/* Badges */}
                    <div className="flex flex-wrap gap-2">
                        {plant.status === "dvale" && (
                            <span className="text-sm px-3 py-1 rounded-full bg-blue-100 text-blue-700 font-medium">
                                I dvale
                            </span>
                        )}
                        <span className="text-sm px-3 py-1 rounded-full bg-[#F0F4EC] text-[#8FA882] font-medium border border-[#D4E0CC]">
                            {plant.type.charAt(0).toUpperCase() + plant.type.slice(1)}
                        </span>
                    </div>

                    {/* Plassering + status row: Plassering takes its own full-width
                        row on small screens (so plassering-teksten+lenken har plass),
                        and joins the same row as dvale/ferievanning from md and up. */}
                    <div className="flex flex-wrap gap-2">
                        <div className="w-full md:w-auto md:flex-1 min-w-0 bg-white border border-[#D4E0CC] rounded-xl p-3 flex flex-col gap-1">
                            <div className="flex items-center justify-between">
                                <p className="text-xs text-[#8FA882] uppercase tracking-wide font-medium">
                                    Plassering
                                </p>
                                {locations.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={openPlacement}
                                        className="flex items-center gap-1 text-xs text-[#7BAE4F] font-medium hover:text-[#2D5016] transition-colors">
                                        <Sprout size={13} aria-hidden="true" />
                                        Hvor kan den stå?
                                    </button>
                                )}
                            </div>
                            <p className="text-sm text-[#2D5016]">
                                {location?.name ?? "—"}
                                {zone ? ` → ${zone.name}` : ""}
                            </p>
                        </div>

                        {plant.type === "staude" && (
                            <div className="flex-1 min-w-0 bg-white border border-[#D4E0CC] rounded-xl p-3 flex flex-col gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                    <Moon
                                        size={16}
                                        className={plant.status === "dvale" ? "text-blue-500" : "text-[#8FA882]"}
                                    />
                                    <div className="min-w-0">
                                        <p className="text-xs text-[#8FA882] uppercase tracking-wide font-medium">
                                            Status
                                        </p>
                                        <p className="text-sm text-[#2D5016] truncate">
                                            {plant.status === "dvale" ? "I dvale" : "Aktiv"}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={() =>
                                        plant.status === "dvale" ? handleReactivate() : openDvaleDialog()
                                    }
                                    className={`w-full text-sm font-medium px-3 py-1.5 rounded-lg border transition-colors ${
                                        plant.status === "dvale"
                                            ? "bg-green-50 text-green-700 border-green-300 hover:bg-green-100"
                                            : "bg-blue-50 text-blue-700 border-blue-300 hover:bg-blue-100"
                                    }`}>
                                    {plant.status === "dvale" ? "Ta ut av dvale" : "Sett i dvale"}
                                </button>
                            </div>
                        )}

                        <div className="flex-1 min-w-0 bg-white border border-[#D4E0CC] rounded-xl p-3 flex flex-col gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                                <Palmtree size={16} className={onVacation ? "text-teal-500" : "text-[#8FA882]"} />
                                <div className="min-w-0">
                                    <p className="text-xs text-[#8FA882] uppercase tracking-wide font-medium">
                                        Ferievanning
                                    </p>
                                    <p className="text-sm text-[#2D5016] truncate">
                                        {pot ? `Potte: ${pot.name}` : "Denne planten"}
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={toggleVacation}
                                className={`w-full text-sm font-medium px-3 py-1.5 rounded-lg border transition-colors ${
                                    onVacation
                                        ? "bg-teal-100 text-teal-700 border-teal-300 hover:bg-teal-200"
                                        : "bg-[#F0F4EC] text-[#8FA882] border-[#D4E0CC] hover:border-teal-300 hover:text-teal-600"
                                }`}
                            >
                                {onVacation ? "Slå av ferie" : "Slå på ferie"}
                            </button>
                        </div>
                    </div>

                    {/* Next tasks */}
                    {plantTasks.length > 0 && (
                        <div>
                            <h2 className="text-sm font-bold text-[#2D5016] mb-2">
                                Neste gjøremål
                            </h2>
                            <div className="flex flex-col gap-2">
                                {plantTasks.map((t) => (
                                    <div
                                        key={t.id}
                                        className="flex items-center justify-between bg-white border border-[#D4E0CC] rounded-xl px-3 py-2">
                                        <span
                                            className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                                                TASK_BADGE_STYLES[t.type]
                                            }`}>
                                            {TASK_LABELS[t.type]}
                                        </span>
                                        <span className="text-xs text-[#8FA882]">{t.dueDate}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Notes */}
                    {plant.notes && (
                        <div>
                            <h2 className="text-sm font-bold text-[#2D5016] mb-1">Notater</h2>
                            <p className="text-sm text-[#8FA882]">{plant.notes}</p>
                        </div>
                    )}

                    {/* Gemini plan */}
                    <GeminiPlanDisplay plan={plant.geminiPlan} isLoading={false} />

                    {/* Photos */}
                    {allPhotos.length > 0 && (
                        <div>
                            <h2 className="text-sm font-bold text-[#2D5016] mb-2">
                                Bilder
                            </h2>
                            <div className="flex gap-2 overflow-x-auto pb-1">
                                {allPhotos.map((entry, i) => (
                                    <button
                                        type="button"
                                        key={i}
                                        onClick={() => setLightboxIndex(i)}
                                        className="flex-shrink-0"
                                    >
                                        <img
                                            src={entry.photo}
                                            alt={entry.date ? `Bilde fra ${entry.date}` : plant.name}
                                            className="w-20 h-20 rounded-lg object-cover border border-[#D4E0CC]"
                                        />
                                        <p className="text-xs text-[#8FA882] text-center mt-0.5">
                                            {entry.stage ? `${entry.stage} · ` : ""}
                                            {entry.date ? formatNorwegianDate(fromISODate(entry.date)) : ""}
                                        </p>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Lifecycle history */}
                    <div>
                        <div className="flex items-center justify-between mb-2">
                            <h2 className="text-sm font-bold text-[#2D5016]">Historikk</h2>
                            <button
                                onClick={() => {
                                    setLogEventDate(toISODate(new Date()));
                                    setLogEventOpen(true);
                                }}
                                className="flex items-center gap-1 text-xs text-[#7BAE4F] font-medium hover:text-[#2D5016] transition-colors">
                                <Plus size={14} aria-hidden="true" /> Logg hendelse
                            </button>
                        </div>
                        {(plant.lifecycleHistory?.length ?? 0) > 0 ? (
                            <ul className="flex flex-col gap-1.5">
                                {[...plant.lifecycleHistory]
                                    .sort((a, b) => a.date.localeCompare(b.date))
                                    .map((event, i) => (
                                        <li key={i} className="flex items-start gap-3 group">
                                            <div className="flex flex-col items-center shrink-0 mt-1">
                                                <div className="w-2 h-2 rounded-full bg-[#7BAE4F]" />
                                                {i < plant.lifecycleHistory.length - 1 && (
                                                    <div className="w-px flex-1 bg-[#D4E0CC] mt-1 min-h-4" />
                                                )}
                                            </div>
                                            <div className="flex-1 flex flex-col gap-0.5 pb-2">
                                                <span className="text-sm font-medium text-[#2D5016]">
                                                    {LIFECYCLE_EVENT_LABELS[event.type] ??
                                                        event.type}
                                                </span>
                                                <span className="text-xs text-[#8FA882]">
                                                    {formatLifecycleDate(
                                                        event.date,
                                                        event.datePrecision
                                                    )}
                                                </span>
                                                {event.notes && (() => {
                                                    if (event.type === 'diagnostisert') {
                                                        try {
                                                            const d = JSON.parse(event.notes) as GeminiDiagnoseResponse;
                                                            const severityColors: Record<string, string> = {
                                                                mild: 'bg-green-100 text-green-700',
                                                                moderat: 'bg-amber-100 text-amber-700',
                                                                alvorlig: 'bg-red-100 text-red-700',
                                                            };
                                                            const severityLabels: Record<string, string> = {
                                                                mild: 'Mild', moderat: 'Moderat', alvorlig: 'Alvorlig',
                                                            };
                                                            if (d.healthy) {
                                                                return (
                                                                    <div className="mt-1 flex items-center gap-1 text-xs text-green-700">
                                                                        <span className="font-semibold">{d.summary ?? 'Planten ble vurdert som frisk.'}</span>
                                                                    </div>
                                                                );
                                                            }
                                                            return (
                                                                <div className="mt-1 flex flex-col gap-1">
                                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                                        <span className="text-xs font-semibold text-[#2D5016]">{d.diagnosis}</span>
                                                                        {d.severity && (
                                                                            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold ${severityColors[d.severity] ?? 'bg-gray-100 text-gray-600'}`}>
                                                                                {severityLabels[d.severity] ?? d.severity}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                    {d.cause && <span className="text-xs text-[#5A7A40]">{d.cause}</span>}
                                                                    {d.treatment && d.treatment.length > 0 && (
                                                                        <ol className="list-decimal list-outside pl-3.5 flex flex-col gap-0.5 mt-0.5">
                                                                            {d.treatment.map((step, si) => (
                                                                                <li key={si} className="text-xs text-[#5A7A40]">{step}</li>
                                                                            ))}
                                                                        </ol>
                                                                    )}
                                                                    {d.prevention && <span className="text-xs text-[#8FA882] italic">{d.prevention}</span>}
                                                                </div>
                                                            );
                                                        } catch {
                                                            // fall through to plain text
                                                        }
                                                    }
                                                    return (
                                                        <span className="text-xs text-[#5A7A40] italic">
                                                            {event.notes}
                                                        </span>
                                                    );
                                                })()}
                                            </div>
                                            <button
                                                onClick={() => setHistoryDeleteTarget(event)}
                                                className="shrink-0 p-1 text-[#D4E0CC] hover:text-red-400 transition-colors"
                                                aria-label="Slett hendelse">
                                                <Trash2 size={13} />
                                            </button>
                                        </li>
                                    ))}
                            </ul>
                        ) : (
                            <p className="text-sm text-[#8FA882]">Ingen hendelser logget ennå.</p>
                        )}
                    </div>

                    {/* Gjør nå */}
                    <div className="bg-white border border-[#D4E0CC] rounded-xl p-3 flex flex-col gap-2">
                        <p className="text-xs text-[#8FA882] uppercase tracking-wide font-medium">
                            Gjør nå
                        </p>
                        <div className="flex gap-2">
                            <Select
                                value={doNowType}
                                onValueChange={(v) => setDoNowType(v as TaskType)}>
                                <SelectTrigger className="flex-1 h-9" aria-label="Velg oppgavetype">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {(Object.keys(TASK_LABELS) as TaskType[]).map((type) => (
                                        <SelectItem key={type} value={type}>
                                            {TASK_LABELS[type]}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <Button
                                className="bg-[#2D5016] text-white hover:bg-[#2D5016]/80 h-9 px-4"
                                onClick={() => setDoNowOpen(true)}>
                                Gjør nå
                            </Button>
                        </div>
                    </div>

                    {/* Logg */}
                    {(() => {
                        const completedTasks = tasks
                            .filter((t) => t.plantId === plant.id && t.completedAt)
                            .sort((a, b) => b.completedAt!.localeCompare(a.completedAt!));
                        if (completedTasks.length === 0) return null;
                        return (
                            <div>
                                <h2 className="text-sm font-bold text-[#2D5016] mb-2">Logg</h2>
                                <div className="bg-white border border-[#D4E0CC] rounded-xl overflow-hidden">
                                    <table className="w-full text-sm" aria-label={`Logg for ${plant.commonName ?? plant.name}`}>
                                        <thead>
                                            <tr className="border-b border-[#D4E0CC] bg-[#F0F4EC]">
                                                <th className="text-left px-3 py-2 text-xs font-medium text-[#8FA882]">
                                                    Dato
                                                </th>
                                                <th className="text-left px-3 py-2 text-xs font-medium text-[#8FA882]">
                                                    Gjøremål
                                                </th>
                                                <th className="text-left px-3 py-2 text-xs font-medium text-[#8FA882]">
                                                    Info
                                                </th>
                                                <th className="w-8" />
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {completedTasks.map((t) => {
                                                const fert = t.fertilizerUsed
                                                    ? fertilizers.find((f) => f.id === t.fertilizerUsed)
                                                    : null;
                                                const dateStr = new Date(
                                                    t.completedAt!
                                                ).toLocaleDateString("nb-NO", {
                                                    day: "2-digit",
                                                    month: "2-digit",
                                                    year: "numeric",
                                                });
                                                return (
                                                    <tr
                                                        key={t.id}
                                                        className="border-b border-[#D4E0CC] last:border-b-0 group">
                                                        <td className="px-3 py-2 text-xs text-[#8FA882] whitespace-nowrap">
                                                            {dateStr}
                                                        </td>
                                                        <td className="px-3 py-2 whitespace-nowrap">
                                                            <span
                                                                className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                                                                    TASK_BADGE_STYLES[t.type]
                                                                }`}>
                                                                {TASK_LABELS[t.type]}
                                                            </span>
                                                        </td>
                                                        <td className="px-3 py-2 text-xs text-[#5A7A40]">
                                                            {fert || t.note ? (
                                                                <span className="flex flex-wrap items-center gap-1">
                                                                    {fert && <span>{fert.name}</span>}
                                                                    {fert?.role && (
                                                                        <span className="text-[10px] text-[#8FA882] bg-[#F0F4EC] border border-[#D4E0CC] rounded-full px-1.5 py-0.5 leading-none">
                                                                            {fert.role}
                                                                        </span>
                                                                    )}
                                                                    {t.note && <span className="text-[#8FA882]">{fert ? "· " : ""}{t.note}</span>}
                                                                </span>
                                                            ) : "—"}
                                                        </td>
                                                        <td className="pr-2 text-right">
                                                            <button
                                                                onClick={() => setUncompleteTarget(t.id)}
                                                                className="p-1 text-[#8FA882] hover:text-[#2D5016] transition-colors"
                                                                aria-label="Angre"
                                                                title="Angre">
                                                                <Undo2 size={13} />
                                                            </button>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        );
                    })()}

                    {/* Actions */}
                    <div className="flex gap-1 pt-2 flex-wrap">
                        <Button
                            variant="outline"
                            className="flex-1 h-10 min-w-24"
                            onClick={() => router.push(`/planter/${plant.id}/rediger`)}>
                            <Pencil size={14} /> Rediger
                        </Button>
                        <Button
                            variant="outline"
                            className="flex-1 h-10 min-w-24"
                            onClick={() => setDuplicateOpen(true)}>
                            <Copy size={14} /> Dupliser
                        </Button>
                        <Button
                            variant="outline"
                            className="flex-1 h-10 min-w-28 text-amber-700 border-amber-300 hover:bg-amber-50"
                            onClick={() => setArchiveOpen(true)}>
                            <Archive size={14} /> Avslutt sesong
                        </Button>
                        <Button
                            variant="destructive"
                            className="flex-1 h-10 min-w-24"
                            onClick={() => setDeleteOpen(true)}>
                            <Trash2 size={14} /> Slett
                        </Button>
                    </div>
                </div>
            </div>

            <CheckInDialog
                open={doNowOpen}
                onClose={() => setDoNowOpen(false)}
                taskType={doNowType}
                fertilizers={doNowType === "gjødsling" ? fertilizers : undefined}
                onConfirm={handleDoNow}
            />

            {/* Log event dialog */}
            <Dialog
                open={logEventOpen}
                onOpenChange={(o) => {
                    if (!o) {
                        setLogEventOpen(false);
                        setLogEventNote("");
                    }
                }}>
                <DialogContent showCloseButton={false}>
                    <DialogHeader>
                        <DialogTitle>Logg hendelse</DialogTitle>
                    </DialogHeader>
                    <div className="flex flex-col gap-3 py-1">
                        <div className="flex flex-col gap-1.5">
                            <label className="text-sm font-medium text-[#2D5016]">Hendelse</label>
                            <EventTypeCombobox value={logEventType} onChange={setLogEventType} />
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <label className="text-sm font-medium text-[#2D5016]">Dato</label>
                            <Input
                                type="date"
                                value={logEventDate}
                                max={toISODate(new Date())}
                                onChange={(e) => setLogEventDate(e.target.value)}
                                className="h-9"
                            />
                        </div>
                        <Textarea
                            placeholder="Merknad…"
                            value={logEventNote}
                            onChange={(e) => setLogEventNote(e.target.value)}
                            className="min-h-16 resize-none"
                        />
                    </div>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => {
                                setLogEventOpen(false);
                                setLogEventNote("");
                            }}>
                            Avbryt
                        </Button>
                        <Button
                            className="bg-[#2D5016] text-white hover:bg-[#2D5016]/80"
                            onClick={handleLogEvent}
                            disabled={logEventSaving || !logEventDate}>
                            {logEventSaving ? "Lagrer…" : "Lagre"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Archive dialog */}
            <Dialog
                open={archiveOpen}
                onOpenChange={(o) => {
                    if (!o) {
                        setArchiveOpen(false);
                        setArchiveNote("");
                    }
                }}>
                <DialogContent showCloseButton={false}>
                    <DialogHeader>
                        <DialogTitle>Avslutt sesong</DialogTitle>
                    </DialogHeader>
                    <p className="text-sm text-[#8FA882]">
                        <span className="font-semibold text-[#2D5016]">
                            {plant.commonName ?? plant.name}
                        </span>{" "}
                        flyttes til arkivet og alle aktive oppgaver slettes. Du kan gjenopprette
                        planten senere.
                    </p>
                    <Textarea
                        placeholder="Merknad — f.eks. «God høst!»"
                        value={archiveNote}
                        onChange={(e) => setArchiveNote(e.target.value)}
                        className="min-h-16 resize-none"
                    />
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => {
                                setArchiveOpen(false);
                                setArchiveNote("");
                            }}>
                            Avbryt
                        </Button>
                        <Button
                            className="bg-amber-700 text-white hover:bg-amber-800"
                            onClick={handleArchive}
                            disabled={archiving}>
                            {archiving ? "Arkiverer…" : "Avslutt sesong"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Set to dvale dialog */}
            <Dialog
                open={dvaleOpen}
                onOpenChange={(o) => {
                    if (!o) {
                        setDvaleOpen(false);
                        setWakeUpDate("");
                    }
                }}>
                <DialogContent showCloseButton={false}>
                    <DialogHeader>
                        <DialogTitle>Sett i dvale</DialogTitle>
                    </DialogHeader>
                    <p className="text-sm text-[#8FA882]">
                        <span className="font-semibold text-[#2D5016]">
                            {plant.commonName ?? plant.name}
                        </span>{" "}
                        settes i dvale. Vanning og gjødsling fortsetter ikke automatisk igjen før
                        du vekker den — sett en dato under for å få en påminnelse, eller la feltet
                        stå tomt og aktiver planten manuelt senere.
                    </p>
                    <div className="flex flex-col gap-1.5">
                        <label htmlFor="wake-up-date" className="text-sm text-[#2D5016] font-medium">
                            Vekk-opp-påminnelse (valgfritt)
                        </label>
                        <Input
                            id="wake-up-date"
                            type="date"
                            value={wakeUpDate}
                            onChange={(e) => setWakeUpDate(e.target.value)}
                            className="h-9"
                        />
                    </div>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => {
                                setDvaleOpen(false);
                                setWakeUpDate("");
                            }}>
                            Avbryt
                        </Button>
                        <Button
                            className="bg-blue-700 text-white hover:bg-blue-800"
                            onClick={handleConfirmDvale}>
                            Sett i dvale
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Duplicate dialog */}
            <Dialog
                open={duplicateOpen}
                onOpenChange={(o) => {
                    if (!o && !duplicating) setDuplicateOpen(false);
                }}>
                <DialogContent showCloseButton={false}>
                    <DialogHeader>
                        <DialogTitle>Dupliser plante</DialogTitle>
                    </DialogHeader>
                    <p className="text-sm text-[#8FA882]">
                        Opprett en kopi av{" "}
                        <span className="font-semibold text-[#2D5016]">
                            {plant.commonName ?? plant.name}
                        </span>{" "}
                        med samme plassering og pleieplan.
                    </p>
                    <div className="flex flex-col gap-2 py-1">
                        <button
                            type="button"
                            onClick={() => handleDuplicate(false)}
                            disabled={!!duplicating}
                            className="flex flex-col items-start gap-0.5 px-4 py-3 rounded-xl border border-[#D4E0CC] bg-white hover:border-[#2D5016] hover:bg-[#F0F4EC] transition-colors text-left disabled:opacity-50">
                            <span className="text-sm font-medium text-[#2D5016] flex items-center gap-2">
                                {duplicating === "plain" && <Loader2 size={13} className="animate-spin" />}
                                Bare plante og posisjon
                            </span>
                            <span className="text-xs text-[#8FA882]">
                                Samme sted, sone, potte og pleieplan — uten historikk eller logg.
                            </span>
                        </button>
                        <button
                            type="button"
                            onClick={() => handleDuplicate(true)}
                            disabled={!!duplicating}
                            className="flex flex-col items-start gap-0.5 px-4 py-3 rounded-xl border border-[#D4E0CC] bg-white hover:border-[#2D5016] hover:bg-[#F0F4EC] transition-colors text-left disabled:opacity-50">
                            <span className="text-sm font-medium text-[#2D5016] flex items-center gap-2">
                                {duplicating === "history" && <Loader2 size={13} className="animate-spin" />}
                                Inkluder historikk og logg
                            </span>
                            <span className="text-xs text-[#8FA882]">
                                Kopierer i tillegg hendelseshistorikk og gjøremålslogg.
                            </span>
                        </button>
                    </div>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setDuplicateOpen(false)}
                            disabled={!!duplicating}>
                            Avbryt
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Photo lightbox */}
            <Dialog open={lightboxIndex !== null} onOpenChange={(open) => !open && setLightboxIndex(null)}>
                <DialogContent
                    showCloseButton
                    className="max-w-[calc(100%-1rem)] sm:max-w-2xl w-full h-auto bg-black rounded-xl p-0 ring-0 overflow-hidden [&_button]:text-white [&_button]:hover:bg-white/10"
                >
                    {lightboxIndex !== null && allPhotos[lightboxIndex] && (
                        <div className="relative flex flex-col">
                            <img
                                src={allPhotos[lightboxIndex].photo}
                                alt={allPhotos[lightboxIndex].date ? `Bilde fra ${allPhotos[lightboxIndex].date}` : plant.name}
                                className="w-full max-h-[75vh] object-contain bg-black"
                            />
                            <p className="text-center text-sm text-white/80 py-2">
                                {allPhotos[lightboxIndex].stage ? `${allPhotos[lightboxIndex].stage} · ` : ""}
                                {allPhotos[lightboxIndex].date
                                    ? formatNorwegianDate(fromISODate(allPhotos[lightboxIndex].date!))
                                    : ""}
                            </p>
                            {allPhotos.length > 1 && (
                                <>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setLightboxIndex((i) => (i === null ? null : (i - 1 + allPhotos.length) % allPhotos.length))
                                        }
                                        aria-label="Forrige bilde"
                                        className="absolute left-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/40 text-white hover:bg-black/60 transition-colors"
                                    >
                                        <ChevronLeft size={20} />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setLightboxIndex((i) => (i === null ? null : (i + 1) % allPhotos.length))
                                        }
                                        aria-label="Neste bilde"
                                        className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/40 text-white hover:bg-black/60 transition-colors"
                                    >
                                        <ChevronRight size={20} />
                                    </button>
                                </>
                            )}
                        </div>
                    )}
                </DialogContent>
            </Dialog>

            {/* Delete confirmation dialog */}
            <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
                <DialogContent showCloseButton={false}>
                    <DialogHeader>
                        <DialogTitle>Slett plante</DialogTitle>
                    </DialogHeader>
                    <p className="text-sm text-[#8FA882]">
                        Er du sikker på at du vil slette{" "}
                        <span className="font-semibold text-[#2D5016]">
                            {plant.commonName ?? plant.name}
                        </span>
                        ? Dette kan ikke angres.
                    </p>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setDeleteOpen(false)}>
                            Avbryt
                        </Button>
                        <Button variant="destructive" onClick={handleDelete}>
                            Slett
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Undo log entry confirmation dialog */}
            <Dialog open={uncompleteTarget !== null} onOpenChange={(o) => !o && setUncompleteTarget(null)}>
                <DialogContent showCloseButton={false}>
                    <DialogHeader>
                        <DialogTitle>Angre fullføring</DialogTitle>
                    </DialogHeader>
                    <p className="text-sm text-[#8FA882]">
                        {(() => {
                            const t = tasks.find((tt) => tt.id === uncompleteTarget);
                            if (!t) return "Er du sikker på at du vil angre denne loggføringen?";
                            const dateStr = t.completedAt
                                ? new Date(t.completedAt).toLocaleDateString("nb-NO", {
                                      day: "2-digit",
                                      month: "2-digit",
                                      year: "numeric",
                                  })
                                : "";
                            return (
                                <>
                                    Er du sikker på at du vil angre{" "}
                                    <span className="font-semibold text-[#2D5016]">{TASK_LABELS[t.type]}</span>
                                    {dateStr && <> fra {dateStr}</>}?
                                </>
                            );
                        })()}
                    </p>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setUncompleteTarget(null)}>
                            Avbryt
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={() => {
                                if (uncompleteTarget) uncompleteTask(uncompleteTarget);
                                setUncompleteTarget(null);
                            }}
                        >
                            Angre
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Delete history event confirmation dialog */}
            <Dialog open={historyDeleteTarget !== null} onOpenChange={(o) => !o && setHistoryDeleteTarget(null)}>
                <DialogContent showCloseButton={false}>
                    <DialogHeader>
                        <DialogTitle>Slett hendelse</DialogTitle>
                    </DialogHeader>
                    <p className="text-sm text-[#8FA882]">
                        Er du sikker på at du vil slette{" "}
                        <span className="font-semibold text-[#2D5016]">
                            {historyDeleteTarget
                                ? LIFECYCLE_EVENT_LABELS[historyDeleteTarget.type] ?? historyDeleteTarget.type
                                : ""}
                        </span>
                        {historyDeleteTarget && (
                            <>
                                {" "}
                                fra{" "}
                                {formatLifecycleDate(
                                    historyDeleteTarget.date,
                                    historyDeleteTarget.datePrecision
                                )}
                            </>
                        )}
                        ?
                    </p>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setHistoryDeleteTarget(null)}>
                            Avbryt
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={() => {
                                if (historyDeleteTarget) {
                                    const updated = plant.lifecycleHistory.filter(
                                        (e) =>
                                            !(
                                                e.date === historyDeleteTarget.date &&
                                                e.type === historyDeleteTarget.type &&
                                                e.notes === historyDeleteTarget.notes
                                            )
                                    );
                                    updatePlant(plant.id, { lifecycleHistory: updated });
                                }
                                setHistoryDeleteTarget(null);
                            }}
                        >
                            Slett
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Placement sheet */}
            <Sheet
                open={placementSheetOpen}
                onOpenChange={(open) => {
                    if (!open) minimizePlacement();
                }}>
                <SheetContent side="bottom" showCloseButton={false}>
                    <SheetHeader className="relative">
                        <SheetTitle className="flex items-center gap-2 text-plant-primary pr-10">
                            <Sprout size={18} className="text-[#7BAE4F] shrink-0" />
                            Hvor kan {plant.commonName ?? plant.name} stå?
                        </SheetTitle>
                        <button
                            type="button"
                            onClick={minimizePlacement}
                            className="absolute top-0 right-0 p-1.5 rounded-lg text-[#8FA882] hover:text-[#2D5016] hover:bg-[#F0F4EC] transition-colors"
                            aria-label="Minimer">
                            <ChevronDown size={18} />
                        </button>
                    </SheetHeader>

                    <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2 max-h-[60vh]">
                        {placementLoading && (
                            <div className="flex items-center justify-center gap-2 py-8 text-plant-muted">
                                <Loader2 size={20} className="animate-spin" />
                                <span className="text-sm">Vurderer plasseringsalternativer…</span>
                            </div>
                        )}

                        {placementError && (
                            <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-600">
                                {placementError}
                            </div>
                        )}

                        {placementResult && (
                            <>
                                {placementResult.notes && (
                                    <div className="rounded-lg border border-[#D4E0CC] bg-[#F0F4EC] px-4 py-3">
                                        <p className="text-xs font-medium text-[#2D5016] mb-1">
                                            Plantens behov
                                        </p>
                                        <p className="text-xs text-[#8FA882] leading-relaxed">
                                            {placementResult.notes}
                                        </p>
                                    </div>
                                )}

                                {placementResult.placements.map((p: PlantPlacement, i: number) => {
                                    const fitColors = {
                                        god: "bg-green-50 border-green-200 text-green-700",
                                        ok: "bg-amber-50 border-amber-200 text-amber-700",
                                        dårlig: "bg-[#F0F4EC] border-[#D4E0CC] text-[#8FA882]",
                                    };
                                    const fitLabel = { god: "God", ok: "Ok", dårlig: "Dårlig" };
                                    return (
                                        <div
                                            key={i}
                                            className="rounded-lg border border-[#D4E0CC] bg-white px-4 py-3 flex gap-3 items-start">
                                            <span
                                                className={`text-xs font-medium px-2 py-0.5 rounded-full border shrink-0 mt-0.5 ${
                                                    fitColors[p.fit]
                                                }`}>
                                                {fitLabel[p.fit]}
                                            </span>
                                            <div className="flex-1 min-w-0">
                                                <p className="text-sm font-medium text-[#2D5016]">
                                                    {p.locationName} → {p.zoneName}
                                                </p>
                                                <p className="text-xs text-[#8FA882] mt-0.5 leading-relaxed">
                                                    {p.reason}
                                                </p>
                                            </div>
                                        </div>
                                    );
                                })}
                            </>
                        )}
                    </div>

                    <SheetFooter className="flex-row justify-end gap-2">
                        <Button variant="outline" onClick={closePlacement}>
                            Lukk
                        </Button>
                    </SheetFooter>
                </SheetContent>
            </Sheet>

            {placementMinimized && (
                <div className="fixed bottom-20 left-0 right-0 z-50 px-4">
                    <button
                        type="button"
                        onClick={restorePlacement}
                        className="w-full bg-white border border-[#D4E0CC] rounded-xl shadow-lg px-4 py-3 flex items-center gap-3 hover:bg-[#F0F4EC] transition-colors">
                        <Sprout size={16} className="text-[#7BAE4F] shrink-0" />
                        <span className="text-sm font-medium text-[#2D5016] flex-1 text-left truncate">
                            Hvor kan {plant.commonName ?? plant.name} stå?
                        </span>
                        {placementLoading && (
                            <Loader2 size={14} className="text-[#7BAE4F] animate-spin shrink-0" />
                        )}
                        <ChevronUp size={16} className="text-[#8FA882] shrink-0" />
                    </button>
                </div>
            )}
        </>
    );
}
