'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useAppStore } from '@/stores/app-store';
import { MessageBubble } from './message-bubble';
import { ChatInput } from './chat-input';
import { SessionSettings } from './session-settings';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Plus, Settings2, Users, MapPin, Drama } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface Message {
  id: string;
  role: string;
  characterId: string | null;
  content: string;
  type: string;
  createdAt: string;
  character?: { name: string; avatar: string | null } | null;
}

interface GroupMember {
  id: string;
  characterId: string;
  character: { id: string; name: string; avatar: string | null; description: string | null; personality: string | null };
}

interface SessionData {
  id: string;
  title: string;
  characterId: string | null;
  worldId: string | null;
  llmConfigId: string | null;
  promptTemplateId: string | null;
  autonomyLevel: string;
  messageCount: number;
  totalTokens: number;
  isGroupChat: boolean;
  locationId?: string;
  communicationMethodId?: string;
  memberCount?: number;
  character?: { name: string; avatar: string | null; description: string; personality: string } | null;
  world?: { name: string; description: string; entries: Array<{ key: string; content: string; type: string }> } | null;
  messages: Message[];
  groupMembers?: GroupMember[];
}

interface CharacterOption {
  id: string;
  name: string;
  avatar: string | null;
  description: string | null;
  personality: string | null;
}

interface WorldOption {
  id: string;
  name: string;
  description: string | null;
}

interface LocationOption {
  id: string;
  name: string;
  description: string;
  locationChars?: Array<{ characterId: string; character: { id: string; name: string } }>;
}

// Parse group chat message content to extract character prefix [角色名]
function parseGroupChatContent(content: string): { characterName: string | null; text: string } {
  const match = content.match(/^\[([^\]]+)\]\s*([\s\S]*)/);
  if (match) {
    return { characterName: match[1].trim(), text: match[2].trim() };
  }
  return { characterName: null, text: content };
}

// Split a group chat message with multiple [Name] blocks into individual messages
function splitGroupChatMessage(msg: Message, members?: GroupMember[]): Message[] {
  if (msg.role !== 'assistant') return [msg];
  const regex = /\[([^\]]+)\]\s*/g;
  const segments: Array<{ name: string; text: string; start: number }> = [];
  let match;
  while ((match = regex.exec(msg.content)) !== null) {
    segments.push({ name: match[1].trim(), text: '', start: match.index + match[0].length });
  }
  if (segments.length === 0) return [msg];

  for (let i = 0; i < segments.length; i++) {
    // Find the next segment's position using regex to avoid false matches inside text
    let end = msg.content.length;
    if (i + 1 < segments.length) {
      const nextSegIdx = msg.content.indexOf(`[${segments[i + 1].name}]`, segments[i].start);
      if (nextSegIdx !== -1) end = nextSegIdx;
    }
    segments[i].text = msg.content.substring(segments[i].start, end).trim();
  }

  return segments.map((seg, i) => {
    // Try exact match first, then fuzzy match (trim, case-insensitive)
    let member = members?.find(m => m.character.name === seg.name);
    if (!member && members) {
      const normName = seg.name.trim().toLowerCase();
      member = members.find(m => m.character.name.trim().toLowerCase() === normName);
    }
    return {
      ...msg,
      id: `${msg.id}-split-${i}`,
      content: seg.text,
      characterId: member?.characterId || null,
      character: member
        ? { name: member.character.name, avatar: member.character.avatar }
        : { name: seg.name, avatar: null },
    };
  });
}

export function ChatView() {
  const { currentSessionId, setCurrentSessionId, setCurrentView, isStreaming, setIsStreaming, setSessionInfo, playerCharacter, bumpLocationVersion, bumpCharacterVersion, bumpStoryVersion } = useAppStore();
  const [session, setSession] = useState<SessionData | null>(null);
  const [streamingContent, setStreamingContent] = useState('');
  const [streamingCharName, setStreamingCharName] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const roundCountRef = useRef(0);
  const prevSessionIdRef = useRef<string | null>(null);

  // New session dialog state
  const [newSessionDialogOpen, setNewSessionDialogOpen] = useState(false);
  const [availableCharacters, setAvailableCharacters] = useState<CharacterOption[]>([]);
  const [availableWorlds, setAvailableWorlds] = useState<WorldOption[]>([]);
  const [selectedCharId, setSelectedCharId] = useState<string>('');
  const [selectedWorldId, setSelectedWorldId] = useState<string>('');

  // Group chat members for display
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([]);

  // Stories that the current character belongs to
  const [charStories, setCharStories] = useState<Array<{ id: string; title: string }>>([]);

  // Location tracking
  const [locations, setLocations] = useState<LocationOption[]>([]);
  const [locationPopoverOpen, setLocationPopoverOpen] = useState(false);
  const [membersPopoverOpen, setMembersPopoverOpen] = useState(false);
  const [locationAnalyzing, setLocationAnalyzing] = useState(false);
  const [locationResult, setLocationResult] = useState<string | null>(null);
  const [locationAnalysisOpen, setLocationAnalysisOpen] = useState(false);
  const [locationAnalysis, setLocationAnalysis] = useState<{ prompt: string; aiResponse: string; moved: boolean; location?: string; newLocations?: string[] } | null>(null);

  // Round analysis (10-round auto-analysis)
  const [roundAnalyzing, setRoundAnalyzing] = useState(false);
  const [roundResult, setRoundResult] = useState<string | null>(null);
  const [roundAnalysisOpen, setRoundAnalysisOpen] = useState(false);
  const [roundAnalysis, setRoundAnalysis] = useState<{ result: string; prompt: string; aiResponse: string; summary?: string[] } | null>(null);

  // Story analysis (every 10 rounds)
  const [storyAnalyzing, setStoryAnalyzing] = useState(false);
  const [storyResult, setStoryResult] = useState<string | null>(null);

  // Member management for communication group chats
  const [addMemberDialogOpen, setAddMemberDialogOpen] = useState(false);
  const [availableMembers, setAvailableMembers] = useState<Array<{ id: string; name: string; description: string }>>([]);

  // Load session data
  const loadSession = useCallback(async () => {
    if (!currentSessionId) {
      setSession(null);
      setMessages([]);
      setGroupMembers([]);
      setCharStories([]);
      setLocations([]);
      setSessionInfo({ tokenCount: 0, modelName: null });
      return;
    }
    try {
      const res = await fetch(`/api/sessions/${currentSessionId}`);
      if (!res.ok) {
        console.error('Failed to load session:', res.status);
        setSession(null);
        setMessages([]);
        return;
      }
      const data = await res.json();
      setSession(data);

      // Reset round counter when session changes to avoid carry-over from previous sessions
      if (prevSessionIdRef.current !== currentSessionId) {
        prevSessionIdRef.current = currentSessionId;
        roundCountRef.current = 0;
      }
      setGroupMembers(data.groupMembers || []);
      // Split group chat messages by [Name] prefix
      const rawMessages = data.messages || [];
      if (data.isGroupChat) {
        const members: GroupMember[] = data.groupMembers || [];
        setMessages(rawMessages.flatMap((m: Message) => splitGroupChatMessage(m, members)));
      } else {
        setMessages(rawMessages);
      }
      setLocations(data.locations || data.world?.locations || []);

      // Fetch stories for the current character (1-on-1) or extract from title (group chat)
      if (data.isGroupChat) {
        // Group chat title is "剧情名 - 位置名" format
        const titleParts = (data.title || '').split(' - ');
        if (titleParts.length >= 2) {
          setCharStories([{ id: 'group', title: titleParts[0] }]);
        } else {
          setCharStories([]);
        }
      } else if (data.characterId) {
        try {
          const storiesRes = await fetch('/api/stories');
          if (storiesRes.ok) {
            const allStories = await storiesRes.json();
            const matched: Array<{ id: string; title: string }> = [];
            for (const story of allStories) {
              try {
                const detailRes = await fetch(`/api/stories/${story.id}`);
                if (detailRes.ok) {
                  const detail = await detailRes.json();
                  const arcRecords = detail.arcRecords || [];
                  if (arcRecords.some((r: { characterId?: string }) => r.characterId === data.characterId)) {
                    matched.push({ id: story.id, title: story.title });
                  }
                }
              } catch { /* ignore individual story errors */ }
            }
            setCharStories(matched);
          }
        } catch { setCharStories([]); }
      } else {
        setCharStories([]);
      }

      // Get model name
      let modelName = null;
      if (data.llmConfigId) {
        try {
          const llmRes = await fetch('/api/llm-configs');
          const configs = await llmRes.json();
          const cfg = configs.find((c: { id: string }) => c.id === data.llmConfigId);
          if (cfg) modelName = cfg.name;
        } catch { /* ignore */ }
      }

      const currentLoc = (data.locations || data.world?.locations || []).find(
        (l: LocationOption) => l.id === data.locationId
      );

      setSessionInfo({
        tokenCount: data.totalTokens || 0,
        modelName,
        locationName: currentLoc?.name || null,
      });
    } catch (error) {
      console.error('Failed to load session:', error);
    }
  }, [currentSessionId, setSessionInfo]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  // Auto-scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      const container = scrollRef.current;
      container.scrollTop = container.scrollHeight;
    }
  }, [messages, streamingContent]);

  // Story analysis is now triggered every 10 rounds (see round counting below)

  // Open new session dialog and load data
  const openNewSessionDialog = useCallback(async () => {
    try {
      const [charRes, worldRes] = await Promise.all([
        fetch('/api/characters').then(r => r.json()),
        fetch('/api/worlds').then(r => r.json()),
      ]);
      setAvailableCharacters(charRes);
      setAvailableWorlds(worldRes);
      // Default to first character and first world
      setSelectedCharId(charRes[0]?.id || '');
      setSelectedWorldId(worldRes[0]?.id || '');
      setNewSessionDialogOpen(true);
    } catch (err) {
      console.error('Failed to load characters/worlds:', err);
    }
  }, []);

  // Create a new session with selected character and world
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
        console.error('Failed to create/find session:', res.status);
        return;
      }
      const sessionData = await res.json();
      setCurrentSessionId(sessionData.id);
      setNewSessionDialogOpen(false);
    } catch (err) {
      console.error('Failed to create session:', err);
    }
  }, [selectedCharId, selectedWorldId, availableCharacters, availableWorlds, setCurrentSessionId]);

  // Resolve character info for a message (supports group chat)
  const resolveMessageCharacter = useCallback((msg: Message): { name: string; avatar: string | null; personality: string } | null => {
    // For group chat, try to resolve from groupMembers
    if (session?.isGroupChat) {
      // First check if message has characterId set
      if (msg.characterId) {
        const member = groupMembers.find(m => m.characterId === msg.characterId);
        if (member) {
          return { name: member.character.name, avatar: member.character.avatar, personality: '' };
        }
      }
      // For assistant messages in group chat, try to parse [角色名] prefix
      if (msg.role === 'assistant') {
        const parsed = parseGroupChatContent(msg.content);
        if (parsed.characterName) {
          // Find the member by name
          const member = groupMembers.find(m => m.character.name === parsed.characterName);
          if (member) {
            return { name: member.character.name, avatar: member.character.avatar, personality: '' };
          }
          // Return with parsed name even if not found in members
          return { name: parsed.characterName, avatar: null, personality: '' };
        }
      }
      // Fallback: use msg.character if set (from splitGroupChatMessage)
      if (msg.character?.name) {
        return { name: msg.character.name, avatar: msg.character.avatar ?? null, personality: '' };
      }
    }
    // Fallback to session character for 1-on-1
    return session?.character || null;
  }, [session?.isGroupChat, session?.character, groupMembers]);

  const sendMessage = useCallback(async (content: string) => {
    if (!currentSessionId || !content.trim() || isStreaming) return;

    setIsStreaming(true);
    setStreamingContent('');

    // Add user message immediately
    const userMsg: Message = {
      id: `temp-${Date.now()}`,
      role: 'user',
      characterId: null,
      content,
      type: 'dialogue',
      createdAt: new Date().toISOString(),
    };
    setMessages(prev => [...prev, userMsg]);

    try {
      abortRef.current = new AbortController();
      const response = await fetch(`/api/sessions/${currentSessionId}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: content, stream: true }),
        signal: abortRef.current.signal,
      });

      if (!response.ok) throw new Error('Chat request failed');

      const reader = response.body?.getReader();
      if (!reader) throw new Error('No reader available');

      const decoder = new TextDecoder();
      let buffer = '';
      let fullContent = '';
      // Group chat: track current character being streamed
      let gcCurrentCharName = '';
      let gcCurrentCharContent = '';
      let gcFinalizedMessages: Message[] = [];

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.type === 'chunk' && data.content) {
                fullContent += data.content;

                if (session?.isGroupChat) {
                  // Detect [Name] prefix changes in real-time
                  const nameMatch = fullContent.match(/\[([^\]]+)\]\s*/);
                  const detectedName = nameMatch ? nameMatch[1].trim() : '';

                  if (detectedName && detectedName !== gcCurrentCharName) {
                    // New character started speaking — finalize previous
                    if (gcCurrentCharName && gcCurrentCharContent.trim()) {
                      const member = groupMembers.find(m => m.character.name === gcCurrentCharName);
                      gcFinalizedMessages.push({
                        id: `gc-${Date.now()}-${gcFinalizedMessages.length}`,
                        role: 'assistant',
                        characterId: member?.characterId || null,
                        content: gcCurrentCharContent.trim(),
                        type: 'dialogue',
                        createdAt: new Date().toISOString(),
                        character: member ? { name: member.character.name, avatar: member.character.avatar } : undefined,
                      });
                      setMessages(prev => [...prev, gcFinalizedMessages[gcFinalizedMessages.length - 1]]);
                    }
                    gcCurrentCharName = detectedName;
                    setStreamingCharName(detectedName);
                    // Extract content after the [Name] prefix
                    // Use lastIndexOf to handle cases where the same character name appears multiple times
                    const afterPrefix = fullContent.lastIndexOf(`[${detectedName}]`);
                    gcCurrentCharContent = fullContent.substring(afterPrefix + `[${detectedName}]`.length);
                  } else {
                    // Same character, accumulate content after the first [Name]
                    if (gcCurrentCharName) {
                      // Use lastIndexOf to correctly find the latest occurrence of the character prefix
                      const afterPrefix = fullContent.lastIndexOf(`[${gcCurrentCharName}]`);
                      gcCurrentCharContent = fullContent.substring(afterPrefix + `[${gcCurrentCharName}]`.length);
                    } else {
                      gcCurrentCharContent = fullContent;
                    }
                  }
                  // Show streaming for current character only
                  setStreamingContent(gcCurrentCharContent);
                } else {
                  setStreamingContent(fullContent);
                }
              } else if (data.type === 'end') {
                if (session?.isGroupChat) {
                  // Finalize the last character's message
                  if (gcCurrentCharName && gcCurrentCharContent.trim()) {
                    const member = groupMembers.find(m => m.character.name === gcCurrentCharName);
                    const lastMsg: Message = {
                      id: `gc-${Date.now()}-last`,
                      role: 'assistant',
                      characterId: member?.characterId || null,
                      content: gcCurrentCharContent.trim(),
                      type: 'dialogue',
                      createdAt: new Date().toISOString(),
                      character: member ? { name: member.character.name, avatar: member.character.avatar } : undefined,
                    };
                    setMessages(prev => [...prev, lastMsg]);
                  } else if (!gcCurrentCharName) {
                    // No [Name] prefix at all — single message fallback
                    const member = groupMembers[0];
                    setMessages(prev => [...prev, {
                      id: `gc-${Date.now()}-single`,
                      role: 'assistant',
                      characterId: member?.characterId || null,
                      content: fullContent,
                      type: 'dialogue',
                      createdAt: new Date().toISOString(),
                      character: member ? { name: member.character.name, avatar: member.character.avatar } : undefined,
                    }]);
                  }
                } else {
                  // 1-on-1 chat
                  const assistantMsg: Message = {
                    id: data.messageId || `msg-${Date.now()}`,
                    role: 'assistant',
                    characterId: session?.characterId || null,
                    content: fullContent,
                    type: 'dialogue',
                    createdAt: new Date().toISOString(),
                    character: resolveMessageCharacter({
                      id: '', role: 'assistant', characterId: session?.characterId || null,
                      content: fullContent, type: 'dialogue',
                      createdAt: new Date().toISOString(),
                    }),
                  };
                  setMessages(prev => [...prev, assistantMsg]);
                }
                setStreamingContent('');
                setStreamingCharName('');
                loadSession();
                // AI location analysis (fire-and-forget)
                if (session?.worldId) {
                  setLocationAnalyzing(true);
                  setLocationResult(null);
                  // For group chat, send all character IDs; for 1-on-1, send the single characterId
                  const analysisBody: Record<string, unknown> = {
                    sessionId: currentSessionId,
                    worldId: session.worldId,
                  };
                  if (session.isGroupChat) {
                    analysisBody.characterIds = groupMembers.map(m => m.characterId);
                  } else {
                    analysisBody.characterId = session.characterId;
                  }
                  fetch('/api/ai-analyze-location', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(analysisBody),
                  }).then(async (res) => {
                    const data = await res.json();
                    setLocationAnalysis({
                      prompt: data.prompt || '',
                      aiResponse: data.aiResponse || '',
                      moved: data.moved,
                      location: data.location,
                      newLocations: data.newLocations,
                    });
                    if (res.ok) {
                      if (data.moved) {
                        setLocationResult(`移动到了 ${data.location}`);
                        loadSession();
                        bumpLocationVersion();
                      } else if (data.newLocations && data.newLocations.length > 0) {
                        setLocationResult(`新增位置: ${data.newLocations.join('、')}`);
                        bumpLocationVersion();
                      } else {
                        setLocationResult('位置未变');
                      }
                    }
                  }).catch(() => {
                    setLocationResult(null);
                  }).finally(() => {
                    setLocationAnalyzing(false);
                    setTimeout(() => setLocationResult(null), 3000);
                  });
                }
                // Round counting and auto-analysis
                roundCountRef.current++;
                if (roundCountRef.current % 5 === 0 && session?.worldId) {
                  setRoundAnalyzing(true);
                  // Build characterIds: for 1-on-1 use session character, for group use all members
                  const analysisCharIds = session.isGroupChat
                    ? groupMembers.map(m => m.characterId)
                    : session.characterId ? [session.characterId] : [];
                  fetch('/api/ai-round-analysis', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ sessionId: currentSessionId, worldId: session.worldId, characterIds: analysisCharIds }),
                  }).then(async (res) => {
                    const data = await res.json();
                    setRoundAnalysis({
                      result: data.result || '分析完成',
                      prompt: data.prompt || '',
                      aiResponse: data.aiResponse || '',
                      summary: data.summary,
                    });
                    setRoundResult(data.result || '分析完成');
                    setTimeout(() => setRoundResult(null), 5000);
                    bumpCharacterVersion();
                  }).catch(() => {}).finally(() => {
                    setRoundAnalyzing(false);
                  });
                }
                // Story analysis every 10 rounds
                if (roundCountRef.current % 10 === 0 && session?.worldId) {
                  setStoryAnalyzing(true);
                  const storyCharIds = session.isGroupChat
                    ? groupMembers.map(m => m.characterId)
                    : session.characterId ? [session.characterId] : [];
                  fetch('/api/ai-story-analysis', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ worldId: session.worldId, characterIds: storyCharIds }),
                  }).then(async (res) => {
                    const data = await res.json();
                    if (res.ok) {
                      setStoryResult(data.result || '剧情分析完成');
                      setTimeout(() => setStoryResult(null), 5000);
                      bumpStoryVersion();
                      bumpCharacterVersion();
                    }
                  }).catch(() => {}).finally(() => {
                    setStoryAnalyzing(false);
                  });
                }
              } else if (data.type === 'error') {
                console.error('Stream error:', data.content);
              }
            } catch {
              // Ignore parse errors for incomplete chunks
            }
          }
        }
      }
    } catch (error: unknown) {
      if (error instanceof Error && error.name !== 'AbortError') {
        console.error('Chat error:', error);
      }
    } finally {
      setIsStreaming(false);
      setStreamingContent('');
    }
  }, [currentSessionId, isStreaming, session, setIsStreaming, loadSession, messages, groupMembers, resolveMessageCharacter]);

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setStreamingContent('');
    setStreamingCharName('');
  }, [setIsStreaming]);

  const moveCharacter = async (locationId: string) => {
    if (!currentSessionId || !session?.characterId) return;
    try {
      await fetch(`/api/sessions/${currentSessionId}/move`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          characterId: session.characterId,
          locationId,
          worldId: session.worldId,
        }),
      });
      setLocationPopoverOpen(false);
      await loadSession();
      bumpLocationVersion();
    } catch (error) {
      console.error('Failed to move character:', error);
    }
  };

  // Member management for communication group chats
  const openAddMemberDialog = async () => {
    if (!session?.worldId) return;
    // Find the story for this world
    const storiesRes = await fetch('/api/stories');
    if (!storiesRes.ok) return;
    const stories = await storiesRes.json();
    const story = stories.find((s: { worldId: string }) => s.worldId === session.worldId);
    if (!story) return;
    // Fetch story details to get characters with arcs
    const storyRes = await fetch(`/api/stories/${story.id}`);
    if (!storyRes.ok) return;
    const storyData = await storyRes.json();
    const arcRecords = storyData.arcRecords || [];
    const storyCharIds = new Set<string>();
    for (const record of arcRecords) {
      if (record.characterId) storyCharIds.add(record.characterId);
    }
    // Fetch all world characters and filter to those with arcs
    const worldRes = await fetch(`/api/worlds/${session.worldId}/characters`);
    if (!worldRes.ok) return;
    const worldChars = await worldRes.json();
    const storyChars = worldChars.filter((c: { id: string }) => storyCharIds.has(c.id));
    const existingIds = new Set(groupMembers.map(m => m.characterId));
    setAvailableMembers(storyChars.filter((c: { id: string }) => !existingIds.has(c.id)));
    setAddMemberDialogOpen(true);
  };

  const addMember = async (characterId: string) => {
    if (!currentSessionId) return;
    await fetch(`/api/sessions/${currentSessionId}/group-members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ characterId }),
    });
    setAddMemberDialogOpen(false);
    await loadSession();
  };

  const removeMember = async (characterId: string) => {
    if (!currentSessionId) return;
    // Use query parameter instead of body for DELETE (better proxy/Windows compatibility)
    await fetch(`/api/sessions/${currentSessionId}/group-members?characterId=${encodeURIComponent(characterId)}`, {
      method: 'DELETE',
    });
    await loadSession();
  };

  const handleRegenerate = useCallback(async (messageId: string) => {
    if (!currentSessionId || isStreaming) return;
    // Remove the old assistant message from UI
    setMessages(prev => prev.filter(m => m.id !== messageId));
    try {
      abortRef.current = new AbortController();
      const response = await fetch(`/api/sessions/${currentSessionId}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: '', stream: true, regenerate: true, msgId: messageId }),
        signal: abortRef.current.signal,
      });
      if (!response.ok) throw new Error('Regenerate request failed');

      setIsStreaming(true);
      setStreamingContent('');

      const reader = response.body?.getReader();
      if (!reader) throw new Error('No reader available');

      const decoder = new TextDecoder();
      let buffer = '';
      let fullContent = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.type === 'chunk' && data.content) {
                fullContent += data.content;
                setStreamingContent(fullContent);
              } else if (data.type === 'end') {
                const assistantMsg: Message = {
                  id: data.messageId || `msg-${Date.now()}`,
                  role: 'assistant',
                  characterId: session?.characterId || null,
                  content: fullContent,
                  type: 'dialogue',
                  createdAt: new Date().toISOString(),
                  character: session?.character || null,
                };
                setMessages(prev => [...prev, assistantMsg]);
                setStreamingContent('');
                loadSession();
              }
            } catch {
              // Ignore parse errors
            }
          }
        }
      }
    } catch (error: unknown) {
      if (error instanceof Error && error.name !== 'AbortError') {
        console.error('Regenerate error:', error);
      }
    } finally {
      setIsStreaming(false);
      setStreamingContent('');
    }
  }, [currentSessionId, isStreaming, session, setIsStreaming, loadSession]);

  // Determine the last assistant message ID
  const lastAssistantMsgId = [...messages].reverse().find(m => m.role === 'assistant')?.id;

  // No session selected - show welcome screen
  if (!currentSessionId) {
    return (
      <div className="h-full flex items-center justify-center relative overflow-hidden">
        {/* Animated mood background glow */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full bg-mood/8 blur-[120px] animate-breathe" />
          <div className="absolute top-1/3 left-1/4 w-[300px] h-[300px] rounded-full bg-mood/5 blur-[80px] animate-float-slow" />
          <div className="absolute bottom-1/3 right-1/4 w-[250px] h-[250px] rounded-full bg-mood/4 blur-[60px] animate-float-slower" />
        </div>

        {/* Floating particles */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          {[...Array(6)].map((_, i) => (
            <motion.div
              key={i}
              className="absolute w-1 h-1 rounded-full bg-mood/30"
              style={{
                left: `${15 + i * 15}%`,
                top: `${20 + (i % 3) * 25}%`,
              }}
              animate={{
                y: [-10, 10, -10],
                opacity: [0.2, 0.6, 0.2],
              }}
              transition={{
                duration: 3 + i * 0.5,
                repeat: Infinity,
                ease: 'easeInOut',
                delay: i * 0.4,
              }}
            />
          ))}
        </div>

        <div className="text-center max-w-md relative z-10">
          {/* Animated Globe SVG */}
          <motion.div
            initial={{ scale: 0.6, opacity: 0, rotate: -10 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            transition={{ duration: 0.6, ease: [0.4, 0, 0.2, 1] }}
            className="mb-8"
          >
            <motion.div
              className="relative inline-block"
              animate={{ y: [0, -6, 0] }}
              transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
            >
              {/* Glow ring behind the globe */}
              <div className="absolute inset-0 -m-4 rounded-full bg-mood/20 blur-xl animate-pulse-slow" />
              <div className="relative w-24 h-24 rounded-full bg-mood/15 ring-2 ring-mood/25 flex items-center justify-center mx-auto"
                style={{ boxShadow: '0 0 40px -8px var(--mood-muted)' }}
              >
                <svg
                  viewBox="0 0 48 48"
                  className="w-14 h-14 text-mood"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                >
                  <circle cx="24" cy="24" r="20" />
                  <ellipse cx="24" cy="24" rx="10" ry="20" />
                  <path d="M4 24h40" />
                  <path d="M8 14h32" />
                  <path d="M8 34h32" />
                </svg>
              </div>
            </motion.div>
          </motion.div>

          <motion.h2
            initial={{ y: 10, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.15 }}
            className="text-2xl font-bold mb-3 bg-gradient-to-b from-foreground to-foreground/70 bg-clip-text text-transparent"
          >
            欢迎来到 ArcWeaver
          </motion.h2>
          <motion.p
            initial={{ y: 10, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.25 }}
            className="text-muted-foreground mb-8"
          >
            选择一个角色开始1对1对话，或在世界书中进入位置群聊
          </motion.p>
          <motion.div
            initial={{ y: 10, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.35 }}
          >
            <Button
              onClick={openNewSessionDialog}
              className="bg-mood hover:bg-mood/90 text-white h-11 px-6 rounded-xl font-medium shadow-lg transition-all duration-300 hover:shadow-xl hover:scale-[1.02] active:scale-[0.98]"
              style={{ boxShadow: '0 8px 30px -8px var(--mood-muted)' }}
            >
              <Plus className="h-4 w-4 mr-2" />
              开始新对话
            </Button>
          </motion.div>
        </div>

        {/* New Session Dialog */}
        <Dialog open={newSessionDialogOpen} onOpenChange={setNewSessionDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>开始新对话</DialogTitle>
            </DialogHeader>
            <div className="space-y-5 pt-2">
              {/* Character Selection */}
              <div>
                <label className="text-sm font-medium mb-2 block">选择角色 *</label>
                <div className="grid grid-cols-2 gap-2">
                  {availableCharacters.map(char => (
                    <button
                      key={char.id}
                      onClick={() => setSelectedCharId(char.id)}
                      className={`flex items-center gap-2.5 p-3 rounded-xl border transition-all duration-200 text-left ${
                        selectedCharId === char.id
                          ? 'border-mood bg-mood/10 ring-1 ring-mood/20 shadow-sm'
                          : 'border-border hover:border-mood/40 hover:bg-accent/30'
                      }`}
                    >
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${
                        selectedCharId === char.id
                          ? 'bg-mood/25 text-mood'
                          : 'bg-muted text-muted-foreground'
                      }`}>
                        {char.name.charAt(0)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-sm truncate">{char.name}</div>
                        {char.personality && (
                          <div className="text-[10px] text-muted-foreground truncate mt-0.5">{char.personality}</div>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
                {availableCharacters.length === 0 && (
                  <p className="text-xs text-muted-foreground text-center py-4">
                    暂无角色，请先在角色库中创建
                  </p>
                )}
              </div>

              {/* World Selection */}
              <div>
                <label className="text-sm font-medium mb-2 block">选择世界</label>
                <div className="space-y-1.5">
                  {availableWorlds.map(world => (
                    <button
                      key={world.id}
                      onClick={() => setSelectedWorldId(world.id)}
                      className={`w-full flex items-center gap-2.5 p-3 rounded-xl border transition-all duration-200 text-left ${
                        selectedWorldId === world.id
                          ? 'border-mood bg-mood/10 ring-1 ring-mood/20'
                          : 'border-border hover:border-mood/40 hover:bg-accent/30'
                      }`}
                    >
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs shrink-0 ${
                        selectedWorldId === world.id
                          ? 'bg-mood/25 text-mood'
                          : 'bg-muted text-muted-foreground'
                      }`}>
                        📖
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-sm truncate">{world.name}</div>
                        {world.description && (
                          <div className="text-[10px] text-muted-foreground truncate mt-0.5">{world.description}</div>
                        )}
                      </div>
                    </button>
                  ))}
                  {availableWorlds.length === 0 && (
                    <p className="text-xs text-muted-foreground text-center py-2">
                      暂无世界，可在世界书中创建
                    </p>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setNewSessionDialogOpen(false)}>取消</Button>
                <Button
                  onClick={createNewSession}
                  disabled={!selectedCharId}
                  className="bg-mood hover:bg-mood/90 text-white"
                >
                  开始对话
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // ========== Group Chat Header ==========
  const renderChatHeader = () => {
    if (session?.isGroupChat) {
      return (
        <div className="flex items-center gap-3">
          {/* Multiple character avatars */}
          <div className="flex -space-x-1">
            {groupMembers.slice(0, 4).map((m, i) => (
              <div
                key={m.characterId}
                className="w-7 h-7 rounded-full bg-mood/20 flex items-center justify-center text-xs font-medium ring-1 ring-background"
                style={{ zIndex: 4 - i }}
              >
                {m.character.avatar ? (
                  <img src={m.character.avatar} alt={m.character.name} className="w-full h-full rounded-full object-cover" />
                ) : (
                  m.character.name.charAt(0)
                )}
              </div>
            ))}
            {groupMembers.length > 4 && (
              <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center text-[10px] ring-1 ring-background" style={{ zIndex: 0 }}>
                +{groupMembers.length - 4}
              </div>
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-medium text-sm">{session?.title || '群聊'}</span>
              <Popover open={membersPopoverOpen} onOpenChange={setMembersPopoverOpen}>
                <PopoverTrigger asChild>
                  <button className="text-[10px] px-1.5 py-0.5 rounded-full bg-mood/15 text-mood hover:bg-mood/25 transition-colors cursor-pointer">
                    <Users className="h-2.5 w-2.5 inline mr-0.5" />
                    {groupMembers.length}人
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-56 p-2" align="start">
                  <p className="text-xs font-medium text-muted-foreground px-2 py-1 mb-1">当前成员 ({groupMembers.length})</p>
                  <div className="space-y-0.5 max-h-48 overflow-y-auto">
                    {groupMembers.map(m => (
                      <div key={m.characterId} className="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-muted/50">
                        <div className="w-6 h-6 rounded-full bg-mood/20 flex items-center justify-center text-[10px] font-medium shrink-0">
                          {m.character.avatar ? (
                            <img src={m.character.avatar} alt={m.character.name} className="w-full h-full rounded-full object-cover" />
                          ) : (
                            m.character.name.charAt(0)
                          )}
                        </div>
                        <span className="text-sm truncate">{m.character.name}</span>
                      </div>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
            {charStories.length > 0 && (
              <span className="inline-flex items-center rounded-full bg-mood/15 px-2 py-0.5 text-[10px] text-mood">
                <Drama className="h-2.5 w-2.5 mr-0.5" />{charStories[0].title}
              </span>
            )}
            {session?.world && (
              <span className="text-xs text-muted-foreground">
                📖 {session.world.name}
              </span>
            )}
            {session?.communicationMethodId && (
              <Button size="sm" variant="ghost" className="h-6 text-[10px] gap-1 mt-1" onClick={openAddMemberDialog}>
                <Plus className="h-3 w-3" /> 添加群友
              </Button>
            )}
          </div>
        </div>
      );
    }

    // 1-on-1 header
    return (
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-full bg-mood/20 flex items-center justify-center text-sm">
          {session?.character?.name?.charAt(0) || '?'}
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-medium text-sm">{session?.character?.name || 'AI助手'}</span>
          {charStories.map(s => (
            <span key={s.id} className="inline-flex items-center rounded-full bg-mood/15 px-2 py-0.5 text-[10px] text-mood">
              <Drama className="h-2.5 w-2.5 mr-0.5" />{s.title}
            </span>
          ))}
          {session?.world && (
            <span className="text-xs text-muted-foreground ml-1">
              📖 {session.world.name}
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="h-full flex flex-col min-h-0">
      {/* Chat Header */}
      <div className="h-12 shrink-0 flex items-center justify-between px-4 border-b border-border glass" style={{ borderRadius: 0 }}>
        <div className="flex items-center gap-2">
          {renderChatHeader()}
          {playerCharacter && !session?.isGroupChat && (
            <div className="flex items-center gap-1 ml-2 px-2 py-0.5 rounded-full bg-mood/10 text-[10px] text-mood">
              <span>你: {playerCharacter.name}</span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-1">
          {/* Location Analysis Status */}
          {locationAnalyzing && (
            <span className="text-[10px] text-muted-foreground animate-pulse">分析位置中...</span>
          )}
          {locationResult && !locationAnalyzing && (
            <button
              className="text-[10px] text-mood hover:underline cursor-pointer"
              onClick={() => { if (locationAnalysis) setLocationAnalysisOpen(true); }}
            >
              {locationResult}
            </button>
          )}
          {/* Round Analysis Status */}
          {roundAnalyzing && (
            <span className="text-[10px] text-muted-foreground animate-pulse">AI分析中...</span>
          )}
          {roundResult && !roundAnalyzing && (
            <button
              className="text-[10px] text-mood hover:underline cursor-pointer"
              onClick={() => { if (roundAnalysis) setRoundAnalysisOpen(true); }}
            >
              {roundResult}
            </button>
          )}
          {/* Story Analysis Status */}
          {storyAnalyzing && (
            <span className="text-[10px] text-muted-foreground animate-pulse">剧情分析中...</span>
          )}
          {storyResult && !storyAnalyzing && (
            <span className="text-[10px] text-mood">{storyResult}</span>
          )}
          {/* Location Selector */}
          {!session?.isGroupChat && session?.worldId && locations.length > 0 && (
            <Popover open={locationPopoverOpen} onOpenChange={setLocationPopoverOpen}>
              <PopoverTrigger asChild>
                <Button variant="ghost" size="sm" className="h-7 text-xs gap-1">
                  <MapPin className="h-3 w-3" />
                  {locations.find(l => l.id === session?.locationId)?.name || '选择位置'}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-64 p-2" align="end">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground px-2 py-1">移动到位置</p>
                  {locations.map(loc => (
                    <button
                      key={loc.id}
                      onClick={() => moveCharacter(loc.id)}
                      className={`w-full text-left px-3 py-2 rounded-md text-sm transition-colors ${
                        loc.id === session?.locationId
                          ? 'bg-mood/15 text-mood font-medium'
                          : 'hover:bg-muted'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <MapPin className="h-3.5 w-3.5 flex-shrink-0" />
                        <div className="min-w-0">
                          <div className="truncate">{loc.name}</div>
                          {loc.locationChars && loc.locationChars.length > 0 && (
                            <p className="text-[10px] text-muted-foreground truncate">
                              在场: {loc.locationChars.map(lc => lc.character.name).join('、')}
                            </p>
                          )}
                          {!loc.locationChars?.length && loc.description && (
                            <p className="text-[10px] text-muted-foreground truncate">{loc.description}</p>
                          )}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          )}
          {/* Settings Button */}
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs gap-1"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings2 className="h-3 w-3" />
            设置
          </Button>
        </div>
      </div>

      {/* Messages Area - Fixed height with scroll */}
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 space-y-4">
        <AnimatePresence>
          {messages.map((msg, idx) => {
            // System messages: centered notification style
            if (msg.role === 'system') {
              return (
                <motion.div key={msg.id || idx} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center">
                  <span className="text-xs text-muted-foreground bg-muted/50 px-3 py-1 rounded-full">{msg.content}</span>
                </motion.div>
              );
            }
            // For group chat, resolve the character for each message
            const msgCharacter = session?.isGroupChat ? resolveMessageCharacter(msg) : (msg.character || session?.character);

            return (
              <MessageBubble
                key={msg.id || idx}
                message={msg}
                character={msgCharacter}
                isLastAssistant={msg.id === lastAssistantMsgId && msg.role === 'assistant'}
                onRegenerate={msg.id === lastAssistantMsgId && msg.role === 'assistant' ? handleRegenerate : undefined}
              />
            );
          })}
        </AnimatePresence>

        {/* Streaming content */}
        {isStreaming && streamingContent && (
          <MessageBubble
            message={{
              id: 'streaming',
              role: 'assistant',
              characterId: null,
              content: streamingContent,
              type: 'dialogue',
              createdAt: new Date().toISOString(),
            }}
            character={session?.isGroupChat
              ? (() => {
                  if (streamingCharName) {
                    const member = groupMembers.find(m => m.character.name === streamingCharName);
                    return member ? { name: member.character.name, avatar: member.character.avatar, personality: member.character.personality || '' } : { name: streamingCharName, avatar: null, personality: '' };
                  }
                  return null;
                })()
              : session?.character
            }
            isStreaming
          />
        )}

        {/* Typing indicator */}
        {isStreaming && !streamingContent && (
          <div className="flex items-center gap-2 message-enter">
            {session?.isGroupChat ? (
              <div className="w-7 h-7 rounded-full bg-mood/20 flex items-center justify-center text-xs">
                <Users className="h-3.5 w-3.5 text-mood" />
              </div>
            ) : (
              <div className="w-7 h-7 rounded-full bg-mood/20 flex items-center justify-center text-xs">
                {session?.character?.name?.charAt(0) || '?'}
              </div>
            )}
            <div className="glass px-4 py-3">
              <div className="flex gap-1.5">
                <div className="w-2 h-2 rounded-full bg-mood typing-dot" />
                <div className="w-2 h-2 rounded-full bg-mood typing-dot" />
                <div className="w-2 h-2 rounded-full bg-mood typing-dot" />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Input Area */}
      <ChatInput
        onSend={sendMessage}
        onStop={stopStreaming}
        isStreaming={isStreaming}
      />

      {/* Session Settings Sheet */}
      <SessionSettings
        sessionId={currentSessionId}
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        onSessionUpdated={loadSession}
      />

      {/* Location Analysis Dialog */}
      <Dialog open={locationAnalysisOpen} onOpenChange={setLocationAnalysisOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>位置分析详情</DialogTitle>
          </DialogHeader>
          {locationAnalysis && (
            <div className="space-y-4 pt-2">
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-1">分析结果</p>
                <p className={`text-sm font-medium ${locationAnalysis.moved ? 'text-mood' : 'text-muted-foreground'}`}>
                  {locationAnalysis.moved ? `✅ 角色移动到了 ${locationAnalysis.location}` : '➡️ 位置未变'}
                </p>
                {locationAnalysis.newLocations && locationAnalysis.newLocations.length > 0 && (
                  <p className="text-xs text-mood mt-1">
                    📍 新增位置: {locationAnalysis.newLocations.join('、')}
                  </p>
                )}
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-1">AI 提示词</p>
                <pre className="text-xs bg-muted/50 p-3 rounded-md whitespace-pre-wrap break-words font-mono">
                  {locationAnalysis.prompt}
                </pre>
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-1">AI 返回</p>
                <pre className="text-xs bg-muted/50 p-3 rounded-md whitespace-pre-wrap break-words font-mono">
                  {locationAnalysis.aiResponse}
                </pre>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Add Member Dialog */}
      <Dialog open={addMemberDialogOpen} onOpenChange={setAddMemberDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>添加群友</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 pt-2 max-h-60 overflow-y-auto">
            {/* Current members */}
            {groupMembers.length > 0 && (
              <div className="mb-3">
                <p className="text-xs font-medium text-muted-foreground mb-1">当前成员</p>
                <div className="flex flex-wrap gap-1">
                  {groupMembers.map(m => (
                    <span key={m.characterId} className="inline-flex items-center gap-1 text-xs bg-secondary px-2 py-0.5 rounded">
                      {m.character.name}
                      <button onClick={() => removeMember(m.characterId)} className="text-muted-foreground hover:text-destructive ml-0.5">×</button>
                    </span>
                  ))}
                </div>
              </div>
            )}
            {/* Available characters */}
            <p className="text-xs font-medium text-muted-foreground">可添加角色</p>
            {availableMembers.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-4">没有可添加的角色</p>
            ) : (
              availableMembers.map(c => (
                <button
                  key={c.id}
                  onClick={() => addMember(c.id)}
                  className="w-full text-left px-3 py-2 rounded-md text-sm hover:bg-muted transition-colors"
                >
                  <p className="font-medium">{c.name}</p>
                  {c.description && <p className="text-xs text-muted-foreground truncate">{c.description}</p>}
                </button>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Round Analysis Dialog */}
      <Dialog open={roundAnalysisOpen} onOpenChange={setRoundAnalysisOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>AI 分析详情</DialogTitle>
          </DialogHeader>
          {roundAnalysis && (
            <div className="space-y-4 pt-2">
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-1">分析结果</p>
                <p className="text-sm font-medium text-mood">{roundAnalysis.result}</p>
                {roundAnalysis.summary && roundAnalysis.summary.length > 0 && (
                  <ul className="text-xs text-muted-foreground mt-1 space-y-0.5">
                    {roundAnalysis.summary.map((s, i) => <li key={i}>• {s}</li>)}
                  </ul>
                )}
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-1">AI 提示词</p>
                <pre className="text-xs bg-muted/50 p-3 rounded-md whitespace-pre-wrap break-words font-mono">
                  {roundAnalysis.prompt}
                </pre>
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-1">AI 返回</p>
                <pre className="text-xs bg-muted/50 p-3 rounded-md whitespace-pre-wrap break-words font-mono">
                  {roundAnalysis.aiResponse}
                </pre>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
