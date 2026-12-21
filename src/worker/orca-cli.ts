// Thin wrapper around Orca's public CLI for worktree operations host API 1.2 does not offer.
// Mirrors jodac/orca-git-controls' approach: it is only used to open a worktree in Orca and to
// discover which worktrees Orca knows about. Failures are soft (empty set / thrown on open).

import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'

const CANDIDATES = [
  process.env.ORCA_CLI_BIN_DIR && path.join(process.env.ORCA_CLI_BIN_DIR, 'orca'),
  '/Applications/Orca.app/Contents/Resources/bin/orca',
  path.join(process.env.HOME || '', 'Applications/Orca.app/Contents/Resources/bin/orca'),
  '/usr/local/bin/orca',
  '/opt/homebrew/bin/orca'
].filter(Boolean) as string[]

export function orcaBinary(): string {
  return process.env.ORCA_GIT_LOG_ORCA || CANDIDATES.find((p) => existsSync(p)) || 'orca'
}

function orcaCli(args: string[], timeoutMs = 30_000): Promise<any> {
  return new Promise((resolve, reject) => {
    execFile(
      orcaBinary(),
      [...args, '--json'],
      { timeout: timeoutMs, maxBuffer: 32 * 1024 * 1024, cwd: process.env.HOME || '/' },
      (error, stdout, stderr) => {
        let parsed: any = null
        try {
          parsed = JSON.parse(stdout)
        } catch {
          // fall through
        }
        if (parsed && parsed.ok) return resolve(parsed.result)
        const msg = parsed?.error?.message || (stderr || stdout || error?.message || 'orca CLI failed').trim()
        reject(new Error(msg))
      }
    )
  })
}

/** Paths of worktrees Orca has registered. Soft-fails to an empty set. */
export async function orcaWorktrees(): Promise<Set<string>> {
  try {
    const result = await orcaCli(['worktree', 'list'])
    return new Set((result.worktrees ?? []).map((w: any) => w.path).filter(Boolean))
  } catch {
    return new Set()
  }
}

/** Reveals a worktree in Orca: switches to an existing terminal there or opens a new one. */
export async function openWorktree(worktreePath: string): Promise<void> {
  const terminals = await orcaCli(['terminal', 'list'])
    .then((r) => r.terminals ?? [])
    .catch(() => [] as any[])
  const match = terminals.find(
    (t: any) => t.worktreePath && path.resolve(t.worktreePath) === path.resolve(worktreePath) && t.connected !== false
  )
  if (match) {
    await orcaCli(['terminal', 'switch', '--terminal', match.handle])
    return
  }
  await orcaCli(['terminal', 'create', '--worktree', `path:${worktreePath}`, '--focus'])
}
