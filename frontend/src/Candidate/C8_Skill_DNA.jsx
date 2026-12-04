import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import SecondaryButton from "../Components/SecondaryButton";
import PrimaryButton from "../Components/PrimaryButton";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const getLevelFromScore = (score) => {
  if (score >= 85) return "Advanced";
  if (score >= 70) return "Intermediate";
  return "Beginner";
};

const formatScore = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.min(100, number)) : 0;
};

const C8_Skill_DNA = () => {
  const navigate = useNavigate();
  const [skills, setSkills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadSkillDNA = async () => {
    try {
      setLoading(true);
      setError("");

      const token = localStorage.getItem("token");
      if (!token) {
        throw new Error(
          "Your login session was not found. Please sign in again.",
        );
      }

      const response = await fetch(`${API_BASE_URL}/api/candidates/me/skills`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(
          data.message || data.error || "Could not load your skills.",
        );
      }

      const candidateSkills = data.data?.skills;
      if (!Array.isArray(candidateSkills)) {
        throw new Error(
          "The backend response did not contain a valid skills list.",
        );
      }

      setSkills(candidateSkills);
    } catch (err) {
      console.error("Failed to load Skill DNA:", err);
      setError(err.message || "Failed to load Skill DNA.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSkillDNA();
  }, []);

  const verifiedSkills = useMemo(
    () =>
      skills
        .filter(
          (skill) =>
            String(skill.verification_status || "").toLowerCase() ===
              "verified" &&
            skill.verified_score !== null &&
            skill.verified_score !== undefined,
        )
        .map((skill) => ({
          ...skill,
          score: formatScore(skill.verified_score),
          name: skill.skill_name || "Unnamed skill",
          level: skill.verified_level || "Verified",
        }))
        .sort((a, b) => b.score - a.score),
    [skills],
  );

  // A score is saved by the backend when an assessment is submitted,
  // even when the candidate does not reach the 70% passing score.
  const completedSkills = skills
    .filter(
      (skill) =>
        skill.verified_score !== null && skill.verified_score !== undefined,
    )
    .map((skill) => ({
      ...skill,
      score: formatScore(skill.verified_score),
      name: skill.skill_name || "Unnamed skill",
      level:
        skill.verified_level || skill.claimed_level || "Level not verified",
      isVerified:
        String(skill.verification_status || "").toLowerCase() === "verified",
    }))
    .sort((a, b) => b.score - a.score);

  const completedNotPassedSkills = completedSkills.filter(
    (skill) => !skill.isVerified,
  );

  const notAttemptedSkills = skills.filter(
    (skill) =>
      skill.verified_score === null || skill.verified_score === undefined,
  );

  const averageScore = completedSkills.length
    ? Math.round(
        completedSkills.reduce((total, skill) => total + skill.score, 0) /
          completedSkills.length,
      )
    : 0;

  const overallLevel = verifiedSkills.length
    ? getLevelFromScore(
        Math.round(
          verifiedSkills.reduce((total, skill) => total + skill.score, 0) /
            verifiedSkills.length,
        ),
      )
    : "Not yet verified";

  const growthSkills = [
    ...completedNotPassedSkills.map((skill) => ({
      name: skill.name,
      score: skill.score,
      status: `Assessment completed — not passed. ${70}% required to verify.`,
      claimedLevel: skill.claimed_level || "Not selected",
    })),
    ...notAttemptedSkills.map((skill) => ({
      name: skill.skill_name || "Unnamed skill",
      score: null,
      status: "Not attempted — complete the assessment to get a score.",
      claimedLevel: skill.claimed_level || "Not selected",
    })),
  ];

  const strengths = verifiedSkills
    .filter((skill) => skill.score >= 70)
    .slice(0, 4);
  const topSkills = completedSkills.slice(0, 8);
  const verificationRate = skills.length
    ? Math.round((verifiedSkills.length / skills.length) * 100)
    : 0;
  const assessmentCompletionRate = skills.length
    ? Math.round((completedSkills.length / skills.length) * 100)
    : 0;

  const downloadReport = () => {
    const report = [
      "SKILLVERIFY — SKILL DNA REPORT",
      "================================",
      `Overall assessment score (average of completed assessments): ${averageScore}%`,
      `Overall level: ${overallLevel}`,
      `Skills selected: ${skills.length}`,
      `Verified skills: ${verifiedSkills.length}`,
      `Completed assessments: ${completedSkills.length}`,
      `Assessments not yet attempted: ${notAttemptedSkills.length}`,
      `Completed but not passed: ${completedNotPassedSkills.length}`,
      `Verification rate: ${verificationRate}%`,
      "",
      "VERIFIED SKILLS",
      "---------------",
      ...(verifiedSkills.length
        ? verifiedSkills.map(
            (skill) => `${skill.name}: ${skill.score}% — ${skill.level}`,
          )
        : ["No verified skills yet."]),
      "",
      "ASSESSMENT STATUS / SKILLS TO WORK ON",
      "-------------------------------------",
      ...(growthSkills.length
        ? growthSkills.map(
            (skill) =>
              `${skill.name}: ${
                skill.score === null ? "No assessment score" : `${skill.score}%`
              } — ${skill.status}`,
          )
        : ["No additional growth data available."]),
      "",
      "Note: Practical task history, hands-on time, command counts, career fit,",
      "candidate percentile, and score improvement are not provided by the current skills API.",
    ].join("\n");

    const blob = new Blob([report], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "Skill-DNA-Report.txt";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const radarPoints = useMemo(() => {
    if (!topSkills.length) return "";
    const centerX = 180;
    const centerY = 145;
    const radius = 105;
    return topSkills
      .map((skill, index) => {
        const angle = -Math.PI / 2 + (2 * Math.PI * index) / topSkills.length;
        const distance = (skill.score / 100) * radius;
        const x = centerX + Math.cos(angle) * distance;
        const y = centerY + Math.sin(angle) * distance;
        return `${x},${y}`;
      })
      .join(" ");
  }, [topSkills]);

  const radarAxisPoints = useMemo(() => {
    if (!topSkills.length) return [];
    const centerX = 180;
    const centerY = 145;
    const radius = 105;
    return topSkills.map((skill, index) => {
      const angle = -Math.PI / 2 + (2 * Math.PI * index) / topSkills.length;
      return {
        name: skill.name,
        score: skill.score,
        x: centerX + Math.cos(angle) * radius,
        y: centerY + Math.sin(angle) * radius,
        labelX: centerX + Math.cos(angle) * 128,
        labelY: centerY + Math.sin(angle) * 128,
      };
    });
  }, [topSkills]);

  if (loading) {
    return (
      <section className="min-h-screen grid place-items-center bg-slate-50 px-5">
        <div className="text-center">
          <i className="fa-solid fa-spinner fa-spin text-2xl text-blue-600" />
          <p className="mt-3 text-sm font-semibold">
            Loading your Skill DNA...
          </p>
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="min-h-screen grid place-items-center bg-slate-50 px-5">
        <div className="max-w-lg w-full rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm">
          <i className="fa-solid fa-circle-exclamation text-2xl text-red-500" />
          <h1 className="mt-3 text-lg font-extrabold">Skill DNA unavailable</h1>
          <p className="mt-2 text-sm text-slate-500">{error}</p>
          <button
            type="button"
            onClick={loadSkillDNA}
            className="mt-5 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-bold text-white"
          >
            Try again
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="min-h-screen bg-slate-50 px-5 pb-11 pt-7 sm:px-8">
      <div className="mx-auto w-full max-w-screen-2xl">
        <header className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="flex items-start gap-3.5">
            <div className="grid h-12 w-12 flex-shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-500 text-white shadow-lg">
              <i className="fa-solid fa-dna" />
            </div>
            <div>
              <h1 className="m-0 text-2xl font-extrabold">Your Skill DNA</h1>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                Your skill profile based on your saved skills and completed
                verification assessments.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <SecondaryButton onClick={downloadReport}>
              <i className="fa-solid fa-download" />
              Download report
            </SecondaryButton>

            <PrimaryButton onClick={() => navigate("/candidate/jobs")}>
              <i className="fa-solid fa-briefcase" />
              Browse jobs
            </PrimaryButton>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="min-h-36 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center gap-2 text-xs font-extrabold">
              <i className="fa-solid fa-chart-line text-blue-600" /> Overall
              assessment score
            </div>
            <div className="flex items-center gap-4">
              <div className="relative grid h-24 w-24 flex-shrink-0 place-items-center">
                <svg
                  viewBox="0 0 92 92"
                  className="absolute inset-0 h-full w-full -rotate-90"
                >
                  <circle
                    cx="46"
                    cy="46"
                    r="37"
                    fill="none"
                    className="stroke-slate-100"
                    strokeWidth="9"
                  />
                  <circle
                    cx="46"
                    cy="46"
                    r="37"
                    fill="none"
                    className="stroke-blue-600"
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeDasharray="232.5"
                    strokeDashoffset={232.5 - (232.5 * averageScore) / 100}
                  />
                </svg>
                <div className="relative text-center">
                  <div className="text-lg font-black">{averageScore}%</div>
                  <div className="text-xs text-slate-500">Score</div>
                </div>
              </div>
              <div>
                <div className="text-sm font-extrabold">{overallLevel}</div>
                <div className="mt-1 text-xs text-slate-500">
                  Average score across completed assessments
                </div>
              </div>
            </div>
          </div>

          <div className="min-h-36 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center gap-2 text-xs font-extrabold">
              <i className="fa-solid fa-shield-check text-blue-600" /> Verified
              skills
            </div>
            <div className="text-2xl font-extrabold">
              {verifiedSkills.length}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Skills with a verified assessment result
            </p>
            <div className="mt-3 text-xs font-bold text-green-700">
              {verificationRate}% verification rate
            </div>
          </div>

          <div className="min-h-36 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center gap-2 text-xs font-extrabold">
              <i className="fa-solid fa-layer-group text-blue-600" /> Selected
              skills
            </div>
            <div className="text-2xl font-extrabold">{skills.length}</div>
            <p className="mt-2 text-xs text-slate-500">
              Skills saved in your candidate profile
            </p>
            <div className="mt-3 text-xs font-bold text-slate-600">
              {notAttemptedSkills.length} not yet assessed
            </div>
          </div>

          <div className="min-h-36 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center gap-2 text-xs font-extrabold">
              <i className="fa-solid fa-bullseye text-blue-600" /> Assessment
              coverage
            </div>
            <div className="text-2xl font-extrabold">
              {completedSkills.length}/{skills.length}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Selected skills with a submitted assessment
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-12 w-full items-start gap-5 ">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5 ">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h2 className="m-0 text-sm font-extrabold">
                Completed assessment radar
              </h2>
              <span className="text-xs text-slate-500">Assessment scores</span>
            </div>
            {topSkills.length ? (
              <>
                <svg
                  className="h-72 w-full"
                  viewBox="0 0 360 290"
                  role="img"
                  aria-label="Radar chart of completed assessment scores"
                >
                  {[0.25, 0.5, 0.75, 1].map((scale) => {
                    const points = topSkills
                      .map((_, index) => {
                        const angle =
                          -Math.PI / 2 +
                          (2 * Math.PI * index) / topSkills.length;
                        return `${180 + Math.cos(angle) * 105 * scale},${145 + Math.sin(angle) * 105 * scale}`;
                      })
                      .join(" ");
                    return (
                      <polygon
                        key={scale}
                        points={points}
                        fill="none"
                        stroke="#e2e8f0"
                        strokeWidth="1"
                      />
                    );
                  })}
                  {radarAxisPoints.map((point) => (
                    <line
                      key={point.name}
                      x1="180"
                      y1="145"
                      x2={point.x}
                      y2={point.y}
                      stroke="#cbd5e1"
                    />
                  ))}
                  <polygon
                    points={radarPoints}
                    fill="#2563eb"
                    fillOpacity="0.16"
                    stroke="#2563eb"
                    strokeWidth="2.5"
                  />
                  {radarAxisPoints.map((point) => (
                    <text
                      key={`${point.name}-label`}
                      x={point.labelX}
                      y={point.labelY}
                      textAnchor={
                        point.labelX < 155
                          ? "end"
                          : point.labelX > 205
                            ? "start"
                            : "middle"
                      }
                      fontSize="9"
                      fill="#334155"
                    >
                      {point.name.length > 15
                        ? `${point.name.slice(0, 13)}…`
                        : point.name}
                    </text>
                  ))}
                </svg>
                <p className="mt-1 text-xs text-slate-500">
                  The chart uses your highest-scoring verified skills. It does
                  not include unverified skills.
                </p>
              </>
            ) : (
              <div className="grid min-h-64 place-items-center text-center text-sm text-slate-500">
                Complete a skill verification assessment to see your radar
                chart.
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-4 ">
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2 className="m-0 text-sm font-extrabold">
                Completed assessment scores
              </h2>
              <span className="text-xs text-slate-500">
                {verifiedSkills.length} skills
              </span>
            </div>
            {topSkills.length ? (
              <div className="grid gap-4">
                {topSkills.map((skill) => (
                  <div key={skill.skill_id || skill.name}>
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <div>
                        <strong className="text-xs">{skill.name}</strong>
                        <div className="mt-1 text-xs text-slate-500">
                          {skill.level}
                        </div>
                      </div>
                      <span className="text-xs font-extrabold">
                        {skill.score}%
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-blue-600 to-indigo-500"
                        style={{ width: `${skill.score}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-10 text-center text-sm text-slate-500">
                No completed assessment scores yet.
              </p>
            )}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center gap-2.5 text-xs font-extrabold">
              <i className="fa-solid fa-star text-amber-500" /> Strong verified
              skills
            </div>
            {strengths.length ? (
              <div className="grid gap-3.5">
                {strengths.map((skill) => (
                  <div
                    key={skill.skill_id || skill.name}
                    className="flex items-center justify-between gap-4"
                  >
                    <span className="text-xs">{skill.name}</span>
                    <span className="text-xs font-extrabold">
                      {skill.score}%
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                No verified strengths to show yet.
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center gap-2.5 text-xs font-extrabold">
              <i className="fa-solid fa-seedling text-green-600" /> Skills to
              work on
            </div>
            {growthSkills.length ? (
              <div className="grid gap-3.5">
                {growthSkills.map((skill) => (
                  <div
                    key={`${skill.name}-${skill.status}`}
                    className="flex items-center justify-between gap-4"
                  >
                    <div>
                      <span className="block text-xs">{skill.name}</span>
                      <span className="mt-1 block text-xs text-slate-500">
                        {skill.status}
                      </span>
                    </div>
                    <span className="text-xs font-extrabold">
                      {skill.score === null ? "—" : `${skill.score}%`}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                No growth areas are currently recorded.
              </p>
            )}
          </div>
        </div>

        <div className="mt-5 flex flex-col justify-between gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center">
          <button
            type="button"
            className="inline-flex items-center gap-2 border-0 bg-transparent text-xs text-slate-500 hover:text-slate-900"
            onClick={() => navigate("/candidate/assessment-result")}
          >
            <i className="fa-solid fa-arrow-left" /> Back to assessment result
          </button>
          <span className="text-xs text-slate-500">
            Skill scores and verification status are loaded from your candidate
            profile API.
          </span>
        </div>
      </div>
    </section>
  );
};

export default C8_Skill_DNA;
