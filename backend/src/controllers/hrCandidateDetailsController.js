const pool = require("../config/db");

/*
 * GET /api/hr/applications/:applicationId
 * Returns candidate and application details for the authenticated HR
 * user's company only.
 */
const getCompanyApplicationDetails = async (req, res, next) => {
  try {
    const companyId = req.companyMember.company_id;
    const applicationId = Number(req.params.applicationId);

    if (!Number.isInteger(applicationId) || applicationId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid application ID",
      });
    }

    // Get application and candidate details.
    // Company ownership is checked before returning any candidate data.
    const applicationResult = await pool.query(
      `SELECT
         a.id AS application_id,
         a.candidate_id,
         a.job_id,
         a.assessment_id,
         a.status AS application_status,
         a.assessment_score,
         a.applied_at,
         a.updated_at,

         j.job_title,
         j.city AS job_city,

         u.first_name,
         u.last_name,
         u.email,

         c.profile_photo_url,
         c.professional_headline,
         c.phone_number,
         c.country,
         c.state,
         c.city,
         c.professional_summary,
         c.resume_url,
         c.linkedin_url,
         c.github_url,

         ja.title AS assessment_title,
         ja.passing_score,
         ja.duration_minutes,
         ja.status AS assessment_status,

         latest_attempt.score AS latest_attempt_score,
         latest_attempt.status AS latest_attempt_status,
         latest_attempt.started_at AS latest_attempt_started_at,
         latest_attempt.submitted_at AS latest_attempt_submitted_at,

         co.company_name

       FROM applications a
       JOIN jobs j
         ON j.id = a.job_id
       JOIN candidates c
         ON c.id = a.candidate_id
       JOIN users u
         ON u.id = c.user_id
       JOIN companies co
         ON co.id = j.company_id
       LEFT JOIN job_assessments ja
         ON ja.id = a.assessment_id
       LEFT JOIN LATERAL (
         SELECT
           at.score,
           at.status,
           at.started_at,
           at.submitted_at
         FROM job_assessment_attempts at
         WHERE at.application_id = a.id
           AND at.candidate_id = a.candidate_id
         ORDER BY at.started_at DESC
         LIMIT 1
       ) latest_attempt ON TRUE

       WHERE a.id = $1
         AND j.company_id = $2
       LIMIT 1`,
      [applicationId, companyId],
    );

    if (applicationResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Application not found for this company",
      });
    }

    const application = applicationResult.rows[0];
    const candidateId = application.candidate_id;

    // Get candidate's claimed and verified skills.
    const skillsResult = await pool.query(
      `SELECT
         cs.id,
         cs.candidate_id,
         cs.skill_id,
         sm.skill_name,
         cs.claimed_level,
         cs.verified_score,
         cs.verified_level,
         cs.verification_status
       FROM candidate_skills cs
       JOIN skills_master sm
         ON sm.id = cs.skill_id
       WHERE cs.candidate_id = $1
       ORDER BY sm.skill_name ASC`,
      [candidateId],
    );

    // Get skill verification attempt history.
    const attemptsResult = await pool.query(
      `SELECT
         sva.id,
         sva.candidate_id,
         sva.skill_id,
         sm.skill_name,
         sva.status,
         sva.assessment_level,
         sva.duration_minutes,
         sva.passing_score,
         sva.attempt_number,
         sva.fallback_from_attempt_id,
         sva.evaluation_status,
         sva.started_at,
         sva.submitted_at,
         sva.completed_at,
         sva.score,
         sva.verified_level
       FROM skill_verification_attempts sva
       JOIN skills_master sm
         ON sm.id = sva.skill_id
       WHERE sva.candidate_id = $1
       ORDER BY sva.id DESC`,
      [candidateId],
    );

    return res.status(200).json({
      success: true,
      data: {
        application,
        candidate: {
          id: candidateId,
          first_name: application.first_name,
          last_name: application.last_name,
          email: application.email,
          profile_photo_url: application.profile_photo_url,
          professional_headline: application.professional_headline,
          phone_number: application.phone_number,
          country: application.country,
          state: application.state,
          city: application.city,
          professional_summary: application.professional_summary,
          resume_url: application.resume_url,
          linkedin_url: application.linkedin_url,
          github_url: application.github_url,
        },
        skills: skillsResult.rows,
        skillAssessmentAttempts: attemptsResult.rows,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { getCompanyApplicationDetails };
