'use client';

import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Network, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { RelationshipGraph } from './relationship-graph';
import { CharacterMemoryPanel } from './character-memory-panel';
import { useAppStore } from '@/stores/app-store';

interface GraphNode {
  id: string;
  name: string;
  avatar: string | null;
  description: string | null;
}

interface GraphEdge {
  id: string;
  source: string;
  target: string;
  type: string;
  label: string;
  strength: number;
  sentiment: number;
  trust: number;
  notes: string;
}

interface StoryInfo {
  id: string;
  title: string;
  worldId: string;
  arcRecords?: Array<{ characterId: string }>;
}

export function RelationshipsView() {
  const { characterVersion } = useAppStore();
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [stories, setStories] = useState<StoryInfo[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [selectedStoryId, setSelectedStoryId] = useState<string>('');
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [showMemoryPanel, setShowMemoryPanel] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [analysisData, setAnalysisData] = useState<{ result: string; prompt: string; aiResponse: string; summary?: string[] } | null>(null);

  const selectedWorldId = stories.find(s => s.id === selectedStoryId)?.worldId || '';

  const fetchStories = useCallback(async () => {
    try {
      const res = await fetch('/api/stories');
      const data = await res.json();
      setStories(data);
      if (data.length > 0 && !selectedStoryId) {
        setSelectedStoryId(data[0].id);
      }
      setInitialLoading(false);
    } catch (err) {
      console.error('Failed to fetch stories:', err);
      setInitialLoading(false);
    }
  }, [selectedStoryId]);

  const fetchGraph = useCallback(async () => {
    try {
      const selectedStory = stories.find(s => s.id === selectedStoryId);
      const charIds = selectedStory?.arcRecords?.map(r => r.characterId).filter(Boolean) || [];
      const params = new URLSearchParams();
      if (selectedWorldId) params.set('worldId', selectedWorldId);
      if (charIds.length > 0) params.set('characterIds', charIds.join(','));
      const qs = params.toString();
      const res = await fetch(`/api/relationships/graph${qs ? `?${qs}` : ''}`);
      const data = await res.json();
      setNodes(data.nodes || []);
      setEdges(data.edges || []);
    } catch (err) {
      console.error('Failed to fetch graph:', err);
    }
  }, [selectedWorldId, selectedStoryId, stories]);

  useEffect(() => {
    fetchStories();
  }, [fetchStories]);

  useEffect(() => {
    if (selectedWorldId) fetchGraph();
  }, [selectedWorldId, fetchGraph]);

  // Refresh graph when characters are created/updated
  useEffect(() => {
    if (characterVersion > 0) {
      fetchStories().then(() => fetchGraph());
    }
  }, [characterVersion, fetchStories, fetchGraph]);

  const handleNodeClick = (node: GraphNode) => {
    setSelectedNode(node);
    setShowMemoryPanel(true);
  };

  return (
    <div className="h-full flex flex-col p-4 md:p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <Network className="h-6 w-6 text-mood" />
            关系网络
          </h2>
          <p className="text-sm text-muted-foreground">{nodes.length} 个角色 · {edges.length} 条关系</p>
        </div>
        <div className="flex items-center gap-2">
          {stories.length > 0 && (
            <Select value={selectedStoryId} onValueChange={setSelectedStoryId}>
              <SelectTrigger className="w-40 h-8 text-xs">
                <SelectValue placeholder="选择故事" />
              </SelectTrigger>
              <SelectContent>
                {stories.map(s => (
                  <SelectItem key={s.id} value={s.id}>{s.title}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Button size="sm" variant="outline" onClick={async () => {
            if (!selectedWorldId) return;
            setAnalyzing(true);
            try {
              const selectedStory = stories.find(s => s.id === selectedStoryId);
              const storyCharacterIds = selectedStory?.arcRecords?.map(r => r.characterId).filter(Boolean) || [];
              const body: Record<string, unknown> = { worldId: selectedWorldId };
              if (storyCharacterIds.length > 0) body.characterIds = storyCharacterIds;
              const res = await fetch('/api/ai-round-analysis', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
              });
              const data = await res.json();
              setAnalysisData({ result: data.result || '分析完成', prompt: data.prompt || '', aiResponse: data.aiResponse || '', summary: data.summary });
              fetchGraph();
            } catch { setAnalysisData({ result: '分析失败', prompt: '', aiResponse: '' }); }
            finally { setAnalyzing(false); }
          }} disabled={analyzing} className="h-8 text-xs">
            <Sparkles className="h-3 w-3 mr-1" />
            {analyzing ? '分析中...' : 'AI 梳理'}
          </Button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden gap-4 min-h-0">
        <div className="flex-1 glass-card overflow-auto min-h-0">
          {initialLoading ? (
            <div className="flex items-center justify-center h-full">
              <div className="space-y-3 text-center">
                <div className="h-8 w-48 bg-muted/30 rounded mx-auto animate-pulse" />
                <div className="h-4 w-32 bg-muted/20 rounded mx-auto animate-pulse" />
              </div>
            </div>
          ) : (
          <RelationshipGraph
            nodes={nodes}
            edges={edges}
            onNodeClick={handleNodeClick}
            selectedNodeId={selectedNode?.id}
          />
          )}
        </div>

        <AnimatePresence mode="wait">
          {showMemoryPanel && selectedNode && (
            <motion.div
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 340, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="shrink-0 overflow-hidden glass-card"
            >
              <div className="relative h-full">
                <button
                  onClick={() => { setShowMemoryPanel(false); setSelectedNode(null); }}
                  className="absolute top-2 right-2 z-10 h-6 w-6 rounded-full bg-muted/50 flex items-center justify-center hover:bg-muted transition-colors"
                >
                  <span className="text-xs">×</span>
                </button>
                <CharacterMemoryPanel
                  key={selectedNode.id}
                  characterId={selectedNode.id}
                  characterName={selectedNode.name}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Analysis Dialog */}
      <Dialog open={analysisOpen} onOpenChange={setAnalysisOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>AI 梳理详情</DialogTitle>
          </DialogHeader>
          {analysisData && (
            <div className="space-y-4 pt-2">
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-1">分析结果</p>
                <p className="text-sm font-medium text-mood">{analysisData.result}</p>
                {analysisData.summary && analysisData.summary.length > 0 && (
                  <ul className="text-xs text-muted-foreground mt-1 space-y-0.5">
                    {analysisData.summary.map((s, i) => <li key={i}>• {s}</li>)}
                  </ul>
                )}
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-1">AI 提示词</p>
                <pre className="text-xs bg-muted/50 p-3 rounded-md whitespace-pre-wrap break-words font-mono">
                  {analysisData.prompt}
                </pre>
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-1">AI 返回</p>
                <pre className="text-xs bg-muted/50 p-3 rounded-md whitespace-pre-wrap break-words font-mono">
                  {analysisData.aiResponse}
                </pre>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
