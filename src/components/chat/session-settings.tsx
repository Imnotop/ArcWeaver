'use client';

import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Save } from 'lucide-react';

interface LLMConfig {
  id: string;
  name: string;
  provider: string;
  modelId: string;
  isDefault: boolean;
}

interface PromptTemplate {
  id: string;
  name: string;
  description: string;
}

interface WorldOption {
  id: string;
  name: string;
}

interface SessionSettingsProps {
  sessionId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSessionUpdated?: () => void;
}

export function SessionSettings({ sessionId, open, onOpenChange, onSessionUpdated }: SessionSettingsProps) {
  const [llmConfigs, setLlmConfigs] = useState<LLMConfig[]>([]);
  const [templates, setTemplates] = useState<PromptTemplate[]>([]);
  const [worlds, setWorlds] = useState<WorldOption[]>([]);

  // Current settings
  const [selectedLLM, setSelectedLLM] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [autonomyLevel, setAutonomyLevel] = useState('medium');
  const [selectedWorldId, setSelectedWorldId] = useState('');
  const [saving, setSaving] = useState(false);

  const loadConfigs = useCallback(async () => {
    const [llmRes, tplRes, worldRes] = await Promise.all([
      fetch('/api/llm-configs'),
      fetch('/api/templates'),
      fetch('/api/worlds'),
    ]);
    setLlmConfigs(await llmRes.json());
    setTemplates(await tplRes.json());
    setWorlds(await worldRes.json());
  }, []);

  const loadSessionSettings = useCallback(async () => {
    if (!sessionId) return;
    const res = await fetch(`/api/sessions/${sessionId}`);
    const data = await res.json();
    setSelectedLLM(data.llmConfigId || '');
    setSelectedTemplate(data.promptTemplateId || '');
    setAutonomyLevel(data.autonomyLevel || 'medium');
    setSelectedWorldId(data.worldId || '');
  }, [sessionId]);

  useEffect(() => {
    if (open) {
      loadConfigs();
      loadSessionSettings();
    }
  }, [open, loadConfigs, loadSessionSettings]);

  const saveSettings = async () => {
    if (!sessionId) return;
    setSaving(true);
    try {
      await fetch(`/api/sessions/${sessionId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          llmConfigId: selectedLLM || undefined,
          promptTemplateId: selectedTemplate || undefined,
          autonomyLevel,
          worldId: selectedWorldId || undefined,
        }),
      });
      onSessionUpdated?.();
      onOpenChange(false);
    } catch (error) {
      console.error('Failed to save settings:', error);
    } finally {
      setSaving(false);
    }
  };

  const autonomyLabels: Record<string, string> = {
    high: '高 - 角色自主行动',
    medium: '中 - 角色适度自主',
    low: '低 - 角色较少自主',
    off: '关闭 - 完全被动',
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>会话设置</SheetTitle>
          <SheetDescription>调整当前会话的模型、模板和参数</SheetDescription>
        </SheetHeader>

        <ScrollArea className="flex-1 -mx-6 px-6">
          <div className="space-y-6 py-4">
            {/* LLM Model */}
            <div className="space-y-2">
              <Label className="text-sm font-medium">LLM 模型</Label>
              <select
                value={selectedLLM}
                onChange={(e) => setSelectedLLM(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="">默认模型</option>
                {llmConfigs.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.provider}/{c.modelId}){c.isDefault ? ' ★' : ''}
                  </option>
                ))}
              </select>
              {llmConfigs.length === 0 && (
                <p className="text-xs text-muted-foreground">请先在设置中配置 LLM 模型</p>
              )}
            </div>

            <Separator />

            {/* Prompt Template */}
            <div className="space-y-2">
              <Label className="text-sm font-medium">提示词模板</Label>
              <select
                value={selectedTemplate}
                onChange={(e) => setSelectedTemplate(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="">默认模板</option>
                {templates.map(t => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              {templates.length === 0 && (
                <p className="text-xs text-muted-foreground">请先在设置中创建提示词模板</p>
              )}
            </div>

            <Separator />

            {/* Autonomy Level */}
            <div className="space-y-2">
              <Label className="text-sm font-medium">角色自主性</Label>
              <div className="space-y-2">
                {Object.entries(autonomyLabels).map(([key, label]) => (
                  <label
                    key={key}
                    className={`flex items-center gap-3 p-2.5 rounded-lg cursor-pointer transition-colors ${
                      autonomyLevel === key ? 'bg-mood/10 border border-mood/30' : 'glass-card hover:bg-mood/5'
                    }`}
                  >
                    <input
                      type="radio"
                      name="autonomy"
                      value={key}
                      checked={autonomyLevel === key}
                      onChange={() => setAutonomyLevel(key)}
                      className="accent-[var(--mood)]"
                    />
                    <span className="text-sm">{label}</span>
                  </label>
                ))}
              </div>
            </div>

            <Separator />

            {/* World */}
            <div className="space-y-2">
              <Label className="text-sm font-medium">关联世界</Label>
              <select
                value={selectedWorldId}
                onChange={(e) => setSelectedWorldId(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="">不关联世界</option>
                {worlds.map(w => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </div>

            <Separator />

            {/* Session ID display */}
            <div className="space-y-2">
              <Label className="text-sm font-medium text-muted-foreground">会话 ID</Label>
              <Input value={sessionId || ''} readOnly className="text-xs font-mono" />
            </div>
          </div>
        </ScrollArea>

        {/* Save Button */}
        <div className="pt-4 border-t">
          <Button onClick={saveSettings} disabled={saving} className="w-full bg-mood hover:bg-mood/90 text-white">
            <Save className="h-4 w-4 mr-2" />
            {saving ? '保存中...' : '保存设置'}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
