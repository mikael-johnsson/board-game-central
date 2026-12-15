import { streamText } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';

export type ChatConfig = {
	/** Empty string means mock. */
	provider: string;
	apiKey: string;
	model: string;
};

export type ChatMessage = {
	role: 'user' | 'assistant';
	content: string;
};

export type ChatStreamInput = {
	system: string;
	/** Newest message last. */
	messages: ChatMessage[];
};

export type ChatStreamer = {
	name: string;
	stream(input: ChatStreamInput): AsyncIterable<string>;
};

const DEFAULT_OPENAI_MODEL = 'gpt-5.4-mini';

const MOCK_REPLY =
	'Rule chat is running without an AI provider, so I cannot answer yet. Add AI_PROVIDER and AI_API_KEY, then ask again.';

/**
 * Provider boundary for chat, mirroring `createEmbedder`: mock → real is a
 * config change, not a code change. Streams plain text deltas.
 */
export function createChatStreamer(config: ChatConfig): ChatStreamer {
	const provider = config.provider.trim().toLowerCase();

	if (!provider || !config.apiKey) {
		return {
			name: 'mock',
			async *stream() {
				yield MOCK_REPLY;
			}
		};
	}

	if (provider === 'openai') {
		const model = config.model || DEFAULT_OPENAI_MODEL;
		const client = createOpenAI({ apiKey: config.apiKey });
		return {
			name: `openai:${model}`,
			async *stream(input) {
				const result = streamText({
					model: client(model),
					system: input.system,
					messages: input.messages.map((message) => ({
						role: message.role,
						content: message.content
					})),
					maxRetries: 2
				});
				for await (const delta of result.textStream) {
					yield delta;
				}
			}
		};
	}

	throw new Error(
		`Unsupported AI_PROVIDER "${config.provider}". Supported: openai (or leave empty for mock).`
	);
}
