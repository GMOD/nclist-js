//@ts-nocheck
import resolve from '@jridgewell/resolve-uri'

export async function readJSON(url, readFile, options = {}) {
  const { defaultContent = {} } = options
  try {
    const str = await readFile(url, { encoding: 'utf8' })
    const decoder = new TextDecoder('utf8')
    return JSON.parse(decoder.decode(str))
  } catch (error) {
    // errors quote the URL, whose "404" says nothing about the status
    const message = error.message.replaceAll(url, '')
    if (
      error.code === 'ENOENT' ||
      error.status === 404 ||
      message.includes('404') ||
      message.includes('ENOENT')
    ) {
      return defaultContent
    }
    throw error
  }
}

export function newURL(arg: string, base = '.') {
  return resolve(arg, base)
}
