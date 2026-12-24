const list = document.getElementById("jobs");
const savedList = document.getElementById("saved-jobs");
const search = document.getElementById("search");
const message = document.getElementById("message");
const savedMessage = document.getElementById("saved-message");
let savedJobs = [];
let listedJobs = [];

function formatJob(job) {
  return `${job.title} at ${job.company}, ${job.location}. Rs ${job.stipend.toLocaleString("en-IN")} a month.`;
}

function renderJobs() {
  list.innerHTML = "";
  for (const job of listedJobs) {
    const li = document.createElement("li");
    const details = document.createElement("p");
    details.textContent = formatJob(job);
    const button = document.createElement("button");
    const isSaved = savedJobs.some((savedJob) => savedJob.id === job.id);
    button.textContent = isSaved ? "Saved" : "Save";
    button.disabled = isSaved;
    button.addEventListener("click", () => saveJob(job.id));
    li.append(details, button);
    list.append(li);
  }
}

async function showJobs(query = "") {
  const res = await fetch(`/api/jobs?q=${encodeURIComponent(query)}`);
  if (!res.ok) throw new Error("Could not load jobs");
  listedJobs = await res.json();
  renderJobs();
}

function renderSavedJobs() {
  savedList.innerHTML = "";
  for (const job of savedJobs) {
    const li = document.createElement("li");
    const details = document.createElement("p");
    details.textContent = formatJob(job);
    const button = document.createElement("button");
    button.textContent = "Remove";
    button.addEventListener("click", () => removeJob(job.id));
    li.append(details, button);
    savedList.append(li);
  }
}

async function refreshSavedJobs() {
  const res = await fetch("/api/saved");
  if (!res.ok) throw new Error("Could not load saved jobs");
  savedJobs = await res.json();
  renderSavedJobs();
  renderJobs();
}

async function saveJob(jobId) {
  try {
    const res = await fetch("/api/saved", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobId }),
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error ?? "Could not save job");
    savedJobs = result.savedJobs;
    message.textContent = "";
    savedMessage.textContent = "";
    renderSavedJobs();
    await showJobs(search.value);
  } catch (err) {
    message.textContent = err.message;
  }
}

async function removeJob(jobId) {
  try {
    const res = await fetch(`/api/saved/${encodeURIComponent(jobId)}`, { method: "DELETE" });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error ?? "Could not remove job");
    savedJobs = result.savedJobs;
    message.textContent = "";
    savedMessage.textContent = "";
    renderSavedJobs();
    await showJobs(search.value);
  } catch (err) {
    message.textContent = err.message;
  }
}

search.addEventListener("input", () => {
  showJobs(search.value).catch((err) => {
    message.textContent = err.message;
  });
});

function initialize() {
  showJobs().catch((err) => {
    message.textContent = err.message;
  });
  refreshSavedJobs().catch(() => {
    savedJobs = [];
    renderSavedJobs();
    savedMessage.textContent = "Could not load saved jobs. Please try again.";
  });
}

initialize();
