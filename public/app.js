const form = document.getElementById("search-form");
const statusEl = document.getElementById("status");
const table = document.getElementById("results-table");
const tbody = document.getElementById("results-body");

function payload(format = null) {
  return {
    center: document.getElementById("center").value,
    radiusMiles: Number(document.getElementById("radius").value),
    enrichWebsites: document.getElementById("enrich").checked,
    format,
  };
}

function renderRows(studios) {
  tbody.innerHTML = "";
  for (const s of studios) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${s.business_name || ""}</td>
      <td>${s.phone || ""}</td>
      <td>${s.email || ""}</td>
      <td>${s.address || ""}</td>
      <td>${s.website ? `<a href="${s.website}" target="_blank">Website</a>` : ""}</td>
    `;
    tbody.appendChild(tr);
  }
}

async function searchAndRender() {
  statusEl.textContent = "Searching...";
  table.hidden = true;

  const res = await fetch("/api/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload()),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Search failed");
  }

  statusEl.textContent = `Found ${data.total_results} studios.`;
  renderRows(data.studios || []);
  table.hidden = false;
}

async function download(format) {
  statusEl.textContent = `Preparing ${format.toUpperCase()} download...`;
  const res = await fetch("/api/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload(format)),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Failed to download ${format}`);
  }

  const blob = await res.blob();
  const ext = format === "excel" ? "xlsx" : "csv";
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `studios-baltimore.${ext}`;
  a.click();
  URL.revokeObjectURL(a.href);
  statusEl.textContent = `${format.toUpperCase()} downloaded.`;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await searchAndRender();
  } catch (error) {
    statusEl.textContent = error.message;
  }
});

document.getElementById("download-csv").addEventListener("click", async () => {
  try {
    await download("csv");
  } catch (error) {
    statusEl.textContent = error.message;
  }
});

document.getElementById("download-excel").addEventListener("click", async () => {
  try {
    await download("excel");
  } catch (error) {
    statusEl.textContent = error.message;
  }
});
