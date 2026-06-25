import { 
  Bot, 
  Code, 
  Globe,
  Sparkles,
  FileText,
  Lightbulb,
  BarChart2,
  PresentationIcon,
  Server,
  Monitor,
  MessageCircle,
  BookOpen,
  HardDrive,
  Briefcase,
  Database,
  Brain,
  Cpu,
  Rss,
  FolderOpen,
  Mail,
} from 'lucide-react';

// 声明 PresentationIcon 类型兼容
const Presentation = PresentationIcon as React.ComponentType<{ size?: number; color?: string }>;

// Icon 映射
export const ICON_MAP: Record<string, React.ComponentType<{ size?: number; color?: string }>> = {
  Bot,
  Sparkles,
  Code,
  FileText,
  Globe,
  Lightbulb,
  BarChart2,
  Presentation,
  Server,
  Monitor,
  MessageCircle,
  BookOpen,
  HardDrive,
  Briefcase,
  Database,
  Brain,
  Cpu,
  Rss,
  FolderOpen,
  Mail,
};
