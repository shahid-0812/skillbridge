import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import apiRequest from "../services/api";

const C2_Candidate_Dashboard = () => {
  const navigate = useNavigate();
  const [candidate, setCandidate] = useState(null);
  const [skills, setSkills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadDashboard = async () => {
      try {
        setLoading(true);
        setError("");

        const profileResponse = await apiRequest("/api/candidates/me");
        setCandidate(profileResponse?.data?.candidate || null);

        try {
          const skillsResponse = await apiRequest("/api/candidates/me/skills");
          setSkills(
            Array.isArray(skillsResponse?.data?.skills)
              ? skillsResponse.data.skills
              : [],
          );
        } catch (skillError) {
          console.error("Failed to load candidate skills:", skillError);
          setSkills([]);
        }
      } catch (loadError) {
        console.error("Failed to load candidate dashboard:", loadError);
        setError(loadError.message || "Unable to load your dashboard.");
      } finally {
        setLoading(false);
      }
    };

    loadDashboard();
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    localStorage.removeItem("candidate");
    sessionStorage.clear();
    navigate("/");
  };

  const profileComplete = Boolean(
    candidate?.first_name &&
    candidate?.last_name &&
    candidate?.professional_headline &&
    candidate?.phone_number &&
    candidate?.country &&
    candidate?.state &&
    candidate?.city,
  );

  const skillStats = useMemo(() => {
    const completed = skills.filter(
      (skill) =>
        skill.verified_score !== null && skill.verified_score !== undefined,
    );
    const verified = skills.filter(
      (skill) =>
        String(skill.verification_status || "").toLowerCase() === "verified",
    );
    const notAttempted = skills.filter(
      (skill) =>
        skill.verified_score === null || skill.verified_score === undefined,
    );
    const completedNotPassed = completed.filter(
      (skill) =>
        String(skill.verification_status || "").toLowerCase() !== "verified",
    );

    return {
      completed,
      verified,
      notAttempted,
      completedNotPassed,
      total: skills.length,
      completionRate: skills.length
        ? Math.round((completed.length / skills.length) * 100)
        : 0,
      verificationRate: skills.length
        ? Math.round((verified.length / skills.length) * 100)
        : 0,
    };
  }, [skills]);

  const firstName = candidate?.first_name || "Candidate";
  const fullName =
    [candidate?.first_name, candidate?.last_name].filter(Boolean).join(" ") ||
    "Candidate";
  const initials = fullName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");

  if (loading) {
    return (
      <main className="min-h-screen bg-slate-50 px-5 py-8 sm:px-8">
        <div className="mx-auto max-w-7xl animate-pulse">
          <div className="h-4 w-36 rounded bg-slate-200" />
          <div className="mt-4 h-9 w-72 max-w-full rounded bg-slate-200" />
          <div className="mt-3 h-4 w-96 max-w-full rounded bg-slate-200" />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="h-32 rounded-2xl border border-slate-200 bg-white"
              />
            ))}
          </div>
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <div className="h-80 rounded-2xl border border-slate-200 bg-white" />
            <div className="h-80 rounded-2xl border border-slate-200 bg-white" />
          </div>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 px-5">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-red-50 text-red-600">
            <i className="fa-solid fa-triangle-exclamation" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-slate-900">
            Dashboard unavailable
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-500">{error}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 inline-flex items-center justify-center gap-2 rounded-lg border border-transparent bg-blue-500 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#1E40E0]"
          >
            <i className="fa-solid fa-rotate-right" />
            Try again
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F6F8FC] text-slate-900">
      <div className="mx-auto max-w-7xl px-5 pb-12 pt-7 sm:px-8 lg:px-10">
        {/* Page header */}
        <header className="mb-7 flex flex-col justify-between gap-5 border-b border-slate-200 pb-6 md:flex-row md:items-center">
          <div className="flex items-center gap-4">
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-lg font-bold text-white shadow-sm">
              {initials || <i className="fa-solid fa-user" />}
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-blue-600">
                Candidate workspace
              </div>
              <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
                Welcome back, {firstName}
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Manage your professional profile, skill assessments and job
                search.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <BackButton onClick={() => navigate(-1)} />
            <SecondaryButton
              onClick={() => navigate("/candidate-profile-setup")}
            >
              <i className="fa-solid fa-user-pen" />
              Edit profile
            </SecondaryButton>
            <PrimaryButton onClick={() => navigate("/candidate/jobs")}>
              <i className="fa-solid fa-briefcase" />
              Browse jobs
            </PrimaryButton>
          </div>
        </header>

        {/* Overview metrics */}
        <section aria-label="Dashboard overview">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Account overview
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                A quick view of your profile and skill progress.
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="text-xs font-semibold text-slate-500 transition hover:text-red-600"
            >
              <i className="fa-solid fa-arrow-right-from-bracket mr-1.5" />
              Sign out
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label="Profile status"
              value={profileComplete ? "Complete" : "In progress"}
              detail={
                profileComplete
                  ? "Your essential profile details are ready."
                  : "Some profile details still need attention."
              }
              icon="fa-user-check"
              tone={profileComplete ? "green" : "amber"}
              progress={profileComplete ? 100 : null}
            />
            <MetricCard
              label="Skills added"
              value={skillStats.total}
              detail="Skills saved to your candidate profile."
              icon="fa-layer-group"
              tone="blue"
            />
            <MetricCard
              label="Assessments completed"
              value={skillStats.completed.length}
              detail={`${skillStats.completedNotPassed.length} completed but not passed`}
              icon="fa-clipboard-check"
              tone="indigo"
              progress={skillStats.completionRate}
            />
            <MetricCard
              label="Skills verified"
              value={skillStats.verified.length}
              detail={`${skillStats.notAttempted.length} not attempted yet`}
              icon="fa-shield-halved"
              tone="green"
              progress={skillStats.verificationRate}
            />
          </div>
        </section>

        {/* Main dashboard panels */}
        <section className="mt-6 grid gap-5 lg:grid-cols-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 lg:col-span-2">
            <PanelHeading
              icon="fa-id-card"
              title="Professional profile"
              description="Keep your information accurate and ready for employers."
            />

            <div className="mt-6 flex items-center gap-3 rounded-xl bg-slate-50 p-4">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-blue-100 text-sm font-bold text-blue-700">
                {initials || <i className="fa-solid fa-user" />}
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-slate-900">
                  {fullName}
                </div>
                <div className="mt-1 truncate text-xs text-slate-500">
                  {candidate?.professional_headline ||
                    "Add a professional headline"}
                </div>
              </div>
            </div>

            <div className="mt-5 space-y-4">
              <ProfileCheck
                label="Full name"
                done={Boolean(candidate?.first_name && candidate?.last_name)}
              />
              <ProfileCheck
                label="Professional headline"
                done={Boolean(candidate?.professional_headline)}
              />
              <ProfileCheck
                label="Contact number"
                done={Boolean(candidate?.phone_number)}
              />
              <ProfileCheck
                label="Location"
                done={Boolean(
                  candidate?.country && candidate?.state && candidate?.city,
                )}
              />
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
              <div>
                <div className="text-xs font-semibold text-slate-700">
                  {profileComplete
                    ? "Your profile is ready"
                    : "Complete your profile"}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {profileComplete
                    ? "You have added all essential details."
                    : "Add the missing details to strengthen your profile."}
                </div>
              </div>
              <PrimaryButton
                onClick={() => navigate("/candidate-profile-setup")}
              >
                Update profile
                <i className="fa-solid fa-arrow-right" />
              </PrimaryButton>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 lg:col-span-3">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <PanelHeading
                icon="fa-code"
                title="Skill verification"
                description="Track submitted assessments and verified skills."
              />
              <SecondaryButton onClick={() => navigate("/candidate/skills")}>
                Manage skills
                <i className="fa-solid fa-arrow-up-right-from-square" />
              </SecondaryButton>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <MiniStat label="Added" value={skillStats.total} />
              <MiniStat label="Completed" value={skillStats.completed.length} />
              <MiniStat label="Verified" value={skillStats.verified.length} />
            </div>

            {skills.length > 0 ? (
              <div className="mt-5 divide-y divide-slate-100">
                {skills.slice(0, 5).map((skill) => {
                  const hasScore =
                    skill.verified_score !== null &&
                    skill.verified_score !== undefined;
                  const isVerified =
                    String(skill.verification_status || "").toLowerCase() ===
                    "verified";
                  const score = hasScore
                    ? Math.max(
                        0,
                        Math.min(100, Number(skill.verified_score) || 0),
                      )
                    : null;

                  return (
                    <div
                      key={skill.id || skill.skill_id}
                      className="flex flex-col gap-2 py-3 first:pt-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-800">
                          {skill.skill_name || "Unnamed skill"}
                        </div>
                        <div className="mt-1 text-xs text-slate-500">
                          {isVerified
                            ? `Verified${skill.verified_level ? ` · ${skill.verified_level}` : ""}`
                            : hasScore
                              ? "Assessment completed — not passed. 70% is required to verify this skill."
                              : "Not attempted — complete the assessment to receive a score."}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-3">
                        {score !== null && (
                          <span className="text-sm font-bold tabular-nums text-slate-800">
                            {score}%
                          </span>
                        )}
                        <StatusPill
                          label={
                            isVerified
                              ? "Verified"
                              : hasScore
                                ? "Completed"
                                : "Not attempted"
                          }
                          tone={
                            isVerified ? "green" : hasScore ? "amber" : "slate"
                          }
                        />
                      </div>
                    </div>
                  );
                })}
                {skills.length > 5 && (
                  <div className="pt-3 text-xs text-slate-500">
                    Showing 5 of {skills.length} skills.
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-8 text-center">
                <div className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-blue-50 text-blue-600">
                  <i className="fa-solid fa-code" />
                </div>
                <h3 className="mt-3 text-sm font-bold text-slate-800">
                  No skills added yet
                </h3>
                <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-slate-500">
                  Add your technical skills and complete assessments to build
                  your verified skill profile.
                </p>
                <div className="mt-4 flex justify-center">
                  <PrimaryButton onClick={() => navigate("/candidate/skills")}>
                    Add skills
                    <i className="fa-solid fa-arrow-right" />
                  </PrimaryButton>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Next steps */}
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <PanelHeading
              icon="fa-route"
              title="Your next steps"
              description="Continue improving your candidate profile and exploring opportunities."
            />
            <span className="text-xs text-slate-400">Candidate workspace</span>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-3">
            <JourneyCard
              number="01"
              title="Complete your profile"
              description="Add your professional headline, contact details and location."
              action="Edit profile"
              onClick={() => navigate("/candidate-profile-setup")}
              complete={profileComplete}
            />
            <JourneyCard
              number="02"
              title="Build your skill record"
              description="Add skills, submit assessments and work towards verified status."
              action="Manage skills"
              onClick={() => navigate("/candidate/skills")}
              complete={skillStats.verified.length > 0}
            />
            <JourneyCard
              number="03"
              title="Explore opportunities"
              description="Browse available roles and find opportunities that match your skills."
              action="Browse jobs"
              onClick={() => navigate("/candidate/jobs")}
              complete={false}
            />
          </div>
        </section>

        <footer className="mt-6 flex flex-col justify-between gap-2 border-t border-slate-200 pt-4 text-xs text-slate-400 sm:flex-row sm:items-center">
          <span>
            Keep your professional profile and skill record up to date.
          </span>
          <span>SkillBridge candidate portal</span>
        </footer>
      </div>
    </main>
  );
};

/* Button styles follow the three supplied button components.
   Kept local to this page so no project import paths need to change. */
function PrimaryButton({
  children,
  onClick,
  type = "button",
  disabled = false,
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-transparent bg-blue-500 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition ${
        disabled
          ? "cursor-not-allowed opacity-50"
          : "cursor-pointer hover:bg-[#1E40E0]"
      }`}
    >
      {children}
    </button>
  );
}

function SecondaryButton({ children, onClick, type = "button" }) {
  return (
    <button
      type={type}
      onClick={onClick}
      className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-xs font-semibold text-gray-700 shadow-sm transition hover:border-gray-400 hover:bg-gray-50"
    >
      {children}
    </button>
  );
}

function BackButton({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-transparent bg-white px-4 py-2.5 text-xs font-semibold text-gray-600 transition hover:text-[#334155]"
    >
      <i className="fa-solid fa-arrow-left" />
      Back
    </button>
  );
}

function PanelHeading({ icon, title, description }) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-blue-600">
        <i className={`fa-solid ${icon}`} />
      </div>
      <div className="min-w-0">
        <h2 className="text-sm font-bold text-slate-900">{title}</h2>
        <p className="mt-1 text-xs leading-5 text-slate-500">{description}</p>
      </div>
    </div>
  );
}

function MetricCard({ label, value, detail, icon, tone, progress }) {
  const tones = {
    green: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-700",
    blue: "bg-blue-50 text-blue-700",
    indigo: "bg-indigo-50 text-indigo-700",
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs font-semibold text-slate-500">{label}</div>
          <div className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950">
            {value}
          </div>
        </div>
        <div
          className={`grid h-10 w-10 place-items-center rounded-xl ${tones[tone] || tones.blue}`}
        >
          <i className={`fa-solid ${icon}`} />
        </div>
      </div>
      <p className="mt-2 min-h-8 text-xs leading-5 text-slate-500">{detail}</p>
      {progress !== null && progress !== undefined && (
        <div className="mt-3">
          <div className="mb-1.5 flex justify-between text-[10px] font-semibold text-slate-400">
            <span>Progress</span>
            <span>{progress}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-blue-500 transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function ProfileCheck({ label, done }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <i
          className={`fa-solid ${done ? "fa-circle-check text-emerald-600" : "fa-circle text-slate-300"} text-sm`}
        />
        <span className="text-xs font-medium text-slate-700">{label}</span>
      </div>
      <span
        className={`text-[11px] font-semibold ${done ? "text-emerald-700" : "text-slate-400"}`}
      >
        {done ? "Added" : "Missing"}
      </span>
    </div>
  );
}

function MiniStat({ label, value }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
      <div className="text-xl font-extrabold text-slate-900">{value}</div>
      <div className="mt-1 text-xs text-slate-500">{label}</div>
    </div>
  );
}

function StatusPill({ label, tone }) {
  const tones = {
    green: "border-emerald-200 bg-emerald-50 text-emerald-700",
    amber: "border-amber-200 bg-amber-50 text-amber-700",
    slate: "border-slate-200 bg-slate-50 text-slate-600",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] font-bold ${tones[tone] || tones.slate}`}
    >
      {label}
    </span>
  );
}

function JourneyCard({
  number,
  title,
  description,
  action,
  onClick,
  complete,
}) {
  return (
    <div className="rounded-xl border border-slate-200 p-4 transition hover:border-blue-200 hover:shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-xs font-extrabold tracking-wider text-blue-600">
          {number}
        </span>
        {complete && (
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-emerald-700">
            <i className="fa-solid fa-check" />
            Completed
          </span>
        )}
      </div>
      <h3 className="mt-3 text-sm font-bold text-slate-900">{title}</h3>
      <p className="mt-1.5 min-h-10 text-xs leading-5 text-slate-500">
        {description}
      </p>
      <button
        type="button"
        onClick={onClick}
        className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-blue-600 transition hover:text-blue-800"
      >
        {action}
        <i className="fa-solid fa-arrow-right" />
      </button>
    </div>
  );
}

export default C2_Candidate_Dashboard;
