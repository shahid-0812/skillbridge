const axios = require("axios");

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "http://localhost:8000";

const TIMEOUT_MS = 120000;

const post = async (path, payload) => {
  try {
    const response = await axios.post(`${AI_SERVICE_URL}${path}`, payload, {
      headers: { "Content-Type": "application/json" },
      timeout: TIMEOUT_MS,
    });

    return response.data;
  } catch (error) {
    const status = error.response?.status;

    console.error(
      `AI service ${path} failed:`,
      error.response?.data || error.message,
    );

    const wrapped = new Error(
      `AI service request failed${status ? ` (HTTP ${status})` : ""}`,
    );

    wrapped.statusCode = 502;
    throw wrapped;
  }
};

module.exports = {
  // HR assessment question generation
  generateAssessment: async ({
    skill,
    difficulty,
    generationSeed,
    competencies = [],
  }) => {
    const data = await post("/api/v1/assessments/generate", {
      skill,
      difficulty: difficulty || "Basic",
      generation_seed: generationSeed || `${Date.now()}`,
      competencies,
      candidate_context: {},
      assessment_preferences: {
        practical: true,
        unique: true,
        real_world: true,
      },
      previous_assessment_fingerprints: [],
    });

    if (!data?.success || !Array.isArray(data.assessment?.questions)) {
      const error = new Error("AI service returned an invalid HR assessment");

      error.statusCode = 502;
      throw error;
    }

    return data;
  },

  // Candidate skill assessment generation
  generateSkillAssessment: async ({ skill, level, seed }) => {
    const data = await post("/api/v1/skill-assessments/generate", {
      skill,
      level,
      generation_seed:
        seed || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    });

    if (!data?.success || !Array.isArray(data.assessment?.questions)) {
      const error = new Error("AI service returned an invalid assessment");

      error.statusCode = 502;
      throw error;
    }

    return data.assessment;
  },

  // Candidate written answer evaluation
  evaluateWrittenAnswer: async ({
    skill,
    level,
    question,
    expectedAnswer,
    rubric,
    candidateAnswer,
    maxMarks,
  }) => {
    const data = await post("/api/v1/skill-assessments/evaluate", {
      skill,
      level,
      question,
      expected_answer: expectedAnswer,
      rubric,
      candidate_answer: candidateAnswer,
      max_marks: maxMarks,
    });

    if (
      !data?.success ||
      !data.evaluation ||
      !Number.isFinite(Number(data.evaluation.score))
    ) {
      const error = new Error("AI service returned an invalid evaluation");

      error.statusCode = 502;
      throw error;
    }

    return data.evaluation;
  },
};
