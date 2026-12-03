import os from 'os'
import path from 'path'
import { execSync } from 'child_process'
import { expandTildePath } from './path'

export interface WorkspacePathEnv {
  platform?: NodeJS.Platform
  homedir?: string
  release?: string
  env?: Record<string, string | undefined>
  username?: string
}

export function getWorkspacePathFromCookieHeader(
  cookieHeader: string | null | undefined
): string | null {
  if (!cookieHeader) {
    return null
  }

  for (const cookie of cookieHeader.split(';')) {
    const separatorIndex = cookie.indexOf('=')
    if (separatorIndex === -1) continue

    const name = cookie.slice(0, separatorIndex).trim()
    if (name !== 'workspacePath') continue

    const rawValue = cookie.slice(separatorIndex + 1).trim()
    if (!rawValue) return null

    try {
      const decoded = decodeURIComponent(rawValue).trim()
      return decoded || null
    } catch {
      return rawValue || null
    }
  }

  return null
}

export function getDefaultWorkspacePath(options?: WorkspacePathEnv): string {
  const platform = options?.platform ?? process.platform
  const home = options?.homedir ?? os.homedir()
  const release = (options?.release ?? os.release()).toLowerCase()
  const env = options?.env ?? process.env
  const isWSL = release.includes('microsoft') || release.includes('wsl')
  const isRemote = Boolean(env.SSH_CONNECTION || env.SSH_CLIENT || env.SSH_TTY)

  if (isWSL) {
    let username = options?.username
    if (!username) {
      username = os.userInfo().username
      try {
        const output = execSync('cmd.exe /c echo %USERNAME%', { encoding: 'utf8' })
        const trimmed = output.trim()
        if (trimmed) {
          username = trimmed
        }
      } catch {
        // ignore
      }
    }
    return `/mnt/c/Users/${username}/AppData/Roaming/Cursor/User/workspaceStorage`
  }

  switch (platform) {
    case 'win32': {
      const appData = env.APPDATA?.trim()
      if (appData) {
        return path.win32.join(appData, 'Cursor', 'User', 'workspaceStorage')
      }
      return path.win32.join(home, 'AppData', 'Roaming', 'Cursor', 'User', 'workspaceStorage')
    }
    case 'darwin':
      return path.posix.join(home, 'Library/Application Support/Cursor/User/workspaceStorage')
    case 'linux':
      if (isRemote) {
        return path.posix.join(home, '.cursor-server/data/User/workspaceStorage')
      }
      return path.posix.join(home, '.config/Cursor/User/workspaceStorage')
    default:
      return path.join(home, 'workspaceStorage')
  }
}

export function resolveWorkspacePath(request?: Request): string {
  const envPath = process.env.WORKSPACE_PATH
  if (envPath && envPath.trim() !== '') {
    const expanded = expandTildePath(envPath)
    if (expanded) {
      return expanded
    }
  }

  const cookiePath = getWorkspacePathFromCookieHeader(request?.headers.get('cookie'))
  if (cookiePath) {
    const expanded = expandTildePath(cookiePath)
    if (expanded) {
      return expanded
    }
  }

  return getDefaultWorkspacePath()
}
