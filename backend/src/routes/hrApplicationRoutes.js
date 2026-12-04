const express = require("express");

const {
  getCompanyApplications,
} = require("../controllers/hrApplicationController");

const {
  getCompanyApplicationDetails,
} = require("../controllers/hrCandidateDetailsController");

const authenticate = require("../middleware/authMiddleware");
const { authorizeHR } = require("../middleware/hrAuthorizationMiddleware");

const router = express.Router();

// Get all applications for the HR user's company.
router.get("/", authenticate, authorizeHR, getCompanyApplications);

// Get details of one application.
router.get(
  "/:applicationId",
  authenticate,
  authorizeHR,
  getCompanyApplicationDetails,
);

module.exports = router;
