'use client';

import { create } from 'zustand';
import type { GeminiContent } from '@/lib/gemini/client';
import type { GeminiDiagnoseResponse } from '@/lib/gemini/types';

export type DiagnoseChatMsg =
  | { role: 'ai'; diagnosis: GeminiDiagnoseResponse; raw: string }
  | { role: 'ai'; text: string }
  | { role: 'user'; text: string };

interface DiagnoseState {
  photoFile: File | undefined;
  photoPreview: string | undefined;
  useOwnPlants: boolean;
  hintText: string;
  hintPlantId: string;
  userContext: string;
  chatMessages: DiagnoseChatMsg[];
  geminiHistory: GeminiContent[];
  savedPlantId: string | null | undefined;
  saved: boolean;

  setPhoto: (file: File | undefined, preview: string | undefined) => void;
  setUseOwnPlants: (v: boolean) => void;
  setHintText: (v: string) => void;
  setHintPlantId: (v: string) => void;
  setUserContext: (v: string) => void;
  setChatMessages: (msgs: DiagnoseChatMsg[] | ((prev: DiagnoseChatMsg[]) => DiagnoseChatMsg[])) => void;
  setGeminiHistory: (h: GeminiContent[] | ((prev: GeminiContent[]) => GeminiContent[])) => void;
  setSavedPlantId: (id: string | null | undefined) => void;
  setSaved: (v: boolean) => void;
  reset: () => void;
}

const initialState = {
  photoFile: undefined,
  photoPreview: undefined,
  useOwnPlants: false,
  hintText: '',
  hintPlantId: '',
  userContext: '',
  chatMessages: [] as DiagnoseChatMsg[],
  geminiHistory: [] as GeminiContent[],
  savedPlantId: undefined as string | null | undefined,
  saved: false,
};

export const useDiagnoseStore = create<DiagnoseState>()((set) => ({
  ...initialState,

  setPhoto: (file, preview) => set({ photoFile: file, photoPreview: preview }),
  setUseOwnPlants: (v) => set({ useOwnPlants: v }),
  setHintText: (v) => set({ hintText: v }),
  setHintPlantId: (v) => set({ hintPlantId: v }),
  setUserContext: (v) => set({ userContext: v }),
  setChatMessages: (msgs) =>
    set((state) => ({
      chatMessages: typeof msgs === 'function' ? msgs(state.chatMessages) : msgs,
    })),
  setGeminiHistory: (h) =>
    set((state) => ({
      geminiHistory: typeof h === 'function' ? h(state.geminiHistory) : h,
    })),
  setSavedPlantId: (id) => set({ savedPlantId: id }),
  setSaved: (v) => set({ saved: v }),
  reset: () => set(initialState),
}));
