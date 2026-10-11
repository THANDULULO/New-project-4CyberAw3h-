import { useEffect, useMemo, useState } from "react";
import { ArrowRight, BookOpen, CheckCircle2, Link, Paperclip, ShieldCheck, Sparkles, Volume2, XCircle } from "lucide-react";
import { JourneyBar } from "../../components/JourneyBar";
import {
  type BaselineExistingResult,
  type BaselineQuestion,
  type BaselineQuestionResult,
  type Journey,
  getBaseline,
  getJourney,
  submitBaseline
} from "../../lib/api";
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
  const [activeIndex, setActiveIndex] = useState(0);
  const [result, setResult] = useState<BaselineSubmitResult | null>(null);
  const [existingResult, setExistingResult] = useState<BaselineExistingResult | null>(null);
  const [notice, setNotice] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [journey, setJourney] = useState<Journey | null>(null);

  const activeQuestion = questions[activeIndex] ?? null;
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

  // Once the baseline is scored, ask for the learner's path so the result
  // screen can rank the five topics and say where to go next.
  useEffect(() => {
    if (!result) return;
    getJourney(token)
      .then(setJourney)
      .catch(() => setJourney(null));
  }, [result, token]);

  function playPrompt() {
    if (!activeQuestion || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(activeQuestion.prompt);
    utterance.rate = 0.92;
    window.speechSynthesis.speak(utterance);
  }

  async function selectOption(questionId: string, optionId: string) {
    if (isSubmitting) return;

    const nextAnswers = { ...answers, [questionId]: optionId };
    setAnswers(nextAnswers);

    const isLastQuestion = activeIndex === questions.length - 1;

    if (!isLastQuestion) {
      setActiveIndex((current) => current + 1);
      return;
    }

    setIsSubmitting(true);
    setNotice("");

    try {
      const response = await submitBaseline(token, nextAnswers);
      setResult(response);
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
          <JourneyBar current="baseline" onNavigate={onNavigate} token={token} variant="compact" />
          <button className="secondary-action full-button" onClick={() => onNavigate("/app/dashboard")} type="button">
            Back to dashboard
          </button>
        </section>
      ) : null}

      {!isLoading && !existingResult && !result && activeQuestion ? (
        <div className="baseline-scenario-pane">
          <div className="sim-email-full">
            <div className="sim-email-toolbar">
              <button className="secondary-action compact" type="button" onClick={playPrompt}>
                <Volume2 size={14} /> Listen
              </button>
              <span className="sim-topic-tag">{activeQuestion.topic}</span>
            </div>

            <div className="sim-run-banner">
              <div className="sim-run-banner-left">
                <div>
                  <strong>Baseline Awareness Check</strong>
                  <span>Question {activeIndex + 1} of {questions.length}</span>
                </div>
              </div>
              <div className="sim-run-stages">
                {questions.map((question, index) => (
                  <span
                    key={question.id}
                    className={[
                      "sim-run-stage-pip",
                      answers[question.id] ? "is-done" : "",
                      index === activeIndex ? "is-active" : ""
                    ].filter(Boolean).join(" ")}
                  >
                    {answers[question.id] ? <CheckCircle2 size={12} /> : <span>{index + 1}</span>}
                  </span>
                ))}
              </div>
              <span className="sim-run-progress-label">{answeredCount} / {questions.length} answered</span>
            </div>

            <div className="sim-email-envelope">
              <h2 className="sim-email-subject-line">{activeQuestion.prompt}</h2>
              <div className="sim-email-body">
                {scenarioCue(activeQuestion) === "link" ? (
                  <div className="sim-fake-link">
                    <Link size={14} />
                    <span>{fakeLinkFor(activeQuestion)}</span>
                  </div>
                ) : null}
                {scenarioCue(activeQuestion) === "attachment" ? (
                  <div className="sim-fake-attachment">
                    <Paperclip size={14} />
                    <span>{fakeAttachmentFor(activeQuestion)}</span>
                    <small>284 KB</small>
                  </div>
                ) : null}
                <p className="sim-email-footer-copy">
                  Choose the response that best matches what you'd actually do.
                </p>
              </div>
            </div>

            <div className="sim-action-panel">
              <p className="sim-action-label">WHAT DO YOU DO?</p>
              <div className="sim-action-grid">
                {activeQuestion.options.map((option) => (
                  <button
                    className="sim-action-btn"
                    disabled={isSubmitting}
                    key={option.id}
                    onClick={() => void selectOption(activeQuestion.id, option.id)}
                    type="button"
                  >
                    <strong>{option.text}</strong>
                  </button>
                ))}
              </div>
              {isSubmitting ? <p className="sim-email-footer-copy">Submitting your baseline...</p> : null}
            </div>
          </div>
        </div>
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
          <p className="panel-copy">
            You answered {result.correctCount} of {result.totalQuestions} correctly — starting risk score{" "}
            {result.overallRisk}/100.
          </p>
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

          <div className="sim-red-flags-list">
            {result.questionResults
              .filter((question) => !question.isCorrect)
              .map((question) => (
                <div className="sim-red-flag" key={question.id}>
                  <XCircle size={14} />
                  <div>
                    <strong>{question.topic}</strong>
                    <span>{question.explanation}</span>
                  </div>
                </div>
              ))}
          </div>

          {journey ? (
            <>
              <span className="kicker">Your five core topics</span>
              <ul className="journey-topic-list">
                {journey.topics.map((topic) => (
                  <li
                    className={
                      topic.key === journey.recommendedTopicKey
                        ? "journey-topic-item is-recommended"
                        : "journey-topic-item"
                    }
                    key={topic.key}
                  >
                    <div>
                      <strong>
                        {topic.label}
                        {topic.key === journey.recommendedTopicKey ? (
                          <>
                            {" "}
                            <span className="learn-recommended-badge">
                              <Sparkles size={11} /> Start here
                            </span>
                          </>
                        ) : null}
                      </strong>
                      <small>
                        {topic.riskScore === null
                          ? topic.description
                          : topic.needsWork
                            ? `Needs work - risk ${topic.riskScore}/100`
                            : `Looking good - risk ${topic.riskScore}/100`}
                      </small>
                    </div>
                    <button className="review-topic-link" onClick={() => onNavigate(topic.learnPath)} type="button">
                      <BookOpen size={14} />
                      <span>Review lessons</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : null}

          {(() => {
            const next = journey?.stages.find((stage) => stage.id === journey.nextStage) ?? null;
            return next ? (
              <button className="gradient-button full-button" onClick={() => onNavigate(next.path)} type="button">
                Next: {next.label} <ArrowRight size={16} />
              </button>
            ) : null;
          })()}
          <button
            className={journey?.nextStage ? "secondary-action full-button" : "gradient-button full-button"}
            onClick={() => onNavigate("/app/dashboard")}
            type="button"
          >
            Continue to dashboard
          </button>
        </section>
      ) : null}
    </>
  );
}

function questionText(question: BaselineQuestion) {
  return `${question.prompt} ${question.options.map((option) => option.text).join(" ")}`.toLowerCase();
}

function scenarioCue(question: BaselineQuestion): "link" | "attachment" | null {
  const text = questionText(question);
  if (text.includes("attachment")) return "attachment";
  if (text.includes("link") || text.includes("click") || text.includes("http") || text.includes("domain")) {
    return "link";
  }
  return null;
}

function fakeLinkFor(question: BaselineQuestion) {
  const topic = question.topic.toLowerCase();
  if (topic.includes("password")) return "secure-portal-login.account-verify-now.net/reset?token=a8f3k2m";
  if (topic.includes("reporting") || topic.includes("phishing")) {
    return "secure-portal-login.it-helpdesk.net/verify?token=a8f3k2m";
  }
  return "account-update.secure-verify-link.com/confirm?token=a8f3k2m";
}

function fakeAttachmentFor(question: BaselineQuestion) {
  const topic = question.topic.toLowerCase();
  if (topic.includes("phishing")) return "Invoice_Payment_Confirmation.pdf";
  if (topic.includes("data")) return "Sensitive_Records_Export.xlsx";
  return "Account_Verification.pdf";
}
