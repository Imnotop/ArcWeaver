'use client';

import { useEffect, useState } from 'react';
import { useAppStore } from '@/stores/app-store';
import { Sidebar } from '@/components/layout/sidebar';
import { TopNavbar } from '@/components/layout/top-navbar';
import { StatusBar } from '@/components/layout/status-bar';
import { ChatView } from '@/components/chat/chat-view';
import { CharactersView } from '@/components/character/characters-view';
import { WorldsView } from '@/components/world/worlds-view';
import { StoriesView } from '@/components/story/stories-view';
import { RelationshipsView } from '@/components/relationship/relationships-view';
import { ChronicleView } from '@/components/chronicle/chronicle-view';
import { SettingsView } from '@/components/settings/settings-view';
import { motion, AnimatePresence } from 'framer-motion';

export default function HomePage() {
  const { currentView, sidebarOpen, theme, moodTheme, setPlayerCharacter } = useAppStore();
  const [initialized, setInitialized] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Skip seed - app starts empty
  useEffect(() => {
    setInitialized(true);
    setIsLoading(false);
  }, []);

  // Load player character
  useEffect(() => {
    fetch('/api/player-character')
      .then(r => r.json())
      .then(data => {
        if (data && data.id) {
          setPlayerCharacter({
            id: data.id,
            name: data.name,
            description: data.description,
            personality: data.personality,
            backstory: data.backstory,
          });
        }
      })
      .catch(console.error);
  }, [setPlayerCharacter]);

  // Apply theme class to html element
  useEffect(() => {
    const html = document.documentElement;
    html.className = `${theme} mood-${moodTheme}`;
  }, [theme, moodTheme]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="text-4xl mb-4">🌍</div>
          <h1 className="text-xl font-bold mb-2">ArcWeaver</h1>
          <p className="text-muted-foreground">正在初始化世界...</p>
          <div className="flex gap-1 justify-center mt-4">
            <div className="w-2 h-2 rounded-full bg-mood typing-dot" />
            <div className="w-2 h-2 rounded-full bg-mood typing-dot" />
            <div className="w-2 h-2 rounded-full bg-mood typing-dot" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-background overflow-hidden">
      <TopNavbar />
      <div className="flex-1 flex overflow-hidden">
        <AnimatePresence mode="wait">
          {sidebarOpen && (
            <motion.div
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 280, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="flex-shrink-0 overflow-hidden"
            >
              <Sidebar />
            </motion.div>
          )}
        </AnimatePresence>
        <main className="flex-1 min-h-0 overflow-hidden relative">
          {/* Keep all views mounted to avoid flash of empty content on switch */}
          <div className={`h-full ${currentView === 'chat' ? '' : 'hidden'}`}><ChatView /></div>
          <div className={`h-full ${currentView === 'characters' ? '' : 'hidden'}`}><CharactersView /></div>
          <div className={`h-full ${currentView === 'worlds' ? '' : 'hidden'}`}><WorldsView /></div>
          <div className={`h-full ${currentView === 'relationships' ? '' : 'hidden'}`}><RelationshipsView /></div>
          <div className={`h-full ${currentView === 'stories' ? '' : 'hidden'}`}><StoriesView /></div>
          <div className={`h-full ${currentView === 'chronicle' ? '' : 'hidden'}`}><ChronicleView /></div>
          <div className={`h-full ${currentView === 'settings' ? '' : 'hidden'}`}><SettingsView /></div>
        </main>
      </div>
      <StatusBar />
    </div>
  );
}
