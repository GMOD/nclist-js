import { describe, expect, test } from 'vitest'

import NCListStore from '../src/index.ts'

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
    expect(bins).toEqual([0, 1, 1, 0, 0, 0, 0, 0, 0, 1])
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
