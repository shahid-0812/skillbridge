const pool = require("../config/db");
const aiAssessmentClient = require("./aiAssessmentClient");

const LEVELS = ["Beginner", "Intermediate", "Advanced"];
const DURATION_MINUTES = 30;
const PASSING_SCORE = 70;
const TOTAL_QUESTIONS = 10;
const TOTAL_MARKS = 100;

const httpError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const getSkillForCandidate = async (candidateId, skillId, db = pool) => {
  const result = await db.query(
    `SELECT cs.id AS candidate_skill_id, cs.candidate_id, cs.skill_id,
            cs.claimed_level, cs.verified_score, cs.verified_level,
            cs.verification_status, sm.skill_name
       FROM candidate_skills cs
       JOIN skills_master sm ON sm.id = cs.skill_id
      WHERE cs.candidate_id = $1 AND cs.skill_id = $2
      LIMIT 1`,
    [candidateId, skillId],
  );
  return result.rows[0] || null;
};

const getLatestAttempt = async (candidateId, skillId, db = pool) => {
  const result = await db.query(
    `SELECT * FROM skill_verification_attempts
      WHERE candidate_id = $1 AND skill_id = $2
      ORDER BY id DESC LIMIT 1`,
    [candidateId, skillId],
  );
  return result.rows[0] || null;
};

const logEvent = async (
  db,
  attemptId,
  candidateId,
  eventType,
  metadata = {},
) => {
  await db.query(
    `INSERT INTO skill_assessment_events (attempt_id, candidate_id, event_type, event_metadata)
     VALUES ($1, $2, $3, $4::jsonb)`,
    [attemptId, candidateId, eventType, JSON.stringify(metadata)],
  );
};

const getNextLevel = (level) => {
  const index = LEVELS.indexOf(level);
  return index > 0 ? LEVELS[index - 1] : null;
};

const publicQuestion = (question) => ({
  id: question.id,
  question_number: question.question_number,
  question_text: question.question_text,
  description: question.description,
  question_type: question.question_type,
  options: question.options || [],
  competency: question.competency,
  difficulty: question.difficulty,
  marks: question.marks,
});

const getQuestionsForCandidate = async (attemptId, db = pool) => {
  const result = await db.query(
    `SELECT id, question_number, question_text, description, question_type,
            options, competency, difficulty, marks
       FROM skill_assessment_questions
      WHERE attempt_id = $1
      ORDER BY question_number`,
    [attemptId],
  );
  return result.rows.map(publicQuestion);
};

const createVerificationAttempt = async ({ candidateId, skillId }) => {
  const candidateSkill = await getSkillForCandidate(candidateId, skillId);
  if (!candidateSkill)
    throw httpError("This skill is not selected by the candidate", 404);
  if (!LEVELS.includes(candidateSkill.claimed_level))
    throw httpError("Invalid claimed skill level", 400);

  const active = await pool.query(
    `SELECT id, status FROM skill_verification_attempts
      WHERE candidate_id = $1 AND skill_id = $2 AND status IN ('Created', 'Started')
      ORDER BY id DESC LIMIT 1`,
    [candidateId, skillId],
  );
  if (active.rows.length)
    throw httpError("An assessment is already in progress", 409);

  const latest = await getLatestAttempt(candidateId, skillId);
  let level = candidateSkill.claimed_level;
  let fallbackFromAttemptId = null;
  let attemptNumber = 1;

  if (latest) {
    attemptNumber = Number(latest.attempt_number || 1) + 1;
    if (
      latest.status === "Completed" &&
      Number(latest.score) >= PASSING_SCORE
    ) {
      throw httpError(
        `The ${latest.assessment_level || level} assessment has already been passed`,
        409,
      );
    }
    if (latest.status === "Completed" || latest.status === "Expired") {
      const failedLevel =
        latest.assessment_level || candidateSkill.claimed_level;
      const nextLevel = getNextLevel(failedLevel);
      if (!nextLevel) {
        throw httpError(
          "Beginner verification was not passed. A new attempt must follow the configured retry policy.",
          409,
        );
      }
      level = nextLevel;
      fallbackFromAttemptId = latest.id;
    } else if (latest.status === "Created" || latest.status === "Started") {
      throw httpError("An assessment is already in progress", 409);
    }
  }

  // Generate before creating a DB attempt so provider failures do not leave empty attempts.
  const generated = await aiAssessmentClient.generateSkillAssessment({
    skill: candidateSkill.skill_name,
    level,
    seed: `${candidateId}-${skillId}-${level}-${Date.now()}`,
  });
  const questions = generated.questions;
  if (!Array.isArray(questions) || questions.length !== TOTAL_QUESTIONS) {
    throw httpError("AI generated an invalid question count", 502);
  }
  const marksTotal = questions.reduce(
    (sum, q) => sum + Number(q.marks || 0),
    0,
  );
  if (marksTotal !== TOTAL_MARKS)
    throw httpError("AI generated invalid total marks", 502);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Re-check under lock to reduce races when two create requests arrive together.
    await client.query(
      `SELECT id FROM candidate_skills WHERE candidate_id = $1 AND skill_id = $2 FOR UPDATE`,
      [candidateId, skillId],
    );
    const recheck = await client.query(
      `SELECT id FROM skill_verification_attempts
        WHERE candidate_id = $1 AND skill_id = $2 AND status IN ('Created', 'Started')
        LIMIT 1`,
      [candidateId, skillId],
    );
    if (recheck.rows.length)
      throw httpError("An assessment is already in progress", 409);

    const attemptResult = await client.query(
      `INSERT INTO skill_verification_attempts
        (candidate_id, skill_id, status, assessment_level, duration_minutes,
         passing_score, attempt_number, fallback_from_attempt_id, evaluation_status)
       VALUES ($1, $2, 'Created', $3, $4, $5, $6, $7, 'NotRequired') RETURNING *`,
      [
        candidateId,
        skillId,
        level,
        DURATION_MINUTES,
        PASSING_SCORE,
        attemptNumber,
        fallbackFromAttemptId,
      ],
    );
    const attempt = attemptResult.rows[0];

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const options = Array.isArray(q.options) ? q.options : [];
      await client.query(
        `INSERT INTO skill_assessment_questions
          (attempt_id, question_number, question_text, description, question_type,
           options, correct_option, expected_answer, evaluation_rubric,
           competency, difficulty, marks)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9::jsonb, $10, $11, $12)`,
        [
          attempt.id,
          i + 1,
          q.question_text,
          q.description || null,
          q.question_type,
          JSON.stringify(options),
          q.correct_option || null,
          q.expected_answer || null,
          JSON.stringify(q.evaluation_rubric || []),
          q.competency || null,
          level,
          Number(q.marks || 10),
        ],
      );
    }
    await logEvent(client, attempt.id, candidateId, "level_fallback_offered", {
      assessment_level: level,
      fallback_from_attempt_id: fallbackFromAttemptId,
    });
    await client.query("COMMIT");
    return {
      attempt: {
        id: attempt.id,
        status: attempt.status,
        assessment_level: level,
        duration_minutes: DURATION_MINUTES,
        passing_score: PASSING_SCORE,
        total_questions: TOTAL_QUESTIONS,
        total_marks: TOTAL_MARKS,
        attempt_number: attemptNumber,
        fallback_from_attempt_id: fallbackFromAttemptId,
      },
      questionCount: TOTAL_QUESTIONS,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

const startAssessment = async ({ candidateId, skillId }) => {
  const latest = await getLatestAttempt(candidateId, skillId);
  if (!latest) throw httpError("No assessment attempt found", 404);
  if (latest.status === "Started") {
    return {
      attempt: latest,
      questions: await getQuestionsForCandidate(latest.id),
    };
  }
  if (latest.status !== "Created")
    throw httpError(
      `Assessment cannot be started from status ${latest.status}`,
      409,
    );

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const locked = await client.query(
      `SELECT * FROM skill_verification_attempts WHERE id = $1 AND candidate_id = $2 AND skill_id = $3 FOR UPDATE`,
      [latest.id, candidateId, skillId],
    );
    const attempt = locked.rows[0];
    if (!attempt || attempt.status !== "Created")
      throw httpError("Assessment is no longer available to start", 409);
    const result = await client.query(
      `UPDATE skill_verification_attempts SET status = 'Started', started_at = CURRENT_TIMESTAMP,
              updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *`,
      [attempt.id],
    );
    await logEvent(client, attempt.id, candidateId, "started", {
      assessment_level: attempt.assessment_level,
    });
    await client.query("COMMIT");
    return {
      attempt: result.rows[0],
      questions: await getQuestionsForCandidate(attempt.id),
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

const submitAssessment = async ({
  candidateId,
  skillId,
  attemptId,
  answers,
}) => {
  if (!Array.isArray(answers) || answers.length !== TOTAL_QUESTIONS) {
    throw httpError(`Exactly ${TOTAL_QUESTIONS} answers are required`);
  }
  const answerMap = new Map();
  for (const answer of answers) {
    const number = Number(answer.question_number);
    if (
      !Number.isInteger(number) ||
      number < 1 ||
      number > TOTAL_QUESTIONS ||
      answerMap.has(number)
    ) {
      throw httpError(
        "Answers contain an invalid or duplicate question number",
      );
    }
    const value =
      typeof answer.answer_text === "string"
        ? answer.answer_text
        : answer.selected_option;
    if (typeof value !== "string" || value.trim() === "")
      throw httpError(`Answer missing for question ${number}`);
    if (value.length > 10000)
      throw httpError(`Answer for question ${number} is too long`);
    answerMap.set(number, value.trim());
  }
  if (answerMap.size !== TOTAL_QUESTIONS)
    throw httpError("Every question must have an answer");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const attemptResult = await client.query(
      `SELECT * FROM skill_verification_attempts
        WHERE id = $1 AND candidate_id = $2 AND skill_id = $3 FOR UPDATE`,
      [attemptId, candidateId, skillId],
    );
    const attempt = attemptResult.rows[0];
    if (!attempt) throw httpError("Assessment attempt not found", 404);
    if (attempt.status !== "Started")
      throw httpError(
        `Assessment cannot be submitted from status ${attempt.status}`,
        409,
      );

    const elapsedMs = Date.now() - new Date(attempt.started_at).getTime();
    if (
      elapsedMs >
      Number(attempt.duration_minutes || DURATION_MINUTES) * 60 * 1000
    ) {
      await client.query(
        `UPDATE skill_verification_attempts SET status = 'Expired', submitted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
        [attempt.id],
      );
      await logEvent(client, attempt.id, candidateId, "expired", {
        duration_minutes: attempt.duration_minutes || DURATION_MINUTES,
      });
      await client.query("COMMIT");
      throw httpError("Assessment time limit has expired", 409);
    }

    const qs = await client.query(
      `SELECT * FROM skill_assessment_questions WHERE attempt_id = $1 ORDER BY question_number`,
      [attempt.id],
    );
    const questions = qs.rows;
    if (questions.length !== TOTAL_QUESTIONS)
      throw httpError("Assessment question data is incomplete", 500);

    const candidateSkill = await getSkillForCandidate(
      candidateId,
      skillId,
      client,
    );
    let score = 0;
    let correctAnswers = 0;
    let evaluationStatus = "Completed";

    for (const q of questions) {
      const answer = answerMap.get(Number(q.question_number));
      let awarded = 0;
      let isCorrect = null;
      let feedback = null;
      const options = Array.isArray(q.options) ? q.options : [];
      const isWritten = q.question_type === "written";

      if (!isWritten) {
        const letter = answer.length === 1 ? answer.toUpperCase() : null;
        const optionIndex =
          letter && /^[A-D]$/.test(letter)
            ? letter.charCodeAt(0) - 65
            : options.findIndex((item) => item === answer);
        if (optionIndex < 0 || optionIndex > 3 || !options[optionIndex])
          throw httpError(`Invalid option for question ${q.question_number}`);
        const selectedLetter = String.fromCharCode(65 + optionIndex);
        isCorrect = selectedLetter === q.correct_option;
        awarded = isCorrect ? Number(q.marks || 10) : 0;
      } else {
        await client.query(
          `UPDATE skill_verification_attempts SET evaluation_status = 'Evaluating' WHERE id = $1`,
          [attempt.id],
        );
        try {
          const evaluation = await aiAssessmentClient.evaluateWrittenAnswer({
            skill: candidateSkill.skill_name,
            level: attempt.assessment_level,
            question: q.question_text,
            expectedAnswer: q.expected_answer,
            rubric: q.evaluation_rubric || [],
            candidateAnswer: answer,
            maxMarks: Number(q.marks || 10),
          });
          awarded = Math.max(
            0,
            Math.min(Number(q.marks || 10), Number(evaluation.score)),
          );
          feedback = evaluation.feedback || null;
          isCorrect = awarded >= Number(q.marks || 10) * 0.7;
        } catch (error) {
          evaluationStatus = "ReviewRequired";
          // Fail closed: do not silently award zero when the grading service fails.
          throw httpError(
            "AI evaluation failed. Your answers were not finalized; please retry submission or contact support.",
            502,
          );
        }
      }
      if (isCorrect === true) {
        correctAnswers += 1;
      }
      score += awarded;
      await client.query(
        `UPDATE skill_assessment_questions
            SET candidate_answer = $1, is_correct = $2, awarded_marks = $3,
                evaluation_feedback = $4, evaluated_at = CURRENT_TIMESTAMP,
                answer_saved_at = CURRENT_TIMESTAMP
          WHERE id = $5`,
        [answer, isCorrect, awarded, feedback, q.id],
      );
    }

    score = Math.round(score * 100) / 100;
    const passed = score >= Number(attempt.passing_score || PASSING_SCORE);
    const nextLevel = passed
      ? null
      : getNextLevel(attempt.assessment_level || candidateSkill.claimed_level);
    const verifiedLevel = passed ? attempt.assessment_level : null;

    await client.query(
      `UPDATE skill_verification_attempts
          SET status = 'Completed', submitted_at = CURRENT_TIMESTAMP, completed_at = CURRENT_TIMESTAMP,
              score = $1, verified_level = $2, evaluation_status = $3, updated_at = CURRENT_TIMESTAMP
        WHERE id = $4`,
      [score, verifiedLevel, evaluationStatus, attempt.id],
    );

    if (passed) {
      await client.query(
        `UPDATE candidate_skills SET verified_score = $1, verified_level = $2,
                verification_status = 'Verified', updated_at = CURRENT_TIMESTAMP
          WHERE candidate_id = $3 AND skill_id = $4`,
        [score, attempt.assessment_level, candidateId, skillId],
      );
      await logEvent(client, attempt.id, candidateId, "level_verified", {
        level: attempt.assessment_level,
        score,
      });
    } else {
      // Preserve any previously verified level; a failed higher-level attempt must not downgrade it.
      await client.query(
        `UPDATE candidate_skills SET verified_score = $1,
                verification_status = CASE WHEN verified_level IS NULL THEN 'Pending' ELSE 'Verified' END,
                updated_at = CURRENT_TIMESTAMP
          WHERE candidate_id = $2 AND skill_id = $3`,
        [score, candidateId, skillId],
      );
      if (nextLevel)
        await logEvent(
          client,
          attempt.id,
          candidateId,
          "level_fallback_offered",
          {
            failed_level: attempt.assessment_level,
            next_level: nextLevel,
            score,
          },
        );
    }
    await logEvent(client, attempt.id, candidateId, "submitted", {
      score,
      passed,
      assessment_level: attempt.assessment_level,
    });
    await client.query("COMMIT");
    return {
      attemptId: attempt.id,
      assessmentLevel: attempt.assessment_level,
      score,
      totalMarks: TOTAL_MARKS,
      totalQuestions: TOTAL_QUESTIONS,
      correctAnswers,
      passingScore: Number(attempt.passing_score || PASSING_SCORE),
      passed,
      verifiedLevel: passed
        ? attempt.assessment_level
        : candidateSkill.verified_level || null,
      nextLevel,
      message: passed
        ? `You verified your ${attempt.assessment_level} level in ${candidateSkill.skill_name}.`
        : nextLevel
          ? `You did not pass ${attempt.assessment_level}. You can attempt ${nextLevel} verification next.`
          : "You did not pass Beginner verification. No new level was verified.",
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

const getVerificationStatus = async ({ candidateId, skillId }) => {
  const candidateSkill = await getSkillForCandidate(candidateId, skillId);
  if (!candidateSkill) throw httpError("Candidate skill not found", 404);
  let attempt = await getLatestAttempt(candidateId, skillId);
  if (attempt?.status === "Started" && attempt.started_at) {
    const duration = Number(attempt.duration_minutes || DURATION_MINUTES);
    if (
      Date.now() - new Date(attempt.started_at).getTime() >
      duration * 60 * 1000
    ) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const updated = await client.query(
          `UPDATE skill_verification_attempts SET status = 'Expired', submitted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
            WHERE id = $1 AND status = 'Started' RETURNING *`,
          [attempt.id],
        );
        if (updated.rows[0]) {
          attempt = updated.rows[0];
          await logEvent(client, attempt.id, candidateId, "expired", {
            duration_minutes: duration,
          });
        }
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    }
  }
  const questions = attempt ? await getQuestionsForCandidate(attempt.id) : [];
  return {
    skill: {
      id: candidateSkill.skill_id,
      name: candidateSkill.skill_name,
      claimedLevel: candidateSkill.claimed_level,
      verifiedScore: candidateSkill.verified_score,
      verifiedLevel: candidateSkill.verified_level,
      verificationStatus: candidateSkill.verification_status,
    },
    attempt,
    questions,
    assessmentConfig: {
      durationMinutes: DURATION_MINUTES,
      totalQuestions: TOTAL_QUESTIONS,
      totalMarks: TOTAL_MARKS,
      passingScore: PASSING_SCORE,
    },
  };
};

module.exports = {
  createVerificationAttempt,
  startAssessment,
  submitAssessment,
  getVerificationStatus,
};
