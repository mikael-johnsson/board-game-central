import { embedMany } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';
import { embedMock } from './mock-embeddings';

export type EmbedderConfig = {
	/** Empty string means mock. */
	provider: string;
	apiKey: string;
	model: string;
};

export type Embedder = {
	name: string;
	embed(texts: string[]): Promise<number[][]>;
};

const DEFAULT_OPENAI_MODEL = 'text-embedding-3-small';

/**
 * Provider boundary for embeddings. Everything upstream takes an `Embedder`, so
 * mock → real is a config change, not a code change.
 */
export function createEmbedder(config: EmbedderConfig): Embedder {
	const provider = config.provider.trim().toLowerCase();

	if (!provider || !config.apiKey) {
		return { name: 'mock', embed: async (texts) => embedMock(texts) };
	}

	if (provider === 'openai') {
		const model = config.model || DEFAULT_OPENAI_MODEL;
		const client = createOpenAI({ apiKey: config.apiKey });
		return {
			name: `openai:${model}`,
			embed: async (texts) => {
				const { embeddings } = await embedMany({
					model: client.embedding(model),
					values: texts,
					maxRetries: 2
				});
				return embeddings;
			}
		};
	}

	throw new Error(
		`Unsupported AI_PROVIDER "${config.provider}". Supported: openai (or leave empty for mock).`
	);
}
