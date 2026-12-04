import { test } from "node:test";
import assert from "node:assert/strict";
import { profileInitials } from "./profile-initials.ts";

test("profile initials preserve accented and non-BMP names and ignore repeated whitespace", () => {
  assert.equal(profileInitials("  Iván   Alberto Núñez  "), "IN");
  assert.equal(profileInitials("A\u0301ngela"), "Á");
  assert.equal(profileInitials("李 小龙"), "李小");
  assert.equal(profileInitials("𠮷田 太郎"), "𠮷太");
  assert.equal(profileInitials(""), "A");
});
