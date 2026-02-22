 import { Octokit } from "@octokit/rest";

interface PRDiffOptions {
  owner: string;
  repo: string;
  pullNumber: number;
  token: string;
}

interface PRDiffResult {
  diff: string;
  title: string;
  description: string | null;
  url: string;
  commitSha: string;
}

export async function getPRDiff(options: PRDiffOptions): Promise<PRDiffResult> {
  const { owner, repo, pullNumber, token } = options;

  const octokit = new Octokit({ auth: token });
  const sharedParams = { owner, repo, pull_number: pullNumber };

  const [{ data: pr }, { data: diff }] = await Promise.all([
    octokit.pulls.get(sharedParams),
    octokit.pulls.get({ ...sharedParams, mediaType: { format: "diff" } }),
  ]);

  return {
    // Octokit returns a raw string when using mediaType diff, but types it as the JSON schema
    diff: diff as unknown as string,
    title: pr.title,
    description: pr.body,
    url: pr.html_url,
    commitSha: pr.head.sha,
  };
}
