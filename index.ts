import { getPRDiff } from "./src/github";
import { reviewDiff } from "./src/reviewer";
import { publishReview } from "./src/publisher";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`${name} environment variable is required`);
    process.exit(1);
  }
  return value;
}

function parseArgs(): { owner: string; repo: string; pullNumber: number } {
  const [owner, repo, prArg] = process.argv.slice(2);
  const pullNumber = Number(prArg);

  if (!owner || !repo || !Number.isInteger(pullNumber) || pullNumber <= 0) {
    console.error("Usage: bun run index.ts <owner> <repo> <pull_number>");
    process.exit(1);
  }

  return { owner, repo, pullNumber };
}

const token = requireEnv("GITHUB_TOKEN");
const geminiApiKey = requireEnv("GOOGLE_API_KEY");
const { owner, repo, pullNumber } = parseArgs();

const result = await getPRDiff({ owner, repo, pullNumber, token });

console.log(`PR: ${result.title}`);
console.log(`URL: ${result.url}`);
console.log(`Description: ${result.description ?? "(none)"}`);
console.log(`\nFetching code review from Gemini...\n`);

const review = await reviewDiff({
  diff: result.diff,
  title: result.title,
  description: result.description,
  apiKey: geminiApiKey,
});

console.log(`\n--- Review Summary ---\n`);
console.log(review.summary);
console.log(`\nComments: ${review.comments.length}`);
console.log(`\nPublishing review to GitHub...\n`);

await publishReview({
  owner,
  repo,
  pullNumber,
  token,
  review,
  commitId: result.commitSha,
  diff: result.diff,
});

console.log("Done!");
