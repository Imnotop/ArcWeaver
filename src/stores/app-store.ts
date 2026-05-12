import { create } from 'zustand';

export type ViewMode = 'chat' | 'characters' | 'worlds' | 'stories' | 'relationships' | 'chronicle' | 'settings';

export interface SessionInfo {
  locationName: string | null;
  tokenCount: number;
  modelName: string | null;
}

export interface PlayerCharacter {
  id: string;
  name: string;
  description: string | null;
  personality: string | null;
  backstory: string | null;
}

interface AppState {
  // Navigation
  currentView: ViewMode;
  sidebarOpen: boolean;
  setCurrentView: (view: ViewMode) => void;
  toggleSidebar: () => void;

  // Current session
  currentSessionId: string | null;
  setCurrentSessionId: (id: string | null) => void;

  // Theme
  theme: 'light' | 'dark';
  moodTheme: 'default' | 'happy' | 'tense' | 'mysterious' | 'romantic' | 'sad' | 'battle';
  setTheme: (theme: 'light' | 'dark') => void;
  setMoodTheme: (mood: moodThemeType) => void;

  // Chat state
  isStreaming: boolean;
  setIsStreaming: (streaming: boolean) => void;

  // Session info for status bar
  sessionInfo: SessionInfo;
  setSessionInfo: (info: Partial<SessionInfo>) => void;

  // Player character
  playerCharacter: PlayerCharacter | null;
  setPlayerCharacter: (pc: PlayerCharacter | null) => void;

  // Location version — incremented when a character moves, triggers refresh
  locationVersion: number;
  bumpLocationVersion: () => void;

  // Story version — incremented when a story is created, triggers chronicle & stories refresh
  storyVersion: number;
  bumpStoryVersion: () => void;

  // Character version — incremented when characters are created via AI, triggers character library refresh
  characterVersion: number;
  bumpCharacterVersion: () => void;
}

type moodThemeType = 'default' | 'happy' | 'tense' | 'mysterious' | 'romantic' | 'sad' | 'battle';

export const useAppStore = create<AppState>((set) => ({
  // Navigation
  currentView: 'chat',
  sidebarOpen: true,
  setCurrentView: (view) => set({ currentView: view }),
  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),

  // Current session
  currentSessionId: null,
  setCurrentSessionId: (id) => set({ currentSessionId: id }),

  // Theme
  theme: 'dark',
  moodTheme: 'default',
  setTheme: (theme) => set({ theme }),
  setMoodTheme: (mood) => set({ moodTheme: mood as moodThemeType }),

  // Chat state
  isStreaming: false,
  setIsStreaming: (streaming) => set({ isStreaming: streaming }),

  // Session info
  sessionInfo: {
    locationName: null,
    tokenCount: 0,
    modelName: null,
  },
  setSessionInfo: (info) => set((state) => ({
    sessionInfo: { ...state.sessionInfo, ...info }
  })),

  // Player character
  playerCharacter: null,
  setPlayerCharacter: (pc) => set({ playerCharacter: pc }),

  // Location version
  locationVersion: 0,
  bumpLocationVersion: () => set((state) => ({ locationVersion: state.locationVersion + 1 })),

  // Story version
  storyVersion: 0,
  bumpStoryVersion: () => set((state) => ({ storyVersion: state.storyVersion + 1 })),

  // Character version
  characterVersion: 0,
  bumpCharacterVersion: () => set((state) => ({ characterVersion: state.characterVersion + 1 })),
}));
