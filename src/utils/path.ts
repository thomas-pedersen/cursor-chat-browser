import os from 'os'
import path from 'path'

export const expandTildePath = (inputPath: string): string => {
  if (!inputPath) {
    return ''
  }

  const trimmed = inputPath.trim()
  if (!trimmed) {
    return ''
  }

  const homePath = os.homedir()
  let expanded = trimmed

  if (process.env.APPDATA) {
    expanded = expanded.replace(/%APPDATA%/gi, process.env.APPDATA)
  }
  expanded = expanded.replace(/%USERPROFILE%/gi, homePath)

  // Handle bare ~, ~/..., and Windows ~\...
  if (expanded === '~') {
    return homePath
  }
  if (expanded.startsWith('~/') || expanded.startsWith('~\\')) {
    return path.join(homePath, expanded.slice(2))
  }

  // If the path already contains the home directory, return as is
  if (expanded.startsWith(homePath)) {
    return expanded
  }

  // Handle relative macOS paths that omit the leading ~/
  if (expanded.includes('Library/Application Support') && !path.isAbsolute(expanded)) {
    return path.join(homePath, expanded)
  }

  return expanded
}
