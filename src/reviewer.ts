import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { ChatPromptTemplate } from "@langchain/core/prompts";
import { readFile, writeFile } from "fs/promises";
import { join } from "path";

export interface ReviewComment {
  file: string;
  line: number;
  severity: "critical" | "warning" | "suggestion" | "nitpick";
  category: string;
  comment: string;
  suggestion?: string;
}

export interface CodeReview {
  summary: string;
  comments: ReviewComment[];
}

const TEMPLATE_PATH = join(import.meta.dir, "review-template.json");

const SYSTEM_PROMPT = `You are an expert code reviewer. You will be given a GitHub Pull Request diff.
Your task is to perform a thorough code review and provide actionable feedback.

Focus on:
- Bugs and logical errors
- Security vulnerabilities
- Performance issues
- Code readability and maintainability
- Best practices and coding standards
- Style consistency

For each comment, specify the exact file and line number from the diff, a severity level, a category, and a clear explanation. If possible, provide a code suggestion to fix the issue.

Be constructive and concise. Only comment on things that genuinely matter — avoid trivial nitpicks unless they indicate a pattern.

You MUST respond with valid JSON matching exactly this template:

{template}`;

const USER_PROMPT = `Please review the following Pull Request.

**Title:** {title}
**Description:** {description}

**Diff:**
\`\`\`diff
{diff}
\`\`\`

Respond ONLY with the JSON review. No additional text.`;

const PROMPT = ChatPromptTemplate.fromMessages([
  ["system", SYSTEM_PROMPT],
  ["human", USER_PROMPT],
]);

interface ReviewOptions {
  diff: string;
  title: string;
  description: string | null;
  apiKey: string;
  outputPath?: string;
}

/** Extract a JSON object from an LLM response that may contain markdown fences. */
function extractJson(content: string): CodeReview {
  const match = content.match(/```json\s*([\s\S]*?)```/) ?? content.match(/(\{[\s\S]*\})/);
  if (!match) {
    throw new Error("Failed to extract JSON from LLM response");
  }
  return JSON.parse(match[1]!.trim());
}

export async function reviewDiff(options: ReviewOptions): Promise<CodeReview> {
  const { diff, title, description, apiKey, outputPath } = options;

  const template = await readFile(TEMPLATE_PATH, "utf-8");

  const model = new ChatGoogleGenerativeAI({
    model: "gemini-3-flash-preview",
    apiKey,
    temperature: 0.2,
  });

  const chain = PROMPT.pipe(model);

  const response = await chain.invoke({
    template,
    title,
    description: description ?? "No description provided",
    diff,
  });

  const content = typeof response.content === "string"
    ? response.content
    : JSON.stringify(response.content);

  const review = extractJson(content);

  const output = outputPath ?? join(process.cwd(), `review-${crypto.randomUUID()}.json`);
  await writeFile(output, JSON.stringify(review, null, 2), "utf-8");
  console.log(`Review saved to ${output}`);

  return review;
}
