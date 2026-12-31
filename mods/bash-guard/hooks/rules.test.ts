import { expect, test } from 'claude-code/testing'

import { risks } from './rules'

test('flags destructive and shared-branch commands', () => {
  const risky = [
    'rm -rf node_modules',
    'rm -fr build',
    'rm -r -f build',
    'rm --recursive --force x',
    'ls && rm -rf /tmp/x',
    'git push --force',
    'git push origin feature -f',
    'git push --force-with-lease origin feature',
    'git push origin +feature',
    'git push origin main',
    'git push origin HEAD:main',
    'git -C repo push origin master',
  ]
  for (const c of risky) expect(risks(c).length, c).toBeGreaterThan(0)
})

test('leaves ordinary commands alone', () => {
  const fine = [
    'rm file.txt',
    'rm -r build',
    'rm -f file.txt',
    'git push origin feature',
    'git push -u origin feature/main-menu',
    'git pull origin main',
    'git status',
    'ls -la',
  ]
  for (const c of fine) expect(risks(c), c).toEqual([])
})
