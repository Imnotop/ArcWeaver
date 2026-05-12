'use client';

import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BookOpen, Users, Clock, Star, Drama, Loader2, Target, Network, Pen } from 'lucide-react';
import { MEMORY_TYPE_LABELS, EVENT_TYPE_LABELS } from '@/lib/constants';
import { useAppStore } from '@/stores/app-store';

interface ChronicleData {
  worlds: Array<{
    id: string; name: string; description: string | null;
    entries: Array<{ id: string; key: string | null; content: string; type: string }>;
    characters: Array<{ id: string; name: string; roleInWorld: string | null }>;
    stories: Array<{
      id: string; title: string; synopsis: string | null; mainPlot: string | null;
      sidePlots: Array<{ id: string; title: string; description: string; status: string }>;
      events: Array<{ id: string; description: string; type: string; timestamp: string }>;
      arcRecords: Array<{ characterId: string; characterName: string; arcDescription: string; currentStage: string }>;
    }>;
  }>;
  characters: Array<{
    id: string; name: string; avatar: string | null; description: string | null;
    personality: string | null; backstory: string | null;
    memoryCount: number;
    memories: Array<{ id: string; type: string; content: string; location: string | null; importance: number; context: string | null; createdAt: string }>;
    activePlans: Array<{ id: string; title: string; description: string | null; priority: number }>;
    relationships: Array<{ id: string; characterId: string; characterName: string; type: string; label: string | null; strength: number; sentiment: number; trust: number }>;
    sessionCount: number; totalMessages: number;
    sessions: Array<{ id: string; title: string; worldName: string | null; messageCount: number; lastActivity: string; lastMessage: string | null }>;
    arcs: Array<{ storyId: string; storyTitle: string; arcDescription: string | null; currentStage: string | null; development: string[] }>;
  }>;
  stories: Array<{
    id: string; title: string; synopsis: string | null; mainPlot: string | null;
    sidePlots: Array<{ id: string; title: string; description: string; status: string }>;
    events: Array<{ id: string; description: string; type: string; timestamp: string }>;
    worldName: string | null;
    arcRecords: Array<{ characterId: string; characterName: string; arcDescription: string | null; currentStage: string | null }>;
  }>;
}

interface StoryOption {
  id: string;
  title: string;
  worldName: string | null;
}

export function ChronicleView() {
  const [data, setData] = useState<ChronicleData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedCharId, setSelectedCharId] = useState<string | null>(null);
  const [selectedStoryId, setSelectedStoryId] = useState<string | null>(null);
  const { storyVersion } = useAppStore();

  const loadChronicle = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/chronicle');
      const d = await res.json();
      if (d && Array.isArray(d.worlds) && Array.isArray(d.characters)) {
        setData(d);
      } else if (d && !d.error) {
        setData({ worlds: d.worlds || [], characters: d.characters || [], stories: d.stories || [] });
      } else {
        setData(null);
      }
    } catch (err) {
      console.error('Failed to load chronicle:', err);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadChronicle(); }, [loadChronicle]);

  // Refresh chronicle when stories are created/updated
  useEffect(() => {
    if (storyVersion > 0) loadChronicle();
  }, [storyVersion, loadChronicle]);

  // Derive the selected story and its characters from the data
  const selectedStory = data?.stories.find(s => s.id === selectedStoryId) ?? null;
  const storyCharacters = selectedStory
    ? data!.characters.filter(c =>
        selectedStory.arcRecords.some(arc => arc.characterId === c.id)
      )
    : [];

  const selectedChar = selectedCharId
    ? storyCharacters.find(c => c.id === selectedCharId) ?? null
    : null;

  // When user picks a story, clear any character selection
  const handleSelectStory = (storyId: string) => {
    setSelectedStoryId(storyId);
    setSelectedCharId(null);
  };

  // Go back to the story list
  const handleBackToStories = () => {
    setSelectedStoryId(null);
    setSelectedCharId(null);
  };

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-8 w-8 mx-auto mb-3 text-mood animate-spin" />
          <p className="text-muted-foreground">加载编年史...</p>
        </div>
      </div>
    );
  }

  if (!data || (!data.stories?.length && !data.characters?.length)) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center">
          <BookOpen className="h-16 w-16 text-muted-foreground/30 mx-auto mb-4" />
          <h3 className="text-lg font-medium mb-2">暂无数据</h3>
          <p className="text-sm text-muted-foreground">创建故事和角色后，编年史将自动生成</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex overflow-hidden">
      {/* Left: Character List (only shown when a story is selected) */}
      {selectedStory && (
        <div className="w-56 flex-shrink-0 flex flex-col h-full border-r border-border">
          <div className="p-3 border-b border-border shrink-0">
            <button
              onClick={handleBackToStories}
              className="w-full flex items-center gap-2 text-left text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              <span className="truncate">← {selectedStory.title}</span>
            </button>
          </div>
          <div className="p-3 border-b border-border shrink-0">
            <h2 className="font-bold text-sm flex items-center gap-2">
              <Users className="h-4 w-4 text-mood" /> 角色列表
            </h2>
          </div>
          <ScrollArea className="flex-1 min-h-0">
            <div className="p-2 space-y-1">
              {storyCharacters.length === 0 && (
                <p className="text-xs text-muted-foreground px-2 py-4 text-center">该故事暂无角色</p>
              )}
              {storyCharacters.map(char => (
                <button key={char.id} onClick={() => setSelectedCharId(char.id)}
                  className={`w-full flex items-center gap-2 p-2 rounded-xl text-left transition-colors ${
                    selectedCharId === char.id ? 'bg-mood/10 text-mood ring-1 ring-mood/20' : 'hover:bg-accent/50'
                  }`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                    selectedCharId === char.id ? 'bg-mood/25 text-mood' : 'bg-muted text-muted-foreground'
                  }`}>
                    {char.name.charAt(0)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{char.name}</div>
                    <div className="text-[10px] text-muted-foreground">{char.totalMessages} 条消息</div>
                  </div>
                </button>
              ))}
            </div>
          </ScrollArea>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 h-full overflow-hidden">
        {!selectedStory ? (
          /* ============================================================
             No story selected: show all stories as cards
             ============================================================ */
          <ScrollArea className="h-full">
            <div className="p-6 space-y-6">
              <h2 className="text-xl font-bold flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-mood" /> 所有故事
              </h2>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {data.stories.map(story => (
                  <button
                    key={story.id}
                    onClick={() => handleSelectStory(story.id)}
                    className="glass-card text-left hover:ring-1 hover:ring-mood/30 transition-all group"
                  >
                    <h3 className="font-semibold text-sm mb-1 flex items-center gap-2 group-hover:text-mood transition-colors">
                      <Drama className="h-4 w-4 text-mood" /> {story.title}
                    </h3>
                    {story.worldName && (
                      <p className="text-[10px] text-muted-foreground mb-2">世界: {story.worldName}</p>
                    )}
                    {story.synopsis && (
                      <p className="text-xs text-muted-foreground line-clamp-3 mb-3">{story.synopsis}</p>
                    )}
                    {story.mainPlot && (
                      <p className="text-[10px] text-muted-foreground/70 line-clamp-2 mb-3">
                        <span className="font-medium text-muted-foreground">主线:</span> {story.mainPlot}
                      </p>
                    )}
                    <div className="flex items-center gap-2 flex-wrap">
                      {story.sidePlots.length > 0 && (
                        <Badge variant="secondary" className="text-[10px]">
                          {story.sidePlots.length} 支线
                        </Badge>
                      )}
                      {story.events.length > 0 && (
                        <Badge variant="secondary" className="text-[10px]">
                          {story.events.length} 事件
                        </Badge>
                      )}
                      {story.arcRecords.length > 0 && (
                        <Badge variant="secondary" className="text-[10px]">
                          {story.arcRecords.length} 角色弧
                        </Badge>
                      )}
                    </div>
                  </button>
                ))}
              </div>

              {data.stories.length === 0 && (
                <div className="text-center py-12 text-muted-foreground">
                  <Drama className="h-10 w-10 mx-auto mb-3 opacity-30" />
                  <p className="text-sm">暂无故事，创建故事后将在此显示</p>
                </div>
              )}
            </div>
          </ScrollArea>
        ) : selectedChar ? (
          /* ============================================================
             Character detail view (within selected story context)
             ============================================================ */
          <>
            <div className="flex items-center gap-2 mb-3 px-4 pt-3 shrink-0">
              <Button variant="ghost" size="sm" onClick={() => setSelectedCharId(null)} className="h-7 text-xs">
                ← 返回故事
              </Button>
            </div>
            <Tabs defaultValue="overview" className="h-full flex flex-col">
              <TabsList className="w-full justify-start rounded-none border-b bg-transparent p-0 shrink-0">
                <TabsTrigger value="overview" className="rounded-none border-b-2 border-transparent data-[state=active]:border-mood px-4 py-2 text-xs">
                  <Star className="h-3 w-3 mr-1" /> 总览
                </TabsTrigger>
                <TabsTrigger value="memories" className="rounded-none border-b-2 border-transparent data-[state=active]:border-mood px-4 py-2 text-xs">
                  <BookOpen className="h-3 w-3 mr-1" /> 经历 ({selectedChar.memoryCount})
                </TabsTrigger>
                <TabsTrigger value="plans" className="rounded-none border-b-2 border-transparent data-[state=active]:border-mood px-4 py-2 text-xs">
                  <Target className="h-3 w-3 mr-1" /> 计划 ({selectedChar.activePlans.length})
                </TabsTrigger>
                <TabsTrigger value="relations" className="rounded-none border-b-2 border-transparent data-[state=active]:border-mood px-4 py-2 text-xs">
                  <Network className="h-3 w-3 mr-1" /> 关系 ({selectedChar.relationships.length})
                </TabsTrigger>
                <TabsTrigger value="sessions" className="rounded-none border-b-2 border-transparent data-[state=active]:border-mood px-4 py-2 text-xs">
                  <Clock className="h-3 w-3 mr-1" /> 对话 ({selectedChar.sessionCount})
                </TabsTrigger>
              </TabsList>

              {/* Overview Tab */}
              <TabsContent value="overview" className="flex-1 m-0 overflow-hidden min-h-0">
                <ScrollArea className="h-full">
                  <div className="p-4 space-y-4">
                    {/* Character Info Card */}
                    <div className="glass-card">
                      <div className="flex items-center gap-3 mb-3">
                        <div className="w-12 h-12 rounded-full bg-mood/20 flex items-center justify-center text-lg font-bold text-mood">
                          {selectedChar.name.charAt(0)}
                        </div>
                        <div>
                          <h3 className="text-lg font-bold">{selectedChar.name}</h3>
                          {selectedChar.personality && <p className="text-xs text-muted-foreground">{selectedChar.personality}</p>}
                        </div>
                      </div>
                      {selectedChar.description && <p className="text-sm text-muted-foreground mb-2">{selectedChar.description}</p>}
                      {selectedChar.backstory && (
                        <div className="mt-2 pt-2 border-t border-border/50">
                          <p className="text-xs font-medium text-muted-foreground mb-1">背景故事:</p>
                          <p className="text-xs text-muted-foreground/80 leading-relaxed">{selectedChar.backstory}</p>
                        </div>
                      )}
                    </div>

                    {/* Story Arcs for this character */}
                    {selectedChar.arcs.filter(a => a.storyId === selectedStory.id).length > 0 && (
                      <div className="glass-card">
                        <h4 className="font-semibold text-sm mb-2 flex items-center gap-2">
                          <Drama className="h-4 w-4 text-mood" /> 本故事剧情弧
                        </h4>
                        <div className="space-y-2">
                          {selectedChar.arcs.filter(a => a.storyId === selectedStory.id).map((arc, i) => (
                            <div key={i} className="p-2 rounded-lg bg-muted/30">
                              <div className="flex items-center gap-2 mb-1">
                                <span className="text-xs font-medium">{arc.storyTitle}</span>
                                <Badge variant="secondary" className="text-[10px]">{arc.currentStage || '未知'}</Badge>
                              </div>
                              {arc.arcDescription && <p className="text-xs text-muted-foreground">{arc.arcDescription}</p>}
                              {arc.development.length > 0 && (
                                <div className="mt-1 space-y-0.5">
                                  {arc.development.map((d, j) => (
                                    <p key={j} className="text-[10px] text-muted-foreground/70">→ {d}</p>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Quick Stats */}
                    <div className="grid grid-cols-3 gap-2">
                      <div className="glass-card text-center py-3">
                        <div className="text-lg font-bold text-mood">{selectedChar.totalMessages}</div>
                        <div className="text-[10px] text-muted-foreground">消息总数</div>
                      </div>
                      <div className="glass-card text-center py-3">
                        <div className="text-lg font-bold text-mood">{selectedChar.memoryCount}</div>
                        <div className="text-[10px] text-muted-foreground">经历记录</div>
                      </div>
                      <div className="glass-card text-center py-3">
                        <div className="text-lg font-bold text-mood">{selectedChar.relationships.length}</div>
                        <div className="text-[10px] text-muted-foreground">人际关系</div>
                      </div>
                    </div>
                  </div>
                </ScrollArea>
              </TabsContent>

              {/* Memories Tab */}
              <TabsContent value="memories" className="flex-1 m-0 overflow-hidden min-h-0">
                <ScrollArea className="h-full">
                  <div className="p-4 space-y-2">
                    {selectedChar.memories.map(mem => {
                      const typeInfo = MEMORY_TYPE_LABELS[mem.type] || MEMORY_TYPE_LABELS.experience;
                      return (
                        <div key={mem.id} className="rounded-xl border border-border p-3 hover:bg-accent/30 transition-colors">
                          <div className="flex items-start gap-2">
                            <Badge variant="secondary" className={`${typeInfo.color} text-[10px] px-1.5 py-0 shrink-0`}>{typeInfo.label}</Badge>
                            <p className="text-xs leading-relaxed">{mem.content}</p>
                          </div>
                          <div className="flex items-center gap-3 mt-2 text-[10px] text-muted-foreground">
                            <span><Star className="h-2.5 w-2.5 inline" /> {mem.importance}/10</span>
                          </div>
                        </div>
                      );
                    })}
                    {selectedChar.memories.length === 0 && (
                      <div className="text-center py-8 text-muted-foreground">
                        <BookOpen className="h-8 w-8 mx-auto mb-2 opacity-30" />
                        <p className="text-xs">暂无经历记录</p>
                      </div>
                    )}
                  </div>
                </ScrollArea>
              </TabsContent>

              {/* Plans Tab */}
              <TabsContent value="plans" className="flex-1 m-0 overflow-hidden min-h-0">
                <ScrollArea className="h-full">
                  <div className="p-4 space-y-2">
                    {selectedChar.activePlans.map(plan => (
                      <div key={plan.id} className="rounded-xl border border-border p-3">
                        <div className="flex items-center gap-2 mb-1">
                          <Target className="h-3.5 w-3.5 text-mood" />
                          <span className="text-sm font-medium">{plan.title}</span>
                          <Badge variant="secondary" className="text-[10px] bg-green-500/20 text-green-400">进行中</Badge>
                        </div>
                        {plan.description && <p className="text-xs text-muted-foreground">{plan.description}</p>}
                        <div className="text-[10px] text-muted-foreground mt-1">优先级 {plan.priority}/10</div>
                      </div>
                    ))}
                    {selectedChar.activePlans.length === 0 && (
                      <div className="text-center py-8 text-muted-foreground">
                        <Target className="h-8 w-8 mx-auto mb-2 opacity-30" />
                        <p className="text-xs">暂无计划</p>
                      </div>
                    )}
                  </div>
                </ScrollArea>
              </TabsContent>

              {/* Relationships Tab */}
              <TabsContent value="relations" className="flex-1 m-0 overflow-hidden min-h-0">
                <ScrollArea className="h-full">
                  <div className="p-4 space-y-2">
                    {selectedChar.relationships.map(rel => (
                      <div key={rel.id} className="rounded-xl border border-border p-3">
                        <div className="flex items-center gap-2 mb-2">
                          <div className="w-7 h-7 rounded-full bg-mood/15 flex items-center justify-center text-xs font-bold text-mood">
                            {rel.characterName.charAt(0)}
                          </div>
                          <span className="text-sm font-medium">{rel.characterName}</span>
                          <Badge variant="secondary" className="text-[10px]">{rel.label || rel.type}</Badge>
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-[10px]">
                            <span className="w-6 text-muted-foreground">紧密</span>
                            <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                              <div className="h-full rounded-full bg-mood" style={{ width: `${rel.strength}%` }} />
                            </div>
                            <span className="w-5 text-right">{rel.strength}</span>
                          </div>
                          <div className="flex items-center gap-2 text-[10px]">
                            <span className="w-6 text-muted-foreground">好感</span>
                            <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                              <div className="h-full rounded-full" style={{ width: `${rel.sentiment}%`, backgroundColor: rel.sentiment >= 70 ? '#4ade80' : rel.sentiment >= 45 ? '#fbbf24' : '#ef4444' }} />
                            </div>
                            <span className="w-5 text-right">{rel.sentiment}</span>
                          </div>
                          <div className="flex items-center gap-2 text-[10px]">
                            <span className="w-6 text-muted-foreground">信任</span>
                            <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                              <div className="h-full rounded-full" style={{ width: `${rel.trust}%`, backgroundColor: rel.trust >= 70 ? '#3b82f6' : rel.trust >= 45 ? '#8b5cf6' : '#f97316' }} />
                            </div>
                            <span className="w-5 text-right">{rel.trust}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                    {selectedChar.relationships.length === 0 && (
                      <div className="text-center py-8 text-muted-foreground">
                        <Network className="h-8 w-8 mx-auto mb-2 opacity-30" />
                        <p className="text-xs">暂无关系</p>
                      </div>
                    )}
                  </div>
                </ScrollArea>
              </TabsContent>

              {/* Sessions Tab */}
              <TabsContent value="sessions" className="flex-1 m-0 overflow-hidden min-h-0">
                <ScrollArea className="h-full">
                  <div className="p-4 space-y-2">
                    {selectedChar.sessions.map(session => (
                      <div key={session.id} className="rounded-xl border border-border p-3">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm font-medium">{session.title}</span>
                          <Badge variant="secondary" className="text-[10px]">{session.messageCount} 条</Badge>
                        </div>
                        {session.worldName && <p className="text-[10px] text-muted-foreground">世界: {session.worldName}</p>}
                        {session.lastMessage && (
                          <p className="text-xs text-muted-foreground mt-1 line-clamp-2 truncate">{session.lastMessage}</p>
                        )}
                        <p className="text-[10px] text-muted-foreground mt-1">
                          {new Date(session.lastActivity).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                    ))}
                    {selectedChar.sessions.length === 0 && (
                      <div className="text-center py-8 text-muted-foreground">
                        <Clock className="h-8 w-8 mx-auto mb-2 opacity-30" />
                        <p className="text-xs">暂无对话</p>
                      </div>
                    )}
                  </div>
                </ScrollArea>
              </TabsContent>
            </Tabs>
          </>
        ) : (
          /* ============================================================
             Story selected, no character: show story overview
             ============================================================ */
          <ScrollArea className="h-full">
            <div className="p-6 space-y-6">
              {/* Back button + Story header */}
              <div>
                <Button variant="ghost" size="sm" onClick={handleBackToStories} className="h-7 text-xs mb-3">
                  ← 返回所有故事
                </Button>
                <h2 className="text-xl font-bold mb-1 flex items-center gap-2">
                  <Drama className="h-5 w-5 text-mood" /> {selectedStory.title}
                </h2>
                {selectedStory.worldName && (
                  <p className="text-xs text-muted-foreground">世界: {selectedStory.worldName}</p>
                )}
              </div>

              {/* Synopsis */}
              {selectedStory.synopsis && (
                <div className="glass-card">
                  <h3 className="font-semibold text-sm mb-2 flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-mood" /> 概要
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{selectedStory.synopsis}</p>
                </div>
              )}

              {/* Main Plot */}
              {selectedStory.mainPlot && (
                <div className="glass-card">
                  <h3 className="font-semibold text-sm mb-2 flex items-center gap-2">
                    <Star className="h-4 w-4 text-mood" /> 主线剧情
                  </h3>
                  <p className="text-sm leading-relaxed">{selectedStory.mainPlot}</p>
                </div>
              )}

              {/* Side Plots */}
              {selectedStory.sidePlots.length > 0 && (
                <div className="glass-card">
                  <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
                    <Pen className="h-4 w-4 text-mood" /> 支线剧情 ({selectedStory.sidePlots.length})
                  </h3>
                  <div className="space-y-2">
                    {selectedStory.sidePlots.map((plot, i) => (
                      <div key={plot.id || i} className="p-2 rounded-lg bg-muted/30">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs font-medium">{plot.title}</span>
                          <Badge variant="secondary" className="text-[10px]">{plot.status}</Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">{plot.description}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Characters with arcs in this story */}
              {storyCharacters.length > 0 && (
                <div className="glass-card">
                  <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
                    <Users className="h-4 w-4 text-mood" /> 故事中的角色
                  </h3>
                  <div className="flex flex-wrap gap-2 mb-4">
                    {storyCharacters.map(c => (
                      <button key={c.id} onClick={() => setSelectedCharId(c.id)}
                        className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-border hover:bg-accent/50 hover:border-mood/30 transition-colors">
                        <div className="w-6 h-6 rounded-full bg-mood/15 flex items-center justify-center text-[10px] font-bold text-mood">
                          {c.name.charAt(0)}
                        </div>
                        <span className="text-sm">{c.name}</span>
                      </button>
                    ))}
                  </div>

                  {/* Character Arcs */}
                  {selectedStory.arcRecords.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-medium text-muted-foreground">角色弧线:</h4>
                      {selectedStory.arcRecords.map((arc, i) => (
                        <div key={i} className="p-2 rounded-lg bg-muted/30">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs font-medium">{arc.characterName}</span>
                            <Badge variant="secondary" className="text-[10px]">{arc.currentStage || '未知'}</Badge>
                          </div>
                          {arc.arcDescription && <p className="text-xs text-muted-foreground">{arc.arcDescription}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Events Timeline */}
              {selectedStory.events.length > 0 && (
                <div>
                  <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
                    <Clock className="h-4 w-4 text-mood" /> 故事事件 ({selectedStory.events.length})
                  </h3>
                  <div className="relative pl-6 space-y-3">
                    <div className="absolute left-2 top-0 bottom-0 w-px bg-border" />
                    {[...selectedStory.events]
                      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
                      .map((evt, i) => {
                        const evtType = EVENT_TYPE_LABELS[evt.type] || EVENT_TYPE_LABELS.world_event;
                        return (
                          <div key={i} className="relative">
                            <div className="absolute -left-4 top-1.5 w-2 h-2 rounded-full bg-mood" />
                            <div className="glass-card py-2 px-3">
                              <div className="flex items-center gap-2 mb-1">
                                <Badge variant="secondary" className={`text-[10px] ${evtType.color}`}>{evtType.label}</Badge>
                                <span className="text-[10px] text-muted-foreground ml-auto">
                                  {new Date(evt.timestamp).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })}
                                </span>
                              </div>
                              <p className="text-sm">{evt.description}</p>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>
          </ScrollArea>
        )}
      </div>
    </div>
  );
}
