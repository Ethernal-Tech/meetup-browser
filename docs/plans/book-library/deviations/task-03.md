# Task 03 deviations

- Decided (class 3): `src/lib/events/list.ts` changed outside Touches: `wordsOf` is exported, so that the books are searched as the events are, and `pageOf` asks only for the page and its size. Evidence: the task's List rules; the tests of the events pass unchanged. Undo: copy both into `src/lib/books/list.ts`.
- Decided (class 4): `e2e/chat.spec.ts` and `e2e/pages.spec.ts` changed outside Touches: the new description and name, and the policy check covers `/library/`. Evidence: two chat tests looked for the old description. Undo: restore the texts.
- Decided (class 3): a click on the tab of the page that is open does nothing. Evidence: a `Link` there empties the address and leaves the list filtered; e2e `the tab of the open page keeps its choices` failed so. Undo: remove `onNavigate` in `src/components/tabs.tsx`.
- Decided (class 4): the tabs are on the events and the library pages, not on privacy and "not found". Evidence: "the header of both pages". Undo: give `Shell` a tab there too.
- Decided (class 3): the filters are checkboxes beside the list from 1024 px and behind a "Filters" button below it, each choice also a chip that takes it off, with no counts beside the values. Evidence: the List and States rules; counts are not asked for. Undo: change `src/components/books/library.tsx`.
- Decided (class 4): while the list is empty, "Clear all filters" is not beside the chips. Evidence: seen on a phone, two buttons that do the same. Undo: remove `offersClear`.
- Decided (class 3): a `books.json` in which any one book has a wrong shape counts as one of another shape. Evidence: the file is written by our own code, which checks each book. Undo: filter by `isBook` in `src/components/books/use-books.ts`.
- Decided (class 4): at Step 2 the browser tests ran with the new unit test files set aside. Evidence: `next build` type-checks them, so it failed on the modules that were not written yet. Undo: nothing to undo.
- Decided (class 4): Step 5 used made-up books. Evidence: the task allows it, and `books.json` is not in the repository. Undo: look again once the site has books.
