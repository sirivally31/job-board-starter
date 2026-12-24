# Job board starter

A small job board for an insiderOne work sample. It is made up: the jobs and
companies are not real.

## Run it

You need Node 20 or newer. There are no packages to install.

```
npm start      # open http://localhost:3000
npm test       # run the tests in test/
```

## What is here

- `server.js`: the web server. `GET /api/jobs?q=` lists jobs, `GET /` serves the page.
- `lib/jobs.js`: reading and searching the jobs. Pure functions.
- `jobs.json`: the jobs.
- `public/`: the page and its script.
- `test/`: tests, using Node's built-in test runner.

## Saved jobs

- Every listed job can be saved without reloading the page. Saved jobs appear
  below the listing and can be removed there.
- `POST /api/saved` accepts `{ "jobId": "..." }`, `GET /api/saved` returns saved
  job records, and `DELETE /api/saved/:jobId` removes a saved job.
- Saved job IDs are stored separately in `saved-jobs.json`; the original
  `jobs.json` is not modified. Missing saved data starts as an empty list, and
  invalid saved data returns a clear server error without replacing the file.
- Save requests are checked against the jobs file, and saving the same job
  again does not add a duplicate.

The saved IDs are kept in a separate JSON file because that is a small,
dependency-free way to persist user selections across page refreshes and server
restarts without mixing them into the source job listing.

### Tests

Run `npm test` to execute both the existing unit tests and the saved-jobs API
tests with Node's built-in test runner. The API tests use temporary JSON files,
so they do not alter the project's job or saved-job data.

### Next improvement

For a multi-user deployment, saved jobs should be associated with an account
and stored in a database rather than one shared JSON file.

## AI Assistance

GitHub Copilot was used to assist with implementing the saved-jobs API, JSON persistence, frontend integration, and automated tests.

The implementation was reviewed and tested, including duplicate-save handling, invalid requests, and persistence across server restarts. The final code and technical decisions were reviewed as part of the development process.
