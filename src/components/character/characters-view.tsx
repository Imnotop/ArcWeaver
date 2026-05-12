'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Search, Grid3X3, List, Pencil, Trash2, UserCircle, Download, Upload, ChevronDown, BookOpen } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAppStore } from '@/stores/app-store';

interface Character {
  id: string;
  name: string;
  avatar: string | null;
  description: string;
  personality: string;
  backstory: string;
  systemPrompt: string;
  voiceId: string;
  tags: string[];
  createdAt: string;
}

interface Story {
  id: string;
  title: string;
  description?: string;
  worldId?: string;
  arcRecords?: StoryArcRecord[];
}

interface StoryArcRecord {
  characterId?: string;
  character?: { id: string; name: string };
  [key: string]: unknown;
}

export function CharactersView() {
  const [characters, setCharacters] = useState<Character[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [editingChar, setEditingChar] = useState<Character | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [stories, setStories] = useState<Story[]>([]);
  const [selectedStoryId, setSelectedStoryId] = useState<string>('');
  const [storyCharacterIds, setStoryCharacterIds] = useState<Set<string>>(new Set());
  const { setCurrentView, setCurrentSessionId, characterVersion, bumpCharacterVersion } = useAppStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Form state
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formPersonality, setFormPersonality] = useState('');
  const [formBackstory, setFormBackstory] = useState('');
  const [formSystemPrompt, setFormSystemPrompt] = useState('');
  const [formTags, setFormTags] = useState('');
  const [formStoryId, setFormStoryId] = useState('');

  const fetchCharacters = useCallback(async (searchVal: string = '') => {
    try {
      const res = await fetch(`/api/characters?search=${searchVal}`);
      const data = await res.json();
      setCharacters(data);
    } catch (err) {
      console.error('Failed to fetch characters:', err);
    } finally {
      setInitialLoading(false);
    }
  }, []);

  const fetchStories = useCallback(async () => {
    try {
      const res = await fetch('/api/stories');
      const data = await res.json();
      setStories(data);
    } catch (err) {
      console.error('Failed to fetch stories:', err);
    }
  }, []);

  const fetchStoryCharacters = useCallback(async (storyId: string) => {
    try {
      const res = await fetch(`/api/stories/${storyId}`);
      const data = await res.json();
      const ids = new Set<string>(
        (data.arcRecords || [])
          .map((r: StoryArcRecord) => r.characterId || r.character?.id)
          .filter(Boolean)
      );
      setStoryCharacterIds(ids);
    } catch (err) {
      console.error('Failed to fetch story characters:', err);
      setStoryCharacterIds(new Set());
    }
  }, []);

  useEffect(() => {
    fetchCharacters(search);
  }, [search, fetchCharacters]);

  // Refresh characters when AI creates new characters (e.g., from story generation)
  useEffect(() => {
    if (characterVersion > 0) fetchCharacters(search);
  }, [characterVersion, fetchCharacters, search]);

  // Fetch stories on mount
  useEffect(() => {
    fetchStories();
  }, [fetchStories]);

  // When a story is selected, fetch its character ids
  useEffect(() => {
    if (selectedStoryId) {
      fetchStoryCharacters(selectedStoryId);
    } else {
      setStoryCharacterIds(new Set());
    }
  }, [selectedStoryId, fetchStoryCharacters]);

  const openCreateDialog = () => {
    setEditingChar(null);
    setFormName('');
    setFormDescription('');
    setFormPersonality('');
    setFormBackstory('');
    setFormSystemPrompt('');
    setFormTags('');
    setFormStoryId(selectedStoryId || '');
    setDialogOpen(true);
  };

  const openEditDialog = (char: Character) => {
    setEditingChar(char);
    setFormName(char.name);
    setFormDescription(char.description);
    setFormPersonality(char.personality);
    setFormBackstory(char.backstory);
    setFormSystemPrompt(char.systemPrompt);
    setFormTags(char.tags?.join(', ') || '');
    setDialogOpen(true);
  };

  const saveCharacter = async () => {
    const tags = formTags.split(',').map(t => t.trim()).filter(Boolean);
    const data = {
      name: formName,
      description: formDescription,
      personality: formPersonality,
      backstory: formBackstory,
      systemPrompt: formSystemPrompt,
      tags,
    };

    if (editingChar) {
      await fetch(`/api/characters/${editingChar.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
    } else {
      const res = await fetch('/api/characters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const newChar = await res.json();

      // Create CharacterArc linking to the selected story
      if (formStoryId && newChar.id) {
        await fetch(`/api/stories/${formStoryId}/character-arcs`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ characterId: newChar.id }),
        });
      }
    }

    setDialogOpen(false);
    fetchCharacters(search);
    fetchStories();
    bumpCharacterVersion();
    if (formStoryId) fetchStoryCharacters(formStoryId);
  };

  const deleteCharacter = async (id: string) => {
    await fetch(`/api/characters/${id}`, { method: 'DELETE' });
    fetchCharacters(search);
    bumpCharacterVersion();
  };

  const startChat = async (char: Character) => {
    try {
      const worldsData = await fetch('/api/worlds').then(r => r.json());
      const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `与${char.name}的对话`,
          characterId: char.id,
          worldId: worldsData[0]?.id || null,
        })
      });
      if (!res.ok) {
        console.error('Failed to create/find session:', res.status, await res.text());
        return;
      }
      const session = await res.json();
      setCurrentSessionId(session.id);
      setCurrentView('chat');
    } catch (err) {
      console.error('Failed to start chat:', err);
    }
  };

  // Export character as JSON
  const exportCharacter = (char: Character, e: React.MouseEvent) => {
    e.stopPropagation();
    const exportData = {
      name: char.name,
      description: char.description,
      personality: char.personality,
      backstory: char.backstory,
      systemPrompt: char.systemPrompt,
      tags: char.tags || [],
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${char.name.replace(/[^a-zA-Z0-9一-鿿]/g, '_')}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Import character from JSON
  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const data = JSON.parse(text);

      if (!data.name) {
        alert('导入失败: 角色名称为必填项');
        return;
      }

      const charData = {
        name: data.name,
        description: data.description || '',
        personality: data.personality || '',
        backstory: data.backstory || '',
        systemPrompt: data.systemPrompt || '',
        tags: Array.isArray(data.tags) ? data.tags : [],
      };

      await fetch('/api/characters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(charData),
      });

      fetchCharacters(search);
      bumpCharacterVersion();
    } catch {
      alert('导入失败: 无效的JSON文件');
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Build story→character map for grouping
  const getCharactersByStory = () => {
    const grouped: Array<{ story: Story | null; chars: Character[] }> = [];

    // Characters in each story
    for (const story of stories) {
      const charIds = new Set(
        (story.arcRecords || [])
          .map((r: StoryArcRecord) => r.characterId || r.character?.id)
          .filter(Boolean)
      );
      const chars = filteredCharacters.filter(c => charIds.has(c.id));
      if (chars.length > 0) {
        grouped.push({ story, chars });
      }
    }

    // Characters not in any story
    const allStoryCharIds = new Set(
      stories.flatMap(s =>
        (s.arcRecords || [])
          .map((r: StoryArcRecord) => r.characterId || r.character?.id)
          .filter(Boolean)
      )
    );
    const unassigned = filteredCharacters.filter(c => !allStoryCharIds.has(c.id));
    if (unassigned.length > 0) {
      grouped.push({ story: null, chars: unassigned });
    }

    return grouped;
  };

  const renderCharacterCard = (char: Character, idx: number) => (
    <motion.div
      key={char.id}
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.2, delay: idx * 0.03 }}
      className="glass-card cursor-pointer group"
      onClick={() => startChat(char)}
    >
      <div className="flex items-start gap-3">
        <div className="w-12 h-12 rounded-xl bg-mood/20 flex items-center justify-center text-lg font-bold text-mood flex-shrink-0">
          {char.name.charAt(0)}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-sm truncate">{char.name}</h3>
          <p className="text-xs text-muted-foreground line-clamp-2 mt-1">{char.description || '暂无描述'}</p>
        </div>
      </div>
      {char.tags && char.tags.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-3">
          {char.tags.slice(0, 3).map(tag => (
            <Badge key={tag} variant="secondary" className="text-[10px] px-1.5 py-0">
              {tag}
            </Badge>
          ))}
        </div>
      )}
      <div className="flex gap-1 mt-3 opacity-0 group-hover:opacity-100 transition-opacity">
        <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={(e) => { e.stopPropagation(); openEditDialog(char); }}>
          <Pencil className="h-3 w-3 mr-1" />
          编辑
        </Button>
        <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={(e) => exportCharacter(char, e)}>
          <Download className="h-3 w-3 mr-1" />
          导出
        </Button>
        <Button variant="ghost" size="sm" className="h-7 text-xs text-destructive hover:text-destructive" onClick={(e) => { e.stopPropagation(); deleteCharacter(char.id); }}>
          <Trash2 className="h-3 w-3 mr-1" />
          删除
        </Button>
      </div>
    </motion.div>
  );

  const renderCharacterListItem = (char: Character) => (
    <div
      key={char.id}
      className="glass-card flex items-center gap-4 cursor-pointer group"
      onClick={() => startChat(char)}
    >
      <div className="w-10 h-10 rounded-lg bg-mood/20 flex items-center justify-center text-sm font-bold text-mood flex-shrink-0">
        {char.name.charAt(0)}
      </div>
      <div className="flex-1 min-w-0">
        <h3 className="font-medium text-sm">{char.name}</h3>
        <p className="text-xs text-muted-foreground truncate">{char.personality || char.description || '暂无描述'}</p>
      </div>
      <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={(e) => { e.stopPropagation(); openEditDialog(char); }}>
          <Pencil className="h-3 w-3" />
        </Button>
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={(e) => exportCharacter(char, e)}>
          <Download className="h-3 w-3" />
        </Button>
        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={(e) => { e.stopPropagation(); deleteCharacter(char.id); }}>
          <Trash2 className="h-3 w-3" />
        </Button>
      </div>
    </div>
  );

  // Filter characters by selected story
  const filteredCharacters = selectedStoryId && storyCharacterIds.size > 0
    ? characters.filter(c => storyCharacterIds.has(c.id))
    : characters;

  const allTags = [...new Set(filteredCharacters.flatMap(c => c.tags || []))];
  const groupedChars = getCharactersByStory();

  return (
    <div className="h-full flex flex-col p-4 md:p-6">
      {/* Hidden file input for import */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        onChange={handleImportFile}
        className="hidden"
      />

      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-2xl font-bold">角色库</h2>
          <p className="text-sm text-muted-foreground">
            {selectedStoryId ? `${filteredCharacters.length}/${characters.length}` : filteredCharacters.length} 个角色
            {selectedStoryId && ' · 已筛选故事'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select
            value={selectedStoryId || '__all__'}
            onValueChange={(v) => setSelectedStoryId(v === '__all__' ? '' : v)}
          >
            <SelectTrigger className="w-44" size="sm">
              <BookOpen className="h-3.5 w-3.5 mr-1.5 text-muted-foreground" />
              <SelectValue placeholder="按故事筛选" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">全部角色</SelectItem>
              {stories.map(story => (
                <SelectItem key={story.id} value={story.id}>
                  {story.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="搜索角色..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 w-48"
            />
          </div>
          <Button
            variant="outline"
            size="icon"
            onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
          >
            {viewMode === 'grid' ? <List className="h-4 w-4" /> : <Grid3X3 className="h-4 w-4" />}
          </Button>
          <Button variant="outline" onClick={handleImportClick}>
            <Upload className="h-4 w-4 mr-2" />
            导入
          </Button>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={openCreateDialog} className="bg-mood hover:bg-mood/90 text-white">
                <Plus className="h-4 w-4 mr-2" />
                创建角色
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{editingChar ? '编辑角色' : '创建角色'}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-4">
                <div>
                  <label className="text-sm font-medium mb-1 block">名称 *</label>
                  <Input value={formName} onChange={(e) => setFormName(e.target.value)} placeholder="角色名称" />
                </div>
                {!editingChar && (
                  <div>
                    <label className="text-sm font-medium mb-1 block">关联故事</label>
                    <Select
                      value={formStoryId || '__none__'}
                      onValueChange={(v) => setFormStoryId(v === '__none__' ? '' : v)}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="选择故事" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">不关联故事</SelectItem>
                        {stories.map(story => (
                          <SelectItem key={story.id} value={story.id}>
                            {story.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground mt-1">选择故事后将自动创建角色发展弧</p>
                  </div>
                )}
                <div>
                  <label className="text-sm font-medium mb-1 block">描述</label>
                  <Textarea value={formDescription} onChange={(e) => setFormDescription(e.target.value)} placeholder="角色的外观和背景描述" rows={3} />
                </div>
                <div>
                  <label className="text-sm font-medium mb-1 block">性格</label>
                  <Textarea value={formPersonality} onChange={(e) => setFormPersonality(e.target.value)} placeholder="角色的性格特征" rows={2} />
                </div>
                <div>
                  <label className="text-sm font-medium mb-1 block">背景故事</label>
                  <Textarea value={formBackstory} onChange={(e) => setFormBackstory(e.target.value)} placeholder="角色的背景故事" rows={4} />
                </div>
                <div>
                  <label className="text-sm font-medium mb-1 block">系统提示词</label>
                  <Textarea value={formSystemPrompt} onChange={(e) => setFormSystemPrompt(e.target.value)} placeholder="角色的专属系统提示词，定义AI如何扮演此角色" rows={4} />
                </div>
                <div>
                  <label className="text-sm font-medium mb-1 block">标签 (逗号分隔)</label>
                  <Input value={formTags} onChange={(e) => setFormTags(e.target.value)} placeholder="法师, 冒险者, 主角" />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="outline" onClick={() => setDialogOpen(false)}>取消</Button>
                  <Button onClick={saveCharacter} disabled={!formName} className="bg-mood hover:bg-mood/90 text-white">
                    {editingChar ? '保存' : '创建'}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Tags Filter */}
      {allTags.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-4">
          {allTags.map(tag => (
            <Badge key={tag} variant="secondary" className="cursor-pointer hover:bg-mood/20">
              {tag}
            </Badge>
          ))}
        </div>
      )}

      {/* Character Grid/List */}
      <ScrollArea className="flex-1">
        {initialLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {[...Array(8)].map((_, i) => (
              <div key={i} className="glass-card animate-pulse">
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-xl bg-muted/50" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 bg-muted/50 rounded w-20" />
                    <div className="h-3 bg-muted/30 rounded w-full" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : filteredCharacters.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20">
            <UserCircle className="h-16 w-16 text-muted-foreground/30 mb-4" />
            <h3 className="text-lg font-medium mb-2">{selectedStoryId ? '该故事下暂无角色' : '暂无角色'}</h3>
            <p className="text-sm text-muted-foreground mb-4">{selectedStoryId ? '尝试选择其他故事或清除筛选' : '创建你的第一个角色，开始你的冒险'}</p>
            <div className="flex gap-2">
              <Button onClick={handleImportClick} variant="outline">
                <Upload className="h-4 w-4 mr-2" />
                导入角色
              </Button>
              <Button onClick={openCreateDialog} className="bg-mood hover:bg-mood/90 text-white">
                <Plus className="h-4 w-4 mr-2" />
                创建角色
              </Button>
            </div>
          </div>
        ) : !selectedStoryId && stories.length > 0 ? (
          /* Grouped by Story view */
          <div className="space-y-4">
            {groupedChars.map(({ story, chars }) => (
              <Collapsible key={story?.id || '__unassigned'} defaultOpen>
                <CollapsibleTrigger className="flex items-center gap-2 w-full group/trigger mb-2">
                  <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-data-[state=open]/trigger:rotate-0 -rotate-90" />
                  {story ? (
                    <>
                      <BookOpen className="h-4 w-4 text-mood" />
                      <span className="font-medium text-sm">{story.title}</span>
                    </>
                  ) : (
                    <>
                      <UserCircle className="h-4 w-4 text-muted-foreground" />
                      <span className="font-medium text-sm text-muted-foreground">未分配到故事</span>
                    </>
                  )}
                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0">{chars.length}</Badge>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  {viewMode === 'grid' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 pl-6">
                      <AnimatePresence>
                        {chars.map((char, idx) => renderCharacterCard(char, idx))}
                      </AnimatePresence>
                    </div>
                  ) : (
                    <div className="space-y-2 pl-6">
                      {chars.map(char => renderCharacterListItem(char))}
                    </div>
                  )}
                </CollapsibleContent>
              </Collapsible>
            ))}
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            <AnimatePresence>
              {filteredCharacters.map((char, idx) => renderCharacterCard(char, idx))}
            </AnimatePresence>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredCharacters.map(char => renderCharacterListItem(char))}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
