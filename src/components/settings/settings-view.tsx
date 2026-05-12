'use client';

import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Plus, Trash2, Cpu, FileText, Star, Settings, Loader2 } from 'lucide-react';

interface LLMConfig {
  id: string;
  name: string;
  provider: string;
  modelId: string;
  apiKey: string;
  baseUrl: string;
  parameters: Record<string, unknown>;
  isDefault: boolean;
}

interface PromptTemplate {
  id: string;
  name: string;
  description: string;
  systemTemplate: string;
  userTemplate: string;
  jailbreakRules: Array<{ name: string; content: string; position: string; enabled: boolean }>;
}

export function SettingsView() {
  const [llmConfigs, setLLMConfigs] = useState<LLMConfig[]>([]);
  const [templates, setTemplates] = useState<PromptTemplate[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogType, setDialogType] = useState<'llm' | 'template'>('llm');
  const [initialLoading, setInitialLoading] = useState(true);

  // LLM Form
  const [llmName, setLlmName] = useState('');
  const [llmProvider, setLlmProvider] = useState('openai');
  const [llmModelId, setLlmModelId] = useState('');
  const [llmApiKey, setLlmApiKey] = useState('');
  const [llmBaseUrl, setLlmBaseUrl] = useState('');
  const [llmTemp, setLlmTemp] = useState('0.8');
  const [llmMaxTokens, setLlmMaxTokens] = useState('10000');
  const [llmIsDefault, setLlmIsDefault] = useState(false);

  // Template Form
  const [tplName, setTplName] = useState('');
  const [tplDesc, setTplDesc] = useState('');
  const [tplSystem, setTplSystem] = useState('');
  const [tplUser, setTplUser] = useState('');

  const loadLLMConfigs = useCallback(async () => {
    const res = await fetch('/api/llm-configs');
    const data = await res.json();
    setLLMConfigs(data);
  }, []);

  const loadTemplates = useCallback(async () => {
    const res = await fetch('/api/templates');
    const data = await res.json();
    setTemplates(data);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    Promise.all([loadLLMConfigs(), loadTemplates()]).finally(() => setInitialLoading(false));
  }, [loadLLMConfigs, loadTemplates]);

  const openCreateLLM = () => {
    setDialogType('llm');
    setLlmName('');
    setLlmProvider('openai');
    setLlmModelId('');
    setLlmApiKey('');
    setLlmBaseUrl('');
    setLlmTemp('0.8');
    setLlmMaxTokens('10000');
    setLlmIsDefault(false);
    setDialogOpen(true);
  };

  const openCreateTemplate = () => {
    setDialogType('template');
    setTplName('');
    setTplDesc('');
    setTplSystem('');
    setTplUser('');
    setDialogOpen(true);
  };

  const saveLLM = async () => {
    await fetch('/api/llm-configs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: llmName,
        provider: llmProvider,
        modelId: llmModelId,
        apiKey: llmApiKey,
        baseUrl: llmBaseUrl,
        parameters: { temperature: parseFloat(llmTemp), maxTokens: parseInt(llmMaxTokens) },
        isDefault: llmIsDefault,
      })
    });
    setDialogOpen(false);
    loadLLMConfigs();
  };

  const saveTemplate = async () => {
    await fetch('/api/templates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: tplName,
        description: tplDesc,
        systemTemplate: tplSystem,
        userTemplate: tplUser,
      })
    });
    setDialogOpen(false);
    loadTemplates();
  };

  const deleteLLM = async (id: string) => {
    await fetch(`/api/llm-configs/${id}`, { method: 'DELETE' });
    loadLLMConfigs();
  };

  const deleteTemplate = async (id: string) => {
    await fetch(`/api/templates/${id}`, { method: 'DELETE' });
    loadTemplates();
  };

  const setDefaultLLM = async (id: string) => {
    await fetch(`/api/llm-configs/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isDefault: true }),
    });
    loadLLMConfigs();
  };

  const providerLabels: Record<string, string> = {
    openai: 'OpenAI', claude: 'Claude', gemini: 'Gemini',
    deepseek: 'DeepSeek', qwen: '通义千问', openrouter: 'OpenRouter',
    local: '本地模型', mimo: 'Mimo', kobold: 'KoboldAI', novelai: 'NovelAI'
  };

  return (
    <div className="h-full p-4 md:p-6 overflow-y-auto custom-scrollbar">
      <h2 className="text-2xl font-bold mb-6 flex items-center gap-2">
        <Settings className="h-6 w-6 text-mood" />
        设置
      </h2>

      <Tabs defaultValue="llm" className="w-full">
        <TabsList className="mb-6">
          <TabsTrigger value="llm" className="gap-2">
            <Cpu className="h-4 w-4" /> 模型配置
          </TabsTrigger>
          <TabsTrigger value="templates" className="gap-2">
            <FileText className="h-4 w-4" /> 提示词模板
          </TabsTrigger>
        </TabsList>

        {initialLoading ? (
          <div className="space-y-4">
            {[1, 2].map(i => (
              <Card key={i} className="glass-card border-0 animate-pulse">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <div className="h-5 bg-muted/30 rounded w-1/3" />
                    <div className="h-7 w-7 bg-muted/20 rounded" />
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <div className="h-3 bg-muted/20 rounded w-1/2" />
                    <div className="h-3 bg-muted/20 rounded w-2/3" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
        <>
        {/* LLM Configs Tab */}
        <TabsContent value="llm">
          <div className="flex justify-between items-center mb-4">
            <p className="text-sm text-muted-foreground">
              配置 AI 模型参数，支持 OpenAI 兼容接口
            </p>
            <Button onClick={openCreateLLM} className="bg-mood hover:bg-mood/90 text-white">
              <Plus className="h-4 w-4 mr-2" /> 添加模型
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {llmConfigs.map(config => (
              <Card key={config.id} className="glass-card border-0">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base flex items-center gap-2">
                      {config.name}
                      {config.isDefault && (
                        <Badge className="bg-mood/20 text-mood text-[10px]">
                          <Star className="h-3 w-3 mr-0.5" /> 默认
                        </Badge>
                      )}
                    </CardTitle>
                    <div className="flex gap-1">
                      {!config.isDefault && (
                        <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setDefaultLLM(config.id)}>
                          设为默认
                        </Button>
                      )}
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => deleteLLM(config.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-1 text-sm text-muted-foreground">
                    <p>Provider: <span className="text-foreground">{providerLabels[config.provider] || config.provider}</span></p>
                    <p>Model: <span className="text-foreground font-mono text-xs">{config.modelId}</span></p>
                    {config.parameters && (
                      <>
                        <p>Temperature: <span className="text-foreground">{(config.parameters as Record<string, number>)?.temperature || '默认'}</span></p>
                        <p>Max Tokens: <span className="text-foreground">{(config.parameters as Record<string, number>)?.maxTokens || '默认'}</span></p>
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {llmConfigs.length === 0 && (
            <div className="text-center py-12">
              <Cpu className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-muted-foreground mb-3">暂无模型配置</p>
              <Button onClick={openCreateLLM} className="bg-mood hover:bg-mood/90 text-white">添加第一个模型</Button>
            </div>
          )}
        </TabsContent>

        {/* Templates Tab */}
        <TabsContent value="templates">
          <div className="flex justify-between items-center mb-4">
            <p className="text-sm text-muted-foreground">
              管理提示词模板，控制 AI 的对话风格和行为
            </p>
            <Button onClick={openCreateTemplate} className="bg-mood hover:bg-mood/90 text-white">
              <Plus className="h-4 w-4 mr-2" /> 创建模板
            </Button>
          </div>

          <div className="space-y-4">
            {templates.map(template => (
              <Card key={template.id} className="glass-card border-0">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base">{template.name}</CardTitle>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => deleteTemplate(template.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  {template.description && (
                    <p className="text-sm text-muted-foreground">{template.description}</p>
                  )}
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {template.systemTemplate && (
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">System Template</label>
                        <pre className="text-xs bg-muted/50 rounded-lg p-3 mt-1 whitespace-pre-wrap font-mono max-h-32 overflow-y-auto">
                          {template.systemTemplate}
                        </pre>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {templates.length === 0 && (
            <div className="text-center py-12">
              <FileText className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-muted-foreground mb-3">暂无模板</p>
              <Button onClick={openCreateTemplate} className="bg-mood hover:bg-mood/90 text-white">创建第一个模板</Button>
            </div>
          )}
        </TabsContent>
        </>
        )}
      </Tabs>

      {/* Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{dialogType === 'llm' ? '添加模型配置' : '创建提示词模板'}</DialogTitle>
          </DialogHeader>

          {dialogType === 'llm' ? (
            <div className="space-y-4 pt-4">
              <div>
                <label className="text-sm font-medium mb-1 block">名称 *</label>
                <Input value={llmName} onChange={(e) => setLlmName(e.target.value)} placeholder="例如: GPT-4" />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Provider</label>
                <select
                  value={llmProvider}
                  onChange={(e) => setLlmProvider(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  {Object.entries(providerLabels).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Model ID *</label>
                <Input value={llmModelId} onChange={(e) => setLlmModelId(e.target.value)} placeholder="例如: gpt-4o-mini" />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">API Key</label>
                <Input type="password" value={llmApiKey} onChange={(e) => setLlmApiKey(e.target.value)} placeholder="sk-..." />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Base URL (可选)</label>
                <Input value={llmBaseUrl} onChange={(e) => setLlmBaseUrl(e.target.value)} placeholder="https://api.openai.com/v1" />
              </div>
              <div className="flex gap-4">
                <div className="flex-1">
                  <label className="text-sm font-medium mb-1 block">Temperature</label>
                  <Input type="number" step="0.1" value={llmTemp} onChange={(e) => setLlmTemp(e.target.value)} />
                </div>
                <div className="flex-1">
                  <label className="text-sm font-medium mb-1 block">Max Tokens</label>
                  <Input type="number" value={llmMaxTokens} onChange={(e) => setLlmMaxTokens(e.target.value)} />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Switch checked={llmIsDefault} onCheckedChange={setLlmIsDefault} />
                <label className="text-sm">设为默认模型</label>
              </div>
              <Button onClick={saveLLM} disabled={!llmName || !llmModelId} className="w-full bg-mood hover:bg-mood/90 text-white">
                添加
              </Button>
            </div>
          ) : (
            <div className="space-y-4 pt-4">
              <div>
                <label className="text-sm font-medium mb-1 block">名称 *</label>
                <Input value={tplName} onChange={(e) => setTplName(e.target.value)} placeholder="模板名称" />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">描述</label>
                <Input value={tplDesc} onChange={(e) => setTplDesc(e.target.value)} placeholder="模板描述" />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">System Template</label>
                <Textarea value={tplSystem} onChange={(e) => setTplSystem(e.target.value)} placeholder="系统提示词模板，支持 {{char}}, {{user}}, {{world_info}} 等变量" rows={6} className="font-mono text-xs" />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">User Template</label>
                <Textarea value={tplUser} onChange={(e) => setTplUser(e.target.value)} placeholder="用户消息模板" rows={3} className="font-mono text-xs" />
              </div>
              <Button onClick={saveTemplate} disabled={!tplName} className="w-full bg-mood hover:bg-mood/90 text-white">
                创建
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
