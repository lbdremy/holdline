// A lone `-` where a command takes no argument: the call is refused with 64 before the command
// runs, and no file of the project changes.
import { expect, test } from "vitest";
import { fixtureRepository, git } from "../adapters/testing/fixtureRepository.js";
import { BASELINE, DEFAULT, PRODUCTION, THREE } from "./testing/knipCheckProject.js";
import { runHoldline } from "./testing/runHoldline.js";

test("holdline knip check - is refused as an argument too many, and changes no file", () => {
  const repository = fixtureRepository();
  try {
    repository.write({ "default.json": DEFAULT, "production.json": PRODUCTION, [BASELINE]: THREE });
    repository.commit();
    const ran = runHoldline(["knip", "check", "-", "--base", "HEAD"], {
      cwd: repository.dir,
      input: "",
    });
    expect(ran).toStrictEqual({
      code: 64,
      stdout: "",
      stderr: "error: too many arguments: -\nRun `holdline --help` for usage.\n",
    });
    expect(repository.read(BASELINE)).toBe(THREE);
    expect(git(repository.dir, ["status", "--porcelain"])).toBe("");
  } finally {
    repository.remove();
  }
});
