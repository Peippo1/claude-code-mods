// Risky-command rules. Each is matched against the whole command string, so a
// chained `a && rm -rf b` is caught; a quoted mention (`echo "rm -rf"`) is a
// false positive, which only costs one question.
type Rule = { reason: string; test: RegExp }

const RULES: readonly Rule[] = [
  {
    reason: 'recursive force delete',
    // rm -rf, -fr, -Rf, -r -f, --recursive --force, in any order
    test: /\brm\b(?=[^;&|\n]*(?:\s-[A-Za-z]*[rR]|\s--recursive))(?=[^;&|\n]*(?:\s-[A-Za-z]*f|\s--force))/,
  },
  {
    reason: 'force push',
    test: /\bgit\b[^;&|\n]*\bpush\b[^;&|\n]*(?:\s--force(?:-with-lease)?\b|\s-[A-Za-z]*f\b|\s\+\S)/,
  },
  {
    reason: 'push to main',
    test: /\bgit\b[^;&|\n]*\bpush\b[^;&|\n]*\s(?:\S+:)?(?:refs\/heads\/)?(?:main|master)(?:\s|$|[;&|])/,
  },
]

/** The reasons a command is risky; empty when it is not. */
export function risks(command: string): string[] {
  return RULES.filter(r => r.test.test(command)).map(r => r.reason)
}
