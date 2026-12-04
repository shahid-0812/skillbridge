
import json
from groq import AsyncGroq


async def generate_assessment(
    client: AsyncGroq,
    model_name: str,
    skill: str,
    difficulty: str = "Beginner",
    generation_seed: str = "default",
    competencies: list[dict] | None = None,
    candidate_context: dict | None = None,
    assessment_preferences: dict | None = None,
    previous_assessment_fingerprints: list[str] | None = None,
) -> dict:
    """Generate MCQ assessment questions for HR review."""

    competencies = competencies or [
        {"name": "Core Concepts"},
        {"name": "Practical Application"},
        {"name": "Problem Solving"},
    ]

    candidate_context = candidate_context or {}
    assessment_preferences = assessment_preferences or {}
    previous_assessment_fingerprints = (
        previous_assessment_fingerprints or []
    )

    prompt_data = {
        "skill": skill,
        "difficulty": difficulty,
        "competencies": competencies,
        "candidate_context": candidate_context,
        "preferences": assessment_preferences,
        "previous_assessment_fingerprints": (
            previous_assessment_fingerprints
        ),
        "generation_seed": generation_seed,
    }

    prompt = f"""
You are SkillBridge's technical assessment question generator.

Generate exactly 10 multiple-choice questions using the input below.

INPUT:
{json.dumps(prompt_data, ensure_ascii=False)}

RULES:
1. Questions must assess the specified skill at the requested difficulty.
2. Cover the supplied competencies where practical.
3. Prefer practical, real-world scenarios when requested.
4. Each question must have exactly four options: A, B, C, D.
5. Exactly one option must be correct.
6. Do not create ambiguous questions or duplicate questions.
7. Do not include explanations that reveal answers to candidates.
8. Every question is worth 1 mark.
9. Return valid JSON only. Do not use Markdown fences.
10. Use this exact structure:
{{
  "skill": "skill name",
  "difficulty": "difficulty",
  "questions": [
    {{
      "question_text": "Question text",
      "question_type": "MCQ",
      "option_a": "Option A",
      "option_b": "Option B",
      "option_c": "Option C",
      "option_d": "Option D",
      "correct_option": "A",
      "marks": 1,
      "question_order": 1
    }}
  ]
}}
"""

    response = await client.chat.completions.create(
        model=model_name,
        messages=[
            {
                "role": "system",
                "content": (
                    "You generate accurate technical assessments. "
                    "Return valid JSON matching the requested schema. "
                    "Never reveal answers outside correct_option."
                ),
            },
            {"role": "user", "content": prompt},
        ],
        temperature=0.3,
        max_completion_tokens=5000,
    )

    answer = response.choices[0].message.content

    if not answer or not answer.strip():
        raise ValueError("The AI returned an empty assessment.")

    try:
        result = json.loads(answer)
    except json.JSONDecodeError as error:
        raise ValueError(
            "The AI returned invalid JSON for the assessment."
        ) from error

    questions = result.get("questions")

    if not isinstance(questions, list) or len(questions) != 10:
        raise ValueError(
            "The AI did not return exactly 10 questions."
        )

    required_fields = [
        "question_text",
        "option_a",
        "option_b",
        "option_c",
        "option_d",
        "correct_option",
        "marks",
        "question_order",
    ]

    for index, question in enumerate(questions, start=1):
        if not isinstance(question, dict):
            raise ValueError(f"Question {index} is invalid.")

        for field in required_fields:
            if field not in question or question[field] is None:
                raise ValueError(
                    f"Question {index} is missing {field}."
                )

        if question["correct_option"] not in ["A", "B", "C", "D"]:
            raise ValueError(
                f"Question {index} has an invalid correct option."
            )

        question["question_type"] = "MCQ"
        question["marks"] = 1
        question["question_order"] = index

    return {
        "skill": skill,
        "difficulty": difficulty,
        "questions": questions,
    }
