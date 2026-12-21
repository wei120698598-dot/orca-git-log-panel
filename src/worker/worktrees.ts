import { resolve } from 'node:path'
import type { WorktreeInfo } from '../shared/protocol.ts'
import type { Git } from './git.ts'
import { orcaWorktrees } from './orca-cli.ts'

/** Parses `git worktree list --porcelain` into worktree records. */
export function parseWorktrees(raw: string, root: string, inOrca: Set<string>): WorktreeInfo[] {
  const list: WorktreeInfo[] = []
  let cur: WorktreeInfo | null = null
  for (const line of raw.split('\n')) {
    if (line.startsWith('worktree ')) {
      cur = {
        path: resolve(line.slice(9)),
        branch: null,
        head: null,
        detached: false,
        bare: false,
        locked: false,
        prunable: false,
        current: false,
        inOrca: false
      }
      list.push(cur)
    } else if (!cur) continue
    else if (line.startsWith('HEAD ')) cur.head = line.slice(5)
    else if (line.startsWith('branch ')) cur.branch = line.slice(7).replace(/^refs\/heads\//, '')
    else if (line === 'detached') cur.detached = true
    else if (line === 'bare') cur.bare = true
    else if (line.startsWith('locked')) cur.locked = true
    else if (line.startsWith('prunable')) cur.prunable = true
  }
  const top = resolve(root)
  for (const wt of list) {
    wt.current = wt.path === top
    wt.inOrca = [...inOrca].some((p) => resolve(p) === wt.path)
  }
  return list
}

export async function readWorktrees(git: Git, root: string): Promise<WorktreeInfo[]> {
  const [raw, orca] = await Promise.all([git.out(['worktree', 'list', '--porcelain']), orcaWorktrees()])
  return parseWorktrees(raw, root, orca)
}
