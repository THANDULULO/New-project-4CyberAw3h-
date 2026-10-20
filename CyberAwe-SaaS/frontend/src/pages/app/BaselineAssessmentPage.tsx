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
  onNavigate,
  onCompleted
}: {
  token: string;
  onNavigate: (path: string) => void;
  // Called once the baseline is saved, so the app stops treating the learner as new.
  onCompleted?: () => void;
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
  const [started, setStarted] = useState(false);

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

  // Load the learner's path on arrival (the intro says which steps aren't set up
  // yet) and again once the baseline is scored (the result ranks the five topics).
  useEffect(() => {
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
      // Deliberately not calling onCompleted() here: it refreshes the whole
      // app session, which changes session.user.defaultRoute away from
      // "/app/baseline" — and with this page still depending on `token`
      // (itself session.accessToken) in its effects, a session refresh that
      // happens to rotate the access token re-triggers the baseline/journey
      // fetches while the results are showing, racing the results right off
      // the screen before the learner can read them. Called instead from the
      // two exit buttons below, once the learner is actually done looking.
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
          <button
            className="secondary-action full-button"
            onClick={() => {
              // Reaching this panel at all means the session's defaultRoute
              // is stale (still pointing here even though the baseline is
              // actually done server-side) — refresh it now so the next
              // navigation anywhere doesn't bounce back to this page again.
              onCompleted?.();
              onNavigate("/app/dashboard");
            }}
            type="button"
          >
            Back to dashboard
          </button>
        </section>
      ) : null}

      {!isLoading && !existingResult && !result && activeQuestion && !started ? (
        <section className="glass-panel welcome-intro">
          <div className="panel-heading">
            <div>
              <span className="kicker">Welcome</span>
              <h2>Here's your path</h2>
            </div>
            <ShieldCheck size={24} />
          </div>
          <JourneyBar current="baseline" onNavigate={onNavigate} token={token} variant="compact" />
          <p className="panel-copy">Stuck on a topic? Every step has a Review link to its lesson.</p>
          <button className="gradient-button full-button" onClick={() => setStarted(true)} type="button">
            Start baseline <ArrowRight size={16} />
          </button>
        </section>
      ) : null}

      {!isLoading && !existingResult && !result && activeQuestion && started ? (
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
              <span className="kicker">Baseline done</span>
              <h2>
                {result.correctCount} of {result.totalQuestions} correct
              </h2>
            </div>
            <ShieldCheck size={24} />
          </div>
          <p className="panel-copy">Overall: {describeRisk(result.overallRisk)}.</p>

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
                            ? `Needs work - ${describeRisk(topic.riskScore)}`
                            : `Looking good - ${describeRisk(topic.riskScore)}`}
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

          {result.questionResults.some((question) => !question.isCorrect) ? (
            <details className="result-more">
              <summary>
                See what you missed ({result.questionResults.filter((question) => !question.isCorrect).length})
              </summary>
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
            </details>
          ) : null}

          {(() => {
            const next = journey?.stages.find((stage) => stage.id === journey.nextStage) ?? null;
            if (!next) return null;
            // "Next: eLearning" names a category; naming the actual
            // recommended topic too means the destination explains itself
            // before they even click.
            const recommendedTopicLabel =
              next.id === "elearning"
                ? journey?.topics.find((topic) => topic.key === journey.recommendedTopicKey)?.label
                : null;
            return (
              <button
                className="gradient-button full-button"
                onClick={() => {
                  onCompleted?.();
                  onNavigate(next.path);
                }}
                type="button"
              >
                Next: {next.label}
                {recommendedTopicLabel ? ` — ${recommendedTopicLabel}` : ""} <ArrowRight size={16} />
              </button>
            );
          })()}
          <button
            className={journey?.nextStage ? "link-button centered" : "gradient-button full-button"}
            onClick={() => {
              onCompleted?.();
              onNavigate("/app/dashboard");
            }}
            type="button"
          >
            {journey?.nextStage ? "Skip to dashboard instead" : "Continue to dashboard"}
          </button>
        </section>
      ) : null}
    </>
  );
}

// Plain words instead of a score. Same cutoffs as the Overview's risk card.
function describeRisk(score: number) {
  if (score < 30) return "low risk";
  if (score < 60) return "medium risk";
  return "high risk";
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
