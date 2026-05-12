'use client';

import { useState, useEffect, useCallback, forwardRef, useImperativeHandle } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Brain, MapPin, Target, Star, Users, Clock, Loader2, Trash2, Plus } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { MEMORY_TYPE_LABELS, PLAN_STATUS_LABELS, REL_TYPE_LABELS } from '@/lib/constants';

interface CharacterMemoryPanelProps {
  characterId: string;
  characterName: string;
}

export interface CharacterMemoryPanelRef {
  fetchData: () => void;
}

export const CharacterMemoryPanel = forwardRef<CharacterMemoryPanelRef, CharacterMemoryPanelProps>(
  function CharacterMemoryPanel({ characterId, characterName }, ref) {
  const [data, setData] = useState<{
    memories: Array<{ id: string; type: string; content: string; location: string | null; importance: number; context: string | null; createdAt: string }>;
    plans: Array<{ id: string; title: string; description: string | null; status: string; priority: number; deadline: string | null }>;
    relationships: Array<{ id: string; characterId: string; characterName: string; type: string; label: string | null; strength: number; sentiment: number; trust: number; direction: 'from' | 'to'; history: Array<{ timestamp: string; type: string; reason: string; strengthChange?: number; sentimentChange?: number; trustChange?: number }> }>;
    worldId?: string | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  // Add dialog states
  const [addMemoryOpen, setAddMemoryOpen] = useState(false);
  const [addPlanOpen, setAddPlanOpen] = useState(false);
  const [addRelOpen, setAddRelOpen] = useState(false);

  // Add memory form
  const [memType, setMemType] = useState('experience');
  const [memContent, setMemContent] = useState('');
  const [memLocation, setMemLocation] = useState('');
  const [memImportance, setMemImportance] = useState(5);

  // Add plan form
  const [planTitle, setPlanTitle] = useState('');
  const [planDesc, setPlanDesc] = useState('');
  const [planPriority, setPlanPriority] = useState(5);

  // Add relationship form
  const [relTargetName, setRelTargetName] = useState('');
  const [relType, setRelType] = useState('friend');
  const [relLabel, setRelLabel] = useState('');
  const [relStrength, setRelStrength] = useState(50);
  const [relSentiment, setRelSentiment] = useState(50);
  const [relTrust, setRelTrust] = useState(50);

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch(`/api/characters/${characterId}/chronicle`);
      if (res.ok) {
        const d = await res.json();
        setData({
          memories: d.memories || [],
          plans: d.plans || [],
          relationships: d.relationships || [],
          worldId: d.sessions?.[0]?.worldId || d.worldId || null,
        });
      }
    } catch (err) {
      console.error('Failed to fetch character chronicle:', err);
    } finally {
      setLoading(false);
    }
  }, [characterId]);

  useImperativeHandle(ref, () => ({ fetchData }), [fetchData]);

  useEffect(() => {
    setLoading(true);
    fetchData();
  }, [fetchData]);

  const deleteMemory = async (memoryId: string) => {
    await fetch(`/api/characters/${characterId}/memories?memoryId=${memoryId}`, { method: 'DELETE' });
    fetchData();
  };

  const deletePlan = async (planId: string) => {
    await fetch(`/api/characters/${characterId}/plans?planId=${planId}`, { method: 'DELETE' });
    fetchData();
  };

  const updatePlanStatus = async (planId: string, status: string) => {
    await fetch(`/api/characters/${characterId}/plans`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ planId, status }),
    });
    fetchData();
  };

  // Manual add handlers
  const handleAddMemory = async () => {
    if (!memContent.trim()) return;
    await fetch(`/api/characters/${characterId}/memories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: memType, content: memContent, location: memLocation, importance: memImportance }),
    });
    setAddMemoryOpen(false);
    setMemContent(''); setMemLocation(''); setMemImportance(5); setMemType('experience');
    fetchData();
  };

  const handleAddPlan = async () => {
    if (!planTitle.trim()) return;
    await fetch(`/api/characters/${characterId}/plans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: planTitle, description: planDesc, status: 'active', priority: planPriority }),
    });
    setAddPlanOpen(false);
    setPlanTitle(''); setPlanDesc(''); setPlanPriority(5);
    fetchData();
  };

  const handleAddRelationship = async () => {
    if (!relTargetName.trim()) return;
    await fetch('/api/relationships', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fromCharacterId: characterId,
        targetName: relTargetName,
        type: relType,
        label: relLabel,
        strength: relStrength,
        sentiment: relSentiment,
        trust: relTrust,
        worldId: data?.worldId || '',
      }),
    });
    setAddRelOpen(false);
    setRelTargetName(''); setRelLabel(''); setRelStrength(50); setRelSentiment(50); setRelTrust(50);
    fetchData();
  };

  const deleteRelationship = async (relId: string) => {
    await fetch(`/api/relationships/${relId}`, { method: 'DELETE' });
    fetchData();
  };

  const formatTime = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch { return ''; }
  };

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center">
        <Loader2 className="h-6 w-6 text-mood animate-spin" />
      </div>
    );
  }

  const memories = data?.memories || [];
  const plans = data?.plans || [];
  const relationships = data?.relationships || [];
  const activePlans = plans.filter(p => p.status === 'active');

  // Group relationships by the other character to avoid duplicates
  const groupedRelationships = new Map<string, {
    charName: string;
    from?: typeof relationships[0];
    to?: typeof relationships[0];
  }>();
  for (const rel of relationships) {
    if (!groupedRelationships.has(rel.characterId)) {
      groupedRelationships.set(rel.characterId, { charName: rel.characterName });
    }
    const group = groupedRelationships.get(rel.characterId)!;
    if (rel.direction === 'from') group.from = rel;
    else group.to = rel;
  }

  const relTypeOptions = [
    { value: 'friend', label: '朋友' },
    { value: 'enemy', label: '敌人' },
    { value: 'rival', label: '对手' },
    { value: 'ally', label: '盟友' },
    { value: 'lover', label: '恋人' },
    { value: 'family', label: '家人' },
    { value: 'mentor', label: '导师' },
    { value: 'student', label: '学生' },
    { value: 'acquaintance', label: '相识' },
    { value: 'colleague', label: '同事' },
  ];

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        <div className="flex items-center gap-2">
          <Brain className="h-4 w-4 text-mood" />
          <h3 className="font-semibold text-sm">{characterName}</h3>
        </div>
      </div>

      <Tabs defaultValue="memories" className="flex-1 flex flex-col min-h-0">
        <TabsList className="w-full justify-start rounded-none border-b bg-transparent p-0 shrink-0">
          <TabsTrigger value="memories" className="rounded-none border-b-2 border-transparent data-[state=active]:border-mood data-[state=active]:shadow-none px-4 py-2 text-xs">
            <Star className="h-3 w-3 mr-1" /> 经历 ({memories.length})
          </TabsTrigger>
          <TabsTrigger value="plans" className="rounded-none border-b-2 border-transparent data-[state=active]:border-mood data-[state=active]:shadow-none px-4 py-2 text-xs">
            <Target className="h-3 w-3 mr-1" /> 计划 ({activePlans.length})
          </TabsTrigger>
          <TabsTrigger value="relationships" className="rounded-none border-b-2 border-transparent data-[state=active]:border-mood data-[state=active]:shadow-none px-4 py-2 text-xs">
            <Users className="h-3 w-3 mr-1" /> 关系 ({groupedRelationships.size})
          </TabsTrigger>
        </TabsList>

        {/* Memories Tab */}
        <TabsContent value="memories" className="flex-1 flex flex-col m-0 overflow-hidden min-h-0">
          <div className="p-3 border-b border-border flex items-center justify-between shrink-0">
            <span className="text-xs text-muted-foreground">角色的经历和记忆</span>
            <div className="flex items-center gap-1">
              <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setAddMemoryOpen(true)} title="手动添加">
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
          <ScrollArea className="flex-1 min-h-0">
            <div className="p-3 space-y-2">
              <AnimatePresence>
                {memories.map(mem => {
                  const typeInfo = MEMORY_TYPE_LABELS[mem.type] || MEMORY_TYPE_LABELS.experience;
                  return (
                    <motion.div key={mem.id} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }}
                      className="group rounded-xl border border-border p-3 hover:bg-accent/30 transition-colors">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 flex-1 min-w-0">
                          <Badge variant="secondary" className={`${typeInfo.color} text-[10px] px-1.5 py-0 shrink-0`}>
                            {typeInfo.label}
                          </Badge>
                          <p className="text-xs leading-relaxed">{mem.content}</p>
                        </div>
                        <button onClick={() => deleteMemory(mem.id)} className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                          <Trash2 className="h-3 w-3 text-destructive" />
                        </button>
                      </div>
                      <div className="flex items-center gap-3 mt-2 text-[10px] text-muted-foreground">
                        {mem.location && <span className="flex items-center gap-1"><MapPin className="h-2.5 w-2.5" /> {mem.location}</span>}
                        <span className="flex items-center gap-1"><Star className="h-2.5 w-2.5" /> {mem.importance}/10</span>
                        <span className="flex items-center gap-1"><Clock className="h-2.5 w-2.5" /> {formatTime(mem.createdAt)}</span>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
              {memories.length === 0 && (
                <div className="text-center py-8 text-muted-foreground">
                  <Brain className="h-8 w-8 mx-auto mb-2 opacity-30" />
                  <p className="text-xs">暂无记忆</p>
                  <div className="flex gap-2 justify-center mt-2">
                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setAddMemoryOpen(true)}>
                      <Plus className="h-3 w-3 mr-1" /> 手动添加
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </ScrollArea>
        </TabsContent>

        {/* Plans Tab */}
        <TabsContent value="plans" className="flex-1 flex flex-col m-0 overflow-hidden min-h-0">
          <div className="p-3 border-b border-border flex items-center justify-between shrink-0">
            <span className="text-xs text-muted-foreground">角色的目标和计划</span>
            <div className="flex items-center gap-1">
              <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setAddPlanOpen(true)} title="手动添加">
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
          <ScrollArea className="flex-1 min-h-0">
            <div className="p-3 space-y-2">
              <AnimatePresence>
                {plans.map(plan => {
                  const statusInfo = PLAN_STATUS_LABELS[plan.status] || PLAN_STATUS_LABELS.active;
                  return (
                    <motion.div key={plan.id} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }}
                      className="group rounded-xl border border-border p-3 hover:bg-accent/30 transition-colors">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <Target className="h-3.5 w-3.5 text-mood shrink-0" />
                            <span className="text-sm font-medium">{plan.title}</span>
                            <Badge variant="secondary" className={`${statusInfo.color} text-[10px] px-1.5 py-0`}>{statusInfo.label}</Badge>
                          </div>
                          {plan.description && <p className="text-xs text-muted-foreground mt-1">{plan.description}</p>}
                        </div>
                        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                          {plan.status === 'active' && (
                            <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={() => updatePlanStatus(plan.id, 'completed')} title="标记完成">
                              <span className="text-xs">✓</span>
                            </Button>
                          )}
                          <button onClick={() => deletePlan(plan.id)}><Trash2 className="h-3 w-3 text-destructive" /></button>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 mt-2 text-[10px] text-muted-foreground">
                        <span>优先级 {plan.priority}/10</span>
                        {plan.deadline && <span>期限: {plan.deadline}</span>}
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
              {plans.length === 0 && (
                <div className="text-center py-8 text-muted-foreground">
                  <Target className="h-8 w-8 mx-auto mb-2 opacity-30" />
                  <p className="text-xs">暂无计划</p>
                  <div className="flex gap-2 justify-center mt-2">
                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setAddPlanOpen(true)}>
                      <Plus className="h-3 w-3 mr-1" /> 手动添加
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </ScrollArea>
        </TabsContent>

        {/* Relationships Tab */}
        <TabsContent value="relationships" className="flex-1 flex flex-col m-0 overflow-hidden min-h-0">
          <div className="p-3 border-b border-border flex items-center justify-between shrink-0">
            <span className="text-xs text-muted-foreground">角色的人际关系</span>
            <div className="flex items-center gap-1">
              <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setAddRelOpen(true)} title="手动添加">
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
          <ScrollArea className="flex-1 min-h-0">
            <div className="p-3 space-y-2">
              {Array.from(groupedRelationships.entries()).map(([charId, group]) => {
                const fromRel = group.from;
                const toRel = group.to;
                const primaryRel = fromRel || toRel;
                if (!primaryRel) return null;
                const relLabel = primaryRel.label || REL_TYPE_LABELS[primaryRel.type] || primaryRel.type;
                const strength = fromRel && toRel ? Math.round((fromRel.strength + toRel.strength) / 2) : (fromRel?.strength || toRel?.strength || 0);
                const sentiment = fromRel && toRel ? Math.round((fromRel.sentiment + toRel.sentiment) / 2) : (fromRel?.sentiment || toRel?.sentiment || 0);
                const trust = fromRel && toRel ? Math.round((fromRel.trust + toRel.trust) / 2) : (fromRel?.trust || toRel?.trust || 0);
                return (
                <div key={charId} className="group rounded-xl border border-border p-3 hover:bg-accent/30 transition-colors">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-7 h-7 rounded-full bg-mood/15 flex items-center justify-center text-xs font-bold text-mood">
                      {group.charName.charAt(0)}
                    </div>
                    <span className="text-sm font-medium">{group.charName}</span>
                    <Badge variant="secondary" className="text-[10px]">
                      {relLabel}
                    </Badge>
                    {fromRel && toRel && (
                      <span className="text-[10px] text-mood">⇄</span>
                    )}
                    {!fromRel && toRel && (
                      <span className="text-[10px] text-muted-foreground">←</span>
                    )}
                    {fromRel && !toRel && (
                      <span className="text-[10px] text-muted-foreground">→</span>
                    )}
                    <button onClick={() => deleteRelationship(primaryRel.id)} className="ml-auto opacity-0 group-hover:opacity-100 transition-opacity">
                      <Trash2 className="h-3 w-3 text-destructive" />
                    </button>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-[10px]">
                      <span className="w-6 text-muted-foreground">紧密</span>
                      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                        <div className="h-full rounded-full bg-mood" style={{ width: `${strength}%` }} />
                      </div>
                      <span className="w-5 text-right">{strength}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px]">
                      <span className="w-6 text-muted-foreground">好感</span>
                      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${sentiment}%`, backgroundColor: sentiment >= 70 ? '#4ade80' : sentiment >= 45 ? '#fbbf24' : '#ef4444' }} />
                      </div>
                      <span className="w-5 text-right">{sentiment}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px]">
                      <span className="w-6 text-muted-foreground">信任</span>
                      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${trust}%`, backgroundColor: trust >= 70 ? '#3b82f6' : trust >= 45 ? '#8b5cf6' : '#f97316' }} />
                      </div>
                      <span className="w-5 text-right">{trust}</span>
                    </div>
                  </div>
                  {(fromRel?.history?.length || toRel?.history?.length) ? (
                    <div className="mt-2 pt-2 border-t border-border/50">
                      <p className="text-[10px] text-muted-foreground mb-1">最近变化:</p>
                      {(fromRel?.history || toRel?.history || []).slice(-2).map((h, i) => (
                        <p key={i} className="text-[10px] text-muted-foreground/80">{h.reason}</p>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
              })}
              {groupedRelationships.size === 0 && (
                <div className="text-center py-8 text-muted-foreground">
                  <Users className="h-8 w-8 mx-auto mb-2 opacity-30" />
                  <p className="text-xs">暂无关系</p>
                  <div className="flex gap-2 justify-center mt-2">
                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setAddRelOpen(true)}>
                      <Plus className="h-3 w-3 mr-1" /> 手动添加
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </ScrollArea>
        </TabsContent>
      </Tabs>

      {/* Add Memory Dialog */}
      <Dialog open={addMemoryOpen} onOpenChange={setAddMemoryOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>添加经历</DialogTitle></DialogHeader>
          <div className="space-y-3 pt-2">
            <div>
              <label className="text-xs font-medium mb-1 block">类型</label>
              <div className="flex gap-1.5 flex-wrap">
                {Object.entries(MEMORY_TYPE_LABELS).map(([key, info]) => (
                  <Badge key={key} className={`cursor-pointer text-[10px] ${memType === key ? info.color : 'opacity-50'}`} onClick={() => setMemType(key)}>
                    {info.label}
                  </Badge>
                ))}
              </div>
            </div>
            <div>
              <label className="text-xs font-medium mb-1 block">内容 *</label>
              <Textarea value={memContent} onChange={e => setMemContent(e.target.value)} placeholder="经历内容" rows={3} />
            </div>
            <div className="flex gap-3">
              <div className="flex-1">
                <label className="text-xs font-medium mb-1 block">相关位置</label>
                <Input value={memLocation} onChange={e => setMemLocation(e.target.value)} placeholder="位置" />
              </div>
              <div className="w-24">
                <label className="text-xs font-medium mb-1 block">重要性</label>
                <Input type="number" min={1} max={10} value={memImportance} onChange={e => setMemImportance(Number(e.target.value))} />
              </div>
            </div>
            <Button onClick={handleAddMemory} disabled={!memContent.trim()} className="w-full bg-mood hover:bg-mood/90 text-white">添加</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Plan Dialog */}
      <Dialog open={addPlanOpen} onOpenChange={setAddPlanOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>添加计划</DialogTitle></DialogHeader>
          <div className="space-y-3 pt-2">
            <div>
              <label className="text-xs font-medium mb-1 block">标题 *</label>
              <Input value={planTitle} onChange={e => setPlanTitle(e.target.value)} placeholder="计划标题" />
            </div>
            <div>
              <label className="text-xs font-medium mb-1 block">描述</label>
              <Textarea value={planDesc} onChange={e => setPlanDesc(e.target.value)} placeholder="计划描述" rows={2} />
            </div>
            <div className="w-24">
              <label className="text-xs font-medium mb-1 block">优先级</label>
              <Input type="number" min={1} max={10} value={planPriority} onChange={e => setPlanPriority(Number(e.target.value))} />
            </div>
            <Button onClick={handleAddPlan} disabled={!planTitle.trim()} className="w-full bg-mood hover:bg-mood/90 text-white">添加</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Relationship Dialog */}
      <Dialog open={addRelOpen} onOpenChange={setAddRelOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>添加关系</DialogTitle></DialogHeader>
          <div className="space-y-3 pt-2">
            <div>
              <label className="text-xs font-medium mb-1 block">对方角色名 *</label>
              <Input value={relTargetName} onChange={e => setRelTargetName(e.target.value)} placeholder="对方角色名称" />
            </div>
            <div>
              <label className="text-xs font-medium mb-1 block">关系类型</label>
              <select value={relType} onChange={e => setRelType(e.target.value)} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                {relTypeOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium mb-1 block">关系标签</label>
              <Input value={relLabel} onChange={e => setRelLabel(e.target.value)} placeholder="如：挚友、宿敌" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-xs font-medium mb-1 block">紧密</label>
                <Input type="number" min={0} max={100} value={relStrength} onChange={e => setRelStrength(Number(e.target.value))} />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block">好感</label>
                <Input type="number" min={0} max={100} value={relSentiment} onChange={e => setRelSentiment(Number(e.target.value))} />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block">信任</label>
                <Input type="number" min={0} max={100} value={relTrust} onChange={e => setRelTrust(Number(e.target.value))} />
              </div>
            </div>
            <Button onClick={handleAddRelationship} disabled={!relTargetName.trim()} className="w-full bg-mood hover:bg-mood/90 text-white">添加</Button>
          </div>
        </DialogContent>
      </Dialog>

    </div>
  );
});
