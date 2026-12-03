import { NextResponse } from 'next/server'
import { expandTildePath } from '@/utils/path'

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const rawPath = typeof body?.path === 'string' ? body.path : ''
    const expandedPath = expandTildePath(rawPath)

    if (!expandedPath) {
      return NextResponse.json(
        { error: 'Workspace path cannot be empty' },
        { status: 400 }
      )
    }

    process.env.WORKSPACE_PATH = expandedPath
    const response = NextResponse.json({ success: true, path: expandedPath })
    response.cookies.set('workspacePath', expandedPath, {
      path: '/',
      sameSite: 'lax',
    })
    return response
  } catch {
    return NextResponse.json({ error: 'Failed to set workspace path' }, { status: 500 })
  }
}