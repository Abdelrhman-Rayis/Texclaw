import Anthropic from '@anthropic-ai/sdk';

export class ClaudeApiClient {
  private client: Anthropic | null = null;
  private conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  private currentAbortController: AbortController | null = null;

  constructor(private model: string) {}

  private getClient(): Anthropic {
    if (!this.client) {
      const apiKey = process.env.ANTHROPIC_API_KEY;
      if (!apiKey) {
        throw new Error(
          'ANTHROPIC_API_KEY not set. Add it to latex-ide/.env and restart.'
        );
      }
      this.client = new Anthropic({ apiKey });
    }
    return this.client;
  }

  async streamMessage(
    userMessage: string,
    systemPrompt: string,
    onToken: (token: string) => void
  ): Promise<string> {
    const client = this.getClient();

    this.conversationHistory.push({ role: 'user', content: userMessage });

    // Keep last 20 messages for context
    if (this.conversationHistory.length > 20) {
      this.conversationHistory = this.conversationHistory.slice(-20);
    }

    this.currentAbortController = new AbortController();
    let fullResponse = '';

    const stream = client.messages.stream({
      model: this.model,
      max_tokens: 4096,
      system: systemPrompt,
      messages: this.conversationHistory.map((m) => ({
        role: m.role,
        content: m.content,
      })),
    });

    for await (const event of stream) {
      if (this.currentAbortController?.signal.aborted) {
        break;
      }
      if (
        event.type === 'content_block_delta' &&
        event.delta.type === 'text_delta'
      ) {
        const token = event.delta.text;
        fullResponse += token;
        onToken(token);
      }
    }

    this.conversationHistory.push({
      role: 'assistant',
      content: fullResponse,
    });
    this.currentAbortController = null;

    return fullResponse;
  }

  cancelCurrentStream(): void {
    if (this.currentAbortController) {
      this.currentAbortController.abort();
      this.currentAbortController = null;
    }
  }

  clearHistory(): void {
    this.conversationHistory = [];
  }
}
