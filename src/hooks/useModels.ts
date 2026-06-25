import { useState, useEffect, useCallback } from 'react';
import { Model } from '../types';

const STORAGE_KEY = 'defaultModel';

export function useModels() {
  const [models, setModels] = useState<Model[]>([]);
  const [hasCredentials, setHasCredentials] = useState(false);
  const [hasCustomModels, setHasCustomModels] = useState(false);
  const [selectedModel, setSelectedModel] = useState<string>(() => {
    return localStorage.getItem(STORAGE_KEY) || '';
  });

  const fetchModels = useCallback(async () => {
    try {
      const res = await fetch('/api/models');
      const data = await res.json();
      setModels(data.models || []);
      setHasCredentials(data.hasCredentials || false);
      setHasCustomModels(data.hasCustomModels || false);
      if (data.models?.length > 0) {
        const savedDefault = localStorage.getItem(STORAGE_KEY);
        const exists = data.models.some((m: Model) => m.modelId === savedDefault);
        if (!exists) {
          const newDefault = data.defaultModel || data.models[0].modelId;
          setSelectedModel(newDefault);
          localStorage.setItem(STORAGE_KEY, newDefault);
        } else if (!selectedModel) {
          const modelToUse = savedDefault || data.defaultModel || data.models[0].modelId;
          setSelectedModel(modelToUse);
          localStorage.setItem(STORAGE_KEY, modelToUse);
        }
      }
    } catch (error) {
      console.error('Failed to fetch models:', error);
    }
  }, [selectedModel]);

  // 初始加载
  useEffect(() => {
    fetchModels();
  }, []);

  const selectModel = useCallback((modelId: string) => {
    setSelectedModel(modelId);
    localStorage.setItem(STORAGE_KEY, modelId);
  }, []);

  return {
    models,
    selectedModel,
    setSelectedModel: selectModel,
    fetchModels,
    hasCredentials,
    hasCustomModels,
  };
}
