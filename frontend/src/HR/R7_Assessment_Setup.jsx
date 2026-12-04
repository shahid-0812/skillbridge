import React, { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import apiRequest from "../services/api";

export default function R7_Assessment_Setup() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const jobId = searchParams.get("jobId");
    const [questions, setQuestions] = useState(8);
    const [generationMode, setGenerationMode] = useState("manual");
    const [assessmentSkill, setAssessmentSkill] = useState("");
    const [difficulty, setDifficulty] = useState("Beginner");
    const [timeLimit, setTimeLimit] = useState(28);
    const [passingScore, setPassingScore] = useState(65);
    const [instructions, setInstructions] = useState("Answer all questions. Select one option for each multiple-choice question.");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const continueToQuestions = async () => {
        setError("");
        if (!jobId) return setError("Job ID is missing from the URL. Open this page from the job creation flow.");
        if (!localStorage.getItem("token")) return navigate("/hr/login");
        if (generationMode === "manual" && (!Number.isInteger(Number(questions)) || Number(questions) < 1 || Number(questions) > 50)) return setError("Number of questions must be between 1 and 50.");
        if (!Number.isFinite(Number(passingScore)) || Number(passingScore) < 0 || Number(passingScore) > 100) return setError("Passing score must be between 0 and 100.");
        if (generationMode === "ai" && !assessmentSkill.trim()) return setError("Enter the skill this assessment should test.");
        setLoading(true);
        try {
            // Reuse a draft assessment if AI generation failed after assessment creation.
            const storageKey = `hrAssessmentId_${jobId}`;
            let assessmentId = sessionStorage.getItem(storageKey);
            let assessment;
            if (!assessmentId) {
                const result = await apiRequest(`/api/hr/jobs/${encodeURIComponent(jobId)}/assessment`, {
                    method: "POST",
                    body: JSON.stringify({
                        title: "Job Assessment",
                        instructions: instructions.trim() || null,
                        passingScore: Number(passingScore),
                        durationMinutes: Number(timeLimit),
                    }),
                });
                assessmentId = result?.data?.assessment?.id;
                assessment = result?.data?.assessment;
                if (!assessmentId) throw new Error("Assessment was created but the API did not return its ID.");
                sessionStorage.setItem(storageKey, String(assessmentId));
                sessionStorage.setItem("hrCurrentJobId", String(jobId));
                sessionStorage.setItem("hrCurrentAssessmentId", String(assessmentId));
            }

            if (generationMode === "ai") {
                await apiRequest(`/api/hr/jobs/${encodeURIComponent(jobId)}/assessment/${encodeURIComponent(assessmentId)}/ai-generate`, {
                    method: "POST",
                    body: JSON.stringify({ skill: assessmentSkill.trim(), difficulty }),
                });
                navigate(`/hr/question-review?jobId=${encodeURIComponent(jobId)}&assessmentId=${encodeURIComponent(assessmentId)}&questionCount=10`, {
                    state: { jobId, assessmentId, questionCount: 10, generationMode: "ai" },
                });
            } else {
                navigate(`/hr/manual-questions?jobId=${encodeURIComponent(jobId)}&assessmentId=${encodeURIComponent(assessmentId)}&questionCount=${Number(questions)}`, {
                    state: { jobId, assessmentId, assessment, questionCount: Number(questions) },
                });
            }
        } catch (err) {
            setError(err.message || "Could not create the assessment or generate its questions.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900">
            <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur"><div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8"><div className="flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-xl bg-blue-600 text-xl text-white">✓</div><div><p className="font-extrabold">SkillVerify</p><p className="text-xs text-slate-500">Recruiter Workspace</p></div></div><button onClick={() => navigate("/hr/jobs")} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold hover:bg-slate-50">Exit</button></div></header>
            <section className="border-b border-slate-200 bg-white px-4 py-8 sm:px-6 lg:px-8"><div className="mx-auto max-w-7xl"><span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold tracking-wide text-blue-700">ASSESSMENT SETUP · STEP 4 OF 4</span><h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">Configure the assessment</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Set the time limit and passing score, then choose manual question entry or AI-generated questions for HR review.</p><div className="mt-7 grid grid-cols-4 gap-2 text-xs font-semibold sm:gap-4">{["Job details", "Responsibilities", "Required skills", "Assessment"].map((step, i) => <div key={step} className={`rounded-lg px-2 py-3 text-center ${i === 3 ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-500"}`}><span className="mr-1">{i < 3 ? "✓" : "4"}</span>{step}</div>)}</div></div></section>
            <main className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,.8fr)] lg:px-8">
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"><div className="mb-6"><h2 className="text-lg font-bold">Assessment configuration</h2><p className="mt-1 text-sm text-slate-500">These settings will be saved to the backend.</p></div>
                    <div className="mb-5 grid gap-3 sm:grid-cols-2">
                        <button type="button" onClick={() => setGenerationMode("manual")} className={`rounded-xl border p-4 text-left transition ${generationMode === "manual" ? "border-blue-500 bg-blue-50 ring-1 ring-blue-200" : "border-slate-200 bg-white hover:border-blue-300"}`}><p className="font-bold">Manual questions</p><p className="mt-1 text-sm text-slate-500">Write each MCQ yourself.</p></button>
                        <button type="button" onClick={() => setGenerationMode("ai")} className={`rounded-xl border p-4 text-left transition ${generationMode === "ai" ? "border-indigo-500 bg-indigo-50 ring-1 ring-indigo-200" : "border-slate-200 bg-white hover:border-indigo-300"}`}><p className="font-bold"><i className="fa-solid fa-wand-magic-sparkles mr-2 text-indigo-600" />Generate with AI</p><p className="mt-1 text-sm text-slate-500">Generate 10 MCQs and review them before publishing.</p></button>
                    </div>
                    {generationMode === "ai" && <div className="mb-5 rounded-xl border border-indigo-100 bg-indigo-50/60 p-4"><label className="block text-sm font-semibold">Skill to assess<input value={assessmentSkill} onChange={(e) => setAssessmentSkill(e.target.value)} maxLength={100} className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-3 font-normal outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" placeholder="e.g. React" /></label><label className="mt-4 block text-sm font-semibold">Difficulty<select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-3 font-normal outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"><option>Basic</option><option>Intermediate</option><option>Advanced</option></select></label><p className="mt-3 text-xs leading-5 text-indigo-800">AI-generated questions are saved to this draft assessment. Review wording and correct answers before publishing.</p></div>}
                    <div className="grid gap-5 sm:grid-cols-3">{generationMode === "manual" && <label className="block text-sm font-semibold">Number of questions<input className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3 font-normal outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" type="number" min="1" max="50" value={questions} onChange={e => setQuestions(e.target.value)} /><span className="mt-1 block text-xs font-normal text-slate-500">1–50 questions</span></label>}<label className="block text-sm font-semibold">Time limit<select className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-3 font-normal outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" value={timeLimit} onChange={e => setTimeLimit(Number(e.target.value))}><option value={20}>20 minutes</option><option value={28}>28 minutes</option><option value={40}>40 minutes</option><option value={60}>60 minutes</option></select></label><label className="block text-sm font-semibold">Passing score (%)<input className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3 font-normal outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" type="number" min="0" max="100" value={passingScore} onChange={e => setPassingScore(e.target.value)} /><span className="mt-1 block text-xs font-normal text-slate-500">0–100%</span></label></div>
                    <label className="mt-6 block text-sm font-semibold">Candidate instructions<textarea className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3 font-normal outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" rows={3} value={instructions} onChange={e => setInstructions(e.target.value)} maxLength={2000} /></label>
                    {error && <p role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
                    <div className="mt-8 flex items-center justify-between border-t border-slate-100 pt-5"><button disabled={loading} onClick={() => navigate(`/hr/create-job/skills?jobId=${encodeURIComponent(jobId || "")}`)} className="rounded-lg px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50">← Back</button><button disabled={loading} onClick={continueToQuestions} className="rounded-lg bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:cursor-wait disabled:opacity-60">{loading ? (generationMode === "ai" ? "Generating questions…" : "Saving assessment…") : (generationMode === "ai" ? "Generate questions →" : "Save & add questions →")}</button></div>
                </section>
                <aside className="space-y-5"><div className="rounded-2xl bg-gradient-to-br from-blue-700 to-indigo-500 p-6 text-white shadow-lg"><div className="grid h-12 w-12 place-items-center rounded-xl bg-white/15 text-2xl">◎</div><h2 className="mt-5 text-xl font-extrabold">A consistent evaluation</h2><p className="mt-2 text-sm leading-6 text-blue-50">Every candidate receives the same assessment rules and passing threshold.</p><div className="mt-6 grid grid-cols-3 gap-2">{[[questions, "Questions"], [`${timeLimit}m`, "Duration"], [`${passingScore}%`, "Pass score"]].map(([value, label]) => <div key={label} className="rounded-xl bg-white/10 p-3 text-center"><p className="text-lg font-extrabold">{value}</p><p className="mt-1 text-xs text-blue-100">{label}</p></div>)}</div></div><div className="rounded-2xl border border-slate-200 bg-white p-5"><h3 className="font-bold">Backend connection</h3><p className="mt-2 text-sm leading-6 text-slate-500">Creates a draft assessment, then either opens manual MCQ entry or calls the AI generator to save 10 questions for HR review.</p></div></aside>
            </main>
        </div>
    );
}
