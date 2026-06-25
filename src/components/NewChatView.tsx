import { Input, Button } from 'tdesign-react';
import { FolderOpenIcon, SettingIcon } from 'tdesign-icons-react';
import { Bot, Key, Cpu } from 'lucide-react';
import { APP_CONFIG } from '../config';
import { Model, Agent, PermissionMode } from '../types';
import { ICON_MAP } from '../utils/iconMap';

interface NewChatViewProps {
  agents: Agent[];
  models: Model[];
  selectedModel: string;
  newChatAgentId: string;
  newChatCwd: string;
  newChatPermissionMode: PermissionMode;
  onSelectModel: (modelId: string) => void;
  onSelectAgent: (agentId: string) => void;
  onSetCwd: (cwd: string) => void;
  onSetPermissionMode: (mode: PermissionMode) => void;
  onOpenSettings: () => void;
  hasCredentials: boolean;
  hasCustomModels: boolean;
}

// Agent 分组配置
const AGENT_GROUPS = [
  { label: '🎯 内容创作', ids: ['ppt-generator', 'wechat-operator'] },
  { label: '💻 技术开发', ids: ['python-analyst', 'server-manager', 'website-manager'] },
  { label: '🧠 知识管理', ids: ['notion-brain'] },
  { label: '📦 效率工具', ids: ['office-assistant', 'baidu-netdisk'] },
  { label: '⭐ 通用', ids: ['default'] },
];

export function NewChatView({
  agents,
  models,
  newChatAgentId,
  newChatCwd,
  onSelectAgent,
  onSetCwd,
  onSetPermissionMode,
  onOpenSettings,
  hasCredentials,
  hasCustomModels,
}: NewChatViewProps) {
  const selectedAgent = agents.find(a => a.id === newChatAgentId);

  const getGroupAgents = (ids: string[]) =>
    ids.map(id => agents.find(a => a.id === id)).filter(Boolean) as Agent[];

  const customAgents = agents.filter(
    a => !AGENT_GROUPS.flatMap(g => g.ids).includes(a.id)
  );

  return (
    <div className="flex flex-col items-center justify-start h-full overflow-y-auto py-8 px-4">
      <div className="w-full max-w-2xl">
        {/* Logo 和标题 */}
        <div className="text-center mb-8">
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4 shadow-lg mx-auto"
            style={{
              background: 'linear-gradient(135deg, #0052d9, #7b61ff)',
            }}
          >
            <span className="text-3xl font-bold text-white">{APP_CONFIG.nameInitial}</span>
          </div>
          <h2
            className="text-2xl font-bold mb-1"
            style={{ color: 'var(--td-text-color-primary)' }}
          >
            {APP_CONFIG.name}
          </h2>
          <p className="text-sm" style={{ color: 'var(--td-text-color-secondary)' }}>
            {APP_CONFIG.description} — 选择一个 Agent 开始对话
          </p>
        </div>

        {/* 首次使用引导：需要配置 API */}
        {!hasCredentials && !hasCustomModels && (
          <div 
            className="mb-6 p-4 rounded-xl border-2"
            style={{ 
              borderColor: '#ed7b2f',
              backgroundColor: '#ed7b2f08',
            }}
          >
            <div className="flex items-start gap-3">
              <div 
                className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5"
                style={{ backgroundColor: '#ed7b2f' }}
              >
                <Key size={16} color="white" />
              </div>
              <div className="flex-1">
                <div className="text-sm font-semibold mb-1" style={{ color: '#ed7b2f' }}>
                  ⚡ 开始前请先配置模型
                </div>
                <p className="text-xs leading-relaxed mb-3" style={{ color: 'var(--td-text-color-secondary)' }}>
                  内置模型需要{' '}
                  <code className="px-1 py-0.5 rounded text-xs" style={{ backgroundColor: 'var(--td-bg-color-component)' }}>
                    CODEBUDDY_API_KEY
                  </code>{' '}
                  才能使用。你也可以添加自己的 API 模型（支持 OpenAI / DeepSeek 等兼容接口）。
                </p>
                <div className="flex gap-2">
                  <Button 
                    size="small" 
                    theme="warning"
                    icon={<SettingIcon />}
                    onClick={onOpenSettings}
                  >
                    前往设置配置模型
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 分组展示 Agent */}
        {AGENT_GROUPS.map(group => {
          const groupAgents = getGroupAgents(group.ids);
          if (groupAgents.length === 0) return null;
          return (
            <div key={group.label} className="mb-5">
              <div className="text-xs font-semibold mb-2 px-1" style={{ color: 'var(--td-text-color-secondary)' }}>
                {group.label}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {groupAgents.map(agent => {
                  const AgentIcon = ICON_MAP[agent.icon || 'Bot'] || Bot;
                  const isSelected = agent.id === newChatAgentId;
                  return (
                    <div
                      key={agent.id}
                      className="p-3 rounded-xl cursor-pointer transition-all border-2 flex items-center gap-3"
                      style={{
                        borderColor: isSelected ? (agent.color || 'var(--td-brand-color)') : 'transparent',
                        backgroundColor: isSelected
                          ? `${agent.color || '#0052d9'}15`
                          : 'var(--td-bg-color-component)',
                        boxShadow: isSelected ? `0 0 0 2px ${agent.color || '#0052d9'}30` : 'none',
                      }}
                      onClick={() => {
                        onSelectAgent(agent.id);
                        if (agent.permissionMode) {
                          onSetPermissionMode(agent.permissionMode);
                        }
                      }}
                    >
                      <div
                        className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0"
                        style={{ backgroundColor: agent.color || '#0052d9' }}
                      >
                        <AgentIcon size={18} color="white" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div
                          className="text-sm font-semibold truncate"
                          style={{ color: 'var(--td-text-color-primary)' }}
                        >
                          {agent.name}
                        </div>
                        {agent.description && (
                          <div
                            className="text-xs truncate mt-0.5"
                            style={{ color: 'var(--td-text-color-secondary)' }}
                          >
                            {agent.description}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        {/* 用户自定义 Agent */}
        {customAgents.length > 0 && (
          <div className="mb-5">
            <div className="text-xs font-semibold mb-2 px-1" style={{ color: 'var(--td-text-color-secondary)' }}>
              🔧 我的自定义 Agent
            </div>
            <div className="grid grid-cols-2 gap-2">
              {customAgents.map(agent => {
                const AgentIcon = ICON_MAP[agent.icon || 'Bot'] || Bot;
                const isSelected = agent.id === newChatAgentId;
                return (
                  <div
                    key={agent.id}
                    className="p-3 rounded-xl cursor-pointer transition-all border-2 flex items-center gap-3"
                    style={{
                      borderColor: isSelected ? (agent.color || 'var(--td-brand-color)') : 'transparent',
                      backgroundColor: isSelected
                        ? `${agent.color || '#0052d9'}15`
                        : 'var(--td-bg-color-component)',
                    }}
                    onClick={() => {
                      onSelectAgent(agent.id);
                      if (agent.permissionMode) {
                        onSetPermissionMode(agent.permissionMode);
                      }
                    }}
                  >
                    <div
                      className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0"
                      style={{ backgroundColor: agent.color || '#0052d9' }}
                    >
                      <AgentIcon size={18} color="white" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold truncate" style={{ color: 'var(--td-text-color-primary)' }}>
                        {agent.name}
                      </div>
                      {agent.description && (
                        <div className="text-xs truncate mt-0.5" style={{ color: 'var(--td-text-color-secondary)' }}>
                          {agent.description}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 工作目录 */}
        <div className="mb-4 mt-2">
          <label className="block text-xs font-medium mb-2" style={{ color: 'var(--td-text-color-secondary)' }}>
            工作目录 <span style={{ color: 'var(--td-text-color-placeholder)' }}>(可选，用于文件操作)</span>
          </label>
          <Input
            value={newChatCwd}
            onChange={(v) => onSetCwd(v as string)}
            placeholder="例如：/Users/username/projects/my-app"
            prefixIcon={<FolderOpenIcon />}
          />
        </div>

        {/* 当前选中 Agent 预览 */}
        {selectedAgent && (
          <div
            className="p-4 rounded-xl mt-2"
            style={{
              backgroundColor: 'var(--td-bg-color-component)',
              borderLeft: `4px solid ${selectedAgent.color || '#0052d9'}`,
            }}
          >
            <div className="flex items-center gap-2 mb-2">
              {(() => {
                const Icon = ICON_MAP[selectedAgent.icon || 'Bot'] || Bot;
                return (
                  <>
                    <div
                      className="w-5 h-5 rounded-md flex items-center justify-center"
                      style={{ backgroundColor: selectedAgent.color || '#0052d9' }}
                    >
                      <Icon size={12} color="white" />
                    </div>
                    <span className="text-xs font-semibold" style={{ color: 'var(--td-text-color-primary)' }}>
                      {selectedAgent.name} — 系统提示预览
                    </span>
                  </>
                );
              })()}
            </div>
            <p className="text-xs line-clamp-3 leading-relaxed" style={{ color: 'var(--td-text-color-secondary)' }}>
              {selectedAgent.systemPrompt}
            </p>
          </div>
        )}

        <p className="text-center text-xs mt-4" style={{ color: 'var(--td-text-color-placeholder)' }}>
          模型和权限模式可在输入框下方切换 · 在设置中可创建更多自定义 Agent
        </p>
      </div>
    </div>
  );
}
