# code-reviewer

An automated code review tool that uses Google Gemini to review GitHub Pull Requests and publish feedback directly as PR comments.

## How it works

1. **Fetches the PR diff** from GitHub using the Octokit REST API
2. **Sends the diff to Google Gemini** along with a system prompt and a JSON template that defines the expected review format
3. **Parses the LLM response** and saves it as a structured JSON file
4. **Publishes the review** back to the GitHub PR as inline and file-level comments

## Prerequisites

- [Bun](https://bun.sh/) runtime
- A GitHub personal access token with repo access
- A Google AI API key (Gemini)

## Setup

```bash
bun install
```

## Environment Variables

| Variable         | Description                          |
| ---------------- | ------------------------------------ |
| `GITHUB_TOKEN`   | GitHub personal access token         |
| `GOOGLE_API_KEY` | Google AI API key for Gemini         |

## Usage

```bash
GITHUB_TOKEN=<token> GOOGLE_API_KEY=<key> bun run index.ts <owner> <repo> <pull_number>
```

**Example:**

```bash
GITHUB_TOKEN=ghp_xxx GOOGLE_API_KEY=AIza_xxx bun run index.ts octocat hello-world 42
```

## Output

The tool generates a `review-<uuid>.json` file in the current directory with the following structure:

```json
{
  "summary": "Overall review summary",
  "comments": [
    {
      "file": "src/app.ts",
      "line": 42,
      "severity": "critical | warning | suggestion | nitpick",
      "category": "bug | security | performance | readability | maintainability | style | best-practice | other",
      "comment": "Description of the issue",
      "suggestion": "Optional code suggestion"
    }
  ]
}
```

Comments are then published to the PR:
- **Inline comments** are placed on the exact diff line when the line can be resolved
- **File-level comments** are posted when the line cannot be mapped to the diff

## Project Structure

```
index.ts              # Entry point — CLI argument parsing and orchestration
src/
  github.ts           # Fetches PR metadata and diff from GitHub
  reviewer.ts         # LangChain chain that invokes Gemini and parses the response
  publisher.ts        # Publishes the review as GitHub PR comments
  review-template.json # JSON template included in the LLM prompt
```

## Tech Stack

- **Runtime:** Bun
- **LLM:** Google Gemini (via LangChain)
- **GitHub API:** Octokit REST
- **Language:** TypeScript
