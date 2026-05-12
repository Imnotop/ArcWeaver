'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Drama, Trash2, BookOpen, Users, Clock, Loader2, ChevronRight, Sparkles, Save, UserPlus, UserMinus, Download, Upload } from 'lucide-react';
import { EVENT_TYPE_LABELS } from '@/lib/constants';
import { useAppStore } from '@/stores/app-store';

interface Story {
  id: string;
  worldId: string;
  title: string;
  synopsis: string;
  mainPlot: string;
  sidePlots: Array<{ id: string; title: string; description: string; status: string }>;
  events: Array<{ id: string; description: string; type: string; timestamp: string }>;
  arcRecords: Array<{ characterId: string; arcDescription: string; currentStage: string; development: string; character: { name: string; id: string } }>;
  world?: { name: string; id: string };
}

interface WorldCharacter {
  id: string;
  name: string;
  description?: string;
}

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: string }> = {
  not_triggered: { label: '未触发', color: 'bg-gray-500/20 text-gray-400 border-gray-500/30', icon: '⏳' },
  active: { label: '进行中', color: 'bg-green-500/20 text-green-400 border-green-500/30', icon: '⚡' },
  completed: { label: '已完成', color: 'bg-blue-500/20 text-blue-400 border-blue-500/30', icon: '✅' },
  failed: { label: '失败', color: 'bg-red-500/20 text-red-400 border-red-500/30', icon: '❌' },
};

export function StoriesView() {
  const [stories, setStories] = useState<Story[]>([]);
  const [selectedStory, setSelectedStory] = useState<Story | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [worlds, setWorlds] = useState<Array<{ id: string; name: string }>>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const [formTitle, setFormTitle] = useState('');
  const [formWorldId, setFormWorldId] = useState('');

  // Edit state for story sections
  const [editSynopsis, setEditSynopsis] = useState('');
  const [editMainPlot, setEditMainPlot] = useState('');
  const [editSidePlots, setEditSidePlots] = useState<Array<{ title: string; description: string; status: string }>>([]);
  const [savingSynopsis, setSavingSynopsis] = useState(false);
  const [savingMainPlot, setSavingMainPlot] = useState(false);
  const [savingSidePlots, setSavingSidePlots] = useState(false);

  // Dirty state to track unsaved changes
  const [synopsisDirty, setSynopsisDirty] = useState(false);
  const [mainPlotDirty, setMainPlotDirty] = useState(false);
  const [sidePlotsDirty, setSidePlotsDirty] = useState(false);

  // Character management state
  const [addCharDialogOpen, setAddCharDialogOpen] = useState(false);
  const [worldCharacters, setWorldCharacters] = useState<WorldCharacter[]>([]);
  const [addingChar, setAddingChar] = useState(false);
  const [removingCharId, setRemovingCharId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const { storyVersion, bumpStoryVersion, bumpCharacterVersion } = useAppStore();

  const syncEditState = useCallback((story: Story) => {
    setEditSynopsis(story.synopsis || '');
    setEditMainPlot(story.mainPlot || '');
    setEditSidePlots((story.sidePlots || []).map(p => ({
      title: p.title,
      description: p.description,
      status: p.status,
    })));
    setSynopsisDirty(false);
    setMainPlotDirty(false);
    setSidePlotsDirty(false);
  }, []);

  const loadStories = useCallback(async () => {
    const res = await fetch('/api/stories');
    const data = await res.json();
    setStories(data);
    return data;
  }, []);

  const loadStoryDetail = useCallback(async (id: string) => {
    const res = await fetch(`/api/stories/${id}`);
    const data = await res.json();
    setSelectedStory(data);
    syncEditState(data);
  }, [syncEditState]);

  useEffect(() => {
    (async () => {
      const [data] = await Promise.all([
        loadStories(),
        fetch('/api/worlds').then(r => r.json()).then(setWorlds).catch(console.error),
      ]);
      if (data && data.length > 0) {
        setSelectedStory(data[0]);
        syncEditState(data[0]);
      }
      setInitialLoading(false);
    })();
  }, [loadStories, syncEditState]);

  // Refresh stories when storyVersion changes (e.g., after world book creation)
  useEffect(() => {
    if (storyVersion > 0) {
      loadStories();
      fetch('/api/worlds').then(r => r.json()).then(setWorlds).catch(console.error);
    }
  }, [storyVersion, loadStories]);

  // Load world characters when add char dialog opens
  useEffect(() => {
    if (!addCharDialogOpen || !selectedStory?.worldId) return;
    (async () => {
      try {
        const res = await fetch(`/api/worlds/${selectedStory.worldId}/characters`);
        const data = await res.json();
        setWorldCharacters(data);
      } catch (err) {
        console.error('Failed to load world characters:', err);
      }
    })();
  }, [addCharDialogOpen, selectedStory?.worldId]);

  const deleteStory = async (id: string) => {
    await fetch(`/api/stories/${id}`, { method: 'DELETE' });
    if (selectedStory?.id === id) setSelectedStory(null);
    loadStories();
  };

  // Save synopsis
  const saveSynopsis = async () => {
    if (!selectedStory) return;
    setSavingSynopsis(true);
    try {
      await fetch(`/api/stories/${selectedStory.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ synopsis: editSynopsis }),
      });
      await loadStoryDetail(selectedStory.id);
      setSynopsisDirty(false);
    } finally {
      setSavingSynopsis(false);
    }
  };

  // Save main plot
  const saveMainPlot = async () => {
    if (!selectedStory) return;
    setSavingMainPlot(true);
    try {
      await fetch(`/api/stories/${selectedStory.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mainPlot: editMainPlot }),
      });
      await loadStoryDetail(selectedStory.id);
      setMainPlotDirty(false);
    } finally {
      setSavingMainPlot(false);
    }
  };

  // Save side plots
  const saveSidePlots = async () => {
    if (!selectedStory) return;
    setSavingSidePlots(true);
    try {
      await fetch(`/api/stories/${selectedStory.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sidePlots: editSidePlots }),
      });
      await loadStoryDetail(selectedStory.id);
      setSidePlotsDirty(false);
    } finally {
      setSavingSidePlots(false);
    }
  };

  // Add character to story
  const addCharacterToStory = async (characterId: string) => {
    if (!selectedStory) return;
    setAddingChar(true);
    try {
      await fetch(`/api/stories/${selectedStory.id}/character-arcs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ characterId }),
      });
      await loadStoryDetail(selectedStory.id);
      setAddCharDialogOpen(false);
    } finally {
      setAddingChar(false);
    }
  };

  // Remove character from story
  const removeCharacterFromStory = async (characterId: string) => {
    if (!selectedStory) return;
    setRemovingCharId(characterId);
    try {
      await fetch(`/api/stories/${selectedStory.id}/character-arcs?characterId=${characterId}`, {
        method: 'DELETE',
      });
      await loadStoryDetail(selectedStory.id);
    } finally {
      setRemovingCharId(null);
    }
  };

  // Export story as JSON
  const exportStory = () => {
    if (!selectedStory) return;
    const exportData = {
      title: selectedStory.title,
      synopsis: selectedStory.synopsis,
      mainPlot: selectedStory.mainPlot,
      sidePlots: selectedStory.sidePlots || [],
      events: selectedStory.events || [],
      arcRecords: selectedStory.arcRecords || [],
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedStory.title.replace(/[^a-zA-Z0-9一-鿿]/g, '_')}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Import story from JSON
  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const data = JSON.parse(text);

      if (!data.title) {
        alert('导入失败: 剧情标题为必填项');
        return;
      }

      const storyData = {
        title: data.title,
        synopsis: data.synopsis || '',
        mainPlot: data.mainPlot || '',
        sidePlots: Array.isArray(data.sidePlots) ? data.sidePlots : [],
        events: Array.isArray(data.events) ? data.events : [],
        arcRecords: Array.isArray(data.arcRecords) ? data.arcRecords : [],
      };

      await fetch('/api/stories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(storyData),
      });

      await loadStories();
    } catch {
      alert('导入失败: 无效的JSON文件');
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Characters in this story's world that don't have arcs yet
  const arcCharacterIds = new Set(selectedStory?.arcRecords?.map(a => a.characterId) || []);
  const availableCharacters = worldCharacters.filter(c => !arcCharacterIds.has(c.id));

  return (
    <div className="h-full flex p-4 md:p-6 gap-4 overflow-hidden">
      {/* Hidden file input for import */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        onChange={handleImportFile}
        className="hidden"
      />

      {/* Story List */}
      <div className="w-64 flex-shrink-0 flex flex-col h-full">
        <div className="flex items-center justify-between mb-4 shrink-0">
          <h2 className="text-lg font-bold">剧情管理</h2>
          <div className="flex items-center gap-2">
            <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => fileInputRef.current?.click()}>
              <Upload className="h-4 w-4" />
            </Button>
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button size="icon" className="h-8 w-8 bg-mood hover:bg-mood/90 text-white" onClick={() => { setFormTitle(''); setFormWorldId(''); }}>
                  <Plus className="h-4 w-4" />
                </Button>
              </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>创建剧情</DialogTitle></DialogHeader>
              <div className="space-y-4 pt-4">
                <div className="flex items-end gap-2">
                  <div className="flex-1"><label className="text-sm font-medium mb-1 block">标题 *</label><Input value={formTitle} onChange={(e) => setFormTitle(e.target.value)} placeholder="剧情标题" /></div>
                  <Button variant="outline" size="sm" disabled={generating || !formWorldId} onClick={async () => {
                    if (!formWorldId) return;
                    setGenerating(true);
                    try {
                      const res = await fetch('/api/ai-generate-form', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'story', worldId: formWorldId }) });
                      const data = await res.json();
                      if (data.storyId) {
                        setDialogOpen(false);
                        await loadStories();
                        await loadStoryDetail(data.storyId);
                        bumpStoryVersion();
                        bumpCharacterVersion();
                        fetch('/api/ai-round-analysis', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ worldId: formWorldId }) }).catch(() => {});
                      }
                    } catch { /* ignore */ }
                    finally { setGenerating(false); }
                  }}>
                    <Sparkles className="h-3 w-3 mr-1" />
                    {generating ? '生成中...' : 'AI 生成'}
                  </Button>
                </div>
                <div>
                  <label className="text-sm font-medium mb-1 block">关联世界</label>
                  <select value={formWorldId} onChange={(e) => setFormWorldId(e.target.value)} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                    <option value="">选择世界</option>
                    {worlds.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select>
                  <p className="text-xs text-muted-foreground mt-1">选择世界后可使用 AI 一键生成</p>
                </div>
              </div>
            </DialogContent>
          </Dialog>
          </div>
        </div>
        <ScrollArea className="flex-1 min-h-0">
          {initialLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map(i => (
                <div key={i} className="glass-card animate-pulse">
                  <div className="h-4 bg-muted/30 rounded w-3/4 mb-2" />
                  <div className="h-3 bg-muted/20 rounded w-full mb-1" />
                  <div className="h-3 bg-muted/20 rounded w-2/3" />
                </div>
              ))}
            </div>
          ) : (
          <div className="space-y-2">
            {stories.map(story => (
              <div key={story.id} onClick={() => loadStoryDetail(story.id)}
                className={`glass-card cursor-pointer ${selectedStory?.id === story.id ? 'ring-1 ring-mood' : ''}`}>
                <h3 className="font-medium text-sm">{story.title}</h3>
                <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{story.synopsis || '暂无概要'}</p>
                <div className="flex gap-2 mt-2">
                  {story.sidePlots?.length > 0 && <Badge variant="secondary" className="text-[10px]">{story.sidePlots.length} 支线</Badge>}
                  {story.events?.length > 0 && <Badge variant="secondary" className="text-[10px]">{story.events.length} 事件</Badge>}
                </div>
              </div>
            ))}
          </div>
          )}
        </ScrollArea>
      </div>

      {/* Story Detail */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {initialLoading ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="space-y-3 text-center">
              <Loader2 className="h-8 w-8 text-mood animate-spin mx-auto" />
              <p className="text-sm text-muted-foreground">加载剧情数据...</p>
            </div>
          </div>
        ) : selectedStory ? (
          <ScrollArea className="flex-1 h-full">
            <div className="space-y-6 pb-6">
              {/* Header */}
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-2xl font-bold">{selectedStory.title}</h2>
                  {selectedStory.world && <p className="text-sm text-muted-foreground mt-1">世界: {selectedStory.world.name}</p>}
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <Button size="sm" variant="outline" onClick={exportStory}>
                    <Download className="h-3 w-3 mr-1" />
                    导出
                  </Button>
                  <Button size="sm" variant="outline" onClick={async () => {
                    if (!selectedStory) return;
                    setGenerating(true);
                    try {
                      const res = await fetch('/api/ai-story-analysis', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ worldId: selectedStory.worldId }) });
                      if (res.ok) {
                        await loadStoryDetail(selectedStory.id);
                      }
                    } catch { /* ignore */ }
                    finally { setGenerating(false); }
                  }} disabled={generating}>
                    <Sparkles className="h-3 w-3 mr-1" />
                    {generating ? '梳理中...' : 'AI 梳理'}
                  </Button>
                  <Button variant="destructive" size="sm" onClick={() => deleteStory(selectedStory.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {/* Synopsis - Editable */}
              <div className="glass-card">
                <h3 className="font-semibold mb-2 flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-mood" /> 剧情进展
                </h3>
                <Textarea
                  value={editSynopsis}
                  onChange={(e) => {
                    setEditSynopsis(e.target.value);
                    setSynopsisDirty(true);
                  }}
                  placeholder="输入剧情概要..."
                  rows={3}
                  className="mb-2"
                />
                {synopsisDirty && (
                  <div className="flex justify-end">
                    <Button size="sm" onClick={saveSynopsis} disabled={savingSynopsis} className="bg-mood hover:bg-mood/90 text-white">
                      <Save className="h-3 w-3 mr-1" />
                      {savingSynopsis ? '保存中...' : '保存'}
                    </Button>
                  </div>
                )}
              </div>

              {/* Main Plot - Editable */}
              <div className="glass-card ring-1 ring-mood/20">
                <h3 className="font-semibold mb-2 flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-mood" /> 主线剧情
                </h3>
                <Textarea
                  value={editMainPlot}
                  onChange={(e) => {
                    setEditMainPlot(e.target.value);
                    setMainPlotDirty(true);
                  }}
                  placeholder="输入主线剧情..."
                  rows={5}
                  className="mb-2"
                />
                {mainPlotDirty && (
                  <div className="flex justify-end">
                    <Button size="sm" onClick={saveMainPlot} disabled={savingMainPlot} className="bg-mood hover:bg-mood/90 text-white">
                      <Save className="h-3 w-3 mr-1" />
                      {savingMainPlot ? '保存中...' : '保存'}
                    </Button>
                  </div>
                )}
              </div>

              {/* Side Plots - Editable */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-semibold flex items-center gap-2">
                    <Drama className="h-4 w-4 text-mood" /> 支线剧情
                  </h3>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => {
                      setEditSidePlots([...editSidePlots, { title: '', description: '', status: 'not_triggered' }]);
                      setSidePlotsDirty(true);
                    }}>
                      <Plus className="h-3 w-3 mr-1" />
                      添加支线
                    </Button>
                    {sidePlotsDirty && (
                      <Button size="sm" onClick={saveSidePlots} disabled={savingSidePlots} className="bg-mood hover:bg-mood/90 text-white">
                        <Save className="h-3 w-3 mr-1" />
                        {savingSidePlots ? '保存中...' : '保存支线'}
                      </Button>
                    )}
                  </div>
                </div>
                <div className="space-y-3">
                  {editSidePlots.map((plot, idx) => {
                    const sc = STATUS_CONFIG[plot.status] || STATUS_CONFIG.not_triggered;
                    return (
                      <div key={idx} className="glass-card">
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2 flex-1">
                            <span className="text-lg">{sc.icon}</span>
                            <Input
                              value={plot.title}
                              onChange={(e) => {
                                const updated = [...editSidePlots];
                                updated[idx] = { ...updated[idx], title: e.target.value };
                                setEditSidePlots(updated);
                                setSidePlotsDirty(true);
                              }}
                              placeholder="支线标题"
                              className="flex-1"
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <Select
                              value={plot.status}
                              onValueChange={(v) => {
                                const updated = [...editSidePlots];
                                updated[idx] = { ...updated[idx], status: v };
                                setEditSidePlots(updated);
                                setSidePlotsDirty(true);
                              }}
                            >
                              <SelectTrigger className="w-32" size="sm">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {Object.entries(STATUS_CONFIG).map(([key, val]) => (
                                  <SelectItem key={key} value={key}>{val.icon} {val.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-destructive"
                              onClick={() => {
                                const updated = editSidePlots.filter((_, i) => i !== idx);
                                setEditSidePlots(updated);
                                setSidePlotsDirty(true);
                              }}
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        </div>
                        <Textarea
                          value={plot.description}
                          onChange={(e) => {
                            const updated = [...editSidePlots];
                            updated[idx] = { ...updated[idx], description: e.target.value };
                            setEditSidePlots(updated);
                            setSidePlotsDirty(true);
                          }}
                          placeholder="支线描述..."
                          rows={2}
                        />
                      </div>
                    );
                  })}
                  {editSidePlots.length === 0 && (
                    <p className="text-sm text-muted-foreground text-center py-4">暂无支线剧情，点击上方按钮添加</p>
                  )}
                </div>
              </div>

              {/* Character Arcs with Management */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-semibold flex items-center gap-2">
                    <Users className="h-4 w-4 text-mood" /> 角色发展弧
                  </h3>
                  <Dialog open={addCharDialogOpen} onOpenChange={setAddCharDialogOpen}>
                    <DialogTrigger asChild>
                      <Button size="sm" variant="outline">
                        <UserPlus className="h-3 w-3 mr-1" />
                        添加角色
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>添加角色到剧情</DialogTitle>
                      </DialogHeader>
                      <div className="pt-4">
                        {availableCharacters.length > 0 ? (
                          <div className="space-y-2 max-h-64 overflow-y-auto">
                            {availableCharacters.map(char => (
                              <div key={char.id} className="flex items-center justify-between p-2 rounded-md hover:bg-accent">
                                <div className="flex items-center gap-2">
                                  <div className="w-8 h-8 rounded-full bg-mood/20 flex items-center justify-center text-sm font-bold text-mood">
                                    {char.name.charAt(0)}
                                  </div>
                                  <div>
                                    <p className="text-sm font-medium">{char.name}</p>
                                    {char.description && <p className="text-xs text-muted-foreground line-clamp-1">{char.description}</p>}
                                  </div>
                                </div>
                                <Button
                                  size="sm"
                                  onClick={() => addCharacterToStory(char.id)}
                                  disabled={addingChar}
                                  className="bg-mood hover:bg-mood/90 text-white"
                                >
                                  {addingChar ? '添加中...' : '添加'}
                                </Button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-sm text-muted-foreground text-center py-8">
                            {selectedStory.worldId ? '该世界下的所有角色都已添加到此剧情中' : '暂无可添加的角色'}
                          </p>
                        )}
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
                {selectedStory.arcRecords && selectedStory.arcRecords.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {selectedStory.arcRecords.map((arc, idx) => {
                      const devHistory: string[] = (() => {
                        try { return JSON.parse(arc.development || '[]'); } catch { return []; }
                      })();
                      return (
                        <div key={idx} className="glass-card relative group">
                          <div className="flex items-center gap-2 mb-2">
                            <div className="w-8 h-8 rounded-full bg-mood/20 flex items-center justify-center text-sm font-bold text-mood">
                              {arc.character?.name?.charAt(0) || '?'}
                            </div>
                            <div className="flex-1">
                              <div className="font-medium text-sm">{arc.character?.name || '角色'}</div>
                              <Badge variant="secondary" className="text-[10px] mt-0.5">
                                {arc.currentStage || '初始阶段'}
                              </Badge>
                            </div>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-destructive opacity-0 group-hover:opacity-100 transition-opacity"
                              onClick={() => removeCharacterFromStory(arc.characterId)}
                              disabled={removingCharId === arc.characterId}
                            >
                              {removingCharId === arc.characterId ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <UserMinus className="h-3 w-3" />
                              )}
                            </Button>
                          </div>
                          <p className="text-xs text-muted-foreground leading-relaxed">{arc.arcDescription}</p>
                          {devHistory.length > 0 && (
                            <div className="mt-2 pt-2 border-t border-border/50 space-y-1">
                              <p className="text-[10px] text-muted-foreground font-medium">发展历程:</p>
                              {devHistory.map((d, i) => (
                                <div key={i} className="flex items-start gap-1.5 text-[10px] text-muted-foreground/80">
                                  <ChevronRight className="h-2.5 w-2.5 mt-0.5 shrink-0 text-mood/60" />
                                  <span>{d}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="glass-card text-center py-8">
                    <Users className="h-8 w-8 text-muted-foreground/30 mx-auto mb-2" />
                    <p className="text-sm text-muted-foreground">暂无角色发展弧</p>
                    <p className="text-xs text-muted-foreground mt-1">点击上方按钮添加角色</p>
                  </div>
                )}
              </div>

              {/* Timeline Events */}
              {selectedStory.events && selectedStory.events.length > 0 && (
                <div>
                  <h3 className="font-semibold mb-3 flex items-center gap-2">
                    <Clock className="h-4 w-4 text-mood" /> 事件时间线
                  </h3>
                  <div className="relative pl-6 space-y-3">
                    <div className="absolute left-2 top-0 bottom-0 w-px bg-border" />
                    {[...selectedStory.events].reverse().map((event, idx) => {
                      const evtType = EVENT_TYPE_LABELS[event.type] || EVENT_TYPE_LABELS.world_event;
                      return (
                        <div key={idx} className="relative">
                          <div className="absolute -left-4 top-1.5 w-2 h-2 rounded-full bg-mood" />
                          <div className="glass-card py-2 px-3">
                            <div className="flex items-center gap-2 mb-1">
                              <span className={`text-[10px] ${evtType.color}`}>●</span>
                              <Badge variant="secondary" className="text-[10px]">{evtType.label}</Badge>
                              {event.timestamp && (
                                <span className="text-[10px] text-muted-foreground ml-auto">
                                  {new Date(event.timestamp).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                </span>
                              )}
                            </div>
                            <p className="text-sm leading-relaxed">{event.description}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Empty State */}
              {!editMainPlot && editSidePlots.length === 0 && !editSynopsis && (
                <div className="text-center py-12">
                  <BookOpen className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
                  <p className="text-muted-foreground mb-3">剧情还没有内容</p>
                  <p className="text-sm text-muted-foreground">在上方的文本框中输入剧情内容并保存</p>
                </div>
              )}
            </div>
          </ScrollArea>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <Drama className="h-16 w-16 text-muted-foreground/30 mx-auto mb-4" />
              <h3 className="text-lg font-medium mb-2">选择一个剧情</h3>
              <p className="text-sm text-muted-foreground">从左侧选择或创建新的剧情</p>
            </div>
          </div>
        )}
      </div>

    </div>
  );
}
