export function generateTitle(prompt: string, maxLength: number = 50): string {
  if (!prompt || prompt.trim().length === 0) {
    return 'New Chat';
  }

  const cleaned = prompt.trim()
    .replace(/^["']|["']$/g, '')
    .replace(/\s+/g, ' ');

  if (cleaned.length <= maxLength) {
    return cleaned;
  }

  // Try to cut at a word boundary
  const truncated = cleaned.substring(0, maxLength);
  const lastSpace = truncated.lastIndexOf(' ');

  if (lastSpace > maxLength * 0.5) {
    return truncated.substring(0, lastSpace) + '...';
  }

  return truncated + '...';
}

export function sanitizePrompt(prompt: string): string {
  return prompt
    .trim()
    .replace(/[<>]/g, '')
    .substring(0, 4000);
}

export function formatMessageForDisplay(message: any): string {
  if (!message) return '';

  const roleLabels = {
    USER: 'You',
    ASSISTANT: 'AI',
    SYSTEM: 'System',
    TOOL: 'Tool',
  };

  const label = roleLabels[message.role] || message.role;
  return `${label}: ${message.content}`;
}