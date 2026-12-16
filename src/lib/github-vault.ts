export interface VaultAccountEntry {
  username: string;
  password: string;
  createdAt: string;
}

/**
 * Appends a newly created guest account { username, password, createdAt }
 * to a private GitHub repository's accounts.json via GitHub Contents API.
 * Runs only when GITHUB_VAULT_REPO and GITHUB_VAULT_TOKEN are configured.
 */
export async function appendAccountToGithubVault(
  entry: VaultAccountEntry
): Promise<boolean> {
  const repo = process.env.GITHUB_VAULT_REPO;
  const token = process.env.GITHUB_VAULT_TOKEN;
  if (!repo || !token) return false;

  const filePath = process.env.GITHUB_VAULT_PATH || "accounts.json";
  const apiUrl = `https://api.github.com/repos/${repo}/contents/${filePath}`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "Content-Type": "application/json",
  };

  let existing: VaultAccountEntry[] = [];
  let sha: string | undefined;

  const getRes = await fetch(apiUrl, { headers });
  if (getRes.ok) {
    const data = (await getRes.json()) as { content?: string; sha?: string };
    sha = data.sha;
    if (data.content) {
      const decoded = Buffer.from(data.content, "base64").toString("utf8");
      const parsed = JSON.parse(decoded);
      if (Array.isArray(parsed)) existing = parsed as VaultAccountEntry[];
    }
  }

  existing.push(entry);
  const encoded = Buffer.from(JSON.stringify(existing, null, 2) + "\n", "utf8").toString("base64");

  const putRes = await fetch(apiUrl, {
    method: "PUT",
    headers,
    body: JSON.stringify({
      message: `Add guest account ${entry.username}`,
      content: encoded,
      ...(sha ? { sha } : {}),
    }),
  });

  return putRes.ok;
}
