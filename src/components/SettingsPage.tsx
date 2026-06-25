import { useState, useEffect, useCallback } from 'react';
import { 
  Form, 
  Input, 
  Textarea, 
  Button, 
  Tooltip,
  Popconfirm,
  MessagePlugin,
  Loading,
  Link,
  Tag,
  Select,
  Switch,
  Dialog
} from 'tdesign-react';
import { 
  AddIcon, 
  EditIcon, 
  DeleteIcon,
  CheckIcon,
  CheckCircleFilledIcon,
  CloseCircleFilledIcon,
  RefreshIcon,
  SettingIcon
} from 'tdesign-icons-react';
import { Bot, Sparkles, Code, FileText, Globe, Lightbulb, Cpu } from 'lucide-react';
import { CustomAgent, PermissionMode, CustomModelConfig } from '../types';

interface SettingsPageProps {
  agents: CustomAgent[];
  onAdd: (agent: Omit<CustomAgent, 'id' | 'createdAt' | 'updatedAt'>) => CustomAgent;
  onUpdate: (id: string, updates: Partial<Omit<CustomAgent, 'id' | 'createdAt'>>) => void;
  onDelete: (id: string) => void;
}

type LoginMethod = 'env' | 'cli' | 'none';

interface LoginStatus {
  isLoggedIn: boolean;
  checking: boolean;
  method?: LoginMethod;
  envConfigured?: boolean;
  cliConfigured?: boolean;
  error?: string;
  apiKey?: string;
  envVars?: {
    apiKey?: string;
    authToken?: string;
    internetEnv?: string;
    baseUrl?: string;
  };
}

const PRESET_ICONS = [
  { name: 'Bot', icon: Bot },
  { name: 'Sparkles', icon: Sparkles },
  { name: 'Code', icon: Code },
  { name: 'FileText', icon: FileText },
  { name: 'Globe', icon: Globe },
  { name: 'Lightbulb', icon: Lightbulb },
];

const PRESET_COLORS = [
  '#0052d9', '#0594fa', '#00a870', '#ed7b2f', 
  '#e34d59', '#a25eb5', '#5c6bc0', '#26a69a'
];

const PERMISSION_MODES: { value: PermissionMode; label: string; description: string }[] = [
  { value: 'default', label: 'default', description: '默认模式，所有操作需确认' },
  { value: 'acceptEdits', label: 'acceptEdits', description: '自动批准文件编辑，Bash 仍需确认' },
  { value: 'plan', label: 'plan', description: '规划模式，仅允许读取操作' },
  { value: 'bypassPermissions', label: 'bypassPermissions', description: '跳过所有权限检查（谨慎使用）' },
];

const PRESET_TEMPLATES = [
  {
    name: '代码助手',
    description: '专注于编程和代码相关任务',
    systemPrompt: '你是一个专业的编程助手。你擅长编写、审查和解释代码。请提供清晰、高效且符合最佳实践的代码解决方案。在解释时，请考虑代码的可读性、性能和可维护性。',
    icon: 'Code',
    color: '#0594fa',
  },
  {
    name: '写作助手',
    description: '帮助撰写和优化各类文档',
    systemPrompt: '你是一个专业的写作助手。你擅长撰写、编辑和优化各类文档，包括文章、报告、邮件等。请帮助用户提升文字表达的清晰度、逻辑性和吸引力。',
    icon: 'FileText',
    color: '#00a870',
  },
  {
    name: '翻译助手',
    description: '提供高质量的多语言翻译',
    systemPrompt: '你是一个专业的翻译助手。你精通多种语言，能够提供准确、自然、符合语境的翻译。请在翻译时保持原文的语气和风格，同时确保目标语言的地道表达。',
    icon: 'Globe',
    color: '#ed7b2f',
  },
  {
    name: '创意助手',
    description: '激发灵感，提供创意建议',
    systemPrompt: '你是一个富有创意的助手。你善于头脑风暴、提供创新想法和独特视角。请帮助用户突破思维定式，探索新的可能性，激发创造力。',
    icon: 'Lightbulb',
    color: '#a25eb5',
  },
];

export function SettingsPage({ 
  agents, 
  onAdd, 
  onUpdate, 
  onDelete 
}: SettingsPageProps) {
  // 处理锚点滚动
  useEffect(() => {
    const hash = window.location.hash;
    if (hash) {
      // 延迟一点等 DOM 渲染完
      setTimeout(() => {
        const el = document.querySelector(hash);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 200);
    }
  }, []);

  const [editingAgent, setEditingAgent] = useState<CustomAgent | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    systemPrompt: '',
    icon: 'Bot',
    color: '#0052d9',
    permissionMode: 'default' as PermissionMode,
  });
  
  // 登录状态
  const [loginStatus, setLoginStatus] = useState<LoginStatus>({
    isLoggedIn: false,
    checking: true,
  });
  
  // 环境变量配置
  const [showEnvConfig, setShowEnvConfig] = useState(false);
  const [envConfig, setEnvConfig] = useState({
    apiKey: '',
    authToken: '',
    internetEnv: '' as '' | 'internal' | 'iOA',
    baseUrl: '',
  });
  const [savingEnv, setSavingEnv] = useState(false);
  
  // 自定义模型状态
  const [customModels, setCustomModels] = useState<CustomModelConfig[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [showModelDialog, setShowModelDialog] = useState(false);
  const [editingModelId, setEditingModelId] = useState<string | null>(null);
  const [modelForm, setModelForm] = useState({
    name: '',
    provider: '',
    modelId: '',
    apiKey: '',
    baseUrl: '',
  });
  const [savingModel, setSavingModel] = useState(false);
  
  // 常用预设提供商
  const PROVIDER_PRESETS = [
    { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', models: 'gpt-4o, gpt-4o-mini, o3-mini' },
    { name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', models: 'deepseek-chat, deepseek-reasoner' },
    { name: 'Moonshot (月之暗面)', baseUrl: 'https://api.moonshot.cn/v1', models: 'moonshot-v1-8k, moonshot-v1-32k' },
    { name: '智谱 GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', models: 'glm-4-flash, glm-4-plus' },
    { name: '通义千问', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', models: 'qwen-turbo, qwen-plus, qwen-max' },
    { name: '硅基流动', baseUrl: 'https://api.siliconflow.cn/v1', models: 'Qwen/Qwen2.5-7B-Instruct, deepseek-ai/DeepSeek-V3' },
    { name: '自定义', baseUrl: '', models: '' },
  ];

  // 获取自定义模型列表
  const fetchCustomModels = useCallback(async () => {
    setLoadingModels(true);
    try {
      const res = await fetch('/api/custom-models');
      const data = await res.json();
      setCustomModels(data.models || []);
    } catch (e) {
      console.error('Failed to fetch custom models:', e);
    } finally {
      setLoadingModels(false);
    }
  }, []);
  
  // 打开新增对话框
  const openAddModelDialog = () => {
    setEditingModelId(null);
    setModelForm({ name: '', provider: '', modelId: '', apiKey: '', baseUrl: '' });
    setShowModelDialog(true);
  };
  
  // 打开编辑对话框
  const openEditModelDialog = (model: CustomModelConfig) => {
    setEditingModelId(model.id);
    setModelForm({
      name: model.name,
      provider: model.provider,
      modelId: model.model_id,
      apiKey: '',
      baseUrl: model.base_url,
    });
    setShowModelDialog(true);
  };
  
  // 使用预设
  const applyPreset = (preset: typeof PROVIDER_PRESETS[0]) => {
    setModelForm(prev => ({
      ...prev,
      provider: preset.name,
      baseUrl: preset.baseUrl,
      name: prev.name || preset.name,
    }));
  };
  
  // 保存自定义模型
  const saveCustomModel = async () => {
    if (!modelForm.name.trim()) { MessagePlugin.warning('请输入模型名称'); return; }
    if (!modelForm.provider.trim()) { MessagePlugin.warning('请选择或输入提供商'); return; }
    if (!modelForm.modelId.trim()) { MessagePlugin.warning('请输入模型 ID'); return; }
    if (!modelForm.baseUrl.trim()) { MessagePlugin.warning('请输入 Base URL'); return; }
    
    // 编辑模式不需要强制填 API Key（保留原来的）
    if (!editingModelId && !modelForm.apiKey.trim()) {
      MessagePlugin.warning('请输入 API Key'); return;
    }
    
    setSavingModel(true);
    try {
      const url = editingModelId 
        ? `/api/custom-models/${editingModelId}`
        : '/api/custom-models';
      const method = editingModelId ? 'PATCH' : 'POST';
      
      const body: any = {
        name: modelForm.name.trim(),
        provider: modelForm.provider.trim(),
        modelId: modelForm.modelId.trim(),
        baseUrl: modelForm.baseUrl.trim(),
      };
      // 只有填写了 API Key 才更新
      if (modelForm.apiKey.trim()) {
        body.apiKey = modelForm.apiKey.trim();
      }
      
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      
      const data = await res.json();
      if (res.ok) {
        MessagePlugin.success(editingModelId ? '模型已更新' : '模型已添加');
        setShowModelDialog(false);
        fetchCustomModels();
      } else {
        MessagePlugin.error(data.error || '保存失败');
      }
    } catch (e: any) {
      MessagePlugin.error(e?.message || '保存失败');
    } finally {
      setSavingModel(false);
    }
  };
  
  // 删除自定义模型
  const deleteCustomModel = async (id: string) => {
    try {
      const res = await fetch(`/api/custom-models/${id}`, { method: 'DELETE' });
      if (res.ok) {
        MessagePlugin.success('模型已删除');
        fetchCustomModels();
      } else {
        const data = await res.json();
        MessagePlugin.error(data.error || '删除失败');
      }
    } catch (e: any) {
      MessagePlugin.error(e?.message || '删除失败');
    }
  };
  
  // 切换模型启用状态
  const toggleModelActive = async (model: CustomModelConfig) => {
    try {
      const res = await fetch(`/api/custom-models/${model.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !model.is_active }),
      });
      if (res.ok) {
        fetchCustomModels();
      }
    } catch (e: any) {
      MessagePlugin.error(e?.message || '操作失败');
    }
  };

  // 检查登录状态
  const checkLoginStatus = useCallback(async () => {
    setLoginStatus(prev => ({ ...prev, checking: true, error: undefined }));
    
    try {
      const response = await fetch('/api/check-login');
      const data = await response.json();
      
      setLoginStatus({
        isLoggedIn: data.isLoggedIn,
        checking: false,
        method: data.method,
        envConfigured: data.envConfigured,
        cliConfigured: data.cliConfigured,
        error: data.error,
        apiKey: data.apiKey,
        envVars: data.envVars,
      });
    } catch (error: any) {
      setLoginStatus({
        isLoggedIn: false,
        checking: false,
        error: error?.message || '检查登录状态失败',
      });
    }
  }, []);

  // 初始化时检查登录状态和加载自定义模型
  useEffect(() => {
    checkLoginStatus();
    fetchCustomModels();
  }, []);  // eslint-disable-line react-hooks/exhaustive-deps
  
  // 保存环境变量配置
  const saveEnvConfig = async () => {
    // 至少需要配置一个有效的值
    const hasAnyConfig = envConfig.apiKey.trim() || envConfig.authToken.trim();
    if (!hasAnyConfig) {
      MessagePlugin.warning('请至少配置 API Key 或 Auth Token');
      return;
    }
    
    setSavingEnv(true);
    try {
      const response = await fetch('/api/save-env-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey: envConfig.apiKey.trim() || undefined,
          authToken: envConfig.authToken.trim() || undefined,
          internetEnv: envConfig.internetEnv || undefined,
          baseUrl: envConfig.baseUrl.trim() || undefined,
        }),
      });
      
      const data = await response.json();
      
      if (data.success) {
        MessagePlugin.success(data.message);
        setShowEnvConfig(false);
        setEnvConfig({ apiKey: '', authToken: '', internetEnv: '', baseUrl: '' });
        // 重新检查登录状态
        checkLoginStatus();
      } else {
        MessagePlugin.error(data.error || '保存失败');
      }
    } catch (error: any) {
      MessagePlugin.error(error?.message || '保存失败');
    } finally {
      setSavingEnv(false);
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      description: '',
      systemPrompt: '',
      icon: 'Bot',
      color: '#0052d9',
      permissionMode: 'default',
    });
    setEditingAgent(null);
    setIsCreating(false);
  };

  const handleEdit = (agent: CustomAgent) => {
    if (agent.id === 'default') return;
    setEditingAgent(agent);
    setFormData({
      name: agent.name,
      description: agent.description || '',
      systemPrompt: agent.systemPrompt,
      icon: agent.icon || 'Bot',
      color: agent.color || '#0052d9',
      permissionMode: agent.permissionMode || 'default',
    });
    setIsCreating(true);
  };

  const handleSave = () => {
    if (!formData.name.trim() || !formData.systemPrompt.trim()) {
      MessagePlugin.warning('请填写名称和系统提示词');
      return;
    }

    if (editingAgent) {
      onUpdate(editingAgent.id, formData);
      MessagePlugin.success('Agent 已更新');
    } else {
      onAdd(formData);
      MessagePlugin.success('Agent 已创建');
    }
    resetForm();
  };

  const handleUseTemplate = (template: typeof PRESET_TEMPLATES[0]) => {
    setFormData({
      ...template,
      description: template.description,
    });
    setIsCreating(true);
  };

  const handleDelete = (id: string) => {
    onDelete(id);
    MessagePlugin.success('Agent 已删除');
  };

  const getIconComponent = (iconName: string) => {
    const preset = PRESET_ICONS.find(p => p.name === iconName);
    return preset ? preset.icon : Bot;
  };

  const customAgents = agents.filter(a => a.id !== 'default');

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <div className="max-w-3xl mx-auto space-y-8">
        {/* 页面标题 */}
        <div>
          <h1 
            className="text-2xl font-semibold mb-2"
            style={{ color: 'var(--td-text-color-primary)' }}
          >
            设置
          </h1>
          <p style={{ color: 'var(--td-text-color-secondary)' }}>
            管理登录配置和自定义 Agent
          </p>
        </div>

        {/* 登录配置 */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 
                className="text-lg font-medium"
                style={{ color: 'var(--td-text-color-primary)' }}
              >
                登录配置
              </h2>
              <p 
                className="text-sm mt-1"
                style={{ color: 'var(--td-text-color-secondary)' }}
              >
                支持环境变量或 CodeBuddy CLI 登录
              </p>
            </div>
            <Button 
              variant="text" 
              icon={<RefreshIcon />}
              onClick={checkLoginStatus}
              loading={loginStatus.checking}
            >
              刷新
            </Button>
          </div>
          
          {/* 当前状态 */}
          <div className="flex items-center gap-3 mb-6">
            {loginStatus.checking ? (
              <>
                <Loading size="small" />
                <span style={{ color: 'var(--td-text-color-secondary)' }}>
                  正在检查登录状态...
                </span>
              </>
            ) : loginStatus.isLoggedIn ? (
              <>
                <CheckCircleFilledIcon 
                  size="20px" 
                  style={{ color: 'var(--td-success-color)' }} 
                />
                <span style={{ color: 'var(--td-text-color-primary)' }}>
                  已登录
                </span>
                <Tag size="small" variant="outline">
                  {loginStatus.method === 'env' ? '环境变量' : 'CLI'}
                </Tag>
                {loginStatus.method === 'env' && loginStatus.apiKey && (
                  <span 
                    className="text-sm font-mono"
                    style={{ color: 'var(--td-text-color-secondary)' }}
                  >
                    {loginStatus.apiKey}
                  </span>
                )}
              </>
            ) : (
              <>
                <CloseCircleFilledIcon 
                  size="20px" 
                  style={{ color: 'var(--td-text-color-placeholder)' }} 
                />
                <span style={{ color: 'var(--td-text-color-secondary)' }}>
                  未登录
                </span>
              </>
            )}
          </div>
          
          {/* 环境变量配置 */}
          <div className="mb-6">
            <h3 
              className="text-sm font-medium mb-3"
              style={{ color: 'var(--td-text-color-secondary)' }}
            >
              方式一：环境变量
            </h3>
            
            {showEnvConfig ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label 
                      className="text-xs block mb-1"
                      style={{ color: 'var(--td-text-color-placeholder)' }}
                    >
                      CODEBUDDY_API_KEY
                    </label>
                    <Input
                      type="password"
                      size="small"
                      value={envConfig.apiKey}
                      onChange={(v) => setEnvConfig(prev => ({ ...prev, apiKey: v as string }))}
                      placeholder="API 密钥（推荐）"
                    />
                  </div>
                  <div>
                    <label 
                      className="text-xs block mb-1"
                      style={{ color: 'var(--td-text-color-placeholder)' }}
                    >
                      CODEBUDDY_AUTH_TOKEN
                    </label>
                    <Input
                      type="password"
                      size="small"
                      value={envConfig.authToken}
                      onChange={(v) => setEnvConfig(prev => ({ ...prev, authToken: v as string }))}
                      placeholder="认证令牌"
                    />
                  </div>
                  <div>
                    <label 
                      className="text-xs block mb-1"
                      style={{ color: 'var(--td-text-color-placeholder)' }}
                    >
                      CODEBUDDY_INTERNET_ENVIRONMENT
                    </label>
                    <Select
                      size="small"
                      value={envConfig.internetEnv}
                      onChange={(v) => setEnvConfig(prev => ({ ...prev, internetEnv: v as any }))}
                      placeholder="网络环境（可选）"
                      clearable
                      options={[
                        { label: 'internal', value: 'internal' },
                        { label: 'iOA', value: 'iOA' },
                      ]}
                    />
                  </div>
                  <div>
                    <label 
                      className="text-xs block mb-1"
                      style={{ color: 'var(--td-text-color-placeholder)' }}
                    >
                      CODEBUDDY_BASE_URL
                    </label>
                    <Input
                      size="small"
                      value={envConfig.baseUrl}
                      onChange={(v) => setEnvConfig(prev => ({ ...prev, baseUrl: v as string }))}
                      placeholder="自定义 URL（可选）"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button 
                    size="small"
                    theme="primary" 
                    onClick={saveEnvConfig}
                    loading={savingEnv}
                  >
                    保存
                  </Button>
                  <Button 
                    size="small"
                    variant="text" 
                    onClick={() => {
                      setShowEnvConfig(false);
                      setEnvConfig({ apiKey: '', authToken: '', internetEnv: '', baseUrl: '' });
                    }}
                  >
                    取消
                  </Button>
                  <span 
                    className="text-xs"
                    style={{ color: 'var(--td-text-color-placeholder)' }}
                  >
                    仅当前进程有效
                  </span>
                </div>
              </div>
            ) : (
              <Button 
                variant="outline" 
                size="small"
                onClick={() => setShowEnvConfig(true)}
              >
                配置环境变量
              </Button>
            )}
          </div>
          
          {/* CLI 登录 */}
          <div>
            <h3 
              className="text-sm font-medium mb-3"
              style={{ color: 'var(--td-text-color-secondary)' }}
            >
              方式二：CodeBuddy CLI
            </h3>
            <div className="flex items-center gap-3">
              <code 
                className="px-3 py-1.5 rounded text-sm"
                style={{ 
                  backgroundColor: 'var(--td-bg-color-component)',
                  color: 'var(--td-text-color-primary)'
                }}
              >
                codebuddy
              </code>
              <Link 
                href="https://www.codebuddy.ai/docs/zh/cli/settings" 
                target="_blank"
                theme="primary"
                size="small"
              >
                查看文档
              </Link>
            </div>
          </div>
          
          {loginStatus.error && !loginStatus.isLoggedIn && (
            <div 
              className="text-xs mt-4"
              style={{ color: 'var(--td-text-color-placeholder)' }}
            >
              {loginStatus.error}
            </div>
          )}
        </div>

        <div 
          style={{ 
            height: '1px', 
            backgroundColor: 'var(--td-component-border)' 
          }} 
        />

        {/* 自定义模型配置 */}
        <div id="custom-models">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 
                className="text-lg font-medium"
                style={{ color: 'var(--td-text-color-primary)' }}
              >
                自定义模型
              </h2>
              <p 
                className="text-sm mt-1"
                style={{ color: 'var(--td-text-color-secondary)' }}
              >
                添加你自己的 API 模型（支持 OpenAI 兼容接口）
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button 
                variant="text" 
                icon={<RefreshIcon />}
                onClick={fetchCustomModels}
                loading={loadingModels}
              >
                刷新
              </Button>
              <Button 
                variant="outline" 
                icon={<AddIcon />}
                onClick={openAddModelDialog}
              >
                添加模型
              </Button>
            </div>
          </div>
          
          {/* 自定义模型列表 */}
          {customModels.length > 0 ? (
            <div className="space-y-2">
              {customModels.map(model => (
                <div 
                  key={model.id}
                  className="p-3 rounded-lg flex items-center gap-3"
                  style={{ 
                    backgroundColor: 'var(--td-bg-color-component)',
                    opacity: model.is_active ? 1 : 0.5,
                  }}
                >
                  <div 
                    className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0"
                    style={{ backgroundColor: model.is_active ? '#0594fa' : 'var(--td-bg-color-secondarycontainer)' }}
                  >
                    <Cpu size={20} color="white" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium" style={{ color: 'var(--td-text-color-primary)' }}>
                        {model.name}
                      </span>
                      <Tag size="small" variant="outline">{model.provider}</Tag>
                      <code className="text-xs px-1.5 py-0.5 rounded" style={{ 
                        backgroundColor: 'var(--td-bg-color-secondarycontainer)',
                        color: 'var(--td-text-color-secondary)'
                      }}>
                        {model.model_id}
                      </code>
                    </div>
                    <div className="text-xs mt-1" style={{ color: 'var(--td-text-color-placeholder)' }}>
                      {model.base_url} · API Key: {model.api_key}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Switch 
                      size="small"
                      value={model.is_active === 1}
                      onChange={() => toggleModelActive(model)}
                    />
                    <Tooltip content="编辑">
                      <Button 
                        variant="text" 
                        shape="circle" 
                        size="small"
                        icon={<EditIcon />}
                        onClick={() => openEditModelDialog(model)}
                      />
                    </Tooltip>
                    <Popconfirm
                      content="确定删除这个模型配置吗？"
                      onConfirm={() => deleteCustomModel(model.id)}
                    >
                      <Tooltip content="删除">
                        <Button 
                          variant="text" 
                          shape="circle" 
                          size="small"
                          icon={<DeleteIcon />}
                        />
                      </Tooltip>
                    </Popconfirm>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div 
              className="p-8 rounded-lg text-center"
              style={{ backgroundColor: 'var(--td-bg-color-component)' }}
            >
              <Cpu size={32} className="mx-auto mb-3" style={{ color: 'var(--td-text-color-placeholder)' }} />
              <p style={{ color: 'var(--td-text-color-secondary)' }}>还没有配置自定义模型</p>
              <p className="text-xs mt-1" style={{ color: 'var(--td-text-color-placeholder)' }}>
                支持 OpenAI、DeepSeek、通义千问 等所有兼容接口的模型
              </p>
              <Button 
                size="small" 
                variant="outline" 
                className="mt-3"
                onClick={openAddModelDialog}
              >
                添加第一个模型
              </Button>
            </div>
          )}
          
          {/* 添加/编辑模型对话框 */}
          <Dialog
            visible={showModelDialog}
            header={editingModelId ? '编辑模型' : '添加自定义模型'}
            onClose={() => setShowModelDialog(false)}
            footer={
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setShowModelDialog(false)}>取消</Button>
                <Button theme="primary" onClick={saveCustomModel} loading={savingModel}>
                  {editingModelId ? '保存修改' : '添加'}
                </Button>
              </div>
            }
            width="560px"
          >
            <div className="space-y-4 py-2">
              {/* 预设提供商 */}
              <div>
                <label className="text-xs block mb-2" style={{ color: 'var(--td-text-color-placeholder)' }}>
                  快速选择提供商（自动填充 Base URL）
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {PROVIDER_PRESETS.map(preset => (
                    <button
                      key={preset.name}
                      type="button"
                      className="px-2.5 py-1 text-xs rounded-full border transition-colors"
                      style={{
                        borderColor: modelForm.provider === preset.name ? '#0052d9' : 'var(--td-component-border)',
                        backgroundColor: modelForm.provider === preset.name ? '#e8f0fe' : 'transparent',
                        color: modelForm.provider === preset.name ? '#0052d9' : 'var(--td-text-color-secondary)',
                      }}
                      onClick={() => applyPreset(preset)}
                    >
                      {preset.name}
                    </button>
                  ))}
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs block mb-1" style={{ color: 'var(--td-text-color-secondary)' }}>
                    显示名称 <span style={{ color: 'var(--td-error-color)' }}>*</span>
                  </label>
                  <Input
                    size="small"
                    value={modelForm.name}
                    onChange={(v) => setModelForm(prev => ({ ...prev, name: v as string }))}
                    placeholder="例如：我的 DeepSeek"
                  />
                </div>
                <div>
                  <label className="text-xs block mb-1" style={{ color: 'var(--td-text-color-secondary)' }}>
                    提供商 <span style={{ color: 'var(--td-error-color)' }}>*</span>
                  </label>
                  <Input
                    size="small"
                    value={modelForm.provider}
                    onChange={(v) => setModelForm(prev => ({ ...prev, provider: v as string }))}
                    placeholder="例如：OpenAI / DeepSeek"
                  />
                </div>
                <div className="col-span-2">
                  <label className="text-xs block mb-1" style={{ color: 'var(--td-text-color-secondary)' }}>
                    模型 ID <span style={{ color: 'var(--td-error-color)' }}>*</span>
                  </label>
                  <Input
                    size="small"
                    value={modelForm.modelId}
                    onChange={(v) => setModelForm(prev => ({ ...prev, modelId: v as string }))}
                    placeholder="例如：gpt-4o / deepseek-chat"
                  />
                </div>
                <div className="col-span-2">
                  <label className="text-xs block mb-1" style={{ color: 'var(--td-text-color-secondary)' }}>
                    API Key <span style={{ color: editingModelId ? 'var(--td-text-color-placeholder)' : 'var(--td-error-color)' }}>*</span>
                  </label>
                  <Input
                    type="password"
                    size="small"
                    value={modelForm.apiKey}
                    onChange={(v) => setModelForm(prev => ({ ...prev, apiKey: v as string }))}
                    placeholder={editingModelId ? '留空则不修改 · 输入新值则更新' : 'sk-...'}
                  />
                </div>
                <div className="col-span-2">
                  <label className="text-xs block mb-1" style={{ color: 'var(--td-text-color-secondary)' }}>
                    Base URL <span style={{ color: 'var(--td-error-color)' }}>*</span>
                  </label>
                  <Input
                    size="small"
                    value={modelForm.baseUrl}
                    onChange={(v) => setModelForm(prev => ({ ...prev, baseUrl: v as string }))}
                    placeholder="https://api.openai.com/v1"
                  />
                  <p className="text-xs mt-1" style={{ color: 'var(--td-text-color-placeholder)' }}>
                    需兼容 OpenAI 接口格式，会自动拼接 /chat/completions
                  </p>
                </div>
              </div>
            </div>
          </Dialog>
        </div>

        <div 
          style={{ 
            height: '1px', 
            backgroundColor: 'var(--td-component-border)' 
          }} 
        />

        {/* Agent 配置 */}
        <div>
          <div className="mb-4">
            <h2 
              className="text-lg font-medium"
              style={{ color: 'var(--td-text-color-primary)' }}
            >
              Agent 配置
            </h2>
            <p 
              className="text-sm mt-1"
              style={{ color: 'var(--td-text-color-secondary)' }}
            >
              创建和管理自定义 Agent
            </p>
          </div>

          <div className="space-y-6">
              {/* 创建/编辑表单 */}
              {isCreating ? (
                <div 
                  className="p-5 rounded-xl border"
                  style={{ 
                    backgroundColor: 'var(--td-bg-color-container)',
                    borderColor: 'var(--td-component-border)'
                  }}
                >
                  <div className="space-y-4">
                    <div className="flex justify-between items-center mb-2">
                      <h4 className="text-base font-medium" style={{ color: 'var(--td-text-color-primary)' }}>
                        {editingAgent ? '编辑 Agent' : '创建新 Agent'}
                      </h4>
                      <Button variant="text" onClick={resetForm}>取消</Button>
                    </div>
                    
                    <Form labelAlign="top">
                      <Form.FormItem label="名称" requiredMark>
                        <Input 
                          value={formData.name}
                          onChange={(v) => setFormData(prev => ({ ...prev, name: v as string }))}
                          placeholder="例如：代码助手"
                        />
                      </Form.FormItem>
                      
                      <Form.FormItem label="描述">
                        <Input 
                          value={formData.description}
                          onChange={(v) => setFormData(prev => ({ ...prev, description: v as string }))}
                          placeholder="简短描述这个 Agent 的用途"
                        />
                      </Form.FormItem>
                      
                      <Form.FormItem label="图标和颜色">
                        <div className="flex gap-4">
                          <div className="flex gap-2">
                            {PRESET_ICONS.map(({ name, icon: Icon }) => (
                              <button
                                key={name}
                                type="button"
                                className="w-9 h-9 rounded-lg flex items-center justify-center transition-all border-2"
                                style={{
                                  backgroundColor: formData.icon === name ? formData.color : 'transparent',
                                  color: formData.icon === name ? 'white' : 'var(--td-text-color-secondary)',
                                  borderColor: formData.icon === name ? formData.color : 'var(--td-component-border)',
                                }}
                                onClick={() => setFormData(prev => ({ ...prev, icon: name }))}
                              >
                                <Icon size={18} />
                              </button>
                            ))}
                          </div>
                          <div className="flex gap-1.5 items-center">
                            {PRESET_COLORS.map(color => (
                              <button
                                key={color}
                                type="button"
                                className="w-7 h-7 rounded-full flex items-center justify-center transition-transform hover:scale-110"
                                style={{ backgroundColor: color }}
                                onClick={() => setFormData(prev => ({ ...prev, color }))}
                              >
                                {formData.color === color && <CheckIcon style={{ color: 'white' }} size="14px" />}
                              </button>
                            ))}
                          </div>
                        </div>
                      </Form.FormItem>
                      
                      <Form.FormItem label="权限模式">
                        <Select
                          value={formData.permissionMode}
                          onChange={(v) => setFormData(prev => ({ ...prev, permissionMode: v as PermissionMode }))}
                          style={{ width: '100%' }}
                        >
                          {PERMISSION_MODES.map(mode => (
                            <Select.Option key={mode.value} value={mode.value} label={mode.label}>
                              <div className="flex flex-col py-1">
                                <span className="font-mono text-sm" style={{ color: 'var(--td-success-color)' }}>
                                  {mode.label}
                                </span>
                                <span className="text-xs" style={{ color: 'var(--td-text-color-placeholder)' }}>
                                  {mode.description}
                                </span>
                              </div>
                            </Select.Option>
                          ))}
                        </Select>
                      </Form.FormItem>
                      
                      <Form.FormItem label="系统提示词" requiredMark>
                        <Textarea 
                          value={formData.systemPrompt}
                          onChange={(v) => setFormData(prev => ({ ...prev, systemPrompt: v as string }))}
                          placeholder="定义 Agent 的行为和能力..."
                          autosize={{ minRows: 4, maxRows: 8 }}
                        />
                      </Form.FormItem>
                    </Form>
                    
                    <div className="flex justify-end gap-2 pt-2">
                      <Button variant="outline" onClick={resetForm}>取消</Button>
                      <Button theme="primary" onClick={handleSave}>
                        {editingAgent ? '保存修改' : '创建 Agent'}
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* 快速模板 */}
                  <div>
                    <h4 className="text-sm font-medium mb-3" style={{ color: 'var(--td-text-color-secondary)' }}>
                      快速创建
                    </h4>
                    <div className="grid grid-cols-2 gap-3">
                      {PRESET_TEMPLATES.map(template => {
                        const Icon = getIconComponent(template.icon);
                        return (
                          <div 
                            key={template.name} 
                            className="p-3 rounded-lg cursor-pointer transition-all hover:shadow-md"
                            style={{ backgroundColor: 'var(--td-bg-color-component)' }}
                            onClick={() => handleUseTemplate(template)}
                          >
                            <div className="flex items-center gap-3">
                              <div 
                                className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0"
                                style={{ backgroundColor: template.color }}
                              >
                                <Icon size={20} color="white" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="font-medium truncate" style={{ color: 'var(--td-text-color-primary)' }}>
                                  {template.name}
                                </div>
                                <div className="text-xs truncate" style={{ color: 'var(--td-text-color-placeholder)' }}>
                                  {template.description}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 自定义创建按钮 */}
                  <Button 
                    icon={<AddIcon />} 
                    variant="dashed" 
                    block 
                    onClick={() => setIsCreating(true)}
                  >
                    从头创建 Agent
                  </Button>

                  {/* 已有的自定义 Agent */}
                  {customAgents.length > 0 && (
                    <div>
                      <h4 className="text-sm font-medium mb-3" style={{ color: 'var(--td-text-color-secondary)' }}>
                        我的 Agent ({customAgents.length})
                      </h4>
                      <div className="space-y-2">
                        {customAgents.map(agent => {
                          const Icon = getIconComponent(agent.icon || 'Bot');
                          return (
                            <div 
                              key={agent.id} 
                              className="p-3 rounded-lg"
                              style={{ backgroundColor: 'var(--td-bg-color-component)' }}
                            >
                              <div className="flex items-center gap-3">
                                <div 
                                  className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0"
                                  style={{ backgroundColor: agent.color || '#0052d9' }}
                                >
                                  <Icon size={20} color="white" />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="font-medium" style={{ color: 'var(--td-text-color-primary)' }}>
                                    {agent.name}
                                  </div>
                                  <div className="text-xs truncate" style={{ color: 'var(--td-text-color-placeholder)' }}>
                                    {agent.description || agent.systemPrompt.slice(0, 50) + '...'}
                                  </div>
                                </div>
                                <div className="flex gap-1">
                                  <Tooltip content="编辑">
                                    <Button 
                                      variant="text" 
                                      shape="circle" 
                                      size="small"
                                      icon={<EditIcon />}
                                      onClick={() => handleEdit(agent)}
                                    />
                                  </Tooltip>
                                  <Popconfirm
                                    content="确定删除这个 Agent 吗？"
                                    onConfirm={() => handleDelete(agent.id)}
                                  >
                                    <Tooltip content="删除">
                                      <Button 
                                        variant="text" 
                                        shape="circle" 
                                        size="small"
                                        icon={<DeleteIcon />}
                                      />
                                    </Tooltip>
                                  </Popconfirm>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
        </div>
      </div>
    </div>
  );
}
