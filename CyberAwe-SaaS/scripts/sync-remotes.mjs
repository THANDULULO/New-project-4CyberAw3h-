#!/usr/bin/env node

import { execFileSync } from "node:child_process";

const privateRemote = "backup";
const collaboratorRemote = "contributors";
const branch = process.env.SYNC_BRANCH || "main";
const dryRun = process.argv.includes("--dry-run");

function run(command, args, options = {}) {
  const printable = ["git", ...args].join(" ");
  if (dryRun && command === "git" && args[0] === "push") {
    console.log(`[dry-run] ${printable}`);
    return "";
  }

  try {
    const output = execFileSync(command, args, {
      encoding: "utf8",
      stdio: options.stdio || ["ignore", "pipe", "pipe"],
    });
    if (output == null) {
      return "";
    }
    return output.trim();
  } catch (error) {
    const stderr = error.stderr?.toString().trim();
    const stdout = error.stdout?.toString().trim();
    const detail = [stdout, stderr].filter(Boolean).join("\n");
    throw new Error(`${printable} failed${detail ? `:\n${detail}` : ""}`);
  }
}

function refExists(ref) {
  try {
    run("git", ["rev-parse", "--verify", "--quiet", ref]);
    return true;
  } catch {
    return false;
  }
}

function isAncestor(ancestor, descendant) {
  try {
    run("git", ["merge-base", "--is-ancestor", ancestor, descendant]);
    return true;
  } catch {
    return false;
  }
}

function fetchRemote(remote) {
  run("git", ["fetch", "--prune", remote], { stdio: "inherit" });
}

function pushRemote(remote) {
  run("git", ["push", remote, `${branch}:refs/heads/${branch}`], {
    stdio: "inherit",
  });
}

const localHead = run("git", ["rev-parse", branch]);
const status = run("git", ["status", "--porcelain"]);

if (status) {
  throw new Error(
    "Working tree has uncommitted changes. Commit them first so the remotes can stay in a real, repeatable state.",
  );
}

console.log(`Syncing ${branch} at ${localHead.slice(0, 7)}`);
console.log(`Fetching ${privateRemote}/${branch} and ${collaboratorRemote}/${branch}`);
fetchRemote(privateRemote);
fetchRemote(collaboratorRemote);

const collaboratorRef = `refs/remotes/${collaboratorRemote}/${branch}`;
const collaboratorExists = refExists(collaboratorRef);
const collaboratorCanFastForward =
  !collaboratorExists || isAncestor(collaboratorRef, localHead);

console.log(`Pushing private backup remote: ${privateRemote}/${branch}`);
pushRemote(privateRemote);

if (collaboratorCanFastForward) {
  console.log(`Pushing collaborator remote: ${collaboratorRemote}/${branch}`);
  pushRemote(collaboratorRemote);
  console.log("Both remotes are now aligned.");
} else {
  const collaboratorHead = run("git", ["rev-parse", collaboratorRef]);
  console.log(
    [
      `Skipped ${collaboratorRemote}/${branch}.`,
      `It contains commits not present locally (${collaboratorHead.slice(0, 7)}), so only ${privateRemote}/${branch} was updated.`,
      "Pull/review the collaborator changes before mirroring there again.",
    ].join(" "),
  );
}
