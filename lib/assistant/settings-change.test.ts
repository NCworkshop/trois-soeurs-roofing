import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isSecretSettingKey, settingDiff, settingsUpdateSummary, splitSettingFields } from "./settings-change";

describe("settings changes", () => {
  it("reports each changed field as old to new and skips secrets", () => {
    const lines = settingDiff(
      { name: "Toitures", marginPercent: "20", openaiKey: "présente" },
      { name: "Acme", marginPercent: "25", openaiKey: "sk-live-secret" },
    );

    assert.deepEqual(lines, ["marginPercent : 20 → 25", "name : Toitures → Acme"]);
    assert.equal(lines.join(" ").includes("sk-live-secret"), false);
  });

  it("drops a dictated password or API key and does not keep the value", () => {
    const split = splitSettingFields([
      { key: "name", value: "Acme" },
      { key: "password", value: "imap-secret-value" },
      { key: "apiKey", value: "sk-live-do-not-echo" },
    ]);

    assert.deepEqual(split.safe, [{ key: "name", value: "Acme" }]);
    assert.deepEqual(split.secretTargets, ["mail-password", "openai-key"]);
    assert.equal(JSON.stringify(split).includes("imap-secret-value"), false);
    assert.equal(JSON.stringify(split).includes("sk-live-do-not-echo"), false);
    assert.equal(isSecretSettingKey("smtpPassword"), true);
    assert.equal(isSecretSettingKey("rbqNumber"), false);
  });

  it("tells the user to type a secret without repeating it", () => {
    const summary = settingsUpdateSummary(["name : A → B"], true, "fr");

    assert.match(summary, /name : A → B/);
    assert.match(summary, /mot de passe/);
    assert.equal(summary.includes("sk-"), false);
  });
});
