import { z } from 'zod';
import { router, protectedProcedure, adminMiddleware } from '../context';
import { TRPCError } from '@trpc/server';
import { settingsService, type SettingDefinition, type SettingsCategory, SETTING_DEFINITIONS } from '@future-os/db/settings';
import { SettingModel } from '@future-os/db/models/settings.model';

export const settingsRouter = router({
  // Get all setting definitions for admin UI
  getDefinitions: adminMiddleware
    .query(async () => {
      return { definitions: SETTING_DEFINITIONS };
    }),

  // Get definitions by category
  getDefinitionsByCategory: adminMiddleware
    .input(z.object({
      category: z.enum(['ai', 'payments', 'auth', 'storage', 'email', 'monitoring', 'integrations', 'feature-flags', 'general']),
    }))
    .query(async ({ input }) => {
      return { definitions: SETTING_DEFINITIONS.filter(d => d.category === input.category) };
    }),

  // Get all categories
  getCategories: adminMiddleware
    .query(async () => {
      return { categories: ['ai', 'payments', 'auth', 'storage', 'email', 'monitoring', 'integrations', 'feature-flags', 'general'] };
    }),

  // Get settings for a category/group
  getSettings: adminMiddleware
    .input(z.object({
      category: z.enum(['ai', 'payments', 'auth', 'storage', 'email', 'monitoring', 'integrations', 'feature-flags', 'general']),
      group: z.string(),
    }))
    .query(async ({ input }) => {
      const settings = await settingsService.getSettings(input.category, input.group);
      return { settings };
    }),

  // Get all settings by category
  getAllByCategory: adminMiddleware
    .input(z.object({
      category: z.enum(['ai', 'payments', 'auth', 'storage', 'email', 'monitoring', 'integrations', 'feature-flags', 'general']),
    }))
    .query(async ({ input }) => {
      const settings = await settingsService.getAllByCategory(input.category);
      return { settings };
    }),

  // Get single setting
  getSetting: adminMiddleware
    .input(z.object({
      category: z.enum(['ai', 'payments', 'auth', 'storage', 'email', 'monitoring', 'integrations', 'feature-flags', 'general']),
      group: z.string(),
      key: z.string(),
    }))
    .query(async ({ input }) => {
      const value = await settingsService.getSetting(input.category, input.group, input.key);
      return { value };
    }),

  // Create/update setting
  setSetting: adminMiddleware
    .input(z.object({
      category: z.enum(['ai', 'payments', 'auth', 'storage', 'email', 'monitoring', 'integrations', 'feature-flags', 'general']),
      group: z.string(),
      key: z.string(),
      value: z.string(),
      encrypted: z.boolean().optional().default(true),
      description: z.string().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      await settingsService.setSetting(
        input.category,
        input.group,
        input.key,
        input.value,
        ctx.user.id,
        input.encrypted,
        input.description
      );
      return { success: true };
    }),

  // Bulk update settings
  bulkUpdate: adminMiddleware
    .input(z.object({
      category: z.enum(['ai', 'payments', 'auth', 'storage', 'email', 'monitoring', 'integrations', 'feature-flags', 'general']),
      group: z.string(),
      settings: z.record(z.object({
        value: z.string(),
        encrypted: z.boolean().optional(),
        description: z.string().optional(),
      })),
    }))
    .mutation(async ({ input, ctx }) => {
      await settingsService.bulkUpdate(
        input.category,
        input.group,
        input.settings,
        ctx.user.id
      );
      return { success: true };
    }),

  // Delete setting
  deleteSetting: adminMiddleware
    .input(z.object({
      category: z.enum(['ai', 'payments', 'auth', 'storage', 'email', 'monitoring', 'integrations', 'feature-flags', 'general']),
      group: z.string(),
      key: z.string(),
    }))
    .mutation(async ({ input }) => {
      await settingsService.deleteSetting(input.category, input.group, input.key);
      return { success: true };
    }),

  // Test AI provider connection
  testAIProvider: adminMiddleware
    .input(z.object({
      provider: z.enum(['google', 'nvidia', 'groq', 'openrouter', 'huggingface', 'openai', 'anthropic']),
      apiKey: z.string().optional(),
    }))
    .mutation(async ({ input }) => {
      const apiKey = input.apiKey || await settingsService.getSetting('ai', 'providers', getProviderKey(input.provider));

      if (!apiKey) {
        return { success: false, error: 'API key not configured' };
      }

      try {
        const result = await testProviderConnection(input.provider, apiKey);
        return { success: result.success, error: result.error, latency: result.latency };
      } catch (error) {
        return { success: false, error: error instanceof Error ? error.message : 'Test failed' };
      }
    }),

  // Test payment provider
  testPaymentProvider: adminMiddleware
    .input(z.object({
      provider: z.enum(['razorpay', 'stripe']),
      keys: z.record(z.string()),
    }))
    .mutation(async ({ input }) => {
      try {
        const result = await testPaymentConnection(input.provider, input.keys);
        return { success: result.success, error: result.error };
      } catch (error) {
        return { success: false, error: error instanceof Error ? error.message : 'Test failed' };
      }
    }),

  // Get settings audit log
  getAuditLog: adminMiddleware
    .input(z.object({
      category: z.enum(['ai', 'payments', 'auth', 'storage', 'email', 'monitoring', 'integrations', 'feature-flags', 'general']).optional(),
      group: z.string().optional(),
      limit: z.number().min(1).max(100).default(50),
    }))
    .query(async ({ input }) => {
      const query: any = {};
      if (input.category) query.category = input.category;
      if (input.group) query.group = input.group;

      const logs = await SettingModel.find(query)
        .sort({ updatedAt: -1 })
        .limit(input.limit)
        .select('category group settings updatedAt updatedBy')
        .lean();

      return { logs };
    }),

  // Export settings (encrypted backup)
  exportSettings: adminMiddleware
    .input(z.object({
      categories: z.array(z.enum(['ai', 'payments', 'auth', 'storage', 'email', 'monitoring', 'integrations', 'feature-flags', 'general'])).optional(),
      includeSecrets: z.boolean().default(false),
    }))
    .query(async ({ input, ctx }) => {
      const categories = input.categories || settingsService.getCategories();
      const exportData: Record<string, Record<string, Record<string, any>>> = {};

      for (const category of categories) {
        const settings = await settingsService.getAllByCategory(category);
        exportData[category] = {};

        for (const [group, groupSettings] of Object.entries(settings)) {
          exportData[category][group] = {};
          for (const [key, value] of Object.entries(groupSettings)) {
            const definition = SETTING_DEFINITIONS.find(
              d => d.category === category && d.group === group && d.key === key
            );

            if (definition?.type === 'password' && !input.includeSecrets) {
              exportData[category][group][key] = '***REDACTED***';
            } else {
              exportData[category][group][key] = value;
            }
          }
        }
      }

      return {
        data: exportData,
        exportedAt: new Date().toISOString(),
        exportedBy: ctx.user.id,
      };
    }),

  // Import settings
  importSettings: adminMiddleware
    .input(z.object({
      data: z.record(z.record(z.record(z.string()))),
      overwrite: z.boolean().default(false),
    }))
    .mutation(async ({ input, ctx }) => {
      let imported = 0;
      let skipped = 0;

      for (const [category, groups] of Object.entries(input.data)) {
        for (const [group, settings] of Object.entries(groups)) {
          for (const [key, value] of Object.entries(settings)) {
            if (value === '***REDACTED***') {
              skipped++;
              continue;
            }

            const definition = SETTING_DEFINITIONS.find(
              d => d.category === category && d.group === group && d.key === key
            );

            if (!definition) {
              skipped++;
              continue;
            }

            const existing = await settingsService.getSetting(category as SettingsCategory, group, key);
            if (existing && !input.overwrite) {
              skipped++;
              continue;
            }

            await settingsService.setSetting(
              category as SettingsCategory,
              group,
              key,
              value,
              ctx.user.id,
              definition.type === 'password'
            );
            imported++;
          }
        }
      }

      return { imported, skipped };
    }),
});

// Helper functions
function getProviderKey(provider: string): string {
  const map: Record<string, string> = {
    google: 'GOOGLE_AI_API_KEY',
    nvidia: 'NVIDIA_API_KEY',
    groq: 'GROQ_API_KEY',
    openrouter: 'OPENROUTER_API_KEY',
    huggingface: 'HF_API_KEY',
    openai: 'OPENAI_API_KEY',
    anthropic: 'ANTHROPIC_API_KEY',
  };
  return map[provider] || '';
}

async function testProviderConnection(provider: string, apiKey: string): Promise<{ success: boolean; error?: string; latency?: number }> {
  const start = Date.now();

  try {
    const endpoints: Record<string, { url: string; headers: Record<string, string> }> = {
      google: {
        url: 'https://generativelanguage.googleapis.com/v1beta/models?key=' + apiKey,
        headers: {},
      },
      nvidia: {
        url: 'https://integrate.api.nvidia.com/v1/models',
        headers: { 'Authorization': `Bearer ${apiKey}` },
      },
      groq: {
        url: 'https://api.groq.com/openai/v1/models',
        headers: { 'Authorization': `Bearer ${apiKey}` },
      },
      openrouter: {
        url: 'https://openrouter.ai/api/v1/models',
        headers: { 'Authorization': `Bearer ${apiKey}` },
      },
      huggingface: {
        url: 'https://huggingface.co/api/models?limit=1',
        headers: { 'Authorization': `Bearer ${apiKey}` },
      },
      openai: {
        url: 'https://api.openai.com/v1/models',
        headers: { 'Authorization': `Bearer ${apiKey}` },
      },
      anthropic: {
        url: 'https://api.anthropic.com/v1/models',
        headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      },
    };

    const config = endpoints[provider];
    if (!config) {
      return { success: false, error: 'Unknown provider' };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    const response = await fetch(config.url, {
      headers: config.headers,
      signal: controller.signal,
    });

    clearTimeout(timeout);

    if (response.ok) {
      return { success: true, latency: Date.now() - start };
    } else {
      const errorText = await response.text();
      return { success: false, error: `HTTP ${response.status}: ${errorText}`, latency: Date.now() - start };
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Connection failed',
      latency: Date.now() - start,
    };
  }
}

async function testPaymentConnection(provider: string, keys: Record<string, string>): Promise<{ success: boolean; error?: string }> {
  try {
    if (provider === 'razorpay') {
      const { key_id, key_secret } = keys;
      if (!key_id || !key_secret) {
        return { success: false, error: 'Missing Razorpay keys' };
      }

      const response = await fetch('https://api.razorpay.com/v1/payments', {
        headers: {
          'Authorization': `Basic ${Buffer.from(`${key_id}:${key_secret}`).toString('base64')}`,
        },
      });

      return { success: response.ok, error: response.ok ? undefined : `HTTP ${response.status}` };
    }

    if (provider === 'stripe') {
      const { secret_key } = keys;
      if (!secret_key) {
        return { success: false, error: 'Missing Stripe secret key' };
      }

      const response = await fetch('https://api.stripe.com/v1/account', {
        headers: {
          'Authorization': `Bearer ${secret_key}`,
        },
      });

      return { success: response.ok, error: response.ok ? undefined : `HTTP ${response.status}` };
    }

    return { success: false, error: 'Unknown payment provider' };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Test failed'
    };
  }
}