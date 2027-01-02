// ccs (https://github.com/kaitranntt/ccs) keeps each Claude account in its own
// CLAUDE_CONFIG_DIR at <ccs dir>/instances/<profile>. With ccs set up, registered
// model ids carry the account as a "<profile>/" prefix.

import { readdirSync, readFileSync } from "fs";
import { homedir } from "os";
import { join, resolve } from "path";

// Same precedence as ccs itself.
function ccsDir(): string {
	const { CCS_DIR, CCS_HOME } = process.env;
	if (CCS_DIR) return resolve(CCS_DIR);
	return join(CCS_HOME ? resolve(CCS_HOME) : homedir(), ".ccs");
}

/** Account profiles (ccs's default first). `profiles` is empty without ccs. */
export function loadCcs(): { profiles: string[]; defaultProfile?: string } {
	const dir = ccsDir();
	let profiles: string[];
	let config = "";
	try {
		profiles = readdirSync(join(dir, "instances"), { withFileTypes: true })
			.filter(entry => entry.isDirectory() && !entry.name.startsWith("."))
			.map(entry => entry.name)
			.sort();
		config = readFileSync(join(dir, "config.yaml"), "utf-8");
	} catch (e) {
		if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
		profiles ??= [];
	}
	const configured = /^default:\s*["']?([^"'\s#]+)/m.exec(config)?.[1];
	const defaultProfile = configured && profiles.includes(configured) ? configured : undefined;
	profiles.sort((a, b) => Number(b === defaultProfile) - Number(a === defaultProfile));
	return { profiles, defaultProfile };
}

export function splitProfile(modelId: string): { profile?: string; id: string } {
	const slash = modelId.indexOf("/");
	return slash < 0 ? { id: modelId } : { profile: modelId.slice(0, slash), id: modelId.slice(slash + 1) };
}

/** Environment for a Claude Code child process. A profile selects its account,
 *  so ambient credentials and routing that would override it are removed. */
export function claudeEnv(profile: string | undefined): NodeJS.ProcessEnv {
	if (!profile) return { ...process.env };
	// An unknown name would silently create a new, logged-out config directory.
	if (!loadCcs().profiles.includes(profile)) throw new Error(`claude-bridge: unknown ccs profile "${profile}"`);
	const env = Object.fromEntries(
		Object.entries(process.env).filter(([key]) => !/^(ANTHROPIC_|CLAUDE_CODE_USE_|CLAUDE_CODE_OAUTH_TOKEN$)/i.test(key)),
	);
	return { ...env, CLAUDE_CONFIG_DIR: join(ccsDir(), "instances", profile) };
}
