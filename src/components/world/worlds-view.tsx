'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Plus, BookOpen, Pencil, Trash2, ChevronRight, GripVertical, Users, MapPin, Radio, Sparkles, Download, Upload } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAppStore } from '@/stores/app-store';

interface WorldEntry {
  id: string;
  key: string;
  content: string;
  type: string;
  priority: number;
  enabled: boolean;
}

interface LocationData {
  id: string;
  name: string;
  description: string;
  locationChars: Array<{
    characterId: string;
    character: { id: string; name: string; avatar: string | null };
  }>;
}

interface CommMethodData {
  id: string;
  name: string;
  description: string;
}

interface StoryData {
  id: string;
  title: string;
  worldId: string;
  arcRecords?: Array<{ characterId: string }>;
}

interface WorldBook {
  id: string;
  name: string;
  description: string;
  entries?: WorldEntry[];
  _count?: { entries: number };
}

export function WorldsView() {
  const { locationVersion, bumpStoryVersion } = useAppStore();
  const [worlds, setWorlds] = useState<WorldBook[]>([]);
  const [selectedWorld, setSelectedWorld] = useState<WorldBook | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [entryDialogOpen, setEntryDialogOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<WorldEntry | null>(null);
  const [activeTab, setActiveTab] = useState('entries');
  const [generating, setGenerating] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // World form
  const [worldName, setWorldName] = useState('');
  const [worldDesc, setWorldDesc] = useState('');

  // Entry form
  const [entryKey, setEntryKey] = useState('');
  const [entryContent, setEntryContent] = useState('');
  const [entryType, setEntryType] = useState('rule');
  const [entryPriority, setEntryPriority] = useState(0);
  const [entryEnabled, setEntryEnabled] = useState(true);

  // Location management
  const [locations, setLocations] = useState<LocationData[]>([]);
  const [locationDialogOpen, setLocationDialogOpen] = useState(false);
  const [editingLocation, setEditingLocation] = useState<LocationData | null>(null);
  const [locName, setLocName] = useState('');
  const [locDesc, setLocDesc] = useState('');

  // Story filtering for locations
  const [stories, setStories] = useState<StoryData[]>([]);
  const [selectedStoryId, setSelectedStoryId] = useState<string>('');

  // Communication methods management
  const [commMethods, setCommMethods] = useState<CommMethodData[]>([]);
  const [commDialogOpen, setCommDialogOpen] = useState(false);
  const [editingComm, setEditingComm] = useState<CommMethodData | null>(null);
  const [commName, setCommName] = useState('');
  const [commDesc, setCommDesc] = useState('');

  const loadWorldDetail = useCallback(async (id: string) => {
    const worldRes = await fetch(`/api/worlds/${id}`);
    setSelectedWorld(await worldRes.json());
    const locRes = await fetch(`/api/worlds/${id}/locations`);
    if (locRes.ok) setLocations(await locRes.json());
    const commRes = await fetch(`/api/worlds/${id}/communication-methods`);
    if (commRes.ok) setCommMethods(await commRes.json());
    // Load stories for this world to support story filtering
    const storiesRes = await fetch('/api/stories');
    if (storiesRes.ok) {
      const allStories: StoryData[] = await storiesRes.json();
      setStories(allStories.filter(s => s.worldId === id));
    }
    setSelectedStoryId('');
  }, []);

  const loadWorlds = useCallback(async () => {
    const res = await fetch('/api/worlds');
    const data = await res.json();
    setWorlds(data);
    setInitialLoading(false);
    return data;
  }, []);

  // Initial load - only once
  useEffect(() => {
    (async () => {
      const data = await loadWorlds();
      if (data.length > 0) {
        loadWorldDetail(data[0].id);
      }
    })();
  }, [loadWorlds, loadWorldDetail]);

  // Refresh locations when a character moves (from chat view)
  useEffect(() => {
    if (selectedWorld && locationVersion > 0) {
      loadWorldDetail(selectedWorld.id);
    }
  }, [locationVersion]);

  const createWorld = async () => {
    await fetch('/api/worlds', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: worldName, description: worldDesc }),
    });
    setDialogOpen(false);
    setWorldName('');
    setWorldDesc('');
    loadWorlds();
  };

  const deleteWorld = async (id: string) => {
    await fetch(`/api/worlds/${id}`, { method: 'DELETE' });
    if (selectedWorld?.id === id) setSelectedWorld(null);
    loadWorlds();
  };

  // Entry management
  const openCreateEntry = () => {
    setEditingEntry(null);
    setEntryKey('');
    setEntryContent('');
    setEntryType('rule');
    setEntryPriority(0);
    setEntryEnabled(true);
    setEntryDialogOpen(true);
  };

  const openEditEntry = (entry: WorldEntry) => {
    setEditingEntry(entry);
    setEntryKey(entry.key);
    setEntryContent(entry.content);
    setEntryType(entry.type);
    setEntryPriority(entry.priority);
    setEntryEnabled(entry.enabled);
    setEntryDialogOpen(true);
  };

  const saveEntry = async () => {
    if (!selectedWorld) return;
    const data = { key: entryKey, content: entryContent, type: entryType, priority: entryPriority, enabled: entryEnabled };

    if (editingEntry) {
      await fetch(`/api/worlds/${selectedWorld.id}/entries/${editingEntry.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
    } else {
      await fetch(`/api/worlds/${selectedWorld.id}/entries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
    }

    setEntryDialogOpen(false);
    loadWorldDetail(selectedWorld.id);
  };

  const deleteEntry = async (entryId: string) => {
    if (!selectedWorld) return;
    await fetch(`/api/worlds/${selectedWorld.id}/entries/${entryId}`, { method: 'DELETE' });
    loadWorldDetail(selectedWorld.id);
  };

  // Location management
  const openCreateLocation = () => {
    setEditingLocation(null);
    setLocName('');
    setLocDesc('');
    setLocationDialogOpen(true);
  };

  const openEditLocation = (loc: LocationData) => {
    setEditingLocation(loc);
    setLocName(loc.name);
    setLocDesc(loc.description || '');
    setLocationDialogOpen(true);
  };

  const saveLocation = async () => {
    if (!selectedWorld) return;
    if (editingLocation) {
      await fetch(`/api/locations/${editingLocation.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: locName, description: locDesc }),
      });
    } else {
      await fetch(`/api/worlds/${selectedWorld.id}/locations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: locName, description: locDesc }),
      });
    }
    setLocationDialogOpen(false);
    const locRes = await fetch(`/api/worlds/${selectedWorld.id}/locations`);
    if (locRes.ok) setLocations(await locRes.json());
  };

  const deleteLocation = async (locationId: string) => {
    await fetch(`/api/locations/${locationId}`, { method: 'DELETE' });
    if (selectedWorld) {
      const locRes = await fetch(`/api/worlds/${selectedWorld.id}/locations`);
      if (locRes.ok) setLocations(await locRes.json());
    }
  };

  // Communication methods management
  const openCreateComm = () => {
    setEditingComm(null);
    setCommName('');
    setCommDesc('');
    setCommDialogOpen(true);
  };

  const openEditComm = (m: CommMethodData) => {
    setEditingComm(m);
    setCommName(m.name);
    setCommDesc(m.description || '');
    setCommDialogOpen(true);
  };

  const saveComm = async () => {
    if (!selectedWorld) return;
    if (editingComm) {
      await fetch(`/api/communication-methods/${editingComm.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: commName, description: commDesc }),
      });
    } else {
      await fetch(`/api/worlds/${selectedWorld.id}/communication-methods`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: commName, description: commDesc }),
      });
    }
    setCommDialogOpen(false);
    const commRes = await fetch(`/api/worlds/${selectedWorld.id}/communication-methods`);
    if (commRes.ok) setCommMethods(await commRes.json());
  };

  const deleteComm = async (id: string) => {
    await fetch(`/api/communication-methods/${id}`, { method: 'DELETE' });
    if (selectedWorld) {
      const commRes = await fetch(`/api/worlds/${selectedWorld.id}/communication-methods`);
      if (commRes.ok) setCommMethods(await commRes.json());
    }
  };

  // Export world as JSON
  const exportWorld = () => {
    if (!selectedWorld) return;
    const exportData = {
      name: selectedWorld.name,
      description: selectedWorld.description,
      entries: (selectedWorld.entries || []).map(e => ({
        key: e.key,
        content: e.content,
        type: e.type,
        priority: e.priority,
        enabled: e.enabled,
      })),
      locations: locations.map(loc => ({
        name: loc.name,
        description: loc.description,
      })),
      communicationMethods: commMethods.map(m => ({
        name: m.name,
        description: m.description,
      })),
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedWorld.name.replace(/[^a-zA-Z0-9一-鿿]/g, '_')}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Import world from JSON
  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const data = JSON.parse(text);

      if (!data.name) {
        alert('导入失败: 世界名称为必填项');
        return;
      }

      // Create the world
      const worldRes = await fetch('/api/worlds', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: data.name, description: data.description || '' }),
      });
      const newWorld = await worldRes.json();

      // Create entries
      if (Array.isArray(data.entries)) {
        for (const entry of data.entries) {
          await fetch(`/api/worlds/${newWorld.id}/entries`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              key: entry.key || '',
              content: entry.content || '',
              type: entry.type || 'rule',
              priority: entry.priority ?? 0,
              enabled: entry.enabled ?? true,
            }),
          });
        }
      }

      // Create locations
      if (Array.isArray(data.locations)) {
        for (const loc of data.locations) {
          await fetch(`/api/worlds/${newWorld.id}/locations`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: loc.name, description: loc.description || '' }),
          });
        }
      }

      // Create communication methods
      if (Array.isArray(data.communicationMethods)) {
        for (const m of data.communicationMethods) {
          await fetch(`/api/worlds/${newWorld.id}/communication-methods`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: m.name, description: m.description || '' }),
          });
        }
      }

      // Reload world list and select the new world
      await loadWorlds();
      loadWorldDetail(newWorld.id);
    } catch {
      alert('导入失败: 无效的JSON文件');
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const entryTypeLabels: Record<string, string> = {
    rule: '规则', character: '角色', location: '位置', item: '物品', event: '事件'
  };

  const entryTypeColors: Record<string, string> = {
    rule: 'bg-blue-500/20 text-blue-400',
    character: 'bg-purple-500/20 text-purple-400',
    location: 'bg-green-500/20 text-green-400',
    item: 'bg-amber-500/20 text-amber-400',
    event: 'bg-red-500/20 text-red-400',
  };

  // Compute character IDs from the selected story's arc records
  const effectiveStoryId = selectedStoryId === '__all__' ? '' : selectedStoryId;
  const selectedStory = stories.find(s => s.id === effectiveStoryId);
  const storyCharacterIds = selectedStory?.arcRecords?.map(r => r.characterId) ?? [];

  // Filter location chars by selected story (show all if no story selected)
  const filterLocationChars = (locationChars: LocationData['locationChars']) => {
    if (!effectiveStoryId || storyCharacterIds.length === 0) return locationChars;
    return locationChars.filter(lc => storyCharacterIds.includes(lc.characterId));
  };

  return (
    <div className="h-full flex p-4 md:p-6 gap-4 min-h-0">
      {/* Hidden file input for import */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        onChange={handleImportFile}
        className="hidden"
      />

      {/* World List */}
      <div className="w-64 flex-shrink-0 flex flex-col min-h-0">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold">世界书</h2>
          <div className="flex items-center gap-1">
            <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => { if (selectedWorld) exportWorld(); }}>
              <Download className="h-4 w-4" />
            </Button>
            <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => fileInputRef.current?.click()}>
              <Upload className="h-4 w-4" />
            </Button>
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button size="icon" className="h-8 w-8 bg-mood hover:bg-mood/90 text-white" onClick={() => { setWorldName(''); setWorldDesc(''); }}>
                  <Plus className="h-4 w-4" />
                </Button>
              </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>创建世界书</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-4">
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <label className="text-sm font-medium mb-1 block">名称 *</label>
                    <Input value={worldName} onChange={(e) => setWorldName(e.target.value)} placeholder="世界名称" />
                  </div>
                  <Button variant="outline" size="sm" disabled={generating} onClick={async () => {
                    setGenerating(true);
                    try {
                      const res = await fetch('/api/ai-generate-form', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'world' }) });
                      const data = await res.json();
                      if (data.worldId) {
                        setDialogOpen(false);
                        setWorldName('');
                        setWorldDesc('');
                        await loadWorlds();
                        loadWorldDetail(data.worldId);
                        bumpStoryVersion();
                      }
                    } catch { /* ignore */ }
                    finally { setGenerating(false); }
                  }}>
                    <Sparkles className="h-3 w-3 mr-1" />
                    {generating ? '生成中...' : 'AI 生成'}
                  </Button>
                </div>
                <div>
                  <label className="text-sm font-medium mb-1 block">描述</label>
                  <Textarea value={worldDesc} onChange={(e) => setWorldDesc(e.target.value)} placeholder="世界的描述" rows={3} />
                </div>
                <Button onClick={createWorld} disabled={!worldName} className="w-full bg-mood hover:bg-mood/90 text-white">创建</Button>
              </div>
            </DialogContent>
          </Dialog>
          </div>
        </div>

        <ScrollArea className="flex-1">
          {initialLoading ? (
            <div className="space-y-2">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="glass-card animate-pulse">
                  <div className="flex items-center gap-3">
                    <div className="h-5 w-5 bg-muted/50 rounded" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 bg-muted/50 rounded w-20" />
                      <div className="h-3 bg-muted/30 rounded w-24" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
          <div className="space-y-2">
            {worlds.map(world => (
              <div
                key={world.id}
                onClick={() => { loadWorldDetail(world.id); setActiveTab('entries'); }}
                className={`glass-card cursor-pointer ${selectedWorld?.id === world.id ? 'ring-1 ring-mood' : ''}`}
              >
                <div className="flex items-center gap-3">
                  <BookOpen className="h-5 w-5 text-mood flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <h3 className="font-medium text-sm truncate">{world.name}</h3>
                    <p className="text-xs text-muted-foreground">
                      {world._count?.entries || 0} 条目
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </div>
              </div>
            ))}
            {/* Delete world button at bottom of sidebar */}
            {selectedWorld && (
              <div className="pt-3 border-t border-border mt-3">
                <Button variant="ghost" size="sm" className="w-full text-xs text-destructive hover:text-destructive hover:bg-destructive/10" onClick={() => deleteWorld(selectedWorld.id)}>
                  <Trash2 className="h-3 w-3 mr-1" />
                  删除世界书
                </Button>
              </div>
            )}
          </div>
          )}
        </ScrollArea>
      </div>

      {/* World Detail */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        {selectedWorld ? (
          <>
            {/* World Header */}
            <div className="mb-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold">{selectedWorld.name}</h2>
                  <p className="text-sm text-muted-foreground mt-1">{selectedWorld.description}</p>
                </div>
              </div>
              {stories.length > 0 && (
                <div className="flex items-center gap-2">
                  <label className="text-xs text-muted-foreground whitespace-nowrap">故事筛选:</label>
                  <Select value={selectedStoryId} onValueChange={setSelectedStoryId}>
                    <SelectTrigger className="w-48 h-8 text-xs">
                      <SelectValue placeholder="显示全部角色" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__all__">显示全部角色</SelectItem>
                      {stories.map(story => (
                        <SelectItem key={story.id} value={story.id}>{story.title}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            {/* Tabs */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col min-h-0">
              <TabsList className="mb-3">
                <TabsTrigger value="entries" className="gap-1">
                  <BookOpen className="h-3.5 w-3.5" />
                  世界条目
                </TabsTrigger>
                <TabsTrigger value="locations" className="gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  位置
                </TabsTrigger>
                <TabsTrigger value="comm" className="gap-1">
                  <Radio className="h-3.5 w-3.5" />
                  通信
                </TabsTrigger>
              </TabsList>

              {/* Entries Tab */}
              <TabsContent value="entries" className="flex-1 flex flex-col min-h-0">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-semibold flex items-center gap-2">
                    世界条目
                    <Badge variant="secondary">{selectedWorld.entries?.length || 0}</Badge>
                  </h3>
                  <Button size="sm" onClick={openCreateEntry} className="bg-mood hover:bg-mood/90 text-white">
                    <Plus className="h-4 w-4 mr-1" />
                    添加条目
                  </Button>
                </div>

                <ScrollArea className="flex-1 min-h-0">
                  <div className="space-y-3">
                    <AnimatePresence>
                      {selectedWorld.entries?.map(entry => (
                        <motion.div
                          key={entry.id}
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                          className="glass-card"
                        >
                          <div className="flex items-start gap-3">
                            <GripVertical className="h-4 w-4 text-muted-foreground mt-1 flex-shrink-0 cursor-grab" />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-1">
                                <Badge className={entryTypeColors[entry.type] || ''}>
                                  {entryTypeLabels[entry.type] || entry.type}
                                </Badge>
                                {entry.key && (
                                  <span className="text-xs text-muted-foreground">
                                    触发词: {entry.key}
                                  </span>
                                )}
                                <span className="text-xs text-muted-foreground">
                                  优先级: {entry.priority}
                                </span>
                                <div className="ml-auto flex items-center gap-1">
                                  <Switch checked={entry.enabled} disabled className="scale-75" />
                                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEditEntry(entry)}>
                                    <Pencil className="h-3 w-3" />
                                  </Button>
                                  <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => deleteEntry(entry.id)}>
                                    <Trash2 className="h-3 w-3" />
                                  </Button>
                                </div>
                              </div>
                              <p className="text-sm leading-relaxed">{entry.content}</p>
                            </div>
                          </div>
                        </motion.div>
                      ))}
                    </AnimatePresence>

                    {(!selectedWorld.entries || selectedWorld.entries.length === 0) && (
                      <div className="text-center py-12">
                        <BookOpen className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
                        <p className="text-muted-foreground">暂无世界条目</p>
                        <Button size="sm" onClick={openCreateEntry} className="mt-3 bg-mood hover:bg-mood/90 text-white">
                          添加第一个条目
                        </Button>
                      </div>
                    )}
                  </div>
                </ScrollArea>
              </TabsContent>

              {/* Locations Tab */}
              <TabsContent value="locations" className="mt-0 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-medium">位置列表</h3>
                  <Button size="sm" variant="outline" onClick={openCreateLocation} className="h-7 text-xs">
                    <Plus className="h-3 w-3 mr-1" /> 添加位置
                  </Button>
                </div>
                {locations.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-8">暂无位置</p>
                ) : (
                  <div className="space-y-2">
                    {locations.map(loc => (
                      <div key={loc.id} className="p-3 rounded-lg bg-muted/30">
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-2">
                            <MapPin className="h-4 w-4 text-muted-foreground" />
                            <div>
                              <p className="text-sm font-medium">{loc.name}</p>
                              {loc.description && <p className="text-xs text-muted-foreground">{loc.description}</p>}
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <Button size="sm" variant="ghost" className="h-6 w-6 p-0" onClick={() => openEditLocation(loc)}>
                              <Pencil className="h-3 w-3" />
                            </Button>
                            <Button size="sm" variant="ghost" className="h-6 w-6 p-0 text-destructive" onClick={() => deleteLocation(loc.id)}>
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        </div>
                        {filterLocationChars(loc.locationChars).length > 0 && (
                          <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                            <Users className="h-3 w-3 text-muted-foreground" />
                            <span className="text-xs text-muted-foreground">在场:</span>
                            {filterLocationChars(loc.locationChars).map(lc => (
                              <span key={lc.characterId} className="text-xs bg-secondary px-1.5 py-0.5 rounded">
                                {lc.character.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>

              {/* Communication Methods Tab */}
              <TabsContent value="comm" className="mt-0 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-medium">通信方式</h3>
                  <Button size="sm" variant="outline" onClick={openCreateComm} className="h-7 text-xs">
                    <Plus className="h-3 w-3 mr-1" /> 添加
                  </Button>
                </div>
                {commMethods.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-8">暂无通信方式</p>
                ) : (
                  <div className="space-y-2">
                    {commMethods.map(m => (
                      <div key={m.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
                        <div className="flex items-center gap-2">
                          <Radio className="h-4 w-4 text-muted-foreground" />
                          <div>
                            <p className="text-sm font-medium">{m.name}</p>
                            {m.description && <p className="text-xs text-muted-foreground">{m.description}</p>}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <Button size="sm" variant="ghost" className="h-6 w-6 p-0" onClick={() => openEditComm(m)}>
                            <Pencil className="h-3 w-3" />
                          </Button>
                          <Button size="sm" variant="ghost" className="h-6 w-6 p-0 text-destructive" onClick={() => deleteComm(m.id)}>
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>
            </Tabs>

            {/* Entry Dialog */}
            <Dialog open={entryDialogOpen} onOpenChange={setEntryDialogOpen}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{editingEntry ? '编辑条目' : '添加条目'}</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 pt-4">
                  <div>
                    <label className="text-sm font-medium mb-1 block">类型</label>
                    <div className="flex gap-2 flex-wrap">
                      {Object.entries(entryTypeLabels).map(([key, label]) => (
                        <Badge
                          key={key}
                          className={`cursor-pointer ${entryType === key ? entryTypeColors[key] : 'opacity-50'}`}
                          onClick={() => setEntryType(key)}
                        >
                          {label}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1 block">触发关键词 (留空则始终注入)</label>
                    <Input value={entryKey} onChange={(e) => setEntryKey(e.target.value)} placeholder="魔法,法术 (逗号分隔)" />
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1 block">内容 *</label>
                    <Textarea value={entryContent} onChange={(e) => setEntryContent(e.target.value)} placeholder="世界设定的内容" rows={4} />
                  </div>
                  <div className="flex gap-4">
                    <div className="flex-1">
                      <label className="text-sm font-medium mb-1 block">优先级</label>
                      <Input type="number" value={entryPriority} onChange={(e) => setEntryPriority(Number(e.target.value))} />
                    </div>
                    <div className="flex items-end gap-2 pb-1">
                      <Switch checked={entryEnabled} onCheckedChange={setEntryEnabled} />
                      <label className="text-sm">启用</label>
                    </div>
                  </div>
                  <Button onClick={saveEntry} disabled={!entryContent} className="w-full bg-mood hover:bg-mood/90 text-white">
                    {editingEntry ? '保存' : '添加'}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>

            {/* Location Dialog */}
            <Dialog open={locationDialogOpen} onOpenChange={setLocationDialogOpen}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{editingLocation ? '编辑位置' : '添加位置'}</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 pt-4">
                  <div>
                    <label className="text-xs text-muted-foreground">位置名称</label>
                    <Input value={locName} onChange={e => setLocName(e.target.value)} placeholder="如：旅人酒馆" />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">位置描述</label>
                    <Textarea value={locDesc} onChange={e => setLocDesc(e.target.value)} placeholder="描述这个地点..." rows={3} />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => setLocationDialogOpen(false)}>取消</Button>
                    <Button onClick={saveLocation} className="bg-mood hover:bg-mood/90 text-white">保存</Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>

            {/* Communication Method Dialog */}
            <Dialog open={commDialogOpen} onOpenChange={setCommDialogOpen}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{editingComm ? '编辑通信方式' : '添加通信方式'}</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 pt-4">
                  <div>
                    <label className="text-xs text-muted-foreground">名称</label>
                    <Input value={commName} onChange={e => setCommName(e.target.value)} placeholder="如：魔法传音、飞鸽传书" />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">描述</label>
                    <Textarea value={commDesc} onChange={e => setCommDesc(e.target.value)} placeholder="描述这种通信方式..." rows={3} />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => setCommDialogOpen(false)}>取消</Button>
                    <Button onClick={saveComm} className="bg-mood hover:bg-mood/90 text-white">保存</Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <BookOpen className="h-16 w-16 text-muted-foreground/30 mx-auto mb-4" />
              <h3 className="text-lg font-medium mb-2">选择一个世界书</h3>
              <p className="text-sm text-muted-foreground">从左侧选择或创建新的世界书</p>
            </div>
          </div>
        )}
      </div>

    </div>
  );
}
