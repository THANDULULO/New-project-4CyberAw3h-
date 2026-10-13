import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { planCoreFolders } from "./coreFolders.service.js";

const folder = (id: string, name: string, topicKey: string | null, description: string | null = "x") => ({
  id,
  name,
  topicKey,
  description
});

describe("planCoreFolders", () => {
  it("creates all five folders on an empty database", () => {
    const actions = planCoreFolders([]);
    assert.equal(actions.length, 5);
    assert.ok(actions.every((action) => action.type === "create"));
  });

  it("does nothing when the five folders already exist with descriptions", () => {
    const existing = [
      folder("1", "Phishing Awareness", "phishing"),
      folder("2", "Password Security", "passwords"),
      folder("3", "Data Handling", "data"),
      folder("4", "Incident Reporting", "reporting"),
      folder("5", "Device Security", "devices")
    ];
    assert.deepEqual(planCoreFolders(existing), []);
  });

  it("fills an empty description but never overwrites an admin's own", () => {
    const existing = [
      folder("1", "Phishing Awareness", "phishing", ""),
      folder("2", "Password Security", "passwords", "Written by an admin"),
      folder("3", "Data Handling", "data"),
      folder("4", "Incident Reporting", "reporting"),
      folder("5", "Device Security", "devices")
    ];
    const actions = planCoreFolders(existing);
    assert.equal(actions.length, 1);
    assert.equal(actions[0].type, "describe");
  });

  it("adopts an untagged folder with the same name instead of making a duplicate", () => {
    const existing = [folder("9", "phishing awareness", null, null)];
    const actions = planCoreFolders(existing);
    const adopt = actions.find((action) => action.type === "tag");
    assert.ok(adopt && adopt.type === "tag" && adopt.folderId === "9" && adopt.key === "phishing");
    assert.equal(actions.filter((action) => action.type === "create").length, 4);
  });

  it("leaves unrelated folders alone", () => {
    const actions = planCoreFolders([folder("7", "Phishing", null)]);
    assert.equal(actions.filter((action) => action.type === "create").length, 5);
    assert.ok(!actions.some((action) => "folderId" in action && action.folderId === "7"));
  });
});
