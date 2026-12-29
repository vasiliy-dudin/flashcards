import {
  buildClassifyPrompt,
  CLASSIFY_RESPONSE_SCHEMA,
  isClassifyResponse,
  type ClassifyItem,
  type ClassifyResultItem,
} from './classify-prompt.js'
import { classifyModelPause } from './modelPause.js'

const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models'
const GEMINI_MODEL = 'gemini-2.0-flash'
// Gemini 3 thinks at a high level by default and then outlasted the request timeout on this simple task.
// "low" is the lowest level every Gemini 3 Flash model accepts. Gemini 3 also advises against a low temperature.
const CLASSIFY_THINKING_LEVEL: ThinkingLevel = 'low'
/**
 * Longest wait for one Gemini response. An overloaded model may never answer, and nginx drops the client
 * at 60 s, so a stalled request has to end early enough to leave time for another attempt.
 */
export const GEMINI_REQUEST_TIMEOUT_MS = 20_000
const RATE_LIMIT_STATUS = 429
const SERVER_ERROR_STATUS_THRESHOLD = 500
const TIMEOUT_ERROR_NAME = 'TimeoutError'
const NETWORK_ERROR_MESSAGE = 'fetch failed'

export interface LlmResponse {
  dictionary: { transcription: string; meanings: string[] }
  aiExample: string
}

export class LlmHttpError extends Error {
  readonly status: number

  constructor(status: number, statusText: string) {
    super(`Gemini API error: ${status} ${statusText}`)
    this.name = 'LlmHttpError'
    this.status = status
  }
}

/** Returns true for failures another attempt may fix: overload, rate limit, timeout or a lost connection. */
export function isTemporaryLlmError(error: unknown): boolean {
  if (error instanceof LlmHttpError) {
    return error.status === RATE_LIMIT_STATUS || error.status >= SERVER_ERROR_STATUS_THRESHOLD
  }
  return error instanceof Error && (error.name === TIMEOUT_ERROR_NAME || error.message === NETWORK_ERROR_MESSAGE)
}

export interface LlmProvider {
  generateCardContent(word: string, customPrompt?: string): Promise<LlmResponse>
  generateCardContentBatch(words: string[], customPrompt?: string): Promise<Map<string, LlmResponse>>
  /** Classifies a batch of cards and suggests topic tags; results are matched back by index. */
  classifyCardsBatch(items: ClassifyItem[], tagVocabulary: string[]): Promise<ClassifyResultItem[]>
}

type ThinkingLevel = 'minimal' | 'low' | 'medium' | 'high'

interface GeminiJsonRequest {
  prompt: string
  responseSchema: object
  model: string
  /** Omitted: the model's default level */
  thinkingLevel?: ThinkingLevel
}

interface GeminiApiResponse {
  candidates: Array<{ content: { parts: Array<{ text: string }> } }>
}

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    dictionary: {
      type: 'object',
      properties: {
        transcription: { type: 'string' },
        meanings: { type: 'array', items: { type: 'string' } },
      },
      required: ['transcription', 'meanings'],
    },
    aiExample: { type: 'string' },
  },
  required: ['dictionary', 'aiExample'],
}

function buildPrompt(word: string, customPrompt?: string): string {
  const base =
    `You are a British English dictionary. For the word or phrase "${word}", return:\n` +
    `1. "dictionary": IPA transcription and the 2-4 most common meanings as short phrases, without numbering.\n` +
    `2. "aiExample": one natural example sentence in British English.\n` +
    `Keep meanings concise (under 10 words each). Use British English spelling.`
  return customPrompt ? `${base}\n\nAdditional instructions: ${customPrompt}` : base
}

interface BatchLlmResponseItem extends LlmResponse {
  word: string
}

const BATCH_RESPONSE_SCHEMA = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      word: { type: 'string' },
      dictionary: RESPONSE_SCHEMA.properties.dictionary,
      aiExample: { type: 'string' },
    },
    required: ['word', 'dictionary', 'aiExample'],
  },
}

function buildBatchPrompt(words: string[], customPrompt?: string): string {
  const wordList = words.map((word, index) => `${index + 1}. "${word}"`).join('\n')
  const base =
    `You are a British English dictionary. For each of the following words or phrases, return:\n` +
    `1. "dictionary": IPA transcription and the 2-4 most common meanings as short phrases, without numbering.\n` +
    `2. "aiExample": one natural example sentence in British English.\n` +
    `Keep meanings concise (under 10 words each). Use British English spelling.\n\n` +
    `Words:\n${wordList}\n\n` +
    `Return a JSON array with exactly one entry per word, each including the original "word" field exactly as given.`
  return customPrompt ? `${base}\n\nAdditional instructions: ${customPrompt}` : base
}

function isGeminiApiResponse(data: unknown): data is GeminiApiResponse {
  return (
    typeof data === 'object' &&
    data !== null &&
    'candidates' in data &&
    Array.isArray((data as { candidates: unknown }).candidates) &&
    typeof (data as GeminiApiResponse).candidates[0]?.content?.parts?.[0]?.text === 'string'
  )
}

function extractText(data: unknown): string {
  if (!isGeminiApiResponse(data)) {
    throw new Error('Unexpected Gemini API response shape')
  }
  return data.candidates[0].content.parts[0].text
}

export class GeminiProvider implements LlmProvider {
  private readonly apiKey: string
  private readonly model: string
  private readonly classifyModel: string

  // Classification runs rarely, so it can use a stronger model than dictionary generation
  constructor(apiKey: string, model = GEMINI_MODEL, classifyModel = model) {
    this.apiKey = apiKey
    this.model = model
    this.classifyModel = classifyModel
  }

  async generateCardContent(word: string, customPrompt?: string): Promise<LlmResponse> {
    const prompt = buildPrompt(word, customPrompt)
    return await this.requestGeminiJson({ prompt, responseSchema: RESPONSE_SCHEMA, model: this.model }) as LlmResponse
  }

  async generateCardContentBatch(words: string[], customPrompt?: string): Promise<Map<string, LlmResponse>> {
    const prompt = buildBatchPrompt(words, customPrompt)
    const items = await this.requestGeminiJson({ prompt, responseSchema: BATCH_RESPONSE_SCHEMA, model: this.model }) as BatchLlmResponseItem[]
    // If the model echoes the same word twice, the later entry wins; duplicates aren't expected in practice.
    return new Map(items.map((item) => [item.word, { dictionary: item.dictionary, aiExample: item.aiExample }]))
  }

  async classifyCardsBatch(items: ClassifyItem[], tagVocabulary: string[]): Promise<ClassifyResultItem[]> {
    const result = await this.requestClassification(buildClassifyPrompt(items, tagVocabulary))
    if (!isClassifyResponse(result)) {
      throw new Error('Unexpected classification response shape')
    }
    return result
  }

  // While the classify model is unavailable, attempts go to the dictionary model, starting with the next retry
  private async requestClassification(prompt: string): Promise<unknown> {
    const model = classifyModelPause.isActive() ? this.model : this.classifyModel
    try {
      return await this.requestGeminiJson({
        prompt, responseSchema: CLASSIFY_RESPONSE_SCHEMA, model, thinkingLevel: CLASSIFY_THINKING_LEVEL,
      })
    } catch (error) {
      if (model !== this.model && isTemporaryLlmError(error)) {
        console.warn(`[llm] ${model} is unavailable, classifying with ${this.model} for now:`, error)
        classifyModelPause.start()
      }
      throw error
    }
  }

  private async requestGeminiJson({ prompt, responseSchema, model, thinkingLevel }: GeminiJsonRequest): Promise<unknown> {
    const url = `${GEMINI_ENDPOINT}/${model}:generateContent`
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'x-goog-api-key': this.apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseJsonSchema: responseSchema,
          ...(thinkingLevel === undefined ? {} : { thinkingConfig: { thinkingLevel } }),
        },
      }),
      signal: AbortSignal.timeout(GEMINI_REQUEST_TIMEOUT_MS),
    })

    if (!response.ok) {
      throw new LlmHttpError(response.status, response.statusText)
    }

    const data: unknown = await response.json()
    return JSON.parse(extractText(data))
  }
}

export function createLlmProvider(): LlmProvider {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY environment variable is not set')
  }
  const model = process.env.GEMINI_MODEL ?? GEMINI_MODEL
  const classifyModel = process.env.GEMINI_CLASSIFY_MODEL ?? model
  return new GeminiProvider(apiKey, model, classifyModel)
}
