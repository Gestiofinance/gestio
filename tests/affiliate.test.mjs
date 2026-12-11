// Tests des règles d'affiliation personnalisée (src/lib/affiliate.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanTier, cleanRate, cleanCode, effectiveRate } from "../src/lib/affiliate.js";

test("type d'affiliation : types connus normalisés, libellé libre accepté", () => {
  assert.equal(cleanTier("premium"), "Premium");
  assert.equal(cleanTier("  AMBASSADEUR "), "Ambassadeur");
  assert.equal(cleanTier("revendeur   agréé"), "Revendeur agréé");
  assert.equal(cleanTier(""), "Standard");
  assert.equal(cleanTier("x".repeat(50)).length, 30);
});

test("commission personnalisée : 0 à 100, vide = taux global, sinon invalide", () => {
  assert.equal(cleanRate("15"), 15);
  assert.equal(cleanRate("12,5"), 12.5);
  assert.equal(cleanRate(0), 0);
  assert.equal(cleanRate(""), null);
  assert.equal(cleanRate(null), null);
  assert.equal(cleanRate("150"), undefined);
  assert.equal(cleanRate("-1"), undefined);
  assert.equal(cleanRate("abc"), undefined);
});

test("code du lien : lettres et chiffres en majuscules, 4 à 20 caractères", () => {
  assert.equal(cleanCode("awa-2026"), "AWA2026");
  assert.equal(cleanCode("Dakar Pro"), "DAKARPRO");
  assert.equal(cleanCode("éco1"), "ECO1");
  assert.equal(cleanCode("ab"), null);
  assert.equal(cleanCode("x".repeat(21)), null);
});

test("taux appliqué : personnalisé prioritaire, y compris 0 %", () => {
  assert.equal(effectiveRate({ commission_rate: 20 }, 10), 20);
  assert.equal(effectiveRate({ commission_rate: "17.50" }, 10), 17.5);
  assert.equal(effectiveRate({ commission_rate: 0 }, 10), 0);
  assert.equal(effectiveRate({ commission_rate: null }, 10), 10);
  assert.equal(effectiveRate({}, 10), 10);
});
