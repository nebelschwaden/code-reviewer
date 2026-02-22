import { Octokit } from "@octokit/rest";
import type { CodeReview, ReviewComment } from "./reviewer";

interface PublishReviewOptions {
  owner: string;
  repo: string;
  pullNumber: number;
  token: string;
  review: CodeReview;
  commitId: string;
  diff: string;
}

interface InlineComment {
  path: string;
  line: number;
  body: string;
}

interface FileComment {
  path: string;
  body: string;
}

const SEVERITY_ICONS: Record<ReviewComment["severity"], string> = {
  critical: "🔴",
  warning: "🟡",
  suggestion: "🔵",
  nitpick: "⚪",
};

/** Parse a unified diff to extract valid new-file line numbers per file. */
function parseDiffLines(diff: string): Map<string, Set<number>> {
  const fileLines = new Map<string, Set<number>>();
  let currentFile: string | null = null;
  let newLineNum = 0;

  for (const line of diff.split("\n")) {
    if (line.startsWith("+++ b/")) {
      currentFile = line.slice(6);
      fileLines.set(currentFile, fileLines.get(currentFile) ?? new Set());
      continue;
    }

    const hunkMatch = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunkMatch) {
      newLineNum = parseInt(hunkMatch[1]!, 10);
      continue;
    }

    if (!currentFile) continue;

    if (line.startsWith("+") || line.startsWith(" ")) {
      fileLines.get(currentFile)!.add(newLineNum++);
    }
    // Deleted lines ("-") don't advance the new-file line counter
  }

  return fileLines;
}

function parseLine(line: string | number): number {
  return typeof line === "string" ? parseInt(line, 10) : line;
}

function formatCommentBody(comment: ReviewComment): string {
  const severity = `${SEVERITY_ICONS[comment.severity]} **[${comment.severity.toUpperCase()}]**`;
  let body = `${severity} _${comment.category}_\n\n${comment.comment}`;

  if (comment.suggestion) {
    body += `\n\n**Suggested fix:**\n\`\`\`suggestion\n${comment.suggestion}\n\`\`\``;
  }

  return body;
}

function buildReviewBody(review: CodeReview): string {
  return [
    `## Code Review Summary`,
    ``,
    review.summary,
  ].join("\n");
}

/** Classify review comments into inline (valid diff line) and file-level. */
function classifyComments(
  comments: ReviewComment[],
  validLines: Map<string, Set<number>>,
): { inline: InlineComment[]; fileLvel: FileComment[] } {
  const inline: InlineComment[] = [];
  const fileLvel: FileComment[] = [];

  for (const comment of comments) {
    const line = parseLine(comment.line);
    const fileValidLines = validLines.get(comment.file);

    if (fileValidLines?.has(line)) {
      inline.push({ path: comment.file, line, body: formatCommentBody(comment) });
    } else {
      fileLvel.push({
        path: comment.file,
        body: formatCommentBody(comment) + `\n\n_(Refers to line ${line})_`,
      });
    }
  }

  return { inline, fileLvel };
}

export async function publishReview(options: PublishReviewOptions): Promise<void> {
  const { owner, repo, pullNumber, token, review, commitId, diff } = options;

  const octokit = new Octokit({ auth: token });
  const sharedParams = { owner, repo, pull_number: pullNumber, commit_id: commitId };
  const { inline, fileLvel } = classifyComments(review.comments, parseDiffLines(diff));

  // Post the review with inline comments
  await octokit.pulls.createReview({
    ...sharedParams,
    body: buildReviewBody(review),
    event: "COMMENT",
    ...(inline.length > 0 ? { comments: inline } : {}),
  });

  // Post file-level comments in parallel
  await Promise.all(
    fileLvel.map((fc) =>
      octokit.pulls.createReviewComment({
        ...sharedParams,
        path: fc.path,
        body: fc.body,
        subject_type: "file",
      })
    )
  );

  console.log(
    `Published review to PR #${pullNumber} (${inline.length} inline, ${fileLvel.length} file-level)`
  );
}
