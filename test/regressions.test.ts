import { describe, expect, test } from 'vitest'

import NCListStore from '../src/index.ts'
import LazyArray from '../src/lazy_array.ts'
import { readJSON } from '../src/util.ts'

const encode = (json: unknown) => new TextEncoder().encode(JSON.stringify(json))

function makeStore(files: Record<string, unknown>) {
  return new NCListStore({
    baseUrl: '',
    urlTemplate: '{refseq}/trackData.json',
    readFile: async (url: string) => {
      if (!(url in files)) {
        throw new Error(`HTTP 500 fetching ${url}`)
      }
      return encode(files[url])
    },
  })
}

const trackData = {
  featureCount: 2,
  intervals: {
    classes: [
      { attributes: ['Start', 'End'] },
      { attributes: ['Start', 'End', 'Chunk'] },
    ],
    lazyClass: 1,
    urlTemplate: 'lf-{Chunk}.json',
    nclist: [
      [0, 10, 20],
      [0, 90, 99],
    ],
  },
  histograms: { meta: [], stats: [] },
}

describe('feature densities counted from the features', () => {
  test('each feature lands in its own bins', async () => {
    const store = makeStore({
      'ctgA/trackData.json': {
        ...trackData,
        histograms: {
          meta: [
            {
              basesPerBin: 1000,
              arrayParams: {
                urlTemplate: 'h-{Chunk}',
                chunkSize: 1,
                length: 1,
              },
            },
          ],
        },
      },
    })
    const { bins } = await store.getRegionFeatureDensities({
      refName: 'ctgA',
      start: 0,
      end: 100,
      numBins: 10,
    })
    expect(bins).toEqual([0, 1, 0, 0, 0, 0, 0, 0, 0, 1])
  })

  test('a feature reaching past the region adds no extra bin', async () => {
    const store = makeStore({ 'ctgA/trackData.json': trackData })
    const { bins } = await store.getRegionFeatureDensities({
      refName: 'ctgA',
      start: 0,
      end: 15,
      numBins: 3,
    })
    expect(bins).toEqual([0, 0, 1])
  })

  test('a feature ending where the region starts is in no bin', async () => {
    const store = makeStore({ 'ctgA/trackData.json': trackData })
    const { bins } = await store.getRegionFeatureDensities({
      refName: 'ctgA',
      start: 20,
      end: 60,
      numBins: 4,
    })
    expect(bins).toEqual([0, 0, 0, 0])
  })

  test('a track without histograms', async () => {
    const { histograms, ...rest } = trackData
    const store = makeStore({ 'ctgA/trackData.json': rest })
    const { bins } = await store.getRegionFeatureDensities({
      refName: 'ctgA',
      start: 0,
      end: 100,
      numBins: 2,
    })
    expect(bins).toEqual([1, 1])
  })
})
test('a failed read of a file with 404 in its name is an error', async () => {
  const store = makeStore({})
  await expect(store.getDataRoot('chr404')).rejects.toThrow('HTTP 500')
})

test('a failed read whose resolved URL has a 404 in it is an error', async () => {
  await expect(
    readJSON('../a b/t.json', async () => {
      throw new Error('HTTP 500 fetching https://x.org/build404/a%20b/t.json')
    }),
  ).rejects.toThrow('HTTP 500')
})

test.each([
  ['a fetch Response', new Response(null, { status: 404 })],
  ['a bare code', { code: 'ENOENT' }],
  ['a message', new Error('HTTP 404 fetching https://x.org/t.json')],
])('a missing file reported by %s reads as empty', async (_name, error) => {
  // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
  const readFile = () => Promise.reject(error)
  await expect(
    readJSON('t.json', readFile, { defaultContent: [] }),
  ).resolves.toEqual([])
})
// vitest fails the run on an unhandled rejection
const settle = () => new Promise(resolve => setTimeout(resolve, 20))

test('a later chunk failing while an earlier one loads is caught', async () => {
  const array = new LazyArray(
    {
      urlTemplate: '{Chunk}',
      chunkSize: 1,
      length: 2,
      readFile: async (url: string) => {
        if (url === '1') {
          throw new Error('boom')
        }
        await settle()
        return encode([1])
      },
    },
    undefined,
  )
  await expect(Array.fromAsync(array.range(0, 1))).rejects.toThrow('boom')
})

test('stopping early leaves no unhandled chunk failure', async () => {
  const store = makeStore({
    'ctgA/trackData.json': {
      ...trackData,
      intervals: {
        ...trackData.intervals,
        nclist: [
          [1, 0, 50, 1],
          [0, 10, 20],
        ],
      },
    },
  })
  for await (const feature of store.getFeatures({
    refName: 'ctgA',
    start: 0,
    end: 100,
  })) {
    expect(feature.get('start')).toBe(10)
    break
  }
  await settle()
})
