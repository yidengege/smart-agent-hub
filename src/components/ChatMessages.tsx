import { ChatMarkdown } from '@tdesign-react/chat';
import { Bot, Sparkles } from 'lucide-react';
import { Message, Model, PermissionRequest, ContentBlock } from '../types';
import { ToolCallsCollapse } from './ToolCallsCollapse';
import { InlinePermissionCard } from './InlinePermissionCard';

interface ChatMessagesProps {
  messages: Message[];
  models: Model[];
  messagesEndRef: React.RefObject<HTMLDivElement>;
  permissionRequest?: PermissionRequest | null;
  onPermissionAllow?: () => void;
  onPermissionDeny?: () => void;
}

export function ChatMessages({ 
  messages, 
  models, 
  messagesEndRef,
  permissionRequest,
  onPermissionAllow,
  onPermissionDeny
}: ChatMessagesProps) {
  const formatModelName = (modelId: string) => {
    const model = models.find(m => m.modelId === modelId);
    const name = model?.name || modelId;
    return name
      .replace(/^(Claude|GPT|Gemini|Kimi|DeepSeek|Qwen|GLM|Hunyuan)\s*/i, '')
      .replace(/\(.*\)/, '')
      .replace(/-/g, ' ')
      .trim() || name;
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  // 渲染单个内容块
  const renderContentBlock = (block: ContentBlock, index: number, isStreaming?: boolean, isLast?: boolean) => {
    if (block.type === 'text') {
      return (
        <div key={`text-${index}`} className="wb-assistant-text">
          <div className="chat-markdown">
            <ChatMarkdown content={block.text} />
          </div>
          {isStreaming && isLast && (
            <span className="wb-cursor-blink" />
          )}
        </div>
      );
    } else if (block.type === 'tool_use') {
      return (
        <ToolCallsCollapse
          key={`tool-${block.toolCall.id}`}
          toolCalls={[block.toolCall]}
          isStreaming={isStreaming && block.toolCall.status === 'running'}
        />
      );
    }
    return null;
  };

  // 渲染 assistant 消息内容
  const renderAssistantContent = (message: Message) => {
    if (message.contentBlocks && message.contentBlocks.length > 0) {
      return message.contentBlocks.map((block, index) => 
        renderContentBlock(block, index, message.isStreaming, index === message.contentBlocks!.length - 1)
      );
    }
    
    return (
      <>
        {message.toolCalls && message.toolCalls.length > 0 && (
          <ToolCallsCollapse
            toolCalls={message.toolCalls}
            isStreaming={message.isStreaming}
          />
        )}
        {message.content && (
          <div className="wb-assistant-text">
            <div className="chat-markdown">
              <ChatMarkdown content={message.content} />
            </div>
            {message.isStreaming && <span className="wb-cursor-blink" />}
          </div>
        )}
      </>
    );
  };

  return (
    <div className="flex flex-col gap-6 max-w-3xl mx-auto">
      {messages.map(message => {
        const isUser = message.role === 'user';
        
        return (
          <div 
            key={message.id} 
            className={`wb-message-row ${isUser ? 'user' : 'assistant'}`}
          >
            {/* 助手头像 */}
            {!isUser && (
              <div className="wb-avatar assistant">
                <Sparkles size={16} />
              </div>
            )}
            
            {/* 消息内容 */}
            <div className={`wb-message-content ${isUser ? 'user' : ''}`}>
              {/* 模型标签（仅助手） */}
              {!isUser && message.model && (
                <span className="wb-model-label">
                  {formatModelName(message.model)}
                </span>
              )}
              
              {/* 用户消息气泡 */}
              {isUser && (
                <div className="wb-user-bubble">
                  {message.content}
                </div>
              )}
              
              {/* 助手消息内容 */}
              {!isUser && renderAssistantContent(message)}
              
              {/* 思考中状态 */}
              {!isUser && message.isStreaming && 
               !message.content && 
               (!message.contentBlocks || message.contentBlocks.length === 0) && 
               (!message.toolCalls || message.toolCalls.length === 0) && (
                <div className="wb-thinking">
                  <span>思考中</span>
                  <div className="wb-thinking-dots">
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })}
      
      {/* 内联权限确认 */}
      {permissionRequest && onPermissionAllow && onPermissionDeny && (
        <div className="wb-message-row assistant">
          <div className="wb-avatar assistant">
            <Bot size={15} />
          </div>
          <div className="wb-message-content">
            <InlinePermissionCard
              request={permissionRequest}
              onAllow={onPermissionAllow}
              onDeny={onPermissionDeny}
            />
          </div>
        </div>
      )}
      
      <div ref={messagesEndRef} />
    </div>
  );
}
