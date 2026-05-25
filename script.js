// ============================================
// Student Tracking System — Main JavaScript
// ============================================
//
// Complete 4-step workflow tracking dashboard
// with real-time Google Sheets integration.
//
// Workflow Steps:
// 1. Reported - Student arrived at college
// 2. Phone Step - Phone numbers collected
// 3. Scanning - Documents scanned
// 4. Final Verification - Final check done
//
// ============================================

// ============================================
// STATE & CONFIGURATION
// ============================================

let students = [];
let currentFilter = "all";
let searchQuery = "";
let selectedBranch = "all";
let isLoading = false;

const BRANCHES = ["all", "CSE", "AIML", "CIC"];

// ============================================
// UTILITY FUNCTIONS
// ============================================

/**
 * Calculate status based on completed steps
 * 0 steps → Pending
 * 1-3 steps → In Progress
 * 4 steps → Completed
 * 
 * Note: Google Sheets returns field names with capital first letter
 */
function getStatus(student) {
  // Count completed workflow steps
  // A step is complete if its value is true, "Yes", "TRUE", or "Yes"
  const steps = [
    isStepComplete(student.Reported || student.reported),
    isStepComplete(student.PhoneStep || student.phoneStep),
    isStepComplete(student.ScanningStep || student.scanningStep),
    isStepComplete(student.FinalVerification || student.finalVerification)
  ];

  const completedCount = steps.filter(Boolean).length;

  // Status logic:
  // 0 steps completed → Pending
  // 1-3 steps completed → In Progress
  // 4 steps completed → Completed
  if (completedCount === 0) return "Pending";
  if (completedCount === 4) return "Completed";
  return "In Progress";
}

// Helper function to check if a workflow step is complete
function isStepComplete(value) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const str = value.toUpperCase();
    return str === "TRUE" || str === "YES" || str === "YES";
  }
  return !!value;
}

function getStatusClass(status) {
  switch (status) {
    case "Completed":
      return "status-badge--completed";
    case "In Progress":
      return "status-badge--progress";
    default:
      return "status-badge--pending";
  }
}

function getInitials(name) {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.substring(0, 2).toUpperCase();
}

function formatPhone(phone) {
  if (!phone) return "—";
  return String(phone).trim();
}

function formatTime(timeStr) {
  if (!timeStr) return "";

  const date = new Date(timeStr);
  if (isNaN(date.getTime())) {
    const raw = String(timeStr).trim();
    const match = raw.match(/(\d{1,2}:\d{2}\s*(am|pm))/i);
    return match ? match[1].toLowerCase() : "";
  }

  return date
    .toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true
    })
    .toLowerCase();
}

function showToast(message, type = "success") {
  const container = document.getElementById("toast-container");
  const toast = document.createElement("div");
  
  const icon = type === "success" ? "✓" : "!";
  const className = type === "success" ? "toast--success" : "toast--error";
  
  toast.className = `toast ${className}`;
  toast.innerHTML = `<span class="toast__icon">${icon}</span> ${message}`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = "toast-out 0.3s ease forwards";
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// ============================================
// WORKFLOW PROGRESSION LOGIC
// ============================================

/**
 * Determine which action buttons should be enabled/disabled
 * based on current workflow progress
 * 
 * Returns: { canReport, canPhone, canScan, canVerify }
 */
function getWorkflowState(student) {
  const reported = isStepComplete(student.Reported || student.reported);
  const phoneStep = isStepComplete(student.PhoneStep || student.phoneStep);
  const scanningStep = isStepComplete(student.ScanningStep || student.scanningStep);
  const finalVerification = isStepComplete(student.FinalVerification || student.finalVerification);

  return {
    // Reported button: always enabled (student can arrive anytime)
    canReport: !reported,
    
    // Phone button: enabled only after reported
    canPhone: reported && !phoneStep,
    
    // Scan button: enabled only after phone step
    canScan: phoneStep && !scanningStep,
    
    // Verify button: enabled only after scanning
    canVerify: scanningStep && !finalVerification
  };
}

// ============================================
// STEP RENDERING
// ============================================

function renderStepCell(completed, timestamp) {
  if (completed) {
    const time = formatTime(timestamp) || "—";
    return `
      <div class="step-status step-status--done">
        <span class="step-icon">✅</span>
        <span class="step-time">${time}</span>
      </div>
    `;
  }

  return `
    <div class="step-status step-status--pending">— Pending</div>
  `;
}

function renderPhoneCell(studentPhone, parentPhone, phoneStep, phoneStepTime) {
  const time = phoneStep ? (formatTime(phoneStepTime) || "—") : "";
  const timeClass = phoneStep ? "phone-row phone-row--time" : "phone-row phone-row--pending";

  return `
    <div class="phone-cell">
      <div class="phone-row">
        <span class="phone-icon">📞</span>
        <span class="phone-value">${formatPhone(studentPhone)}</span>
      </div>
      <div class="phone-row">
        <span class="phone-icon">👨‍👩‍👧</span>
        <span class="phone-value">${formatPhone(parentPhone)}</span>
      </div>
      <div class="${timeClass}">
        ${phoneStep ? `✅ ${time}` : "— Pending"}
      </div>
    </div>
  `;
}


// ============================================
// STATISTICS & ANALYTICS
// ============================================

function updateStats() {
  const total = students.length;
  let completed = 0;
  let pending = 0;
  let inProgress = 0;

  students.forEach((s) => {
    const status = getStatus(s);
    if (status === "Completed") completed++;
    else if (status === "In Progress") inProgress++;
    else pending++;
  });

  // Update cards
  animateValue("stat-total", total);
  animateValue("stat-completed", completed);
  animateValue("stat-pending", pending);
  animateValue("stat-progress", inProgress);

  // Update progress bar
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  const progressFill = document.getElementById("progress-fill");
  const progressPercent = document.getElementById("progress-percent");

  if (progressFill) {
    progressFill.style.width = percent + "%";
  }
  if (progressPercent) {
    progressPercent.textContent = percent + "%";
  }

  // Update branch analytics
  updateBranchAnalytics();
}

function updateBranchAnalytics() {
  const analytics = {};

  // Initialize all branches
  BRANCHES.slice(1).forEach(branch => {
    analytics[branch] = {
      total: 0,
      pending: 0,
      inProgress: 0,
      completed: 0
    };
  });

  // Count students per branch
  students.forEach(s => {
    // Use capital letter field name from Google Sheets, with fallback to lowercase
    const branch = s.Branch || s.branch;
    if (analytics[branch]) {
      analytics[branch].total++;
      const status = getStatus(s);
      if (status === "Pending") analytics[branch].pending++;
      else if (status === "In Progress") analytics[branch].inProgress++;
      else analytics[branch].completed++;
    }
  });

  // Render analytics
  const container = document.getElementById("branch-analytics");
  if (!container) return;

  container.innerHTML = BRANCHES.slice(1).map(branch => {
    const data = analytics[branch];
    return `
      <div class="analytics-card">
        <div class="analytics-card__branch">${branch}</div>
        <div class="analytics-metrics">
          <div class="metric">
            <span class="metric__label">Total</span>
            <span class="metric__value">${data.total}</span>
          </div>
          <div class="metric">
            <span class="metric__label">Pending</span>
            <span class="metric__value" style="color: var(--status-pending);">${data.pending}</span>
          </div>
          <div class="metric">
            <span class="metric__label">In Progress</span>
            <span class="metric__value" style="color: var(--status-progress);">${data.inProgress}</span>
          </div>
          <div class="metric">
            <span class="metric__label">Completed</span>
            <span class="metric__value" style="color: var(--status-completed);">${data.completed}</span>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

function animateValue(elementId, newValue) {
  const el = document.getElementById(elementId);
  if (!el) return;

  const oldValue = parseInt(el.textContent, 10);
  el.textContent = newValue;

  if (oldValue !== newValue) {
    el.classList.remove("stat-card__value--animate");
    void el.offsetWidth;
    el.classList.add("stat-card__value--animate");
  }
}

// ============================================
// TABLE RENDERING
// ============================================

function renderTable() {
  const tbody = document.getElementById("student-tbody");
  const countEl = document.getElementById("student-count");

  // Debug: Log first student structure
  if (students.length > 0) {
    console.log("Sample student object:", students[0]);
  }

  // Apply filters
  let filtered = students;

  // Status filter
  if (currentFilter !== "all") {
    filtered = filtered.filter((s) => getStatus(s) === currentFilter);
  }

  // Branch filter
  if (selectedBranch !== "all") {
    filtered = filtered.filter((s) => {
      const branch = s.Branch || s.branch || "";
      return branch === selectedBranch;
    });
  }

  // Search filter
  if (searchQuery.trim() !== "") {
    const q = searchQuery.toLowerCase();
    filtered = filtered.filter((s) => {
      const name = (s.Name || s.name || "").toLowerCase();
      const rank = (s.Rank || s.rank || "").toString();
      return name.includes(q) || rank.includes(q);
    });
  }

  countEl.textContent = `${filtered.length} student records shown`;

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8">
          <div class="empty-state">
            <div class="empty-state__icon">🔍</div>
            <div class="empty-state__text">No students found matching your criteria.</div>
          </div>
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered
    .map((student) => {
      const status = getStatus(student);
      const statusClass = getStatusClass(status);
      const name = student.Name || student.name || "";
      const rank = student.Rank || student.rank || "";
      const branch = student.Branch || student.branch || "";
      const branchKey = branch ? branch.toLowerCase() : "";
      const branchClass = branchKey ? `cell-branch cell-branch--${branchKey}` : "cell-branch";
      const reported = isStepComplete(student.Reported || student.reported);
      const reportedTime = student.ReportedTime || student.reportedTime || "";
      const phoneStep = isStepComplete(student.PhoneStep || student.phoneStep);
      const phoneStepTime = student.PhoneStepTime || student.phoneStepTime || "";
      const studentPhone = student.StudentPhone || student.studentPhone || "";
      const parentPhone = student.ParentPhone || student.parentPhone || "";
      const scanningStep = isStepComplete(student.ScanningStep || student.scanningStep);
      const scanningStepTime = student.ScanningStepTime || student.scanningStepTime || "";
      const finalVerification = isStepComplete(student.FinalVerification || student.finalVerification);
      const finalVerificationTime = student.FinalVerificationTime || student.finalVerificationTime || "";

      // Get workflow progression state
      const workflow = getWorkflowState(student);

      return `
        <tr class="student-row student-row--${status.toLowerCase().replace(' ', '-')}">
          <td>
            <div class="cell-name">
              <div class="cell-name__text">${name || "—"}</div>
              <div class="cell-name__meta">Rank: ${rank || "—"}</div>
            </div>
          </td>
          <td><span class="${branchClass}">${branch || "—"}</span></td>
          <td>${renderStepCell(reported, reportedTime)}</td>
          <td>${renderPhoneCell(studentPhone, parentPhone, phoneStep, phoneStepTime)}</td>
          <td>${renderStepCell(scanningStep, scanningStepTime)}</td>
          <td>${renderStepCell(finalVerification, finalVerificationTime)}</td>
          <td>
            <span class="status-badge ${statusClass}">
              <span class="status-badge__dot"></span>
              ${status}
            </span>
          </td>
          <td>
            <div class="action-btns">
              <button class="btn btn--sm btn--action" onclick="markArrived('${rank}')" ${!workflow.canReport ? "disabled" : ""} title="Mark student as arrived">
                ${reported ? "✓ Arrived" : "Mark Arrived"}
              </button>
              <button class="btn btn--sm btn--action" onclick="completePhoneStep('${rank}')" ${!workflow.canPhone ? "disabled" : ""} title="Collect phone numbers">
                ${phoneStep ? "✓ Phone" : "Phone Step"}
              </button>
              <button class="btn btn--sm btn--action" onclick="completeScan('${rank}')" ${!workflow.canScan ? "disabled" : ""} title="Mark documents scanned">
                ${scanningStep ? "✓ Scan" : "Scan Complete"}
              </button>
              <button class="btn btn--sm btn--action" onclick="completeFinal('${rank}')" ${!workflow.canVerify ? "disabled" : ""} title="Mark as verified">
                ${finalVerification ? "✓ Verify" : "Final Verify"}
              </button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}


// ============================================
// WORKFLOW HANDLERS
// ============================================

async function markArrived(rank) {
  const student = students.find(s => (s.Rank || s.rank) == rank);
  if (!student) return;

  const reported = isStepComplete(student.Reported || student.reported);
  if (reported) return;

  const result = await updateWorkflowStep(rank, "reported", true);
  if (result.success) {
    student.Reported = true;
    student.Status = getStatus(student);
    showToast(`✓ ${student.Name || student.name} marked as arrived`);
    updateStats();
    renderTable();
    setTimeout(() => {
      loadStudents();
    }, 1000);
  }
}

async function completePhoneStep(rank, studentPhone, parentPhone) {
  const student = students.find(s => (s.Rank || s.rank) == rank);
  if (!student) return;

  const phoneStep = isStepComplete(student.PhoneStep || student.phoneStep);
  if (phoneStep) return;

  if (!studentPhone || !parentPhone) {
    openPhoneModal(rank);
    return;
  }

  const result = await updateWorkflowStep(rank, "phoneStep", true, studentPhone, parentPhone);
  if (result.success) {
    student.PhoneStep = true;
    student.StudentPhone = studentPhone;
    student.ParentPhone = parentPhone;
    student.Status = getStatus(student);
    closePhoneModal();
    showToast(`✓ Phone numbers saved for ${student.Name || student.name}`);
    updateStats();
    renderTable();
    setTimeout(() => {
      loadStudents();
    }, 1000);
  }
}

async function completeScan(rank) {
  const student = students.find(s => (s.Rank || s.rank) == rank);
  if (!student) return;

  const scanningStep = isStepComplete(student.ScanningStep || student.scanningStep);
  if (scanningStep) return;

  const result = await updateWorkflowStep(rank, "scanningStep", true);
  if (result.success) {
    student.ScanningStep = true;
    student.Status = getStatus(student);
    showToast(`✓ Scanning completed for ${student.Name || student.name}`);
    updateStats();
    renderTable();
    setTimeout(() => {
      loadStudents();
    }, 1000);
  }
}

async function completeFinal(rank) {
  const student = students.find(s => (s.Rank || s.rank) == rank);
  if (!student) return;

  const finalVerification = isStepComplete(student.FinalVerification || student.finalVerification);
  if (finalVerification) return;

  const result = await updateWorkflowStep(rank, "finalVerification", true);
  if (result.success) {
    student.FinalVerification = true;
    student.Status = getStatus(student);
    showToast(`✓ Final verification completed for ${student.Name || student.name}`);
    updateStats();
    renderTable();
    setTimeout(() => {
      loadStudents();
    }, 1000);
  }
}

// ============================================
// PHONE MODAL
// ============================================

function openPhoneModal(rank) {
  const student = students.find(s => (s.Rank || s.rank) == rank);
  if (!student) return;

  const modal = document.getElementById("phone-modal");
  const studentNameEl = document.getElementById("modal-student-name");
  const studentPhoneInput = document.getElementById("student-phone-input");
  const parentPhoneInput = document.getElementById("parent-phone-input");

  studentNameEl.textContent = student.Name || student.name || "";
  studentPhoneInput.value = (student.StudentPhone || student.studentPhone) || "";
  parentPhoneInput.value = (student.ParentPhone || student.parentPhone) || "";
  
  modal.dataset.rank = rank;
  modal.classList.add("modal--active");
}

function closePhoneModal() {
  const modal = document.getElementById("phone-modal");
  modal.classList.remove("modal--active");
}

async function savePhoneStep() {
  const modal = document.getElementById("phone-modal");
  const rank = modal.dataset.rank;
  const studentPhone = document.getElementById("student-phone-input").value.trim();
  const parentPhone = document.getElementById("parent-phone-input").value.trim();

  if (!studentPhone || !parentPhone) {
    showToast("Please enter both phone numbers", "error");
    return;
  }

  await completePhoneStep(rank, studentPhone, parentPhone);
}

// ============================================
// FILTERING & SEARCH
// ============================================

function setFilter(filter) {
  currentFilter = filter;

  document.querySelectorAll(".filter-btn").forEach((btn) => {
    btn.classList.remove("filter-btn--active");
  });
  document.getElementById(`filter-${filter}`).classList.add("filter-btn--active");

  renderTable();
}

function setBranch(branch) {
  selectedBranch = branch;

  const select = document.getElementById("branch-select");
  if (select && select.value !== branch) {
    select.value = branch;
  }

  const branchButtons = document.querySelectorAll(".branch-filter");
  if (branchButtons.length) {
    branchButtons.forEach((btn) => btn.classList.remove("branch-filter--active"));
    const activeBtn = document.querySelector(`[data-branch="${branch}"]`);
    if (activeBtn) activeBtn.classList.add("branch-filter--active");
  }

  renderTable();
}

function setupSearch() {
  const searchInput = document.getElementById("search-input");
  if (!searchInput) return;

  searchInput.addEventListener("input", (e) => {
    searchQuery = e.target.value;
    renderTable();
  });
}

function setupBranchSelect() {
  const select = document.getElementById("branch-select");
  if (!select) return;

  select.addEventListener("change", (e) => {
    setBranch(e.target.value);
  });
}

// ============================================
// DATA LOADING
// ============================================

async function loadStudents() {
  isLoading = true;
  showToast("Loading students...", "success");

  students = await fetchStudents();

  if (students.length === 0) {
    showToast("No students loaded. Check your Google Apps Script URL in api.js", "error");
  } else {
    showToast(`✓ Loaded ${students.length} students`, "success");
  }

  updateStats();
  renderTable();
  isLoading = false;
}

async function reloadStudents() {
  students = await fetchStudents();
  updateStats();
  renderTable();
}

function updateDateTime() {
  const el = document.getElementById("navbar-datetime");
  if (!el) return;

  const now = new Date();
  const options = {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
  };
  el.textContent = now.toLocaleDateString("en-IN", options);
}

// ============================================
// INITIALIZATION
// ============================================

document.addEventListener("DOMContentLoaded", () => {
  setupSearch();
  setupBranchSelect();
  updateDateTime();
  loadStudents();

  // Set up modal close button
  const closeBtn = document.querySelector(".modal__close");
  if (closeBtn) {
    closeBtn.addEventListener("click", closePhoneModal);
  }

  // Close modal when clicking outside
  const modal = document.getElementById("phone-modal");
  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closePhoneModal();
    });
  }
});
