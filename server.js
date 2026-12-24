// A small job board: a JSON API and one page. Run with `npm start`.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { findJob, loadJobs, searchJobs } from "./lib/jobs.js";
import { loadSavedJobIds, SavedJobsDataError, writeSavedJobIds } from "./lib/saved-jobs.js";

const PORT = Number(process.env.PORT ?? 3000);
const DEFAULT_JOBS_PATH = new URL("./jobs.json", import.meta.url);
const DEFAULT_SAVED_JOBS_PATH = new URL("./saved-jobs.json", import.meta.url);

function sendJson(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readJsonBody(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 10_000) throw new HttpError(413, "Request body is too large");
  }

  try {
    return JSON.parse(raw);
  } catch {
    throw new HttpError(400, "Request body must be valid JSON");
  }
}

export function createApp({
  jobsPath = DEFAULT_JOBS_PATH,
  savedJobsPath = DEFAULT_SAVED_JOBS_PATH,
} = {}) {
  let savedJobsQueue = Promise.resolve();
  const withSavedJobsLock = (operation) => {
    const result = savedJobsQueue.then(operation);
    savedJobsQueue = result.catch(() => {});
    return result;
  };

  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      if (req.method === "GET" && url.pathname === "/api/jobs") {
        const jobs = await loadJobs(jobsPath);
        return sendJson(res, 200, searchJobs(jobs, url.searchParams.get("q")));
      }
      if (req.method === "GET" && url.pathname === "/api/saved") {
        const savedJobs = await withSavedJobsLock(async () => {
          const [jobs, savedIds] = await Promise.all([
            loadJobs(jobsPath),
            loadSavedJobIds(savedJobsPath),
          ]);
          return savedIds.map((id) => findJob(jobs, id)).filter(Boolean);
        });
        return sendJson(res, 200, savedJobs);
      }
      if (req.method === "POST" && url.pathname === "/api/saved") {
        const body = await readJsonBody(req);
        if (typeof body?.jobId !== "string" || body.jobId.trim() === "") {
          throw new HttpError(400, "jobId must be a non-empty string");
        }

        const result = await withSavedJobsLock(async () => {
          const jobs = await loadJobs(jobsPath);
          const job = findJob(jobs, body.jobId);
          if (!job) throw new HttpError(404, `Unknown job ID: ${body.jobId}`);

          const savedIds = await loadSavedJobIds(savedJobsPath);
          const alreadySaved = savedIds.includes(job.id);
          if (!alreadySaved) {
            savedIds.push(job.id);
            await writeSavedJobIds(savedIds, savedJobsPath);
          }

          return {
            status: alreadySaved ? 200 : 201,
            body: {
              job,
              savedJobs: savedIds.map((id) => findJob(jobs, id)).filter(Boolean),
            },
          };
        });
        return sendJson(res, result.status, result.body);
      }
      const deleteMatch = url.pathname.match(/^\/api\/saved\/([^/]+)$/);
      if (req.method === "DELETE" && deleteMatch) {
        let jobId;
        try {
          jobId = decodeURIComponent(deleteMatch[1]);
        } catch {
          throw new HttpError(400, "Invalid job ID");
        }

        const savedJobs = await withSavedJobsLock(async () => {
          const jobs = await loadJobs(jobsPath);
          if (!findJob(jobs, jobId)) {
            throw new HttpError(404, `Unknown job ID: ${jobId}`);
          }

          const savedIds = await loadSavedJobIds(savedJobsPath);
          const remainingIds = savedIds.filter((id) => id !== jobId);
          if (remainingIds.length !== savedIds.length) {
            await writeSavedJobIds(remainingIds, savedJobsPath);
          }
          return remainingIds.map((id) => findJob(jobs, id)).filter(Boolean);
        });
        return sendJson(res, 200, { savedJobs });
      }
      if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/app.js")) {
        const file = url.pathname === "/" ? "index.html" : "app.js";
        const type = file.endsWith(".html") ? "text/html" : "text/javascript";
        const body = await readFile(new URL(`./public/${file}`, import.meta.url));
        res.writeHead(200, { "content-type": `${type}; charset=utf-8` });
        return res.end(body);
      }
      sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      if (err instanceof HttpError) {
        return sendJson(res, err.status, { error: err.message });
      }
      if (err instanceof SavedJobsDataError) {
        console.error(err);
        return sendJson(res, 500, { error: "Saved jobs data is invalid" });
      }
      console.error(err);
      sendJson(res, 500, { error: "Something went wrong" });
    }
  });
}

// Started directly (npm start), not imported by a test.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createApp().listen(PORT, () => console.log(`Job board on http://localhost:${PORT}`));
}
