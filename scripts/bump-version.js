const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const pkgPath = path.join(__dirname, "..", "package.json");
const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));

const [major = 1, minor = 0, patch = 0] = String(pkg.version)
  .split(".")
  .map((n) => parseInt(n, 10) || 0);

let nextMajor = major;
let nextMinor = minor;
let nextPatch = patch + 1;

if (nextPatch > 9) {
  nextPatch = 0;
  nextMinor += 1;
  if (nextMinor > 9) {
    nextMinor = 0;
    nextMajor += 1;
  }
}

const nextVersion = `${nextMajor}.${nextMinor}.${nextPatch}`;
execSync(`npm version ${nextVersion} --no-git-tag-version`, { stdio: "inherit" });
