'use client';

import { useAppStore } from '@/stores/app-store';
import { Moon, Sun, Globe, Menu, Palette } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { motion, AnimatePresence } from 'framer-motion';

const moodOptions = [
  { value: 'default' as const, label: '默认', emoji: '✨', color: 'oklch(0.55 0.15 45)' },
  { value: 'happy' as const, label: '欢快', emoji: '😊', color: 'oklch(0.6 0.18 80)' },
  { value: 'tense' as const, label: '紧张', emoji: '😰', color: 'oklch(0.5 0.2 25)' },
  { value: 'mysterious' as const, label: '神秘', emoji: '🔮', color: 'oklch(0.5 0.18 300)' },
  { value: 'romantic' as const, label: '浪漫', emoji: '💕', color: 'oklch(0.6 0.15 350)' },
  { value: 'sad' as const, label: '忧伤', emoji: '🌧️', color: 'oklch(0.45 0.1 240)' },
  { value: 'battle' as const, label: '战斗', emoji: '⚔️', color: 'oklch(0.5 0.22 20)' },
];

export function TopNavbar() {
  const { theme, setTheme, toggleSidebar, currentView, moodTheme, setMoodTheme } = useAppStore();

  const viewTitles: Record<string, string> = {
    chat: '对话',
    characters: '角色库',
    worlds: '世界书',
    stories: '剧情管理',
    settings: '设置',
  };

  const currentMood = moodOptions.find(m => m.value === moodTheme) || moodOptions[0];

  return (
    <header
      className="h-14 flex items-center justify-between px-4 border-b border-border relative overflow-hidden navbar-glass"
      style={{ borderRadius: 0 }}
    >
      {/* Subtle animated gradient overlay based on mood */}
      <div className="absolute inset-0 pointer-events-none navbar-mood-glow" />

      <div className="flex items-center gap-3 relative z-10">
        <Button variant="ghost" size="icon" onClick={toggleSidebar} className="h-8 w-8">
          <Menu className="h-4 w-4" />
        </Button>
        <div className="flex items-center gap-2.5">
          {/* Animated Globe logo */}
          <motion.div
            className="relative flex items-center justify-center"
            whileHover={{ scale: 1.1, rotate: 15 }}
            whileTap={{ scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 400, damping: 17 }}
          >
            <div className="absolute inset-0 rounded-full bg-mood/30 blur-md animate-pulse-slow" />
            <div className="relative w-8 h-8 rounded-full bg-mood/20 flex items-center justify-center ring-2 ring-mood/30">
              <Globe className="h-4.5 w-4.5 text-mood" />
            </div>
          </motion.div>
          <div className="flex flex-col">
            <AnimatePresence mode="wait">
              <motion.h1
                key={moodTheme}
                initial={{ y: -2, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 2, opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="font-bold text-base leading-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent"
              >
                ArcWeaver
              </motion.h1>
            </AnimatePresence>
          </div>
        </div>
        <AnimatePresence mode="wait">
          <motion.span
            key={currentView}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ duration: 0.2 }}
            className="text-xs text-muted-foreground px-2.5 py-1 rounded-full bg-mood/10 ring-1 ring-mood/15"
          >
            {viewTitles[currentView] || '对话'}
          </motion.span>
        </AnimatePresence>
      </div>

      <div className="flex items-center gap-2 relative z-10">
        {/* Mood Theme Selector */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="h-8 gap-1.5 px-2.5 mood-selector-btn">
              <Palette className="h-3.5 w-3.5 text-mood" />
              <span className="text-xs">{currentMood.emoji}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuLabel className="text-xs">氛围主题</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {moodOptions.map(opt => (
              <DropdownMenuItem
                key={opt.value}
                onClick={() => setMoodTheme(opt.value)}
                className={`flex items-center gap-2 cursor-pointer ${
                  moodTheme === opt.value ? 'bg-mood/15 text-mood' : ''
                }`}
              >
                <span className="text-base">{opt.emoji}</span>
                <span className="text-sm">{opt.label}</span>
                {moodTheme === opt.value && (
                  <motion.div
                    layoutId="mood-indicator"
                    className="ml-auto w-1.5 h-1.5 rounded-full bg-mood"
                    transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                  />
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Theme Toggle */}
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={theme}
              initial={{ rotate: -90, opacity: 0 }}
              animate={{ rotate: 0, opacity: 1 }}
              exit={{ rotate: 90, opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </motion.div>
          </AnimatePresence>
        </Button>
      </div>
    </header>
  );
}
