const API_BASE =
  new URLSearchParams(window.location.search).get("api") || "http://localhost:8000";

const fileInput = document.getElementById("fileInput");
const previewImg = document.getElementById("previewImg");
const previewPlaceholder = document.getElementById("previewPlaceholder");
const dropZone = document.getElementById("dropZone");
const predictBtn = document.getElementById("predictBtn");
const statusEl = document.getElementById("status");
const predictedClassEl = document.getElementById("predictedClass");
const predictedBadgeEl = document.getElementById("predictedBadge");
const confidenceEl = document.getElementById("confidence");
const confidenceGaugeEl = document.getElementById("confidenceGauge");
const probabilitiesEl = document.getElementById("probabilities");
const topHintEl = document.getElementById("topHint");
const apiStatusPillEl = document.getElementById("apiStatusPill");

let selectedFile = null;

const CLASS_META = {
  Potato___Early_blight: { label: "Early blight", badgeClass: "early", color: "#ffa94d" },
  Potato___Late_blight: { label: "Late blight", badgeClass: "late", color: "#74c0fc" },
  Potato___healthy: { label: "Healthy", badgeClass: "healthy", color: "#51cf66" },
};

function getMeta(className) {
  return CLASS_META[className] || { label: className, badgeClass: "", color: null };
}

function setStatus(message, { isError = false } = {}) {
  statusEl.textContent = message;
  statusEl.classList.toggle("error", isError);
}

function setApiPill(text, { isOk = null } = {}) {
  apiStatusPillEl.textContent = text;
  if (isOk === true) {
    apiStatusPillEl.style.borderColor = "rgba(81, 207, 102, 0.45)";
    apiStatusPillEl.style.color = "#7ee28f";
  } else if (isOk === false) {
    apiStatusPillEl.style.borderColor = "rgba(255, 107, 107, 0.55)";
    apiStatusPillEl.style.color = "#ff6b6b";
  } else {
    apiStatusPillEl.style.borderColor = "rgba(255, 255, 255, 0.12)";
    apiStatusPillEl.style.color = "var(--muted)";
  }
}

function clearResult() {
  predictedClassEl.textContent = "-";
  predictedBadgeEl.textContent = "-";
  predictedBadgeEl.className = "badge";
  confidenceEl.textContent = "-";
  confidenceGaugeEl.style.setProperty("--pct", 0);
  confidenceGaugeEl.style.setProperty("--color", "#4dabf7");
  probabilitiesEl.innerHTML = "";
  topHintEl.textContent = "Upload an image to see prediction.";
}

function renderProbabilities(probabilities) {
  // probabilities: { "Potato___Early_blight": <percent>, ... }
  const entries = Object.entries(probabilities)
    .map(([className, value]) => ({
      className,
      percent: Number(value),
    }))
    .sort((a, b) => b.percent - a.percent);

  probabilitiesEl.innerHTML = "";

  for (const item of entries) {
    const meta = getMeta(item.className);
    const pct = Math.max(0, Math.min(100, item.percent));

    const row = document.createElement("div");
    row.className = "prob-row";

    const top = document.createElement("div");
    top.className = "prob-top";
    top.innerHTML = `<strong>${meta.label}</strong><span>${pct.toFixed(2)}%</span>`;

    const bar = document.createElement("div");
    bar.className = "prob-bar";

    const fill = document.createElement("div");
    fill.className = "prob-fill";
    fill.style.width = `${pct}%`;
    if (meta.color) {
      fill.style.background = `linear-gradient(90deg, ${meta.color}, rgba(255,255,255,0.15))`;
    }

    bar.appendChild(fill);
    row.appendChild(top);
    row.appendChild(bar);
    probabilitiesEl.appendChild(row);
  }
}

function previewSelectedFile(file) {
  previewPlaceholder.style.display = "none";
  previewImg.style.display = "block";

  const reader = new FileReader();
  reader.onload = () => {
    previewImg.src = reader.result;
  };
  reader.readAsDataURL(file);
}

function setSelectedFile(file) {
  clearResult();
  selectedFile = file || null;

  if (!selectedFile) {
    previewImg.style.display = "none";
    previewPlaceholder.style.display = "block";
    predictBtn.disabled = true;
    setStatus("");
    return;
  }

  previewSelectedFile(selectedFile);
  predictBtn.disabled = false;
}

fileInput.addEventListener("change", () => {
  const file = fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
  setSelectedFile(file);
});

// Drag and drop support
function highlightDrag(on) {
  if (on) dropZone.classList.add("is-dragover");
  else dropZone.classList.remove("is-dragover");
}

dropZone.addEventListener("click", () => fileInput.click());

dropZone.addEventListener("dragenter", (e) => {
  e.preventDefault();
  e.stopPropagation();
  highlightDrag(true);
});

dropZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  e.stopPropagation();
  highlightDrag(true);
});

dropZone.addEventListener("dragleave", (e) => {
  e.preventDefault();
  e.stopPropagation();
  highlightDrag(false);
});

dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  e.stopPropagation();
  highlightDrag(false);

  const dt = e.dataTransfer;
  const file = dt && dt.files && dt.files.length ? dt.files[0] : null;
  setSelectedFile(file);
});

async function fetchHealth() {
  try {
    const res = await fetch(`${API_BASE}/health`, { method: "GET" });
    if (!res.ok) throw new Error(`Status ${res.status}`);
    setApiPill("API: running", { isOk: true });
  } catch (err) {
    setApiPill("API: not reachable", { isOk: false });
  }
}

predictBtn.addEventListener("click", async () => {
  try {
    if (!selectedFile) {
      setStatus("Please select an image first.", { isError: true });
      return;
    }

    predictBtn.disabled = true;
    setStatus("Predicting...", { isError: false });

    const formData = new FormData();
    formData.append("file", selectedFile);

    const res = await fetch(`${API_BASE}/predict`, {
      method: "POST",
      body: formData,
    });

    const data = await res.json().catch(() => null);

    if (!res.ok) {
      const msg = data && data.error ? data.error : `Request failed (${res.status})`;
      throw new Error(msg);
    }

    const meta = getMeta(data.predicted_class);
    predictedClassEl.textContent = meta.label;
    predictedBadgeEl.textContent = meta.label;
    predictedBadgeEl.className = `badge ${meta.badgeClass}`;

    if (typeof data.confidence === "number") {
      const pct = Math.max(0, Math.min(100, data.confidence));
      confidenceEl.textContent = pct.toFixed(2);
      confidenceGaugeEl.style.setProperty("--pct", pct);
      if (meta.color) confidenceGaugeEl.style.setProperty("--color", meta.color);
    } else {
      confidenceEl.textContent = "-";
      confidenceGaugeEl.style.setProperty("--pct", 0);
    }

    if (data.probabilities) {
      renderProbabilities(data.probabilities);
    }

    topHintEl.textContent = "Result updated from the model.";
    setStatus("Done.");
  } catch (err) {
    setStatus(err.message || "Prediction failed.", { isError: true });
  } finally {
    // Re-enable if a file is selected
    predictBtn.disabled = !selectedFile;
  }
});

// Init
clearResult();
fetchHealth();

