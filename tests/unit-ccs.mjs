import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { claudeEnv, loadCcs, splitProfile } from "../src/ccs.ts";
import { claudeCodeModelId } from "../src/models.ts";

const dir = mkdtempSync(join(tmpdir(), "ccs-"));
process.env.CCS_DIR = dir;
after(() => rmSync(dir, { recursive: true, force: true }));

test("no ccs means no profiles", () => {
	assert.deepEqual(loadCcs(), { profiles: [], defaultProfile: undefined });
});

test("lists account instances with the ccs default first", () => {
	for (const name of ["work", "home", ".locks"]) mkdirSync(join(dir, "instances", name), { recursive: true });
	writeFileSync(join(dir, "config.yaml"), 'version: 14\ndefault: "work"\n');
	assert.deepEqual(loadCcs(), { profiles: ["work", "home"], defaultProfile: "work" });
});

test("a profile selects its config dir and drops ambient credentials", () => {
	process.env.ANTHROPIC_API_KEY = "ambient";
	const env = claudeEnv("home");
	assert.equal(env.CLAUDE_CONFIG_DIR, join(dir, "instances", "home"));
	assert.equal(env.ANTHROPIC_API_KEY, undefined);
	assert.equal(claudeEnv(undefined).ANTHROPIC_API_KEY, "ambient");
	delete process.env.ANTHROPIC_API_KEY;
	assert.throws(() => claudeEnv("nope"), /unknown ccs profile/);
});

test("the profile prefix is not part of the Claude Code model id", () => {
	assert.deepEqual(splitProfile("work/claude-sonnet-5-6"), { profile: "work", id: "claude-sonnet-5-6" });
	const settings = { plan: "pro", longContextExtraUsage: false, contextWindow: "auto" };
	assert.equal(claudeCodeModelId({ id: "work/claude-sonnet-5-6" }, settings), "claude-sonnet-5-6");
	assert.equal(claudeCodeModelId({ id: "work/claude-opus-4-8-200k" }, settings), "claude-opus-4-8");
});
