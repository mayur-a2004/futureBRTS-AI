import { z } from 'zod';
import { router, protectedProcedure, publicProcedure } from '../context';
import { TRPCError } from '@trpc/server';
import { aiRouter } from '@future-os/ai-router';
import type { RoutingOptions } from '@future-os/ai-router/types';

// Initialize AI Router on first use
let isInitialized = false;
async function ensureInitialized() {
  if (!isInitialized) {
    await aiRouter.initialize();
    isInitialized = true;
  }
}

// Default routing options
const defaultRoutingOptions: RoutingOptions = {
  taskType: 'chat',
  priority: 'balanced',
  fallbackEnabled: true,
};

const defaultEmbeddingsRoutingOptions: RoutingOptions = {
  taskType: 'embeddings',
  priority: 'balanced',
  fallbackEnabled: true,
};

export const aiRouterRouter = router({
  // Get all available models from all providers
  getModels: publicProcedure
    .query(async () => {
      await ensureInitialized();
      try {
        const models = await aiRouter.listModels();
        return { models: models.data };
      } catch (error) {
        console.error('[AI Router] Failed to get models:', error);
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to fetch models',
        });
      }
    }),

  // Get models grouped by provider
  getModelsByProvider: publicProcedure
    .query(async () => {
      await ensureInitialized();
      try {
        const models = await aiRouter.listModels();
        const grouped = models.data.reduce((acc, model) => {
          if (!acc[model.provider]) {
            acc[model.provider] = [];
          }
          acc[model.provider].push(model);
          return acc;
        }, {} as Record<string, typeof models.data>);
        return { providers: grouped };
      } catch (error) {
        console.error('[AI Router] Failed to get models by provider:', error);
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to fetch models by provider',
        });
      }
    }),

  // Get models by capability
  getModelsByCapability: publicProcedure
    .input(z.object({
      capability: z.enum(['chat', 'reasoning', 'coding', 'vision', 'embeddings', 'function-calling', 'multimodal', 'multilingual']),
    }))
    .query(async ({ input }) => {
      await ensureInitialized();
      try {
        const models = await aiRouter.listModels();
        const filtered = models.data.filter(m => m.capabilities.includes(input.capability) && m.status === 'available');
        return { models: filtered };
      } catch (error) {
        console.error('[AI Router] Failed to get models by capability:', error);
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to fetch models by capability',
        });
      }
    }),

  // Chat completion with automatic model selection
  chatCompletion: protectedProcedure
    .input(z.object({
      messages: z.array(z.object({
        role: z.enum(['system', 'user', 'assistant', 'tool']),
        content: z.string(),
        name: z.string().optional(),
        toolCalls: z.array(z.object({
          id: z.string(),
          type: z.literal('function'),
          function: z.object({
            name: z.string(),
            arguments: z.string(),
          }),
        })).optional(),
        toolCallId: z.string().optional(),
      })).min(1),
      model: z.string().optional(),
      temperature: z.number().min(0).max(2).optional(),
      topP: z.number().min(0).max(1).optional(),
      maxTokens: z.number().min(1).max(100000).optional(),
      stream: z.boolean().optional(),
      tools: z.array(z.object({
        type: z.literal('function'),
        function: z.object({
          name: z.string(),
          description: z.string(),
          parameters: z.record(z.unknown()),
        }),
      })).optional(),
      toolChoice: z.union([z.literal('auto'), z.literal('none'), z.object({
        type: z.literal('function'),
        function: z.object({ name: z.string() }),
      })]).optional(),
      routingOptions: z.object({
        taskType: z.enum(['chat', 'reasoning', 'coding', 'vision', 'embeddings', 'general']).optional(),
        priority: z.enum(['speed', 'quality', 'cost', 'balanced']).optional(),
        maxCost: z.number().optional(),
        maxLatency: z.number().optional(),
        requiredCapabilities: z.array(z.enum(['chat', 'reasoning', 'coding', 'vision', 'embeddings', 'function-calling', 'multimodal', 'multilingual'])).optional(),
        preferredProviders: z.array(z.string()).optional(),
        excludedProviders: z.array(z.string()).optional(),
        fallbackEnabled: z.boolean().optional(),
      }).optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      await ensureInitialized();
      try {
        const routingOptions: RoutingOptions = {
          ...defaultRoutingOptions,
          ...input.routingOptions,
        };
        const response = await aiRouter.chatCompletion({
          model: input.model || '',
          messages: input.messages,
          temperature: input.temperature,
          topP: input.topP,
          maxTokens: input.maxTokens,
          stream: input.stream,
          tools: input.tools,
          toolChoice: input.toolChoice,
        }, routingOptions);

        return {
          message: {
            id: response.id,
            role: response.choices[0].message.role,
            content: response.choices[0].message.content,
            toolCalls: response.choices[0].message.toolCalls,
          },
          usage: response.usage,
          model: response.model,
          routing: (response as any).routing,
        };
      } catch (error) {
        console.error('[AI Router] Chat completion failed:', error);
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: error instanceof Error ? error.message : 'Chat completion failed',
        });
      }
    }),

  // Streaming chat completion
  streamChatCompletion: protectedProcedure
    .input(z.object({
      messages: z.array(z.object({
        role: z.enum(['system', 'user', 'assistant', 'tool']),
        content: z.string(),
        name: z.string().optional(),
        toolCalls: z.array(z.object({
          id: z.string(),
          type: z.literal('function'),
          function: z.object({
            name: z.string(),
            arguments: z.string(),
          }),
        })).optional(),
        toolCallId: z.string().optional(),
      })).min(1),
      model: z.string().optional(),
      temperature: z.number().min(0).max(2).optional(),
      topP: z.number().min(0).max(1).optional(),
      maxTokens: z.number().min(1).max(100000).optional(),
      tools: z.array(z.object({
        type: z.literal('function'),
        function: z.object({
          name: z.string(),
          description: z.string(),
          parameters: z.record(z.unknown()),
        }),
      })).optional(),
      toolChoice: z.union([z.literal('auto'), z.literal('none'), z.object({
        type: z.literal('function'),
        function: z.object({ name: z.string() }),
      })]).optional(),
      routingOptions: z.object({
        taskType: z.enum(['chat', 'reasoning', 'coding', 'vision', 'embeddings', 'general']).optional(),
        priority: z.enum(['speed', 'quality', 'cost', 'balanced']).optional(),
        maxCost: z.number().optional(),
        maxLatency: z.number().optional(),
        requiredCapabilities: z.array(z.enum(['chat', 'reasoning', 'coding', 'vision', 'embeddings', 'function-calling', 'multimodal', 'multilingual'])).optional(),
        preferredProviders: z.array(z.string()).optional(),
        excludedProviders: z.array(z.string()).optional(),
        fallbackEnabled: z.boolean().optional(),
      }).optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      await ensureInitialized();
      try {
        // For streaming, we return a stream ID that the client can use to connect via SSE
        // In a real implementation, this would set up a streaming connection
        // For now, we'll do a non-streaming call and return the result
        const routingOptions: RoutingOptions = {
          ...defaultRoutingOptions,
          ...input.routingOptions,
        };
        const response = await aiRouter.chatCompletion({
          model: input.model || '',
          messages: input.messages,
          temperature: input.temperature,
          topP: input.topP,
          maxTokens: input.maxTokens,
          stream: false,
          tools: input.tools,
          toolChoice: input.toolChoice,
        }, routingOptions);

        return {
          streamId: `stream_${Date.now()}`,
          message: {
            id: response.id,
            role: response.choices[0].message.role,
            content: response.choices[0].message.content,
            toolCalls: response.choices[0].message.toolCalls,
          },
          usage: response.usage,
          model: response.model,
          routing: (response as any).routing,
        };
      } catch (error) {
        console.error('[AI Router] Stream chat completion failed:', error);
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: error instanceof Error ? error.message : 'Stream chat completion failed',
        });
      }
    }),

  // Get routing decision without executing
  getRoutingDecision: protectedProcedure
    .input(z.object({
      taskType: z.enum(['chat', 'reasoning', 'coding', 'vision', 'embeddings', 'general']).optional(),
      priority: z.enum(['speed', 'quality', 'cost', 'balanced']).optional(),
      maxCost: z.number().optional(),
      maxLatency: z.number().optional(),
      requiredCapabilities: z.array(z.enum(['chat', 'reasoning', 'coding', 'vision', 'embeddings', 'function-calling', 'multimodal', 'multilingual'])).optional(),
      preferredProviders: z.array(z.string()).optional(),
      excludedProviders: z.array(z.string()).optional(),
      fallbackEnabled: z.boolean().optional(),
    }))
    .query(async ({ input }) => {
      await ensureInitialized();
      try {
        const routingOptions: RoutingOptions = {
          ...defaultRoutingOptions,
          ...input,
        };
        const decision = await aiRouter.getRoutingDecision(routingOptions);
        return { decision };
      } catch (error) {
        console.error('[AI Router] Routing decision failed:', error);
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to get routing decision',
        });
      }
    }),

  // Get cost comparison for a capability
  getCostComparison: publicProcedure
    .input(z.object({
      capability: z.enum(['chat', 'reasoning', 'coding', 'vision', 'embeddings', 'function-calling', 'multimodal', 'multilingual']),
      inputTokens: z.number().optional(),
      outputTokens: z.number().optional(),
    }))
    .query(async ({ input }) => {
      await ensureInitialized();
      try {
        const comparison = await aiRouter.getCostComparison(input.capability, input.inputTokens, input.outputTokens);
        return { comparison };
      } catch (error) {
        console.error('[AI Router] Cost comparison failed:', error);
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to get cost comparison',
        });
      }
    }),

  // Get cheapest model for a capability
  getCheapestModel: publicProcedure
    .input(z.object({
      capability: z.enum(['chat', 'reasoning', 'coding', 'vision', 'embeddings', 'function-calling', 'multimodal', 'multilingual']),
    }))
    .query(async ({ input }) => {
      await ensureInitialized();
      try {
        const cheapest = await aiRouter.getCheapestModel(input.capability);
        return { cheapest };
      } catch (error) {
        console.error('[AI Router] Cheapest model failed:', error);
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to get cheapest model',
        });
      }
    }),

  // Get health status of all providers
  getHealth: publicProcedure
    .query(async () => {
      await ensureInitialized();
      try {
        const health = await aiRouter.getHealth();
        return { health };
      } catch (error) {
        console.error('[AI Router] Health check failed:', error);
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to get health status',
        });
      }
    }),

  // Get provider recommendations
  getRecommendations: publicProcedure
    .query(async () => {
      await ensureInitialized();
      try {
        const recommendations = await aiRouter.getRecommendations();
        return { recommendations };
      } catch (error) {
        console.error('[AI Router] Recommendations failed:', error);
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to get recommendations',
        });
      }
    }),

  // Get cost summary
  getCostSummary: protectedProcedure
    .input(z.object({
      periodMs: z.number().optional(),
    }))
    .query(async ({ input }) => {
      await ensureInitialized();
      try {
        const summary = aiRouter.getCostSummary(input.periodMs);
        return { summary };
      } catch (error) {
        console.error('[AI Router] Cost summary failed:', error);
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to get cost summary',
        });
      }
    }),

  // Set budget for a provider/model
  setBudget: protectedProcedure
    .input(z.object({
      key: z.string(),
      limit: z.number(),
      period: z.enum(['daily', 'weekly', 'monthly']),
    }))
    .mutation(async ({ input }) => {
      await ensureInitialized();
      try {
        aiRouter.setBudget(input.key, input.limit, input.period);
        return { success: true };
      } catch (error) {
        console.error('[AI Router] Set budget failed:', error);
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to set budget',
        });
      }
    }),

  // Get all registered providers
  getProviders: publicProcedure
    .query(async () => {
      await ensureInitialized();
      try {
        const providers = aiRouter.getProviders();
        return { providers: providers.map(p => ({
          name: p.getName(),
          type: p.getType(),
          baseUrl: p.getBaseUrl(),
          models: p.getConfig().models,
        })) };
      } catch (error) {
        console.error('[AI Router] Get providers failed:', error);
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to get providers',
        });
      }
    }),

  // Embeddings
  embeddings: protectedProcedure
    .input(z.object({
      model: z.string(),
      input: z.union([z.string(), z.array(z.string())]),
      encodingFormat: z.enum(['float', 'base64']).optional(),
      dimensions: z.number().optional(),
      routingOptions: z.object({
        taskType: z.literal('embeddings'),
        priority: z.enum(['speed', 'quality', 'cost', 'balanced']).optional(),
        maxCost: z.number().optional(),
        maxLatency: z.number().optional(),
        requiredCapabilities: z.array(z.enum(['chat', 'reasoning', 'coding', 'vision', 'embeddings', 'function-calling', 'multimodal', 'multilingual'])).optional(),
        preferredProviders: z.array(z.string()).optional(),
        excludedProviders: z.array(z.string()).optional(),
        fallbackEnabled: z.boolean().optional(),
      }).optional(),
    }))
    .mutation(async ({ input }) => {
      await ensureInitialized();
      try {
        const routingOptions: RoutingOptions = {
          ...defaultEmbeddingsRoutingOptions,
          ...input.routingOptions,
        };
        const response = await aiRouter.embeddings({
          model: input.model,
          input: input.input,
          encodingFormat: input.encodingFormat,
          dimensions: input.dimensions,
        }, routingOptions);

        return {
          embeddings: response.data.map(d => d.embedding),
          usage: response.usage,
          model: response.model,
        };
      } catch (error) {
        console.error('[AI Router] Embeddings failed:', error);
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: error instanceof Error ? error.message : 'Embeddings failed',
        });
      }
    }),
});