import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, ClipboardCheck, RotateCcw, ShieldCheck, XCircle } from "lucide-react";
import { ModuleArtwork } from "../../components/ModuleArtwork";
import {
  type QuizAttempt,
  type QuizQuestion,
  type QuizResult,
  type TrainingAssignment,
  getAssignmentQuiz,
  submitAssignmentQuiz
} from "../../lib/api";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";

export function QuizPage({
  assignmentId,
  token,
  onNavigate
}: {
  assignmentId: string;
  token: string;
  onNavigate: (path: string) => void;
}) {
  const [assignment, setAssignment] = useState<TrainingAssignment | null>(null);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [passScore, setPassScore] = useState(70);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [notice, setNotice] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const quizStartedAtRef = useRef(Date.now());

  const answeredCount = useMemo(
    () => questions.filter((question) => answers[question.id]).length,
    [answers, questions]
  );
  const latestAttempt = attempts[0];
  const content = assignment?.campaign.contentModule;

  async function refresh() {
    const response = await getAssignmentQuiz(token, assignmentId);
    setAssignment(response.assignment);
    setQuestions(response.questions);
    setAttempts(response.attempts);
    setPassScore(response.passScore);
    quizStartedAtRef.current = Date.now();
  }

  useEffect(() => {
    refresh().catch((error: Error) => setNotice(error.message));
  }, [assignmentId, token]);

  async function submit() {
    if (answeredCount < questions.length) {
      setNotice("Answer every question before submitting the quiz.");
      return;
    }

    setIsSubmitting(true);
    setNotice("");

    try {
      const durationSeconds = Math.max(1, Math.round((Date.now() - quizStartedAtRef.current) / 1000));
      const response = await submitAssignmentQuiz(token, assignmentId, answers, { durationSeconds });
      setAssignment(response.assignment);
      setResult(response.result);
      await refresh();
      setNotice(
        response.result.passed
          ? "Quiz passed. Training assignment completed."
          : "Quiz recorded. Review the feedback and try again."
      );
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Quiz submission failed.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function retakeQuiz() {
    setResult(null);
    setAnswers({});
    setNotice("");
    quizStartedAtRef.current = Date.now();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <>
      <PageHeader
        eyebrow="Adaptive Quiz"
        title={content?.title ?? assignment?.campaign.name ?? "Training Quiz"}
        description="Quiz scores and weak topics are recorded as risk signals for adaptive recommendations, reports, and campaign evidence."
      />

      <section className="metric-grid">
        <MetricCard label="Questions" value={questions.length.toString()} icon={ClipboardCheck} tone="cyan" />
        <MetricCard label="Answered" value={`${answeredCount}/${questions.length}`} icon={CheckCircle2} tone="green" />
        <MetricCard label="Pass Mark" value={`${passScore}%`} icon={ShieldCheck} tone="blue" />
        <MetricCard
          label="Latest Score"
          value={latestAttempt ? `${latestAttempt.score}%` : "None"}
          icon={RotateCcw}
          tone="violet"
        />
      </section>

      {notice ? <div className="notice">{notice}</div> : null}

      {content ? (
        <section className="glass-panel quiz-module-brief">
          <ModuleArtwork module={content} size="preview" />
          <div>
            <span className="kicker">{content.topic}</span>
            <h2>{content.title}</h2>
            <p>{content.summary ?? "Complete the quiz to create learning evidence for this assigned module."}</p>
          </div>
        </section>
      ) : null}

      <section className="glass-panel quiz-panel">
        <div className="panel-heading">
          <div>
            <span className="kicker">{content?.topic ?? "CyberAw3h"}</span>
            <h2>Scenario assessment</h2>
          </div>
          <button className="link-button" onClick={() => onNavigate("/app/training")} type="button">
            Back to training
          </button>
        </div>

        <div className="quiz-question-list">
          {questions.map((question, index) => (
            <article className="quiz-question" key={question.id}>
              <div className="quiz-question-header">
                <span>Question {index + 1}</span>
                <strong>{question.riskTag}</strong>
              </div>
              <h3>{question.prompt}</h3>
              <div className="quiz-options">
                {question.options.map((option) => (
                  <label
                    className={answers[question.id] === option.id ? "quiz-option is-selected" : "quiz-option"}
                    key={option.id}
                  >
                    <input
                      checked={answers[question.id] === option.id}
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
                ))}
              </div>
            </article>
          ))}
        </div>

        <button className="gradient-button full-button" disabled={isSubmitting || questions.length === 0} onClick={submit} type="button">
          {isSubmitting ? "Submitting..." : "Submit quiz"}
        </button>
      </section>

      {result ? <QuizResultPanel onRetake={retakeQuiz} questions={questions} result={result} /> : null}
    </>
  );
}

function QuizResultPanel({
  result,
  questions,
  onRetake
}: {
  result: QuizResult;
  questions: QuizQuestion[];
  onRetake: () => void;
}) {
  return (
    <section className={result.passed ? "glass-panel result-panel passed" : "glass-panel result-panel failed"}>
      <div className="panel-heading">
        <div>
          <span className="kicker">{result.passed ? "Passed" : "More Practice Needed"}</span>
          <h2>{result.score}% — {result.correctAnswers}/{result.totalQuestions} correct</h2>
        </div>
        {result.passed ? <CheckCircle2 size={24} /> : <AlertTriangle size={24} />}
      </div>

      {result.weakTopics.length > 0 ? (
        <p className="panel-copy">Weak areas flagged: {result.weakTopics.join(", ")}. These feed your adaptive risk model.</p>
      ) : (
        <p className="panel-copy">No weak topic signals captured. Strong performance across all areas.</p>
      )}

      {!result.passed ? (
        <button className="gradient-button" onClick={onRetake} type="button">
          <RotateCcw size={16} />
          Retake Quiz
        </button>
      ) : null}

      <div className="quiz-feedback-list">
        {result.questions.map((question) => {
          const original = questions.find((q) => q.id === question.id);
          const correctOption = original?.options.find((opt) => opt.id === question.correctOptionId);
          const selectedOption = original?.options.find((opt) => opt.id === question.selectedOptionId);

          return (
            <article className="quiz-feedback" key={question.id}>
              {question.isCorrect ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
              <div>
                <strong>{question.prompt}</strong>
                {!question.isCorrect && selectedOption ? (
                  <p className="quiz-wrong-answer">Your answer: {selectedOption.text}</p>
                ) : null}
                {!question.isCorrect && correctOption ? (
                  <p className="quiz-correct-answer">Correct answer: {correctOption.text}</p>
                ) : null}
                <p>{question.explanation}</p>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
