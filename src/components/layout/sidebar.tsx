'use client';

import { useAppStore, ViewMode } from '@/stores/app-store';
import { MessageSquare, Users, BookOpen, Drama, Settings, Plus, Trash2, Network, ScrollText, UserCircle, MapPin, Radio } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface SessionItem {
  id: string;
  title: string;
  characterId: string | null;
  updatedAt: string;
  isGroupChat: boolean;
  memberCount?: number;
  character?: { name: string; avatar: string | null };
  groupMembers?: Array<{ characterId: string; character: { name: string; avatar: string | null } }>;
}

interface CharacterOption {
  id: string;
  name: string;
  avatar: string | null;
  personality: string | null;
}

interface WorldOption {
  id: string;
  name: string;
  description: string | null;
}

interface StoryOption {
  id: string;
  title: string;
  worldId: string;
  world?: { id: string; name: string };
}

export function Sidebar() {
  const { currentView, setCurrentView, currentSessionId, setCurrentSessionId, playerCharacter, setPlayerCharacter } = useAppStore();
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [newSessionDialogOpen, setNewSessionDialogOpen] = useState(false);
  const [availableCharacters, setAvailableCharacters] = useState<CharacterOption[]>([]);
  const [availableWorlds, setAvailableWorlds] = useState<WorldOption[]>([]);
  const [availableStories, setAvailableStories] = useState<StoryOption[]>([]);
  const [selectedCharId, setSelectedCharId] = useState<string>('');
  const [selectedWorldId, setSelectedWorldId] = useState<string>('');


  // Player character dialog
  const [playerDialogOpen, setPlayerDialogOpen] = useState(false);
  const [playerName, setPlayerName] = useState('');
  const [playerDesc, setPlayerDesc] = useState('');
  const [playerPersonality, setPlayerPersonality] = useState('');
  const [playerBackstory, setPlayerBackstory] = useState('');
  const [playerWorldId, setPlayerWorldId] = useState('');

  // Group chat dialog
  const [groupChatDialogOpen, setGroupChatDialogOpen] = useState(false);
  const [groupStoryId, setGroupStoryId] = useState('');
  const [groupWorldId, setGroupWorldId] = useState('');
  const [groupLocations, setGroupLocations] = useState<Array<{ id: string; name: string; description: string; locationChars: Array<{ characterId: string; character: { name: string } }> }>>([]);
  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [storyCharacterIds, setStoryCharacterIds] = useState<Set<string>>(new Set());

  // Communication group chat dialog
  const [commChatDialogOpen, setCommChatDialogOpen] = useState(false);
  const [commStoryId, setCommStoryId] = useState('');
  const [commWorldId, setCommWorldId] = useState('');
  const [commMethods, setCommMethods] = useState<Array<{ id: string; name: string; description: string }>>([]);
  const [selectedCommMethodId, setSelectedCommMethodId] = useState('');
  const [commChatTitle, setCommChatTitle] = useState('');

  const fetchSessions = useCallback(async () => {
    try {
      const res = await fetch('/api/sessions');
      const data = await res.json();
      setSessions(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to fetch sessions:', err);
      setSessions([]);
    }
  }, []);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  // Refresh sessions when navigating to chat or when session changes
  useEffect(() => {
    if (currentView === 'chat' && currentSessionId) {
      fetchSessions();
    }
  }, [currentView, currentSessionId, fetchSessions]);

  const navItems: Array<{ id: ViewMode; icon: React.ReactNode; label: string }> = [
    { id: 'chat', icon: <MessageSquare className="h-4 w-4" />, label: '对话' },
    { id: 'characters', icon: <Users className="h-4 w-4" />, label: '角色库' },
    { id: 'worlds', icon: <BookOpen className="h-4 w-4" />, label: '世界书' },
    { id: 'relationships', icon: <Network className="h-4 w-4" />, label: '关系网' },
    { id: 'stories', icon: <Drama className="h-4 w-4" />, label: '剧情' },
    { id: 'chronicle', icon: <ScrollText className="h-4 w-4" />, label: '编年史' },
    { id: 'settings', icon: <Settings className="h-4 w-4" />, label: '设置' },
  ];

  const openNewSessionDialog = useCallback(async () => {
    try {
      const [charRes, worldRes] = await Promise.all([
        fetch('/api/characters').then(r => r.json()),
        fetch('/api/worlds').then(r => r.json()),
      ]);
      setAvailableCharacters(charRes);
      setAvailableWorlds(worldRes);
      setSelectedCharId(charRes[0]?.id || '');
      setSelectedWorldId(worldRes[0]?.id || '');
      setNewSessionDialogOpen(true);
    } catch (err) {
      console.error('Failed to load data:', err);
    }
  }, []);

  const openGroupChatDialog = async () => {
    const res = await fetch('/api/stories');
    const data = await res.json();
    setAvailableStories(data);
    setGroupStoryId('');
    setGroupWorldId('');
    setGroupLocations([]);
    setSelectedLocationId('');
    setGroupChatDialogOpen(true);
  };

  const handleGroupStoryChange = async (storyId: string) => {
    setGroupStoryId(storyId);
    setSelectedLocationId('');
    setStoryCharacterIds(new Set());
    if (storyId) {
      const story = availableStories.find(s => s.id === storyId);
      const worldId = story?.worldId || '';
      setGroupWorldId(worldId);
      // Fetch story arcRecords to get character IDs
      try {
        const storyRes = await fetch(`/api/stories/${storyId}`);
        if (storyRes.ok) {
          const storyData = await storyRes.json();
          const arcRecords = storyData.arcRecords || [];
          const charIds = new Set<string>();
          for (const record of arcRecords) {
            if (record.characterId) charIds.add(record.characterId);
          }
          setStoryCharacterIds(charIds);
        }
      } catch { /* ignore */ }
      if (worldId) {
        const res = await fetch(`/api/worlds/${worldId}/locations`);
        if (res.ok) setGroupLocations(await res.json());
      } else {
        setGroupLocations([]);
      }
    } else {
      setGroupWorldId('');
      setGroupLocations([]);
    }
  };

  const createGroupChat = async () => {
    if (!groupWorldId || !selectedLocationId) return;
    const res = await fetch('/api/sessions/group-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ worldId: groupWorldId, locationId: selectedLocationId, storyId: groupStoryId || undefined }),
    });
    if (res.ok) {
      const session = await res.json();
      setCurrentSessionId(session.id);
      setCurrentView('chat');
      setGroupChatDialogOpen(false);
      fetchSessions();
    }
  };

  const openCommChatDialog = async () => {
    const res = await fetch('/api/stories');
    const data = await res.json();
    setAvailableStories(data);
    setCommStoryId('');
    setCommWorldId('');
    setCommMethods([]);
    setSelectedCommMethodId('');
    setCommChatTitle('');
    setCommChatDialogOpen(true);
  };

  const handleCommStoryChange = async (storyId: string) => {
    setCommStoryId(storyId);
    setSelectedCommMethodId('');
    if (storyId) {
      const story = availableStories.find(s => s.id === storyId);
      const worldId = story?.worldId || '';
      setCommWorldId(worldId);
      if (worldId) {
        const res = await fetch(`/api/worlds/${worldId}/communication-methods`);
        if (res.ok) setCommMethods(await res.json());
      } else {
        setCommMethods([]);
      }
    } else {
      setCommWorldId('');
      setCommMethods([]);
    }
  };

  const createCommChat = async () => {
    if (!commWorldId || !selectedCommMethodId) return;
    const storyName = availableStories.find(s => s.id === commStoryId)?.title || '';
    const defaultTitle = storyName ? `${storyName} - ${availableCommMethods.find(m => m.id === selectedCommMethodId)?.name || '通信'}` : undefined;
    const res = await fetch('/api/sessions/communication-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ worldId: commWorldId, communicationMethodId: selectedCommMethodId, title: commChatTitle || defaultTitle }),
    });
    if (res.ok) {
      const session = await res.json();
      setCurrentSessionId(session.id);
      setCurrentView('chat');
      setCommChatDialogOpen(false);
      fetchSessions();
    }
  };

  const createNewSession = useCallback(async () => {
    if (!selectedCharId) return;
    try {
      const char = availableCharacters.find(c => c.id === selectedCharId);
      const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: char ? `与${char.name}的对话` : '新对话',
          characterId: selectedCharId,
          worldId: selectedWorldId || null,
        })
      });
      if (!res.ok) {
        console.error('Failed to create session:', res.status);
        return;
      }
      const session = await res.json();
      setCurrentSessionId(session.id);
      setCurrentView('chat');
      setNewSessionDialogOpen(false);
      // Refresh the full session list to include the new/existing session
      fetchSessions();
    } catch (err) {
      console.error('Failed to create session:', err);
    }
  }, [selectedCharId, selectedWorldId, availableCharacters, setCurrentSessionId, setCurrentView, fetchSessions]);


  const deleteSession = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await fetch(`/api/sessions/${id}`, { method: 'DELETE' });
      setSessions(prev => prev.filter(s => s.id !== id));
      if (currentSessionId === id) setCurrentSessionId(null);
    } catch (err) {
      console.error('Failed to delete session:', err);
    }
  };

  // Player character management
  const openPlayerDialog = useCallback(async () => {
    setPlayerName(playerCharacter?.name || '');
    setPlayerDesc(playerCharacter?.description || '');
    setPlayerPersonality(playerCharacter?.personality || '');
    setPlayerBackstory(playerCharacter?.backstory || '');
    try {
      const worldRes = await fetch('/api/worlds').then(r => r.json());
      setAvailableWorlds(worldRes);
      setPlayerWorldId(worldRes[0]?.id || '');
    } catch { /* ignore */ }
    setPlayerDialogOpen(true);
  }, [playerCharacter]);

  const savePlayerCharacter = async () => {
    if (!playerName.trim()) return;
    try {
      const res = await fetch('/api/player-character', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: playerName.trim(),
          description: playerDesc,
          personality: playerPersonality,
          backstory: playerBackstory,
          worldId: playerWorldId || undefined,
          roleInWorld: '主角',
        })
      });
      const data = await res.json();
      if (data.id) {
        setPlayerCharacter({
          id: data.id,
          name: data.name,
          description: data.description,
          personality: data.personality,
          backstory: data.backstory,
        });
      }
      setPlayerDialogOpen(false);
    } catch (err) {
      console.error('Failed to save player character:', err);
    }
  };

  // Separate sessions into 1-on-1 and group chats
  const oneOnOneSessions = sessions.filter(s => !s.isGroupChat);
  const groupChatSessions = sessions.filter(s => s.isGroupChat);

  const renderSessionItem = (session: SessionItem) => {
    const isActive = currentSessionId === session.id;
    return (
      <motion.div
        key={session.id}
        onClick={() => { setCurrentSessionId(session.id); setCurrentView('chat'); }}
        className={`group relative flex items-center gap-2.5 px-3 py-2.5 rounded-xl cursor-pointer transition-colors duration-200 text-sm ${
          isActive ? 'bg-mood/10 text-mood' : 'text-foreground hover:bg-accent/50'
        }`}
        whileHover={{ x: 2 }}
        whileTap={{ scale: 0.98 }}
        transition={{ type: 'spring', stiffness: 400, damping: 25 }}
      >
        {isActive && (
          <div className="absolute inset-0 rounded-xl ring-1 ring-mood/15" style={{ boxShadow: '0 0 16px -4px var(--mood-muted)' }} />
        )}
        <div className={`relative flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-xs font-medium ${
          isActive ? 'bg-mood/25 text-mood ring-1 ring-mood/20' : 'bg-muted text-muted-foreground'
        }`}>
          {session.isGroupChat ? (
            <Users className="h-3 w-3 opacity-80" />
          ) : (
            session.character?.name?.charAt(0) || <MessageSquare className="h-3 w-3 opacity-60" />
          )}
        </div>
        <div className="flex-1 min-w-0 relative z-10">
          <span className="truncate block">{session.title}</span>
          {session.isGroupChat && session.memberCount !== undefined && (
            <span className="text-[10px] text-muted-foreground">{session.memberCount} 人</span>
          )}
        </div>
        <button
          onClick={(e) => deleteSession(session.id, e)}
          className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 h-5 w-5 flex items-center justify-center rounded hover:bg-destructive/20 relative z-10"
        >
          <Trash2 className="h-3 w-3 text-destructive" />
        </button>
      </motion.div>
    );
  };

  return (
    <div className="h-full w-[280px] flex flex-col border-r border-border bg-sidebar sidebar-glass">
      {/* Navigation */}
      <nav className="p-3 space-y-1">
        {navItems.map(item => {
          const isActive = currentView === item.id;
          return (
            <motion.button
              key={item.id}
              onClick={() => setCurrentView(item.id)}
              className={`relative w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors duration-200 ${
                isActive ? 'text-mood font-medium' : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
              }`}
              whileHover={{ x: 2 }}
              whileTap={{ scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            >
              <AnimatePresence>
                {isActive && (
                  <motion.div
                    layoutId="nav-active-bg"
                    className="absolute inset-0 rounded-xl bg-mood/10 ring-1 ring-mood/15"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
                    style={{ boxShadow: '0 0 20px -4px var(--mood-muted)' }}
                  />
                )}
              </AnimatePresence>
              <span className="relative z-10">{item.icon}</span>
              <span className="relative z-10">{item.label}</span>
            </motion.button>
          );
        })}

        {/* Player Character Button */}
        <div className="pt-2 mt-2 border-t border-border">
          <motion.button
            onClick={openPlayerDialog}
            className="relative w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors duration-200 text-muted-foreground hover:bg-accent/50 hover:text-foreground"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 400, damping: 25 }}
          >
            <span className="relative z-10">
              <UserCircle className="h-4 w-4" />
            </span>
            <span className="relative z-10">
              {playerCharacter ? playerCharacter.name : '设置我的角色'}
            </span>
            {playerCharacter && (
              <span className="relative z-10 ml-auto">
                <span className="inline-flex items-center rounded-full bg-mood/15 px-2 py-0.5 text-[10px] text-mood">玩家</span>
              </span>
            )}
          </motion.button>
        </div>
      </nav>

      {/* Session List */}
      <div className="flex-1 min-h-0 border-t border-border">
        <div className="p-3 flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">会话列表</span>
          <div className="flex items-center gap-1">
            <Button size="sm" variant="outline" onClick={openGroupChatDialog} className="h-7 text-xs">
              <Users className="h-3 w-3 mr-1" /> 位置群聊
            </Button>
            <Button size="sm" variant="outline" onClick={openCommChatDialog} className="h-7 text-xs">
              <Radio className="h-3 w-3 mr-1" /> 通信群聊
            </Button>
            <div className="relative">
              <Button variant="ghost" size="icon" className="h-7 w-7 hover:bg-mood/15" onClick={openNewSessionDialog}>
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
        <ScrollArea className="h-[calc(100%-40px)]">
          <div className="px-3 space-y-1 pb-3">
            {/* Group Chat Sessions */}
            {groupChatSessions.length > 0 && (
              <>
                <div className="flex items-center gap-1.5 py-1">
                  <Users className="h-3 w-3 text-muted-foreground" />
                  <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">群聊</span>
                </div>
                {groupChatSessions.map(session => renderSessionItem(session))}
                <div className="h-1" />
              </>
            )}

            {/* 1-on-1 Sessions */}
            {oneOnOneSessions.length > 0 && groupChatSessions.length > 0 && (
              <div className="flex items-center gap-1.5 py-1">
                <MessageSquare className="h-3 w-3 text-muted-foreground" />
                <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">1对1</span>
              </div>
            )}
            {oneOnOneSessions.map(session => renderSessionItem(session))}

            {sessions.length === 0 && (
              <p className="text-xs text-muted-foreground text-center py-4">暂无会话，点击 + 创建</p>
            )}
          </div>
        </ScrollArea>
      </div>

      {/* New Session Dialog */}
      <Dialog open={newSessionDialogOpen} onOpenChange={setNewSessionDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>开始新对话</DialogTitle></DialogHeader>
          <div className="space-y-5 pt-2">
            <div>
              <label className="text-sm font-medium mb-2 block">选择角色 *</label>
              <div className="grid grid-cols-2 gap-2">
                {availableCharacters.map(char => (
                  <button key={char.id} onClick={() => setSelectedCharId(char.id)}
                    className={`flex items-center gap-2.5 p-3 rounded-xl border transition-all duration-200 text-left ${
                      selectedCharId === char.id ? 'border-mood bg-mood/10 ring-1 ring-mood/20 shadow-sm' : 'border-border hover:border-mood/40 hover:bg-accent/30'
                    }`}>
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${
                      selectedCharId === char.id ? 'bg-mood/25 text-mood' : 'bg-muted text-muted-foreground'
                    }`}>
                      {char.name.charAt(0)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-sm truncate">{char.name}</div>
                      {char.personality && <div className="text-[10px] text-muted-foreground truncate mt-0.5">{char.personality}</div>}
                    </div>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-sm font-medium mb-2 block">选择世界</label>
              <div className="space-y-1.5">
                {availableWorlds.map(world => (
                  <button key={world.id} onClick={() => setSelectedWorldId(world.id)}
                    className={`w-full flex items-center gap-2.5 p-3 rounded-xl border transition-all duration-200 text-left ${
                      selectedWorldId === world.id ? 'border-mood bg-mood/10 ring-1 ring-mood/20' : 'border-border hover:border-mood/40 hover:bg-accent/30'
                    }`}>
                    <div className="text-sm">📖</div>
                    <div className="min-w-0 flex-1"><div className="font-medium text-sm truncate">{world.name}</div></div>
                  </button>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setNewSessionDialogOpen(false)}>取消</Button>
              <Button onClick={createNewSession} disabled={!selectedCharId} className="bg-mood hover:bg-mood/90 text-white">开始对话</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Group Chat Dialog */}
      <Dialog open={groupChatDialogOpen} onOpenChange={setGroupChatDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>进入位置群聊</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div>
              <label className="text-xs text-muted-foreground">选择剧情</label>
              <Select value={groupStoryId} onValueChange={handleGroupStoryChange}>
                <SelectTrigger>
                  <SelectValue placeholder="选择剧情" />
                </SelectTrigger>
                <SelectContent>
                  {availableStories.map((s: StoryOption) => (
                    <SelectItem key={s.id} value={s.id}>{s.title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {groupLocations.length > 0 && (
              <div>
                <label className="text-xs text-muted-foreground">选择位置</label>
                <div className="space-y-1 mt-1">
                  {groupLocations.map(loc => (
                    <button
                      key={loc.id}
                      onClick={() => setSelectedLocationId(loc.id)}
                      className={`w-full text-left px-3 py-2 rounded-md text-sm transition-colors ${
                        selectedLocationId === loc.id ? 'bg-mood/15 text-mood font-medium' : 'hover:bg-muted'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <MapPin className="h-3.5 w-3.5 flex-shrink-0" />
                        <div>
                          <div>{loc.name}</div>
                          {(() => {
                            const filteredChars = storyCharacterIds.size > 0
                              ? loc.locationChars.filter(lc => storyCharacterIds.has(lc.characterId))
                              : loc.locationChars;
                            return filteredChars.length > 0 ? (
                              <p className="text-[10px] text-muted-foreground">
                                在场: {filteredChars.map(lc => lc.character.name).join('、')}
                              </p>
                            ) : null;
                          })()}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setGroupChatDialogOpen(false)}>取消</Button>
              <Button onClick={createGroupChat} disabled={!selectedLocationId} className="bg-mood hover:bg-mood/90 text-white">进入群聊</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Communication Group Chat Dialog */}
      <Dialog open={commChatDialogOpen} onOpenChange={setCommChatDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>创建通信群聊</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div>
              <label className="text-xs text-muted-foreground">选择剧情</label>
              <Select value={commStoryId} onValueChange={handleCommStoryChange}>
                <SelectTrigger><SelectValue placeholder="选择剧情" /></SelectTrigger>
                <SelectContent>
                  {availableStories.map((s: StoryOption) => (
                    <SelectItem key={s.id} value={s.id}>{s.title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {commMethods.length > 0 && (
              <div>
                <label className="text-xs text-muted-foreground">通信方式</label>
                <Select value={selectedCommMethodId} onValueChange={setSelectedCommMethodId}>
                  <SelectTrigger><SelectValue placeholder="选择通信方式" /></SelectTrigger>
                  <SelectContent>
                    {commMethods.map(m => (
                      <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {commMethods.find(m => m.id === selectedCommMethodId)?.description && (
                  <p className="text-[10px] text-muted-foreground mt-1">
                    {commMethods.find(m => m.id === selectedCommMethodId)?.description}
                  </p>
                )}
              </div>
            )}
            <div>
              <label className="text-xs text-muted-foreground">群聊名称（可选）</label>
              <Input value={commChatTitle} onChange={e => setCommChatTitle(e.target.value)} placeholder="留空自动生成" />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCommChatDialogOpen(false)}>取消</Button>
              <Button onClick={createCommChat} disabled={!selectedCommMethodId} className="bg-mood hover:bg-mood/90 text-white">创建</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Player Character Dialog */}
      <Dialog open={playerDialogOpen} onOpenChange={setPlayerDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>我的角色</DialogTitle></DialogHeader>
          <div className="space-y-4 pt-2">
            <p className="text-xs text-muted-foreground">设置你扮演的角色，你将拥有和AI角色一样的功能：经历、计划、关系，并融入世界书和剧情。</p>
            <div>
              <label className="text-sm font-medium mb-1 block">名称 *</label>
              <Input value={playerName} onChange={(e) => setPlayerName(e.target.value)} placeholder="你的角色名" />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">描述</label>
              <Textarea value={playerDesc} onChange={(e) => setPlayerDesc(e.target.value)} placeholder="外貌、身份等" rows={2} />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">性格</label>
              <Textarea value={playerPersonality} onChange={(e) => setPlayerPersonality(e.target.value)} placeholder="你的性格特点" rows={2} />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">背景故事</label>
              <Textarea value={playerBackstory} onChange={(e) => setPlayerBackstory(e.target.value)} placeholder="你的来历和经历" rows={3} />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">加入世界</label>
              <select value={playerWorldId} onChange={(e) => setPlayerWorldId(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                <option value="">选择世界</option>
                {availableWorlds.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPlayerDialogOpen(false)}>取消</Button>
              <Button onClick={savePlayerCharacter} disabled={!playerName.trim()} className="bg-mood hover:bg-mood/90 text-white">保存</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

    </div>
  );
}
