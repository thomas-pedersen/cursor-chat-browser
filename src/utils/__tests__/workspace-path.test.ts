import { describe, it, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { expandTildePath } from '@/utils/path'
import {
  getDefaultWorkspacePath,
  getWorkspacePathFromCookieHeader,
  resolveWorkspacePath,
} from '@/utils/workspace-path'
import { GET as getWorkspaces } from '@/app/api/workspaces/route'
import { GET as getComposers } from '@/app/api/composers/route'
import { GET as getLogs } from '@/app/api/logs/route'
import { POST as setWorkspace } from '@/app/api/set-workspace/route'
import { POST as validatePath } from '@/app/api/validate-path/route'

const originalWorkspacePath = process.env.WORKSPACE_PATH
const originalAppData = process.env.APPDATA
const tempDirs: string[] = []

function createTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  if (originalWorkspacePath === undefined) {
    delete process.env.WORKSPACE_PATH
  } else {
    process.env.WORKSPACE_PATH = originalWorkspacePath
  }

  if (originalAppData === undefined) {
    delete process.env.APPDATA
  } else {
    process.env.APPDATA = originalAppData
  }

  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }
})

describe('expandTildePath', () => {
  it('returns empty string for empty or whitespace-only inputs', () => {
    assert.equal(expandTildePath(''), '')
    assert.equal(expandTildePath('   \t\n  '), '')
  })

  it('trims whitespace and expands Unix and Windows tilde prefixes', () => {
    const home = os.homedir()
    assert.equal(expandTildePath('~'), home)
    assert.equal(
      expandTildePath('  ~/.config/Cursor/User/workspaceStorage  '),
      path.join(home, '.config/Cursor/User/workspaceStorage')
    )
    assert.equal(
      expandTildePath('~\\AppData\\Roaming\\Cursor\\User\\workspaceStorage'),
      path.join(home, 'AppData\\Roaming\\Cursor\\User\\workspaceStorage')
    )
  })

  it('expands Windows %APPDATA% and %USERPROFILE% placeholders', () => {
    process.env.APPDATA = 'C:\\Users\\Alice\\AppData\\Roaming'
    assert.equal(
      expandTildePath('%APPDATA%\\Cursor\\User\\workspaceStorage'),
      'C:\\Users\\Alice\\AppData\\Roaming\\Cursor\\User\\workspaceStorage'
    )
    assert.equal(
      expandTildePath('%USERPROFILE%\\AppData\\Roaming\\Cursor\\User\\workspaceStorage'),
      `${os.homedir()}\\AppData\\Roaming\\Cursor\\User\\workspaceStorage`
    )
  })

  it('keeps absolute paths containing Library/Application Support unchanged', () => {
    const absolutePath = '/Volumes/Backup/Library/Application Support/Cursor/User/workspaceStorage'
    assert.equal(expandTildePath(absolutePath), absolutePath)
  })
})

describe('getDefaultWorkspacePath', () => {
  it('uses APPDATA on Windows when available and falls back to homedir otherwise', () => {
    assert.equal(
      getDefaultWorkspacePath({
        platform: 'win32',
        homedir: 'C:\\Users\\Alice',
        release: '10.0.22621',
        env: { APPDATA: 'D:\\Profiles\\Alice\\AppData\\Roaming' },
      }),
      'D:\\Profiles\\Alice\\AppData\\Roaming\\Cursor\\User\\workspaceStorage'
    )

    assert.equal(
      getDefaultWorkspacePath({
        platform: 'win32',
        homedir: 'C:\\Users\\Alice',
        release: '10.0.22621',
        env: {},
      }),
      'C:\\Users\\Alice\\AppData\\Roaming\\Cursor\\User\\workspaceStorage'
    )
  })

  it('computes macOS, Linux local, Linux remote SSH, and WSL defaults', () => {
    assert.equal(
      getDefaultWorkspacePath({
        platform: 'darwin',
        homedir: '/Users/alice',
        release: '23.0.0',
        env: {},
      }),
      '/Users/alice/Library/Application Support/Cursor/User/workspaceStorage'
    )

    assert.equal(
      getDefaultWorkspacePath({
        platform: 'linux',
        homedir: '/home/alice',
        release: '6.8.0-generic',
        env: {},
      }),
      '/home/alice/.config/Cursor/User/workspaceStorage'
    )

    assert.equal(
      getDefaultWorkspacePath({
        platform: 'linux',
        homedir: '/home/alice',
        release: '6.8.0-generic',
        env: { SSH_CONNECTION: '10.0.0.1 54321 10.0.0.2 22' },
      }),
      '/home/alice/.cursor-server/data/User/workspaceStorage'
    )

    assert.equal(
      getDefaultWorkspacePath({
        platform: 'linux',
        homedir: '/home/alice',
        release: '5.15.146.1-microsoft-standard-WSL2',
        env: {},
        username: 'AliceWin',
      }),
      '/mnt/c/Users/AliceWin/AppData/Roaming/Cursor/User/workspaceStorage'
    )
  })
})

describe('resolveWorkspacePath and cookie parsing', () => {
  it('parses URL-encoded workspacePath cookies and ignores empty values', () => {
    assert.equal(getWorkspacePathFromCookieHeader(null), null)
    assert.equal(getWorkspacePathFromCookieHeader('other=1; workspacePath='), null)
    assert.equal(getWorkspacePathFromCookieHeader('workspacePath=%20%20'), null)
    assert.equal(
      getWorkspacePathFromCookieHeader(
        'theme=dark; workspacePath=%2FUsers%2Falice%2FLibrary%2FApplication%20Support%2FCursor%2FUser%2FworkspaceStorage'
      ),
      '/Users/alice/Library/Application Support/Cursor/User/workspaceStorage'
    )
  })

  it('falls back to OS default when both env var and cookie are empty or unset', () => {
    process.env.WORKSPACE_PATH = '   '
    const request = new Request('http://localhost:3000/api/workspaces', {
      headers: { cookie: 'workspacePath=' },
    })

    const resolved = resolveWorkspacePath(request)
    assert.ok(resolved.length > 0)
    assert.equal(resolved, getDefaultWorkspacePath())
  })

  it('reads configured workspacePath from request cookie when WORKSPACE_PATH env is unset', () => {
    delete process.env.WORKSPACE_PATH
    const request = new Request('http://localhost:3000/api/workspaces', {
      headers: {
        cookie: `workspacePath=${encodeURIComponent('~/custom/workspaceStorage')}`,
      },
    })

    assert.equal(
      resolveWorkspacePath(request),
      path.join(os.homedir(), 'custom/workspaceStorage')
    )
  })

  it('prefers non-empty WORKSPACE_PATH env var over cookie', () => {
    process.env.WORKSPACE_PATH = '~/env/workspaceStorage'
    const request = new Request('http://localhost:3000/api/workspaces', {
      headers: {
        cookie: `workspacePath=${encodeURIComponent('/cookie/workspaceStorage')}`,
      },
    })

    assert.equal(
      resolveWorkspacePath(request),
      path.join(os.homedir(), 'env/workspaceStorage')
    )
  })
})

describe('workspace API routes', () => {
  it('rejects empty workspace paths in POST /api/set-workspace without clearing env', async () => {
    process.env.WORKSPACE_PATH = '/existing/path'
    const response = await setWorkspace(
      new Request('http://localhost:3000/api/set-workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: '   ' }),
      })
    )

    assert.equal(response.status, 400)
    assert.equal(process.env.WORKSPACE_PATH, '/existing/path')
  })

  it('persists expanded workspace path to env and cookie in POST /api/set-workspace', async () => {
    delete process.env.WORKSPACE_PATH
    const response = await setWorkspace(
      new Request('http://localhost:3000/api/set-workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: '~/my-cursor/workspaceStorage' }),
      })
    )

    assert.equal(response.status, 200)
    const expected = path.join(os.homedir(), 'my-cursor/workspaceStorage')
    const data = await response.json()
    assert.equal(data.success, true)
    assert.equal(data.path, expected)
    assert.equal(process.env.WORKSPACE_PATH, expected)
    const setCookie = response.headers.get('set-cookie') || ''
    assert.ok(setCookie.includes('workspacePath='))
  })

  it('rejects empty path in POST /api/validate-path and returns expandedPath for valid directory', async () => {
    const emptyRes = await validatePath(
      new Request('http://localhost:3000/api/validate-path', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: '' }),
      })
    )
    assert.equal(emptyRes.status, 400)
    const emptyData = await emptyRes.json()
    assert.equal(emptyData.valid, false)

    const root = createTempDir('cursor-validate-')
    const wsDir = path.join(root, 'ws-1')
    fs.mkdirSync(wsDir, { recursive: true })
    fs.writeFileSync(path.join(wsDir, 'state.vscdb'), '')

    const validRes = await validatePath(
      new Request('http://localhost:3000/api/validate-path', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: root }),
      })
    )
    assert.equal(validRes.status, 200)
    const validData = await validRes.json()
    assert.equal(validData.valid, true)
    assert.equal(validData.workspaceCount, 1)
    assert.equal(validData.expandedPath, root)
  })

  it('returns HTTP 404 with actionable error instead of ENOENT 500 when workspace dir is missing', async () => {
    const missingDir = path.join(os.tmpdir(), `cursor-missing-${Date.now()}`)
    process.env.WORKSPACE_PATH = missingDir

    const wsRes = await getWorkspaces(new Request('http://localhost:3000/api/workspaces'))
    assert.equal(wsRes.status, 404)
    const wsData = await wsRes.json()
    assert.equal(wsData.workspacePath, missingDir)
    assert.match(wsData.error, /not found/i)

    const compRes = await getComposers(new Request('http://localhost:3000/api/composers'))
    assert.equal(compRes.status, 404)

    const logsRes = await getLogs(new Request('http://localhost:3000/api/logs'))
    assert.equal(logsRes.status, 404)
    const logsData = await logsRes.json()
    assert.deepEqual(logsData.logs, [])
  })

  it('reads workspaces from cookie-configured directory when WORKSPACE_PATH is unset, even without state.vscdb', async () => {
    delete process.env.WORKSPACE_PATH
    const root = createTempDir('cursor-ws-')
    const wsDir = path.join(root, 'abc12345')
    fs.mkdirSync(wsDir, { recursive: true })
    fs.writeFileSync(
      path.join(wsDir, 'workspace.json'),
      JSON.stringify({ folder: 'file:///Users/alice/projects/demo-app' })
    )

    const request = new Request('http://localhost:3000/api/workspaces', {
      headers: {
        cookie: `workspacePath=${encodeURIComponent(root)}`,
      },
    })
    const response = await getWorkspaces(request)
    assert.equal(response.status, 200)
    const projects = await response.json()
    assert.equal(Array.isArray(projects), true)
    assert.equal(projects.length, 1)
    assert.equal(projects[0].id, 'abc12345')
    assert.equal(projects[0].name, 'demo-app')
    assert.equal(projects[0].conversationCount, 0)
  })
})
