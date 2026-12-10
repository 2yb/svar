import assert from "node:assert/strict";
import test from "node:test";
import { prepareHindiSpeech } from "./project-assistant.ts";

test("pronounces standalone SVAR as स्वर without changing surrounding words", () => {
  assert.equal(
    prepareHindiSpeech("नमस्ते SVAR परिवार! Svar, svar. ASVAR SVAR_house"),
    "नमस्ते स्वर परिवार! स्वर, स्वर. ASVAR SVAR_house",
  );
});
