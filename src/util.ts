//@ts-nocheck
import resolve from '@jridgewell/resolve-uri'

export async function readJSON(url, readFile, options = {}) {
  const { defaultContent = {} } = options
  try {
    const str = await readFile(url, { encoding: 'utf8' })
    const decoder = new TextDecoder('utf8')
    return JSON.parse(decoder.decode(str))
  } catch (error) {
    // errors quote the URL, as given or resolved, whose "404" says nothing
    // about the status. readFile is the caller's and can reject with anything,
    // such as a fetch Response, which has no message
    const message = String(error?.message ?? '')
      .replaceAll(url, '')
      .replaceAll(/https?:\/\/\S+/g, '')
    if (
      error?.code === 'ENOENT' ||
      error?.status === 404 ||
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
