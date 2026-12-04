import os

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from groq import AsyncGroq
from pydantic import BaseModel, Field
from features.job_description import generate_job_description
from features.assessment_generator import generate_assessment
from features.skill_assessment import generate_skill_assessment, evaluate_written_answer

load_dotenv()
app = FastAPI(title="SkillBridge AI Service", version="1.1.0")
api_key = os.getenv("GROQ_API_KEY")
model_name = os.getenv("AI_MODEL", "openai/gpt-oss-20b")
client = AsyncGroq(api_key=api_key) if api_key else None

class AIRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=4000)

class JobDescriptionRequest(BaseModel):
    job_title: str = Field(min_length=2, max_length=150)
    experience_level: str = Field(min_length=1, max_length=100)
    required_skills: list[str] = Field(min_length=1, max_length=30)
    responsibilities: list[str] = Field(min_length=1, max_length=20)
    employment_type: str | None = Field(default=None, max_length=100)
    location: str | None = Field(default=None, max_length=150)
    company_name: str | None = Field(default=None, max_length=200)
    additional_details: str | None = Field(default=None, max_length=2000)

class AssessmentGenerationRequest(BaseModel):
    skill: str = Field(min_length=1, max_length=100)
    difficulty: str = Field(default="Beginner", max_length=50)
    generation_seed: str = Field(default="default", max_length=200)
    competencies: list[dict] = Field(default_factory=list)
    candidate_context: dict = Field(default_factory=dict)
    assessment_preferences: dict = Field(default_factory=dict)
    previous_assessment_fingerprints: list[str] = Field(default_factory=list)

class SkillAssessmentRequest(BaseModel):
    skill: str = Field(min_length=1, max_length=100)
    level: str = Field(pattern="^(Beginner|Intermediate|Advanced)$")
    generation_seed: str = Field(default="default", max_length=200)

class WrittenEvaluationRequest(BaseModel):
    skill: str = Field(min_length=1, max_length=100)
    level: str = Field(pattern="^(Beginner|Intermediate|Advanced)$")
    question: str = Field(min_length=1, max_length=5000)
    expected_answer: str = Field(min_length=1, max_length=5000)
    rubric: list[dict] = Field(min_length=1, max_length=10)
    candidate_answer: str = Field(max_length=10000)
    max_marks: int = Field(default=10, ge=1, le=100)

@app.post("/api/ai/job-description")
async def create_job_description(request: JobDescriptionRequest):
    if client is None:
        raise HTTPException(status_code=503, detail="GROQ_API_KEY is not configured")
    try:
        answer = await generate_job_description(
            client=client, model_name=model_name, job_title=request.job_title,
            experience_level=request.experience_level, required_skills=request.required_skills,
            responsibilities=request.responsibilities, employment_type=request.employment_type,
            location=request.location, company_name=request.company_name,
            additional_details=request.additional_details,
        )
        return {"success": True, "feature": "job_description_generator", "draft": answer, "requires_hr_review": True}
    except Exception as error:
        print(f"Job description generation failed: {type(error).__name__}: {error}")
        raise HTTPException(status_code=502, detail="Unable to generate the job description. Check service logs.")

@app.post("/api/v1/assessments/generate")
async def create_assessment(request: AssessmentGenerationRequest):
    if client is None:
        raise HTTPException(status_code=503, detail="GROQ_API_KEY is not configured")
    try:
        assessment = await generate_assessment(
            client=client, model_name=model_name, skill=request.skill,
            difficulty=request.difficulty, generation_seed=request.generation_seed,
            competencies=request.competencies, candidate_context=request.candidate_context,
            assessment_preferences=request.assessment_preferences,
            previous_assessment_fingerprints=request.previous_assessment_fingerprints,
        )
        return {"success": True, "feature": "assessment_generator", "assessment": assessment, "requires_hr_review": True}
    except ValueError as error:
        print(f"Assessment generation validation failed: {error}")
        raise HTTPException(status_code=502, detail="The AI returned an invalid assessment. Please try again.")
    except Exception as error:
        print(f"Assessment generation failed: {type(error).__name__}: {error}")
        raise HTTPException(status_code=502, detail="Unable to generate the assessment. Check service logs.")

@app.post("/api/v1/skill-assessments/generate")
async def create_candidate_skill_assessment(request: SkillAssessmentRequest):
    if client is None:
        raise HTTPException(status_code=503, detail="GROQ_API_KEY is not configured")
    try:
        assessment = await generate_skill_assessment(client, model_name, request.skill, request.level, request.generation_seed)
        return {"success": True, "assessment": assessment}
    except ValueError as error:
        import traceback

        print("Skill assessment validation failed:")
        traceback.print_exc()

        raise HTTPException(
            status_code=502,
            detail=f"Assessment validation failed: {error}"
        )
    except Exception as error:
        print(f"Skill assessment generation failed: {type(error).__name__}: {error}")
        raise HTTPException(status_code=502, detail="Skill assessment generation failed")

@app.post("/api/v1/skill-assessments/evaluate")
async def evaluate_candidate_skill_answer(request: WrittenEvaluationRequest):
    if client is None:
        raise HTTPException(status_code=503, detail="GROQ_API_KEY is not configured")
    try:
        evaluation = await evaluate_written_answer(
            client, model_name, request.skill, request.level, request.question,
            request.expected_answer, request.rubric, request.candidate_answer, request.max_marks,
        )
        return {"success": True, "evaluation": evaluation}
    except ValueError as error:
        print(f"Written evaluation validation failed: {error}")
        raise HTTPException(status_code=502, detail="Unable to evaluate the written answer")
    except Exception as error:
        print(f"Written evaluation failed: {type(error).__name__}: {error}")
        raise HTTPException(status_code=502, detail="Written answer evaluation failed")

@app.get("/")
def home():
    return {"message": "SkillBridge AI Service is running"}

@app.get("/health")
def health():
    return {"status": "ok", "service": "skillbridge-ai", "model_configured": client is not None}

@app.post("/api/ai/test")
async def test_ai(request: AIRequest):
    if client is None:
        raise HTTPException(status_code=503, detail="GROQ_API_KEY is not configured")
    try:
        response = await client.chat.completions.create(
            model=model_name,
            messages=[
                {"role": "system", "content": "You are SkillBridge AI, an assistant for skills, careers, and recruitment. Give clear, useful, concise answers."},
                {"role": "user", "content": request.prompt},
            ],
            temperature=0.3,
            max_completion_tokens=700,
        )
        return {"success": True, "model": model_name, "answer": response.choices[0].message.content or ""}
    except Exception as error:
        print(f"AI request failed: {type(error).__name__}: {error}")
        raise HTTPException(status_code=502, detail="The AI provider request failed. Check service logs.")
