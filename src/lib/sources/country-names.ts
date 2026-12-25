import { countries } from "../events/countries";

const names = new Intl.DisplayNames("en", { type: "region" });
const plain = (name: string) =>
  name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z]+/g, " ")
    .replace(/\b(the|of)\b/g, " ")
    .replace(/ +/g, " ")
    .trim();

/** The names that sources use and the standard does not. */
const others: Record<string, string> = {
  USA: "US",
  "U.S.A.": "US",
  "U.S.": "US",
  "U.K.": "GB",
  UK: "GB",
  "Great Britain": "GB",
  England: "GB",
  Scotland: "GB",
  Wales: "GB",
  "Northern Ireland": "GB",
  "Czech Republic": "CZ",
  Turkey: "TR",
  Korea: "KR",
  "Republic of Korea": "KR",
  "Ivory Coast": "CI",
  "La Réunion": "RE",
  Macedonia: "MK",
  Bosnia: "BA",
  "Bosnia and Herzegovina": "BA",
  "Hong Kong": "HK",
  Macau: "MO",
  Palestine: "PS",
  Burma: "MM",
  Trinidad: "TT",
  Tadjikistan: "TJ",
  Holland: "NL",
  UAE: "AE",
  "Viet Nam": "VN",
  "Cape Verde": "CV",
  Swaziland: "SZ",
  "East Timor": "TL",
  "Democratic Republic of the Congo": "CD",
  "Republic of the Congo": "CG",
  // Counts as Serbia here, as in new-event.ts.
  Kosovo: "RS",
};
const codes = new Map([
  ...[...countries].map((code): [string, string] => [plain(names.of(code)!), code]),
  ...Object.entries(others).map(([name, code]): [string, string] => [plain(name), code]),
]);

/** ISO 3166-1, or `null` for a name that we do not know. */
export const countryCode = (name: string): string | null =>
  // Taking accents off a hostile text of many thousands of them takes minutes.
  name.length > 100 ? null : (codes.get(plain(name)) ?? null);
