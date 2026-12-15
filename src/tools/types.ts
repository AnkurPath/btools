import type { ComponentType, LazyExoticComponent } from 'react';
import type { LucideIcon } from 'lucide-react';

export type ToolCategory = 'data' | 'documents' | 'developer' | 'text';

export interface ToolProps {
  initialFile?: File | null;
  onConsumeInitialFile?: () => void;
}

export interface ToolDefinition {
  id: string;
  name: string;
  shortDescription: string;
  category: ToolCategory;
  icon: LucideIcon;
  keywords: string[];
  acceptedFileExtensions?: string[];
  component: LazyExoticComponent<ComponentType<ToolProps>> | ComponentType<ToolProps>;
}

export const CATEGORY_LABELS: Record<ToolCategory, string> = {
  data: 'Data & Tables',
  documents: 'Documents & Notes',
  developer: 'Developer',
  text: 'Text & Formatting',
};
