"use client";

import { useState } from "react";
import { Palmtree, ChevronDown, ChevronUp } from "lucide-react";

interface VacationTask {
    id: string;
    plant: { id: string; name: string; commonName?: string; potId?: string };
    potName?: string;
}

interface Props {
    tasks: VacationTask[];
}

export function VacationSection({ tasks }: Props) {
    const [open, setOpen] = useState(true);

    if (tasks.length === 0) return null;

    const potMap = new Map<string, { potName: string; plantNames: string[] }>();
    const soloPlants: string[] = [];

    for (const task of tasks) {
        const displayName = task.plant.commonName ?? task.plant.name;
        if (task.plant.potId) {
            const key = task.plant.potId;
            if (!potMap.has(key)) {
                potMap.set(key, { potName: task.potName ?? "Ukjent potte", plantNames: [] });
            }
            const entry = potMap.get(key)!;
            if (!entry.plantNames.includes(displayName)) entry.plantNames.push(displayName);
        } else {
            if (!soloPlants.includes(displayName)) soloPlants.push(displayName);
        }
    }

    const count = potMap.size + soloPlants.length;

    return (
        <div className="mb-4">
            <button
                className="flex items-center gap-2 w-full text-left mb-2 px-1"
                onClick={() => setOpen((o) => !o)}>
                <Palmtree size={14} className="text-amber-500 shrink-0" />
                <h2 className="text-sm font-bold text-[#2D5016] flex-1">
                    Ferie / Vanningssystem ({count})
                </h2>
                {open ? (
                    <ChevronUp size={14} className="text-[#8FA882]" />
                ) : (
                    <ChevronDown size={14} className="text-[#8FA882]" />
                )}
            </button>

            {open && (
                <div className="flex flex-col gap-2">
                    {[...potMap.entries()].map(([potId, { potName, plantNames }]) => (
                        <div
                            key={potId}
                            className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5">
                            <div className="flex items-center gap-2">
                                <Palmtree size={13} className="text-amber-500 shrink-0" />
                                <p className="text-sm font-medium text-[#2D5016]">{potName}</p>
                            </div>
                            <p className="text-xs text-[#8FA882] mt-0.5 pl-5">
                                {plantNames.join(", ")}
                            </p>
                        </div>
                    ))}
                    {soloPlants.map((name) => (
                        <div
                            key={name}
                            className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5 flex items-center gap-2">
                            <Palmtree size={13} className="text-amber-500 shrink-0" />
                            <p className="text-sm font-medium text-[#2D5016]">{name}</p>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
