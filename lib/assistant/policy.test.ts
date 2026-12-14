import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { navigationAllowed, targetAllowed, toolAllowed, toolNeedsConfirm, toolNamesFor } from "./policy";

describe("assistant role gate", () => {
  it("lets an employee punch and hides the office tools", () => {
    assert.equal(toolAllowed("EMPLOYEE", "punch_in"), true);
    assert.equal(toolAllowed("EMPLOYEE", "log_work"), true);
    assert.equal(toolAllowed("EMPLOYEE", "navigate"), true);
    assert.equal(toolAllowed("FOREMAN", "search_jobs"), true);
    assert.equal(toolAllowed("EMPLOYEE", "create_user"), false);
    assert.equal(toolAllowed("EMPLOYEE", "prepare_send"), false);
    assert.equal(toolAllowed("EMPLOYEE", "export_payroll"), false);
    assert.equal(toolAllowed("FOREMAN", "read_quote_total"), false);
    assert.equal(toolAllowed("ADMIN", "create_user"), true);
    assert.equal(toolAllowed("ADMIN", "update_settings"), true);
    assert.equal(toolAllowed("EMPLOYEE", "read_settings"), false);
    assert.equal(toolAllowed("EMPLOYEE", "update_settings"), false);
    assert.equal(targetAllowed("ADMIN", "fill", "openai-key"), false);
    assert.equal(targetAllowed("ADMIN", "focus", "openai-key"), true);
    assert.equal(targetAllowed("ADMIN", "focus", "marginPercent"), true);
    assert.equal(toolAllowed("GUEST", "punch_in"), false);
    assert.equal(toolNamesFor("EMPLOYEE").includes("prepare_send"), false);
    assert.equal(toolNamesFor("ADMIN").includes("export_payroll"), true);
  });

  it("blocks an employee from settings and keeps them on chantiers", () => {
    assert.equal(navigationAllowed("EMPLOYEE", "/reglages"), false);
    assert.equal(navigationAllowed("EMPLOYEE", "/equipe"), false);
    assert.equal(navigationAllowed("EMPLOYEE", "/chantiers/abc"), true);
    assert.equal(navigationAllowed("FOREMAN", "/dashboard"), true);
    assert.equal(navigationAllowed("ADMIN", "/reglages#assistant"), true);
    assert.equal(navigationAllowed("ADMIN", "/secret"), false);
    assert.equal(navigationAllowed("ADMIN", "/chantiers/../reglages"), false);
    assert.equal(targetAllowed("EMPLOYEE", "click", "save-team"), false);
    assert.equal(targetAllowed("EMPLOYEE", "fill", "work-body"), true);
    assert.equal(targetAllowed("ADMIN", "click", "save-company"), true);
  });
});

describe("assistant confirmation", () => {
  it("requires a screen confirm before sending, creating a user, deactivating, exporting payroll, or deleting", () => {
    assert.equal(toolNeedsConfirm("prepare_send", {}), true);
    assert.equal(toolNeedsConfirm("create_user", { name: "Léa" }), true);
    assert.equal(toolNeedsConfirm("export_payroll", {}), true);
    assert.equal(toolNeedsConfirm("delete_job", {}), true);
    assert.equal(toolNeedsConfirm("clear_api_key", {}), true);
    assert.equal(toolNeedsConfirm("set_user_active", { active: false }), true);
  });

  it("runs punches, navigation and reactivation without a confirm card", () => {
    assert.equal(toolNeedsConfirm("punch_in", {}), false);
    assert.equal(toolNeedsConfirm("punch_out", {}), false);
    assert.equal(toolNeedsConfirm("log_work", {}), false);
    assert.equal(toolNeedsConfirm("navigate", { path: "/chantiers" }), false);
    assert.equal(toolNeedsConfirm("set_user_active", { active: true }), false);
  });
});
