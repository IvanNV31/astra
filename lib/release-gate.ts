// AST-027: delivery must use a successful complete CI run for the exact revision.
export type ReleaseRun = { headSha: string; status: string; conclusion: string; url: string };
export type ReleaseJob = { name: string; status: string; conclusion: string };
export const REQUIRED_RELEASE_JOBS = ["validate", "database", "quality-gate"] as const;
export function releaseBlocker(sha: string, run: ReleaseRun | undefined, jobs: ReleaseJob[]): string | null {
  if (!run || run.headSha !== sha) return "No hay un CI de main para este commit.";
  if (run.status !== "completed") return "El CI de este commit todavía no termina.";
  if (run.conclusion !== "success") return "El CI de este commit no pasó.";
  for (const name of REQUIRED_RELEASE_JOBS) {
    const job = jobs.find(job => job.name === name);
    if (!job || job.status !== "completed" || job.conclusion !== "success") return "Falta validar el trabajo " + name + ".";
  }
  return null;
}
