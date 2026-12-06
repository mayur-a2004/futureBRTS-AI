// 💬 ChatWithModelSelector — Example chat component with AI Router model selection

import React, { useState, useEffect, useRef } from 'react';
import { ModelSelector } from './ModelSelector';
import { useAIRouter } from '../hooks/useAIRouter';
import { chatApi } from '../api/chat.api';
import { ModelInfo } from '../api/aiRouter.api';

interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  model?: string;
  routing?: any;
  timestamp: Date;
}

export const ChatWithModelSelector: React.FC<{ token?: string; sessionId?: string }> = ({ token, sessionId }) => {
  const { models, modelsByCapability, loadingModels } = useAIRouter(token);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [selectedModel, setSelectedModel] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [showModelSelector, setShowModelSelector] = useState(false);
  const [routingInfo, setRoutingInfo] = useState<any>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Set default model on load
  useEffect(() => {
    if (models.length > 0 && !selectedModel) {
      const defaultModel = models.find(m => m.isDefault) || models[0];
      setSelectedModel(defaultModel.id);
    }
  }, [models, selectedModel]);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async () => {
    if (!input.trim() || !token || !sessionId) return;

    const userMessage: Message = {
      id: `msg_${Date.now()}`,
      role: 'user',
      content: input,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    setIsLoading(true);

    try {
      const response = await chatApi.sendMessage(token, sessionId, input, {
        model: selectedModel,
        routingOptions: {
          taskType: 'chat',
          priority: 'balanced',
          fallbackEnabled: true,
        },
      });

      const assistantMessage: Message = {
        id: `msg_${Date.now() + 1}`,
        role: 'assistant',
        content: response.message.content,
        model: response.model,
        routing: response.routing,
        timestamp: new Date(),
      };

      setMessages(prev => [...prev, assistantMessage]);
      setRoutingInfo(response.routing);
    } catch (error) {
      console.error('Failed to send message:', error);
      const errorMessage: Message = {
        id: `msg_${Date.now() + 1}`,
        role: 'assistant',
        content: `Error: ${error instanceof Error ? error.message : 'Failed to send message'}`,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
      setInput('');
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  return (
    <div className="flex flex-col h-full bg-gray-50">
      {/* Header with Model Selector */}
      <div className="bg-white border-b border-gray-200 p-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900">Chat with Minerva</h2>
            <p className="text-sm text-gray-500">Powered by AI Router • {models.length} models available</p>
          </div>

          {/* Model Selector Trigger */}
          <div className="flex items-center gap-3">
            {selectedModel && (
              <div className="hidden md:block">
                <ModelSelector
                  selectedModelId={selectedModel}
                  onModelChange={setSelectedModel}
                  token={token}
                  filterCapability="chat"
                  showProvider={true}
                  showPricing={true}
                  showHealth={true}
                  compact={true}
                />
              </div>
            )}
            <button
              onClick={() => setShowModelSelector(!showModelSelector)}
              className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
            >
              {showModelSelector ? 'Hide Models' : 'Select Model'}
            </button>
          </div>
        </div>

        {/* Mobile Model Selector */}
        {showModelSelector && (
          <div className="mt-4 p-4 bg-gray-50 rounded-lg border border-gray-200">
            <ModelSelector
              selectedModelId={selectedModel}
              onModelChange={setSelectedModel}
              token={token}
              filterCapability="chat"
              showProvider={true}
              showPricing={true}
              showHealth={true}
            />
          </div>
        )}

        {/* Routing Info */}
        {routingInfo && (
          <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm">
            <div className="flex items-center gap-2 text-blue-800">
              <span className="font-medium">Routed via:</span>
              <span className="px-2 py-0.5 bg-blue-100 rounded">{routingInfo.provider}</span>
              <span className="text-gray-500">/</span>
              <span className="px-2 py-0.5 bg-blue-100 rounded">{routingInfo.model}</span>
              <span className="text-gray-500">•</span>
              <span className="px-2 py-0.5 bg-blue-100 rounded">{routingInfo.confidence}% confidence</span>
              <span className="text-gray-500">•</span>
              <span className="px-2 py-0.5 bg-blue-100 rounded">{routingInfo.estimatedLatency}ms</span>
            </div>
            <p className="mt-1 text-blue-700">{routingInfo.reason}</p>
          </div>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 && (
          <div className="text-center text-gray-500 py-12">
            <p className="text-lg font-medium">Welcome to Minerva!</p>
            <p className="mt-1">Select a model and start chatting.</p>
          </div>
        )}
        {messages.map(message => (
          <div
            key={message.id}
            className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[70%] rounded-2xl px-4 py-3 ${
                message.role === 'user'
                  ? 'bg-primary-600 text-white rounded-br-md'
                  : 'bg-white text-gray-900 rounded-bl-md shadow-sm'
              }`}
            >
              <p className="whitespace-pre-wrap">{message.content}</p>
              {(message.role === 'assistant' && message.model) && (
                <div className="mt-2 flex items-center gap-2 text-xs text-gray-500">
                  <span className="px-2 py-0.5 bg-gray-100 rounded">Model: {message.model}</span>
                  {message.routing && (
                    <span className="px-2 py-0.5 bg-gray-100 rounded">{message.routing.confidence}% confidence</span>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-white rounded-2xl rounded-bl-md shadow-sm p-4 animate-pulse">
              <div className="h-4 bg-gray-200 rounded w-3/4 mb-2"></div>
              <div className="h-4 bg-gray-200 rounded w-1/2"></div>
            </div>
          </div>
        )}
      </div>

      {/* Input */}
      <div className="bg-white border-t border-gray-200 p-4">
        <div className="flex gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyPress}
            placeholder="Type a message... (Shift+Enter for new line)"
            rows={1}
            className="flex-1 px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent resize-none"
            disabled={isLoading}
          />
          <button
            onClick={handleSendMessage}
            disabled={!input.trim() || isLoading}
            className="px-6 py-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
};

export default ChatWithModelSelector;