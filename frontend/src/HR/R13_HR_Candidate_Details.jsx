import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import apiRequest from "../services/api";

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};

const formatScore = (value) => {
  if (value === null || value === undefined || value === "") return "Not available";
  const number = Number(value);
  return Number.isFinite(number) ? `${number}%` : "Not available";
};

const titleCase = (value) =>
  String(value || "Not available")
    .replace(/[_-]/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

const statusTone = (value) => {
  const status = String(value || "").toLowerCase();
  if (["verified", "completed", "passed", "shortlisted", "offer"].some((word) => status.includes(word))) {
    return "bg-emerald-50 text-emerald-700 ring-emerald-200";
  }
  if (["failed", "expired", "rejected"].some((word) => status.includes(word))) {
    return "bg-rose-50 text-rose-700 ring-rose-200";
  }
  if (["started", "interview"].some((word) => status.includes(word))) {
    return "bg-blue-50 text-blue-700 ring-blue-200";
  }
  return "bg-slate-100 text-slate-700 ring-slate-200";
};

const Card = ({ title, subtitle, children, className = "" }) => (
  <section className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 ${className}`}>
    <div className="mb-5">
      <h2 className="text-base font-bold text-slate-900">{title}</h2>
      {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
    </div>
    {children}
  </section>
);

const Detail = ({ label, value, link }) => (
  <div className="min-w-0">
    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
    {link ? (
      <a href={link} target="_blank" rel="noreferrer" className="mt-1 block truncate text-sm font-semibold text-blue-700 hover:underline">
        {value || "Open link"}
      </a>
    ) : (
      <p className="mt-1 break-words text-sm font-semibold text-slate-800">{value || "Not provided"}</p>
    )}
  </div>
);

export default function R13_HR_Candidate_Details() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const applicationId = searchParams.get("applicationId");
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!applicationId) {
        setError("Application ID is missing. Open candidate details from the Applications page.");
        setLoading(false);
        return;
      }
      setLoading(true);
      setError("");
      try {
        const response = await apiRequest(`/api/hr/applications/${encodeURIComponent(applicationId)}`);
        if (active) setDetails(response?.data || null);
      } catch (err) {
        if (active) setError(err?.message || "Unable to load candidate details.");
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [applicationId]);

  const candidate = details?.candidate;
  const application = details?.application;
  const skills = details?.skills || [];
  const attempts = details?.skillAssessmentAttempts || [];
  const fullName = [candidate?.first_name, candidate?.last_name].filter(Boolean).join(" ") || "Candidate";
  const location = [candidate?.city, candidate?.state, candidate?.country].filter(Boolean).join(", ");
  const completedAttempts = useMemo(
    () => attempts.filter((attempt) => String(attempt.status).toLowerCase() === "completed"),
    [attempts]
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 p-6">
        <div className="mx-auto max-w-7xl animate-pulse space-y-5">
          <div className="h-10 w-64 rounded-lg bg-slate-200" />
          <div className="h-48 rounded-2xl bg-white" />
          <div className="h-72 rounded-2xl bg-white" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen bg-slate-50 px-4 py-10 text-slate-900">
        <div className="mx-auto max-w-3xl rounded-2xl border border-rose-200 bg-white p-6">
          <h1 className="text-lg font-bold">Unable to load candidate</h1>
          <p role="alert" className="mt-2 text-sm text-rose-700">{error}</p>
          <button onClick={() => navigate("/hr/applications")} className="mt-5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Back to applications
          </button>
        </div>
      </main>
    );
  }

  if (!candidate || !application) return null;

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-700">Recruiter workspace</p>
            <h1 className="mt-1 text-lg font-bold">Candidate details</h1>
          </div>
          <button onClick={() => navigate(-1)} className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
            <i className="fa-solid fa-arrow-left mr-2" />Back
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-6 lg:px-8">
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              {candidate.profile_photo_url ? (
                <img src={candidate.profile_photo_url} alt="" className="h-20 w-20 rounded-2xl object-cover ring-1 ring-slate-200" />
              ) : (
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-2xl font-bold text-blue-700">
                  {fullName.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <h2 className="truncate text-2xl font-black tracking-tight sm:text-3xl">{fullName}</h2>
                <p className="mt-1 text-sm text-slate-600">{candidate.professional_headline || "Professional headline not provided"}</p>
                <p className="mt-1 text-sm text-slate-500">{location || "Location not provided"}</p>
                <span className={`mt-3 inline-flex rounded-full px-3 py-1 text-xs font-bold ring-1 ${statusTone(application.application_status)}`}>
                  {titleCase(application.application_status)}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {candidate.resume_url && (
                <a href={candidate.resume_url} target="_blank" rel="noreferrer" className="rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-blue-800">
                  <i className="fa-solid fa-download mr-2" />View resume
                </a>
              )}
              <button onClick={() => navigate("/hr/applications")} className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                Applications
              </button>
            </div>
          </div>
          {candidate.professional_summary && (
            <div className="mt-7 border-t border-slate-100 pt-5">
              <h3 className="text-sm font-bold text-slate-800">Professional summary</h3>
              <p className="mt-2 whitespace-pre-line text-sm leading-7 text-slate-600">{candidate.professional_summary}</p>
            </div>
          )}
        </section>

        <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <Card title="Contact and professional links" subtitle="Information provided in the candidate profile">
            <div className="grid gap-5 sm:grid-cols-2">
              <Detail label="Email" value={candidate.email} />
              <Detail label="Phone" value={candidate.phone_number} />
              <Detail label="Location" value={location} />
              <Detail label="LinkedIn" value={candidate.linkedin_url} link={candidate.linkedin_url} />
              <Detail label="GitHub" value={candidate.github_url} link={candidate.github_url} />
              <Detail label="Personal website" value={candidate.personal_website_url} link={candidate.personal_website_url} />
            </div>
          </Card>

          <Card title="Application overview" subtitle="The candidate's application for this opening">
            <div className="grid gap-5 sm:grid-cols-2">
              <Detail label="Position" value={application.job_title} />
              <Detail label="Company" value={application.company_name} />
              <Detail label="Applied on" value={formatDate(application.applied_at)} />
              <Detail label="Application status" value={titleCase(application.application_status)} />
              <Detail label="Job assessment score" value={formatScore(application.latest_job_assessment_score ?? application.assessment_score)} />
              <Detail label="Assessment result" value={titleCase(application.latest_job_assessment_status)} />
            </div>
            {application.job_description && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Job description</p>
                <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-600">{application.job_description}</p>
              </div>
            )}
          </Card>
        </div>

        <Card title="Skill DNA" subtitle="Skills selected by the candidate and their recorded verification status">
          {skills.length ? (
            <div className="grid gap-3 md:grid-cols-2">
              {skills.map((skill) => (
                <div key={skill.candidate_skill_id || skill.skill_id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-slate-900">{skill.skill_name}</h3>
                      <p className="mt-1 text-xs text-slate-500">Claimed: {titleCase(skill.claimed_level)}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${statusTone(skill.verification_status)}`}>
                      {titleCase(skill.verification_status)}
                    </span>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">Verified level</p>
                      <p className="mt-1 text-sm font-bold">{skill.verified_level || "Not verified"}</p>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">Latest score</p>
                      <p className="mt-1 text-sm font-bold">{formatScore(skill.verified_score)}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No selected skills are recorded for this candidate.</p>
          )}
        </Card>

        <Card title="Skill assessment history" subtitle={`${completedAttempts.length} completed ${completedAttempts.length === 1 ? "attempt" : "attempts"} recorded`}>
          {attempts.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-400">
                    <th className="px-3 py-3 font-semibold">Skill</th>
                    <th className="px-3 py-3 font-semibold">Level</th>
                    <th className="px-3 py-3 font-semibold">Attempt</th>
                    <th className="px-3 py-3 font-semibold">Score</th>
                    <th className="px-3 py-3 font-semibold">Pass mark</th>
                    <th className="px-3 py-3 font-semibold">Status</th>
                    <th className="px-3 py-3 font-semibold">Submitted</th>
                  </tr>
                </thead>
                <tbody>
                  {attempts.map((attempt) => (
                    <tr key={attempt.id} className="border-b border-slate-100 last:border-0">
                      <td className="px-3 py-4 font-semibold text-slate-800">{attempt.skill_name}</td>
                      <td className="px-3 py-4 text-slate-600">{attempt.assessment_level || "—"}</td>
                      <td className="px-3 py-4 text-slate-600">{attempt.attempt_number ?? "—"}</td>
                      <td className="px-3 py-4 font-bold text-slate-800">{formatScore(attempt.score)}</td>
                      <td className="px-3 py-4 text-slate-600">{formatScore(attempt.passing_score)}</td>
                      <td className="px-3 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${statusTone(attempt.status)}`}>{titleCase(attempt.status)}</span></td>
                      <td className="px-3 py-4 text-slate-600">{formatDate(attempt.submitted_at || attempt.completed_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No skill assessment attempts are recorded for this candidate.</p>
          )}
        </Card>
      </div>
    </main>
  );
}
