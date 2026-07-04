import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ClipboardCheck, Gauge, ShieldCheck } from "lucide-react";
import {
  type BaselineExistingResult,
  type BaselineQuestion,
  type BaselineQuestionResult,
  getBaseline,
  submitBaseline
} from "../../lib/api";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";

type BaselineSubmitResult = {
  overallRisk: number;
  recommendedTopics: string[];
  questionResults: BaselineQuestionResult[];
  correctCount: number;
  totalQuestions: number;
};

export function BaselineAssessmentPage({
  token,
  onNavigate
}: {
  token: string;
  onNavigate: (path: string) => void;
}) {
  const [questions, setQuestions] = useState<BaselineQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<BaselineSubmitResult | null>(null);
  const [existingResult, setExistingResult] = useState<BaselineExistingResult | null>(null);
  const [notice, setNotice] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const answeredCount = useMemo(
    () => questions.filter((question) => answers[question.id]).length,
    [answers, questions]
  );

  useEffect(() => {
    getBaseline(token)
      .then((response) => {
        setQuestions(response.questions);
        setExistingResult(response.alreadyCompleted ? response.existingResult : null);
      })
      .catch((error: Error) => setNotice(error.message))
      .finally(() => setIsLoading(false));
  }, [token]);

  async function submit() {
    if (answeredCount < questions.length) {
      setNotice("Answer every question before submitting.");
      return;
    }

    setIsSubmitting(true);
    setNotice("");

    try {
      const response = await submitBaseline(token, answers);
      setResult(response);
      setNotice("Baseline recorded. Your dashboard and training path will now adapt to these results.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to submit the baseline assessment.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Getting Started"
        title="Baseline Awareness Check"
        description="A quick, no-pressure set of scenarios so CyberAw3h can personalize your training path from day one. There's no passing grade here - it just helps us focus on what matters for you."
      />

      {!existingResult || result ? (
        <section className="metric-grid">
          <MetricCard label="Questions" value={questions.length.toString()} icon={ClipboardCheck} tone="cyan" />
          <MetricCard label="Answered" value={`${answeredCount}/${questions.length}`} icon={CheckCircle2} tone="green" />
          {result ? (
            <>
              <MetricCard label="Correct" value={`${result.correctCount}/${result.totalQuestions}`} icon={ShieldCheck} tone="blue" />
              <MetricCard label="Starting Risk" value={`${result.overallRisk}/100`} icon={Gauge} tone="violet" />
            </>
          ) : null}
        </section>
      ) : null}

      {notice ? <div className="notice">{notice}</div> : null}
      {isLoading ? <div className="notice">Loading your baseline questions...</div> : null}

      {!isLoading && existingResult && !result ? (
        <section className="glass-panel result-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Already completed</span>
              <h2>Your baseline is on file</h2>
            </div>
            <ShieldCheck size={24} />
          </div>
          <p className="panel-copy">
            You completed the baseline check on {new Date(existingResult.createdAt).toLocaleDateString("en")} with a
            starting risk score of {Math.max(0, 100 - existingResult.score)}/100. The baseline is a one-time check —
            your dashboard and training path now adapt based on your ongoing quiz, game, and simulation activity
            instead.
          </p>
          <button className="secondary-action full-button" onClick={() => onNavigate("/app/dashboard")} type="button">
            Back to dashboard
          </button>
        </section>
      ) : null}

      {!isLoading && !existingResult && questions.length ? (
        <section className="glass-panel quiz-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">CyberAw3h</span>
              <h2>Quick scenario check</h2>
            </div>
            <button className="link-button" onClick={() => onNavigate("/app/dashboard")} type="button">
              Back to dashboard
            </button>
          </div>

          <div className="quiz-question-list">
            {questions.map((question, index) => (
              <article className="quiz-question" key={question.id}>
                <div className="quiz-question-header">
                  <span>Question {index + 1}</span>
                  <strong>{question.topic}</strong>
                </div>
                <h3>{question.prompt}</h3>
                <div className="quiz-options">
                  {question.options.map((option) => {
                    const gradedQuestion = result?.questionResults.find((item) => item.id === question.id);
                    const optionState = getBaselineOptionState({
                      optionId: option.id,
                      selectedOptionId: answers[question.id],
                      gradedQuestion
                    });

                    return (
                      <label
                        className={["quiz-option", optionState].filter(Boolean).join(" ")}
                        key={option.id}
                      >
                        <input
                          checked={answers[question.id] === option.id}
                          disabled={Boolean(result)}
                          name={question.id}
                          onChange={() =>
                            setAnswers((current) => ({
                              ...current,
                              [question.id]: option.id
                            }))
                          }
                          type="radio"
                        />
                        <span>{option.text}</span>
                      </label>
                    );
                  })}
                </div>
                {result?.questionResults.find((item) => item.id === question.id && !item.isCorrect) ? (
                  <p className="quiz-feedback">
                    {result.questionResults.find((item) => item.id === question.id)?.explanation}
                  </p>
                ) : null}
              </article>
            ))}
          </div>

          {!result ? (
            <button
              className="gradient-button full-button"
              disabled={isSubmitting || questions.length === 0 || answeredCount < questions.length}
              onClick={submit}
              type="button"
            >
              {isSubmitting ? "Submitting..." : "Submit baseline"}
            </button>
          ) : (
            <button className="secondary-action full-button" onClick={() => onNavigate("/app/dashboard")} type="button">
              Continue to dashboard
            </button>
          )}
        </section>
      ) : null}

      {result ? (
        <section className="glass-panel result-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Path personalized</span>
              <h2>Where to focus first</h2>
            </div>
            <ShieldCheck size={24} />
          </div>
          {result.recommendedTopics.length ? (
            <p className="panel-copy">
              Based on your answers, CyberAw3h will prioritize: {result.recommendedTopics.join(", ")}.
            </p>
          ) : (
            <p className="panel-copy">
              Strong start across every topic. CyberAw3h will keep watching your quiz, game, and simulation
              activity to fine-tune recommendations from here.
            </p>
          )}
        </section>
      ) : null}
    </>
  );
}

function getBaselineOptionState({
  optionId,
  selectedOptionId,
  gradedQuestion
}: {
  optionId: string;
  selectedOptionId: string | undefined;
  gradedQuestion: BaselineQuestionResult | undefined;
}) {
  if (!gradedQuestion) return selectedOptionId === optionId ? "is-selected" : "";
  if (gradedQuestion.correctOptionId === optionId) return "is-correct";
  if (gradedQuestion.selectedOptionId === optionId && !gradedQuestion.isCorrect) return "is-incorrect";
  if (selectedOptionId === optionId) return "is-selected";
  return "";
}
