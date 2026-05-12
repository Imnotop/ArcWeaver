'use client';

import { motion } from 'framer-motion';
import { User, Bot, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface MessageProps {
  message: {
    id: string;
    role: string;
    content: string;
    type: string;
    createdAt: string;
  };
  character?: { name: string; avatar: string | null; personality: string } | null;
  isStreaming?: boolean;
  isLastAssistant?: boolean;
  onRegenerate?: (messageId: string) => void;
}

export function MessageBubble({ message, character, isStreaming, isLastAssistant, onRegenerate }: MessageProps) {
  const isUser = message.role === 'user';
  const isSystem = message.role === 'system' || message.type === 'movement' || message.type === 'event' || message.type === 'narrator';

  // System/narrator messages
  if (isSystem) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="flex justify-center"
      >
        <div className="glass px-4 py-2 text-sm text-muted-foreground italic max-w-lg text-center">
          {message.content}
        </div>
      </motion.div>
    );
  }

  // Parse action text (surrounded by *)
  const renderContent = (text: string) => {
    const parts = text.split(/(\*[^*]+\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('*') && part.endsWith('*')) {
        return <em key={i} className="text-mood-muted italic">{part.slice(1, -1)}</em>;
      }
      // Handle markdown-style bold
      const boldParts = part.split(/(\*\*[^*]+\*\*)/g);
      return boldParts.map((bp, j) => {
        if (bp.startsWith('**') && bp.endsWith('**')) {
          return <strong key={`${i}-${j}`} className="font-semibold">{bp.slice(2, -2)}</strong>;
        }
        return <span key={`${i}-${j}`}>{bp}</span>;
      });
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className={`flex gap-3 message-enter ${isUser ? 'flex-row-reverse' : ''}`}
    >
      {/* Avatar */}
      <div className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center text-sm font-medium ${
        isUser
          ? 'bg-primary text-primary-foreground'
          : 'bg-mood/20 text-mood'
      }`}>
        {isUser ? (
          <User className="h-4 w-4" />
        ) : (
          character?.avatar ? (
            <img src={character.avatar} alt={character.name} className="w-full h-full rounded-full object-cover" />
          ) : (
            character?.name?.charAt(0) || <Bot className="h-4 w-4" />
          )
        )}
      </div>

      {/* Message Bubble */}
      <div className={`max-w-[70%] ${isUser ? 'text-right' : ''}`}>
        {/* Name */}
        <div className={`text-xs text-muted-foreground mb-1 ${isUser ? 'text-right' : ''}`}>
          {isUser ? '你' : character?.name || 'AI'}
        </div>

        {/* Content */}
        <div className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed inline-block text-left ${
          isUser
            ? 'bg-mood text-white rounded-br-md'
            : 'glass rounded-bl-md'
        }`}>
          <div className="whitespace-pre-wrap break-words">
            {renderContent(message.content)}
            {isStreaming && (
              <span className="inline-block w-0.5 h-4 bg-current animate-pulse ml-0.5 align-middle" />
            )}
          </div>
        </div>

        {/* Timestamp + Actions */}
        <div className={`flex items-center gap-2 mt-1 ${isUser ? 'justify-end' : ''}`}>
          <span className="text-[10px] text-muted-foreground">
            {new Date(message.createdAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}
          </span>
          {/* Regenerate button on last assistant message */}
          {!isUser && isLastAssistant && onRegenerate && !isStreaming && (
            <Button
              variant="ghost"
              size="sm"
              className="h-5 px-1.5 text-[10px] text-muted-foreground hover:text-mood"
              onClick={() => onRegenerate(message.id)}
            >
              <RefreshCw className="h-2.5 w-2.5 mr-0.5" />
              重新生成
            </Button>
          )}
        </div>
      </div>
    </motion.div>
  );
}
