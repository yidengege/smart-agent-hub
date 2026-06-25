import { useRef, useCallback, useState } from 'react';
import { Select, Tooltip } from 'tdesign-react';
import { ChevronDownIcon, LockOnIcon, LockOffIcon, EditIcon, TaskIcon } from 'tdesign-icons-react';
import { Paperclip, ArrowUp, Square, X, FileText, Loader2, AlertCircle } from 'lucide-react';
import { Model, PermissionMode, Attachment } from '../types';

interface ChatInputProps {
  inputValue: string;
  selectedModel: string;
  models: Model[];
  isLoading: boolean;
  permissionMode: PermissionMode;
  attachments: Attachment[];
  onSend: (message: string) => void;
  onStop: () => void;
  onChange: (value: string) => void;
  onModelChange: (modelId: string) => void;
  onPermissionModeChange: (mode: PermissionMode) => void;
  onManageModels: () => void;
  onAddAttachment: (file: File) => void;
  onRemoveAttachment: (id: string) => void;
}

const PERMISSION_MODE_CONFIG: Record<PermissionMode, { 
  label: string; 
  shortLabel: string;
  icon: React.ReactNode; 
  color: string;
  description: string;
}> = {
  'default': { 
    label: '默认模式', 
    shortLabel: '默认',
    icon: <LockOnIcon />, 
    color: '#2563eb',
    description: '每次操作都需要确认'
  },
  'acceptEdits': { 
    label: '自动编辑', 
    shortLabel: '自动编辑',
    icon: <EditIcon />, 
    color: '#16a34a',
    description: '自动允许文件编辑操作'
  },
  'plan': { 
    label: '仅规划', 
    shortLabel: '仅规划',
    icon: <TaskIcon />, 
    color: '#ea580c',
    description: '只生成计划，不执行操作'
  },
  'bypassPermissions': { 
    label: '全部允许', 
    shortLabel: '全部允许',
    icon: <LockOffIcon />, 
    color: '#dc2626',
    description: '跳过所有权限确认（危险）'
  },
};

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export function ChatInput({
  inputValue,
  selectedModel,
  models,
  isLoading,
  permissionMode,
  attachments,
  onSend,
  onStop,
  onChange,
  onModelChange,
  onPermissionModeChange,
  onManageModels,
  onAddAttachment,
  onRemoveAttachment,
}: ChatInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const currentModeConfig = PERMISSION_MODE_CONFIG[permissionMode];

  // 自动调整 textarea 高度
  const adjustTextareaHeight = useCallback(() => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = '24px';
      textarea.style.height = Math.min(textarea.scrollHeight, 160) + 'px';
    }
  }, []);

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    onChange(e.target.value);
    adjustTextareaHeight();
  }, [onChange, adjustTextareaHeight]);

  // 键盘事件：Enter 发送，Shift+Enter 换行
  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (inputValue.trim() && selectedModel && !isLoading) {
        onSend(inputValue.trim());
      }
    }
  }, [inputValue, selectedModel, isLoading, onSend]);

  const handleSendClick = useCallback(() => {
    if (inputValue.trim() && selectedModel && !isLoading) {
      onSend(inputValue.trim());
    }
  }, [inputValue, selectedModel, isLoading, onSend]);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files) {
      for (let i = 0; i < files.length; i++) {
        onAddAttachment(files[i]);
      }
    }
    // 重置 input 以便可以重复选择同一文件
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [onAddAttachment]);

  const handleAttachmentClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  return (
    <div className="wb-input-container">
      <div className="wb-input-wrapper">
        {/* 附件展示区 */}
        {attachments.length > 0 && (
          <div className="wb-attachments-area">
            {attachments.map(att => (
              <div 
                key={att.id} 
                className={`wb-attachment-chip ${att.uploading ? 'uploading' : ''} ${att.error ? 'error' : ''}`}
                title={att.error || att.name}
              >
                {att.uploading ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : att.error ? (
                  <AlertCircle size={12} />
                ) : (
                  <FileText size={12} />
                )}
                <span className="wb-attachment-name">{att.name}</span>
                {!att.uploading && !att.error && (
                  <span className="wb-attachment-size">{formatFileSize(att.size)}</span>
                )}
                <span 
                  className="wb-attachment-remove"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveAttachment(att.id);
                  }}
                >
                  <X size={12} />
                </span>
              </div>
            ))}
          </div>
        )}

        {/* 输入框主体 */}
        <div className="wb-input-box">
          {/* 附件按钮 */}
          <div className="wb-input-actions">
            <Tooltip content="添加附件" placement="top">
              <button
                type="button"
                className="wb-input-btn"
                onClick={handleAttachmentClick}
                disabled={isLoading}
              >
                <Paperclip size={18} />
              </button>
            </Tooltip>
          </div>

          {/* 文本输入 */}
          <textarea
            ref={textareaRef}
            value={inputValue}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            placeholder={selectedModel ? '输入消息... (Enter 发送, Shift+Enter 换行)' : '请先选择模型...'}
            disabled={!selectedModel || isLoading}
            rows={1}
          />

          {/* 发送/停止按钮 */}
          <div className="wb-input-actions">
            {isLoading ? (
              <Tooltip content="停止生成" placement="top">
                <button
                  type="button"
                  className="wb-input-btn stop"
                  onClick={onStop}
                >
                  <Square size={14} />
                </button>
              </Tooltip>
            ) : (
              <Tooltip content="发送消息" placement="top">
                <button
                  type="button"
                  className="wb-input-btn send"
                  onClick={handleSendClick}
                  disabled={!inputValue.trim() || !selectedModel}
                >
                  <ArrowUp size={18} />
                </button>
              </Tooltip>
            )}
          </div>
        </div>

        {/* 底部工具栏 */}
        <div className="wb-input-toolbar">
          <div className="wb-input-toolbar-left">
            {/* 模型选择器 */}
            <Select
              value={selectedModel}
              onChange={(value) => {
                if (value === '__manage_models__') {
                  onManageModels();
                  return;
                }
                onModelChange(value as string);
              }}
              placeholder="选择模型"
              size="small"
              style={{ width: 160 }}
              filterable
              borderless
              suffixIcon={<ChevronDownIcon />}
              popupProps={{ overlayInnerStyle: { minWidth: 200 } }}
            >
              {models.map(model => (
                <Select.Option key={model.modelId} value={model.modelId} label={model.name} />
              ))}
              {models.length > 0 && (
                <Select.Option key="__divider__" value="__divider__" label="──────────" disabled />
              )}
              <Select.Option 
                key="__manage_models__" 
                value="__manage_models__" 
                label="⚙️ 管理自定义模型..."
              >
                <span style={{ color: 'var(--td-brand-color)' }}>⚙️ 管理自定义模型...</span>
              </Select.Option>
            </Select>
            
            {/* 分隔线 */}
            <div 
              style={{ 
                width: 1, 
                height: 16, 
                backgroundColor: 'var(--td-component-stroke)',
                margin: '0 4px'
              }} 
            />
            
            {/* 权限模式选择器 */}
            <Tooltip content={currentModeConfig.description} placement="top">
              <Select
                value={permissionMode}
                onChange={(value) => onPermissionModeChange(value as PermissionMode)}
                size="small"
                style={{ width: 100 }}
                borderless
                suffixIcon={<ChevronDownIcon />}
                prefixIcon={
                  <span style={{ color: currentModeConfig.color }}>
                    {currentModeConfig.icon}
                  </span>
                }
                popupProps={{ overlayInnerStyle: { width: 140 } }}
              >
                {(Object.keys(PERMISSION_MODE_CONFIG) as PermissionMode[]).map(mode => {
                  const config = PERMISSION_MODE_CONFIG[mode];
                  return (
                    <Select.Option 
                      key={mode} 
                      value={mode} 
                      label={config.shortLabel}
                    >
                      <div className="flex items-center gap-2">
                        <span style={{ color: config.color }}>{config.icon}</span>
                        <span>{config.shortLabel}</span>
                      </div>
                    </Select.Option>
                  );
                })}
              </Select>
            </Tooltip>
          </div>

          <div className="wb-input-toolbar-right">
            <span 
              style={{ 
                fontSize: 11, 
                color: 'var(--td-text-color-placeholder)'
              }}
            >
              {selectedModel ? models.find(m => m.modelId === selectedModel)?.name?.split(' ')[0] || '' : ''}
            </span>
          </div>
        </div>

        {/* 隐藏的文件选择器 */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          onChange={handleFileSelect}
          style={{ display: 'none' }}
          accept="*/*"
        />
      </div>
    </div>
  );
}
