import { expect, test } from "vitest";
import { countryCode } from "./country-names";

test.each([
  ["Serbia", "RS"],
  ["U.S.A.", "US"],
  ["USA", "US"],
  ["United States", "US"],
  ["U.K.", "GB"],
  ["Scotland", "GB"],
  ["Czech Republic", "CZ"],
  ["Czechia", "CZ"],
  ["Turkey", "TR"],
  ["Korea", "KR"],
  ["South Korea", "KR"],
  ["Ivory Coast", "CI"],
  ["La Réunion", "RE"],
  ["Macedonia", "MK"],
  ["Bosnia and Herzegovina", "BA"],
  ["Trinidad & Tobago", "TT"],
  ["Hong Kong", "HK"],
  ["Democratic Republic of the Congo", "CD"],
  ["Republic of the Congo", "CG"],
  ["Tadjikistan", "TJ"],
  // Decided by the owner of the project.
  ["Kosovo", "RS"],
  [" united  arab emirates ", "AE"],
])("%s is %s", (name, code) => {
  expect(countryCode(name)).toBe(code);
});

test("a name that is no country is not guessed", () => {
  expect(countryCode("Atlantis")).toBeNull();
  // Georgia is a country, GA only a state.
  expect(countryCode("GA")).toBeNull();
});
