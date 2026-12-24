import { readFile, writeFile } from "node:fs/promises";

const DEFAULT_SAVED_JOBS_PATH = new URL("../saved-jobs.json", import.meta.url);

export class SavedJobsDataError extends Error {}

export async function loadSavedJobIds(path = DEFAULT_SAVED_JOBS_PATH) {
  let raw;
  try {
    raw = await readFile(path, "utf8");
  } catch (err) {
    if (err.code === "ENOENT") return [];
    throw err;
  }

  let savedIds;
  try {
    savedIds = JSON.parse(raw);
  } catch {
    throw new SavedJobsDataError("Saved jobs data is invalid");
  }
  if (!Array.isArray(savedIds) || !savedIds.every((id) => typeof id === "string")) {
    throw new SavedJobsDataError("Saved jobs data is invalid");
  }
  return [...new Set(savedIds)];
}

export async function writeSavedJobIds(savedIds, path = DEFAULT_SAVED_JOBS_PATH) {
  await writeFile(path, `${JSON.stringify([...new Set(savedIds)], null, 2)}\n`, "utf8");
}
