import { expect, test } from "vitest";
import { booksSearch, changedBooks, defaultBookQuery, parseBooks, type BookQuery } from "./query";

const read = (search: string) => parseBooks(new URLSearchParams(search));

test("reads only what it knows", () => {
  expect(read(`?sort=x&format=exe&topic=nope&topic=toString&page=-1&text=${"a".repeat(500)}`)).toEqual({
    ...defaultBookQuery,
    text: "a".repeat(100),
  });
  expect(read("?page=01")).toEqual(defaultBookQuery);
  expect(read("?topic=ai&topic=ai&format=pdf")).toEqual({ ...defaultBookQuery, topic: ["ai"], format: ["pdf"] });
});

test("writes what it reads", () => {
  expect(booksSearch(defaultBookQuery)).toBe("");
  const query: BookQuery = { text: "c++ & more", topic: ["ai", "sales"], format: ["pdf", "online"], sort: "year", page: 3 };
  expect(read(booksSearch(query))).toEqual(query);
});

test("a change goes back to the first page, unless it is of the page", () => {
  const query: BookQuery = { ...defaultBookQuery, page: 3 };
  expect(changedBooks(query, { sort: "title" })).toEqual({ ...defaultBookQuery, sort: "title" });
  expect(changedBooks(query, { page: 4 }).page).toBe(4);
});
