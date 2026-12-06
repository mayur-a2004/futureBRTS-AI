// 🤖 ModelSelector Component — AI Model selection UI

import React, { useState, useMemo } from 'react';
import { ModelInfo } from '../api/aiRouter.api';
import { useAIRouter } from '../hooks/useAIRouter';

interface ModelSelectorProps {
  selectedModelId: string;
  onModelChange: (modelId: string) => void;
  token?: string;
  filterCapability?: string;
  showProvider?: boolean;
  showPricing?: boolean;
  showHealth?: boolean;
  compact?: boolean;
  className?: string;
}

export const ModelSelector: React.FC<ModelSelectorProps> = ({
  selectedModelId,
  onModelChange,
  token,
  filterCapability,
  showProvider = true,
  showPricing = true,
  showHealth = true,
  compact = false,
  className = '',
}) => {
  const { models, modelsByProvider, modelsByCapability, loadingModels, health, refreshModels } = useAIRouter(token);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedProviders, setExpandedProviders] = useState<Record<string, boolean>>({});
  const [activeTab, setActiveTab] = useState<'all' | 'capability' | 'provider'>('all');
  const [selectedCapability, setSelectedCapability] = useState<string>('chat');

  // Filter models based on capability and search
  const filteredModels = useMemo(() => {
    let baseModels: ModelInfo[] = [];

    if (activeTab === 'capability') {
      baseModels = modelsByCapability[selectedCapability] || [];
    } else if (activeTab === 'provider') {
      // Will be handled by provider grouping
      baseModels = models;
    } else {
      baseModels = models;
    }

    if (filterCapability) {
      baseModels = baseModels.filter(m => m.capabilities.includes(filterCapability));
    }

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      baseModels = baseModels.filter(m =>
        m.displayName.toLowerCase().includes(query) ||
        m.id.toLowerCase().includes(query) ||
        m.provider.toLowerCase().includes(query)
      );
    }

    return baseModels;
  }, [models, modelsByCapability, activeTab, selectedCapability, filterCapability, searchQuery]);

  // Group models by provider
  const modelsGroupedByProvider = useMemo(() => {
    const grouped: Record<string, ModelInfo[]> = {};
    for (const model of filteredModels) {
      if (!grouped[model.provider]) {
        grouped[model.provider] = [];
      }
      grouped[model.provider].push(model);
    }
    return grouped;
  }, [filteredModels]);

  const capabilities = [
    { id: 'chat', label: '💬 Chat', icon: '💬' },
    { id: 'reasoning', label: '🧠 Reasoning', icon: '🧠' },
    { id: 'coding', label: '💻 Coding', icon: '💻' },
    { id: 'vision', label: '👁️ Vision', icon: '👁️' },
    { id: 'embeddings', label: '🔢 Embeddings', icon: '🔢' },
    { id: 'function-calling', label: '⚙️ Functions', icon: '⚙️' },
    { id: 'multimodal', label: '🎨 Multimodal', icon: '🎨' },
    { id: 'multilingual', label: '🌐 Multilingual', icon: '🌐' },
  ];

  const getHealthStatus = (model: ModelInfo) => {
    if (!showHealth || !model.health) return null;
    return model.health.status;
  };

  const getHealthColor = (status: string | null) => {
    switch (status) {
      case 'healthy': return 'text-green-600 bg-green-100';
      case 'degraded': return 'text-yellow-600 bg-yellow-100';
      case 'down': return 'text-red-600 bg-red-100';
      default: return 'text-gray-600 bg-gray-100';
    }
  };

  const formatPricing = (model: ModelInfo) => {
    if (model.pricing.unit === 'free' || (model.pricing.input === 0 && model.pricing.output === 0)) {
      return 'Free';
    }
    return `$${model.pricing.input}/${model.pricing.output} per 1M`;
  };

  if (loadingModels) {
    return (
      <div className={`model-selector-loading ${className}`}>
        <div className="flex items-center justify-center p-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
          <span className="ml-3 text-gray-600">Loading models...</span>
        </div>
      </div>
    );
  }

  return (
    <div className={`model-selector ${className}`}>
      {/* Search and Filter Bar */}
      <div className="mb-4 space-y-3">
        <div className="relative">
          <input
            type="text"
            placeholder="Search models..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
          />
        </div>

        {/* Capability Tabs */}
        <div className="flex flex-wrap gap-2">
          <button
            className={`px-3 py-1 rounded-full text-sm font-medium transition-colors ${
              activeTab === 'all'
                ? 'bg-primary-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
            onClick={() => { setActiveTab('all'); setSelectedCapability('chat'); }}
          >
            All Models
          </button>
          <button
            className={`px-3 py-1 rounded-full text-sm font-medium transition-colors ${
              activeTab === 'capability'
                ? 'bg-primary-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
            onClick={() => setActiveTab('capability')}
          >
            By Capability
          </button>
          <button
            className={`px-3 py-1 rounded-full text-sm font-medium transition-colors ${
              activeTab === 'provider'
                ? 'bg-primary-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
            onClick={() => setActiveTab('provider')}
          >
            By Provider
          </button>
        </div>

        {activeTab === 'capability' && (
          <div className="flex flex-wrap gap-2">
            {capabilities.map(cap => (
              <button
                key={cap.id}
                className={`px-3 py-1 rounded-full text-sm font-medium transition-colors ${
                  selectedCapability === cap.id
                    ? 'bg-primary-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
                onClick={() => setSelectedCapability(cap.id)}
              >
                {cap.icon} {cap.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Model List */}
      <div className="max-h-96 overflow-y-auto space-y-3">
        {activeTab === 'provider' ? (
          // Grouped by provider
          Object.entries(modelsGroupedByProvider).map(([provider, providerModels]) => (
            <div key={provider} className="border border-gray-200 rounded-lg overflow-hidden">
              <button
                className="w-full px-4 py-3 bg-gray-50 flex items-center justify-between hover:bg-gray-100"
                onClick={() => setExpandedProviders(prev => ({ ...prev, [provider]: !prev[provider] }))}
              >
                <span className="font-semibold text-gray-900 capitalize">{provider}</span>
                <span className="text-sm text-gray-500">{providerModels.length} models</span>
              </button>
              {expandedProviders[provider] && (
                <div className="divide-y divide-gray-100">
                  {providerModels.map(model => (
                    <ModelOption
                      key={model.id}
                      model={model}
                      selected={selectedModelId === model.id}
                      onSelect={onModelChange}
                      showPricing={showPricing}
                      showHealth={showHealth}
                      health={health[model.provider] || model.health}
                      compact={compact}
                    />
                  ))}
                </div>
              )}
            </div>
          ))
        ) : (
          // Flat list
          filteredModels.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              No models found matching your criteria
            </div>
          ) : (
            filteredModels.map(model => (
              <ModelOption
                key={model.id}
                model={model}
                selected={selectedModelId === model.id}
                onSelect={onModelChange}
                showPricing={showPricing}
                showHealth={showHealth}
                health={health[model.provider] || model.health}
                compact={compact}
                showProvider={showProvider}
              />
            ))
          )
        )}

        {filteredModels.length === 0 && (
          <div className="text-center py-8 text-gray-500">
            No models available
          </div>
        )}
      </div>

      {/* Refresh Button */}
      <div className="mt-4 pt-4 border-t border-gray-200">
        <button
          onClick={refreshModels}
          disabled={loadingModels}
          className="w-full px-4 py-2 text-sm text-gray-600 hover:text-gray-900 transition-colors"
        >
          {loadingModels ? 'Refreshing...' : 'Refresh Models'}
        </button>
      </div>
    </div>
  );
};

// Individual Model Option Component
interface ModelOptionProps {
  model: ModelInfo;
  selected: boolean;
  onSelect: (modelId: string) => void;
  showPricing?: boolean;
  showHealth?: boolean;
  health?: any;
  compact?: boolean;
  showProvider?: boolean;
}

const ModelOption: React.FC<ModelOptionProps> = ({
  model,
  selected,
  onSelect,
  showPricing = true,
  showHealth = true,
  health,
  compact = false,
  showProvider = true,
}) => {
  const healthStatus = health?.status || model.health?.status;
  const healthLatency = health?.latency || model.health?.latency;

  return (
    <button
      className={`w-full text-left p-3 rounded-lg transition-all ${
        selected
          ? 'bg-primary-50 border-2 border-primary-500'
          : 'bg-white border border-gray-200 hover:bg-gray-50 hover:border-gray-300'
      } ${compact ? 'py-2' : ''}`}
      onClick={() => onSelect(model.id)}
    >
      <div className="flex items-start gap-3">
        {/* Selection Indicator */}
        <div className="flex-shrink-0 mt-1">
          {selected ? (
            <svg className="w-5 h-5 text-primary-600" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
            </svg>
          ) : (
            <div className="w-5 h-5 border-2 border-gray-300 rounded-full" />
          )}
        </div>

        {/* Model Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h4 className="font-medium text-gray-900 truncate">{model.displayName}</h4>
            {model.isDefault && (
              <span className="px-2 py-0.5 text-xs bg-primary-100 text-primary-700 rounded-full">Default</span>
            )}
            {model.status !== 'available' && (
              <span className="px-2 py-0.5 text-xs bg-gray-100 text-gray-700 rounded-full capitalize">{model.status}</span>
            )}
          </div>

          <div className="flex flex-wrap gap-2 mt-1 text-xs text-gray-500">
            {showProvider && (
              <span className="px-2 py-0.5 bg-gray-100 rounded capitalize">{model.provider}</span>
            )}
            <span className="px-2 py-0.5 bg-gray-100 rounded">{model.contextWindow.toLocaleString()} context</span>
            {showPricing && (
              <span className="px-2 py-0.5 bg-gray-100 rounded">
                {model.pricing.unit === 'free' || (model.pricing.input === 0 && model.pricing.output === 0)
                  ? 'Free'
                  : `$${model.pricing.input}/${model.pricing.output} per 1M`}
              </span>
            )}
            {model.capabilities.map(cap => (
              <span key={cap} className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded">{cap}</span>
            ))}
          </div>

          {showHealth && healthStatus && (
            <div className="mt-2 flex items-center gap-2 text-xs">
              <span className={`px-2 py-0.5 rounded ${getHealthColor(healthStatus)}`}>
                {healthStatus.charAt(0).toUpperCase() + healthStatus.slice(1)}
              </span>
              {healthLatency && (
                <span className="text-gray-500">{healthLatency}ms latency</span>
              )}
            </div>
          )}
        </div>
      </div>
    </button>
  );
};

const getHealthColor = (status: string) => {
  switch (status) {
    case 'healthy': return 'text-green-600 bg-green-100';
    case 'degraded': return 'text-yellow-600 bg-yellow-100';
    case 'down': return 'text-red-600 bg-red-100';
    default: return 'text-gray-600 bg-gray-100';
  }
};

export default ModelSelector;