// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GeminiProvider, createLlmProvider, GEMINI_REQUEST_TIMEOUT_MS, isTemporaryLlmError, LlmHttpError } from './llm.js'
import { CLASSIFY_MODEL_PAUSE_MS, classifyModelPause } from './modelPause.js'

const MOCK_WORD = 'serendipity'

const MOCK_LLM_RESPONSE = {
  dictionary: {
    transcription: '/ˌser.ənˈdɪp.ɪ.ti/',
    meanings: ['The occurrence of happy events by chance.', 'A fortunate discovery made accidentally.'],
  },
  aiExample: 'It was pure serendipity that we met at the conference.',
}

const MOCK_GEMINI_RESPONSE = {
  candidates: [{ content: { parts: [{ text: JSON.stringify(MOCK_LLM_RESPONSE) }] } }],
}

describe('GeminiProvider', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends POST to the correct Gemini endpoint with API key', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => MOCK_GEMINI_RESPONSE,
    } as Response)

    await new GeminiProvider('test-key').generateCardContent(MOCK_WORD)

    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('gemini-2.0-flash:generateContent'),
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'x-goog-api-key': 'test-key' }),
      }),
    )
  })

  it('parses Gemini response into LlmResponse shape', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => MOCK_GEMINI_RESPONSE,
    } as Response)

    const result = await new GeminiProvider('test-key').generateCardContent(MOCK_WORD)

    expect(result).toEqual(MOCK_LLM_RESPONSE)
  })

  it('throws when candidates array is empty', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ candidates: [] }),
    } as Response)

    await expect(new GeminiProvider('test-key').generateCardContent(MOCK_WORD)).rejects.toThrow(
      'Unexpected Gemini API response shape',
    )
  })

  it('throws when response has no candidates field', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ error: 'something went wrong' }),
    } as Response)

    await expect(new GeminiProvider('test-key').generateCardContent(MOCK_WORD)).rejects.toThrow(
      'Unexpected Gemini API response shape',
    )
  })

  it('throws on non-OK HTTP response', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: false,
      status: 429,
      statusText: 'Too Many Requests',
    } as Response)

    await expect(new GeminiProvider('test-key').generateCardContent(MOCK_WORD)).rejects.toThrow(
      'Gemini API error: 429',
    )
  })

  it('throws an LlmHttpError carrying the HTTP status code on non-OK response', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: false,
      status: 503,
      statusText: 'Service Unavailable',
    } as Response)

    const error = await new GeminiProvider('test-key').generateCardContent(MOCK_WORD).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(LlmHttpError)
    expect((error as LlmHttpError).status).toBe(503)
  })

  // AbortSignal.timeout runs on Node's internal timers, which fake timers do not control
  it('sends the request with a signal that aborts it after the timeout', async () => {
    const timeoutSignal = new AbortController().signal
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(timeoutSignal)
    vi.mocked(fetch).mockResolvedValueOnce({ ok: true, json: async () => MOCK_GEMINI_RESPONSE } as Response)

    await new GeminiProvider('test-key').generateCardContent(MOCK_WORD)

    expect(timeoutSpy).toHaveBeenCalledWith(GEMINI_REQUEST_TIMEOUT_MS)
    expect(fetch).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ signal: timeoutSignal }))
    timeoutSpy.mockRestore()
  })
})

const MOCK_BATCH_ITEMS = [
  { word: 'serendipity', dictionary: MOCK_LLM_RESPONSE.dictionary, aiExample: MOCK_LLM_RESPONSE.aiExample },
  {
    word: 'ubiquitous',
    dictionary: { transcription: '/juːˈbɪkwɪtəs/', meanings: ['Present, appearing, or found everywhere.'] },
    aiExample: 'Smartphones have become ubiquitous in modern life.',
  },
  {
    word: 'ephemeral',
    dictionary: { transcription: '/ɪˈfemərəl/', meanings: ['Lasting for a very short time.'] },
    aiExample: 'Fashion trends are often ephemeral.',
  },
]

const MOCK_BATCH_GEMINI_RESPONSE = {
  candidates: [{ content: { parts: [{ text: JSON.stringify(MOCK_BATCH_ITEMS) }] } }],
}

describe('GeminiProvider.generateCardContentBatch', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns a map keyed by word for a batch of words', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => MOCK_BATCH_GEMINI_RESPONSE,
    } as Response)

    const result = await new GeminiProvider('test-key').generateCardContentBatch([
      'serendipity',
      'ubiquitous',
      'ephemeral',
    ])

    expect(result.size).toBe(3)
    expect(result.get('serendipity')).toEqual(MOCK_LLM_RESPONSE)
    expect(result.get('ubiquitous')?.aiExample).toBe('Smartphones have become ubiquitous in modern life.')
  })

  it('sends a single POST request for the whole batch', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => MOCK_BATCH_GEMINI_RESPONSE,
    } as Response)

    await new GeminiProvider('test-key').generateCardContentBatch(['serendipity', 'ubiquitous', 'ephemeral'])

    expect(fetch).toHaveBeenCalledTimes(1)
  })
})

const CLASSIFY_ITEMS = [
  { index: 1, word: 'rifle through', definition: 'копаться в...', currentTags: [] },
  { index: 2, word: 'loaded', definition: 'богатый (сленг)', currentTags: ['Money'] },
]

const CLASSIFY_RESULT = [
  { index: 1, isPhrasalVerb: true, isIdiomOrExpression: false, register: 'neutral', tags: ['People'] },
  { index: 2, isPhrasalVerb: false, isIdiomOrExpression: false, register: 'informal', tags: [] },
]

function mockGeminiText(text: string): void {
  vi.mocked(fetch).mockResolvedValueOnce({
    ok: true,
    json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }),
  } as Response)
}

describe('GeminiProvider.classifyCardsBatch', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  })

  afterEach(() => {
    classifyModelPause.reset()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it.each([
    ['is overloaded', new LlmHttpError(503, 'Service Unavailable')],
    ['does not answer', new DOMException('The operation was aborted due to timeout', 'TimeoutError')],
  ])('uses the dictionary model for a while after the classify model %s', async (_case, error) => {
    vi.useFakeTimers()
    vi.mocked(fetch).mockRejectedValueOnce(error)
    const provider = new GeminiProvider('test-key', 'dictionary-model', 'classify-model')

    await expect(provider.classifyCardsBatch(CLASSIFY_ITEMS, [])).rejects.toBe(error)
    mockGeminiText(JSON.stringify(CLASSIFY_RESULT))
    await expect(provider.classifyCardsBatch(CLASSIFY_ITEMS, [])).resolves.toEqual(CLASSIFY_RESULT)
    vi.advanceTimersByTime(CLASSIFY_MODEL_PAUSE_MS)
    mockGeminiText(JSON.stringify(CLASSIFY_RESULT))
    await provider.classifyCardsBatch(CLASSIFY_ITEMS, [])

    expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toEqual([
      expect.stringContaining('/classify-model:'),
      expect.stringContaining('/dictionary-model:'),
      expect.stringContaining('/classify-model:'),
    ])
  })

  it('keeps the classify model after an error another attempt would not fix', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({ ok: false, status: 400, statusText: 'Bad Request' } as Response)

    await expect(new GeminiProvider('test-key', 'dictionary-model', 'classify-model').classifyCardsBatch(CLASSIFY_ITEMS, []))
      .rejects.toBeInstanceOf(LlmHttpError)

    expect(classifyModelPause.isActive()).toBe(false)
  })

  it('returns the parsed results in one request', async () => {
    mockGeminiText(JSON.stringify(CLASSIFY_RESULT))

    const result = await new GeminiProvider('test-key').classifyCardsBatch(CLASSIFY_ITEMS, ['Money', 'People'])

    expect(result).toEqual(CLASSIFY_RESULT)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('sends the translations and the existing tags in the prompt', async () => {
    mockGeminiText(JSON.stringify(CLASSIFY_RESULT))

    await new GeminiProvider('test-key').classifyCardsBatch(CLASSIFY_ITEMS, ['Money', 'People'])

    const body = JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string) as {
      contents: Array<{ parts: Array<{ text: string }> }>
    }
    const prompt = body.contents[0].parts[0].text
    expect(prompt).toContain('богатый (сленг)')
    expect(prompt).toContain('Existing tags: Money, People')
  })

  it('asks for low thinking without a temperature, unlike dictionary generation', async () => {
    mockGeminiText(JSON.stringify(CLASSIFY_RESULT))
    vi.mocked(fetch).mockResolvedValueOnce({ ok: true, json: async () => MOCK_GEMINI_RESPONSE } as Response)
    const provider = new GeminiProvider('test-key')

    await provider.classifyCardsBatch(CLASSIFY_ITEMS, [])
    await provider.generateCardContent(MOCK_WORD)

    const configs = vi.mocked(fetch).mock.calls.map(
      ([, init]) => (JSON.parse(init?.body as string) as { generationConfig: Record<string, unknown> }).generationConfig,
    )
    expect(configs[0].thinkingConfig).toEqual({ thinkingLevel: 'low' })
    expect(configs[0]).not.toHaveProperty('temperature')
    expect(configs[1]).not.toHaveProperty('thinkingConfig')
  })

  it('throws when the result has the wrong shape', async () => {
    mockGeminiText(JSON.stringify([{ index: 1, register: 'very formal', tags: [] }]))

    await expect(new GeminiProvider('test-key').classifyCardsBatch(CLASSIFY_ITEMS, []))
      .rejects.toThrow('Unexpected classification response shape')
  })

  it('throws LlmHttpError on a non-ok response', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({ ok: false, status: 429, statusText: 'Too Many Requests' } as Response)

    await expect(new GeminiProvider('test-key').classifyCardsBatch(CLASSIFY_ITEMS, []))
      .rejects.toBeInstanceOf(LlmHttpError)
  })
})

describe('isTemporaryLlmError', () => {
  it.each([
    [new LlmHttpError(429, ''), true],
    [new LlmHttpError(503, ''), true],
    [new DOMException('', 'TimeoutError'), true],
    [new TypeError('fetch failed'), true],
    [new LlmHttpError(400, ''), false],
    [new Error('Unexpected classification response shape'), false],
  ])('%s -> %s', (error, expected) => {
    expect(isTemporaryLlmError(error)).toBe(expected)
  })
})

describe('createLlmProvider', () => {
  const ORIGINAL_ENV = { ...process.env }

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => MOCK_GEMINI_RESPONSE } as Response))
  })

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV }
    vi.unstubAllGlobals()
  })

  it('throws when GEMINI_API_KEY is not set', () => {
    delete process.env.GEMINI_API_KEY
    expect(() => createLlmProvider()).toThrow('GEMINI_API_KEY environment variable is not set')
  })

  it('uses GEMINI_MODEL from env when set', async () => {
    process.env.GEMINI_API_KEY = 'test-key'
    process.env.GEMINI_MODEL = 'gemma-4-31b-it'

    await createLlmProvider().generateCardContent(MOCK_WORD)

    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('gemma-4-31b-it:generateContent'), expect.anything())
  })

  it('classifies with GEMINI_CLASSIFY_MODEL and generates dictionary entries with GEMINI_MODEL', async () => {
    process.env.GEMINI_API_KEY = 'test-key'
    process.env.GEMINI_MODEL = 'gemini-flash-lite-latest'
    process.env.GEMINI_CLASSIFY_MODEL = 'gemini-flash-latest'
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(CLASSIFY_RESULT) }] } }] }),
    } as Response)
    const provider = createLlmProvider()

    await provider.classifyCardsBatch(CLASSIFY_ITEMS, [])
    await provider.generateCardContent(MOCK_WORD)

    expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toEqual([
      expect.stringContaining('/gemini-flash-latest:generateContent'),
      expect.stringContaining('/gemini-flash-lite-latest:generateContent'),
    ])
  })

  it('classifies with GEMINI_MODEL when GEMINI_CLASSIFY_MODEL is unset', async () => {
    process.env.GEMINI_API_KEY = 'test-key'
    process.env.GEMINI_MODEL = 'gemma-4-31b-it'
    delete process.env.GEMINI_CLASSIFY_MODEL
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(CLASSIFY_RESULT) }] } }] }),
    } as Response)

    await createLlmProvider().classifyCardsBatch(CLASSIFY_ITEMS, [])

    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('gemma-4-31b-it:generateContent'), expect.anything())
  })

  it('falls back to the default model when GEMINI_MODEL is unset', async () => {
    process.env.GEMINI_API_KEY = 'test-key'
    delete process.env.GEMINI_MODEL

    await createLlmProvider().generateCardContent(MOCK_WORD)

    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('gemini-2.0-flash:generateContent'), expect.anything())
  })
})
