// ============================================
// API Wrapper — Communication with Google Apps Script
// ============================================
//
// This module handles all communication with the Google Apps Script backend.
// 
// SETUP INSTRUCTIONS:
// ====================
//
// 1. Create a new Google Sheet
//    - Go to https://sheets.google.com
//    - Create a new spreadsheet
//    - Rename the sheet tab to "Students"
//
// 2. Add Headers to Row 1:
//    A: Rank              | B: Name
//    C: Branch            | D: Reported
//    E: ReportedTime      | F: StudentPhone
//    G: ParentPhone       | H: PhoneStep
//    I: PhoneStepTime     | J: ScanningStep
//    K: ScanningStepTime  | L: FinalVerification
//    M: FinalVerificationTime | N: Status
//
// 3. Add Sample Data (Row 2+):
//    Fill with student records. Leave workflow columns empty initially.
//
// 4. Deploy Google Apps Script:
//    - In your Google Sheet, click: Extensions → Apps Script
//    - Delete existing code
//    - Paste the code from google-apps-script.js
//    - Click Save (Ctrl+S)
//    - Click: Deploy → New deployment
//    - Select "Web app"
//    - "Execute as": Me (your account)
//    - "Who has access": Anyone
//    - Click "Deploy"
//    - COPY THE WEB APP URL
//
// 5. Update this File:
//    - Paste the URL below in the APPS_SCRIPT_URL variable
//
// ============================================

// IMPORTANT: Replace with your actual Google Apps Script Web App URL
const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxOVw7lngIj12NyGOPGk8ef_Qi_wKySV2T3l0el-eiuPlprdRR97fCsCja385Z9vWuh/exec";

// ============================================
// Fetch all students from Google Sheets
// ============================================

async function fetchStudents() {

  try {

    const response =
      await fetch(APPS_SCRIPT_URL);

    const data =
      await response.json();

    console.log("Students:", data);

    return data;

  } catch (error) {

    console.error("Network error:", error);

    showToast(
      "Network error. Check your connection.",
      "error"
    );

    return [];
  }
}

// ============================================
// Update a workflow step in Google Sheets
// ============================================

/**
 * Updates a student's workflow step with timestamp
 * 
 * @param {number} rank - Student rank
 * @param {string} field - "reported", "phoneStep", "scanningStep", "finalVerification"
 * @param {boolean} value - true to mark complete
 * @param {string} studentPhone - Optional, for phoneStep
 * @param {string} parentPhone - Optional, for phoneStep
 * @returns {Object} { success, status, message }
 */
async function updateWorkflowStep(rank, field, value, studentPhone = "", parentPhone = "") {
  try {
    const updates = {};

    if (field === "reported") {
      updates.Reported = "Yes";
    }

    if (field === "phoneStep") {
      updates.StudentPhone = studentPhone;
      updates.ParentPhone = parentPhone;
      updates.PhoneStep = "Yes";
    }

    if (field === "scanningStep") {
      updates.ScanningStep = "Yes";
    }

    if (field === "finalVerification") {
      updates.FinalVerification = "Yes";
    }

    const body = {
      rank: rank,
      updates: updates
    };

    await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify(body)
    });

    return { success: true };
  } catch (error) {
    console.error("Network error:", error);
    showToast("Failed to update. Check your connection.", "error");
    return {
      success: false,
      error: error.message
    };
  }
}

// ============================================
// Retry mechanism for failed operations
// ============================================

async function retryOperation(fn, maxRetries = 3, delay = 1000) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (error) {
      if (i === maxRetries - 1) throw error;
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
}
