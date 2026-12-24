import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server.js";

async function startServer(t, savedJobsPath) {
  const server = createApp({ savedJobsPath });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  let closed = false;
  const close = () => {
    if (closed) return Promise.resolve();
    closed = true;
    return new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  };
  t.after(close);
  return { baseUrl: `http://127.0.0.1:${server.address().port}`, close };
}

async function createSavedJobsPath(t) {
  const directory = await mkdtemp(join(tmpdir(), "job-board-test-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return join(directory, "saved-jobs.json");
}

test("saves a valid job and returns saved job details", async (t) => {
  const savedJobsPath = await createSavedJobsPath(t);
  const { baseUrl } = await startServer(t, savedJobsPath);

  const response = await fetch(`${baseUrl}/api/saved`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jobId: "j2" }),
  });
  assert.equal(response.status, 201);
  const result = await response.json();
  assert.equal(result.job.id, "j2");
  assert.deepEqual(result.savedJobs.map((job) => job.id), ["j2"]);
});

test("retrieves saved jobs", async (t) => {
  const savedJobsPath = await createSavedJobsPath(t);
  const { baseUrl } = await startServer(t, savedJobsPath);
  await fetch(`${baseUrl}/api/saved`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jobId: "j1" }),
  });

  const response = await fetch(`${baseUrl}/api/saved`);
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).map((job) => job.id), ["j1"]);
});

test("removes a saved job", async (t) => {
  const savedJobsPath = await createSavedJobsPath(t);
  const { baseUrl } = await startServer(t, savedJobsPath);
  await fetch(`${baseUrl}/api/saved`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jobId: "j1" }),
  });

  const response = await fetch(`${baseUrl}/api/saved/j1`, { method: "DELETE" });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).savedJobs, []);
  assert.deepEqual(await (await fetch(`${baseUrl}/api/saved`)).json(), []);
});

test("duplicate saves do not create duplicate jobs", async (t) => {
  const savedJobsPath = await createSavedJobsPath(t);
  const { baseUrl } = await startServer(t, savedJobsPath);
  const save = () => fetch(`${baseUrl}/api/saved`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jobId: "j3" }),
  });

  assert.equal((await save()).status, 201);
  assert.equal((await save()).status, 200);
  assert.deepEqual((await (await fetch(`${baseUrl}/api/saved`)).json()).map((job) => job.id), ["j3"]);
});

test("unknown job IDs return a clear 404 without crashing", async (t) => {
  const savedJobsPath = await createSavedJobsPath(t);
  const { baseUrl } = await startServer(t, savedJobsPath);

  const response = await fetch(`${baseUrl}/api/saved`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jobId: "missing" }),
  });
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "Unknown job ID: missing" });
  assert.deepEqual(await (await fetch(`${baseUrl}/api/saved`)).json(), []);
});

test("saved jobs persist across server restarts", async (t) => {
  const savedJobsPath = await createSavedJobsPath(t);
  const firstServer = await startServer(t, savedJobsPath);
  await fetch(`${firstServer.baseUrl}/api/saved`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jobId: "j4" }),
  });
  await firstServer.close();

  const secondServer = await startServer(t, savedJobsPath);
  assert.deepEqual((await (await fetch(`${secondServer.baseUrl}/api/saved`)).json()).map((job) => job.id), ["j4"]);
});

test("missing saved data starts empty and invalid data is not overwritten", async (t) => {
  const savedJobsPath = await createSavedJobsPath(t);
  const { baseUrl } = await startServer(t, savedJobsPath);
  assert.deepEqual(await (await fetch(`${baseUrl}/api/saved`)).json(), []);

  const invalidContent = "{not valid json";
  await writeFile(savedJobsPath, invalidContent);
  const response = await fetch(`${baseUrl}/api/saved`);
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { error: "Saved jobs data is invalid" });
  assert.equal(await readFile(savedJobsPath, "utf8"), invalidContent);
});
