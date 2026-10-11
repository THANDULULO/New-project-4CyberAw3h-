import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, ClipboardCheck, Clock, RotateCcw, ShieldCheck, XCircle } from "lucide-react";
import { JourneyBar } from "../../components/JourneyBar";
import { ModuleArtwork } from "../../components/ModuleArtwork";
import { ReviewTopicLinks } from "../../components/ReviewTopicLink";
import {
  type PlatformContentModule,
  type QuizAttempt,
  type QuizQuestion,
  type QuizResult,
  type TrainingAssignment,
  getAssignmentQuiz,
  markAssignmentContentViewed,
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
  const [contentViewed, setContentViewed] = useState(false);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [videoRewatched, setVideoRewatched] = useState(false);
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
    setContentViewed(response.contentViewed);
    quizStartedAtRef.current = Date.now();
  }

  useEffect(() => {
    refresh().catch((error: Error) => setNotice(error.message));
  }, [assignmentId, token]);

  async function unlockQuiz() {
    setIsUnlocking(true);
    setNotice("");

    try {
      const response = await markAssignmentContentViewed(token, assignmentId);
      setAssignment(response.assignment);
      setQuestions(response.questions);
      setPassScore(response.passScore);
      setContentViewed(true);
      quizStartedAtRef.current = Date.now();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to start the quiz.");
    } finally {
      setIsUnlocking(false);
    }
  }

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
      await refresh();
      setResult(response.result);
      setVideoRewatched(false);
      setNotice(
        response.result.passed
          ? "Quiz passed. Training assignment completed."
          : "Quiz recorded. Review the coaching cards, then retry when you are ready."
      );
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Quiz submission failed.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Adaptive Quiz"
        title={content?.title ?? assignment?.campaign.name ?? "Training Quiz"}
        description="Quiz scores and weak topics are recorded as risk signals for adaptive recommendations, reports, and campaign evidence."
      />

      <JourneyBar current="quiz" onNavigate={onNavigate} refreshKey={result?.passed} token={token} variant="compact" />

      {contentViewed ? (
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
      ) : null}

      {notice ? <div className="notice">{notice}</div> : null}

      {content ? (
        <section className="glass-panel quiz-module-brief">
          <ModuleArtwork module={content} size="preview" />
          <div>
            <span className="kicker">{content.topic}</span>
            <h2>{content.title}</h2>
            <div className="quiz-brief-meta">
              <span className="quiz-brief-tag">{content.difficulty}</span>
              {content.estimatedMinutes ? (
                <span className="quiz-brief-tag">
                  <Clock size={12} /> {content.estimatedMinutes} min read
                </span>
              ) : null}
            </div>
            {content.videoUrl ? (
              <video className="quiz-brief-video" controls src={content.videoUrl} />
            ) : null}
            <div className="quiz-brief-body">
              {content.body
                ? content.body
                    .split("\n\n")
                    .map((paragraph, index) => <p key={index}>{paragraph}</p>)
                : (
                  <p>
                    {content.summary ?? "Review this topic, then complete the quiz to create learning evidence for this assigned module."}
                  </p>
                )}
            </div>
            {!contentViewed ? (
              <button className="gradient-button" disabled={isUnlocking} onClick={unlockQuiz} type="button">
                {isUnlocking ? "Loading quiz..." : "I've read this — start the quiz"}
              </button>
            ) : null}
          </div>
        </section>
      ) : null}

      {contentViewed ? (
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
                {question.options.map((option) => {
                  const gradedQuestion = result?.questions.find((item) => item.id === question.id);
                  const optionState = getQuizOptionState({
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
            </article>
          ))}
        </div>

        <button
          className="gradient-button full-button"
          disabled={isSubmitting || questions.length === 0 || answeredCount < questions.length || Boolean(result)}
          onClick={submit}
          type="button"
        >
          {isSubmitting ? "Submitting..." : "Submit quiz"}
        </button>
        {result && !result.passed ? (
          <RetryGate
            content={content}
            onRetry={() => {
              setAnswers({});
              setResult(null);
              setVideoRewatched(false);
              setNotice("Review the lesson cues, then answer again.");
              quizStartedAtRef.current = Date.now();
            }}
            onVideoRewatched={() => setVideoRewatched(true)}
            videoRewatched={videoRewatched}
          />
        ) : result ? (
          <button
            className="secondary-action full-button"
            onClick={() => {
              setAnswers({});
              setResult(null);
              setNotice("Review the lesson cues, then answer again.");
              quizStartedAtRef.current = Date.now();
            }}
            type="button"
          >
            Retry quiz
          </button>
        ) : null}
      </section>
      ) : null}

      {result ? (
        <QuizResultPanel moduleTopic={content?.topic ?? null} onNavigate={onNavigate} result={result} />
      ) : null}
    </>
  );
}

// A failed attempt means retrying should mean something — this forces a
// real re-review of the topic's own content module before "Retry quiz"
// becomes clickable: the module's video if it has one (watched start to
// end, not just opened), or an explicit acknowledgment checkbox when the
// module has no video to show. Passing retries (someone replaying to
// improve their score) are left ungated — only a fail triggers this.
function RetryGate({
  content,
  onRetry,
  onVideoRewatched,
  videoRewatched
}: {
  content: PlatformContentModule | null | undefined;
  onRetry: () => void;
  onVideoRewatched: () => void;
  videoRewatched: boolean;
}) {
  const [acknowledged, setAcknowledged] = useState(false);
  const hasVideo = Boolean(content?.videoUrl);
  const canRetry = hasVideo ? videoRewatched : acknowledged;

  return (
    <div className="quiz-retry-gate">
      <span className="kicker">Before you retry</span>
      <h3>{hasVideo ? "Watch this again" : "Review the material again"}</h3>
      {hasVideo ? (
        <video className="quiz-brief-video" controls onEnded={onVideoRewatched} src={content!.videoUrl!} />
      ) : (
        <p className="panel-copy">
          {content?.summary ?? "Review the topic above, then confirm you're ready to try again."}
        </p>
      )}
      {!hasVideo ? (
        <label className="quiz-retry-ack">
          <input checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} type="checkbox" />
          <span>I've reviewed this topic again</span>
        </label>
      ) : null}
      <button className="secondary-action full-button" disabled={!canRetry} onClick={onRetry} type="button">
        {canRetry ? "Retry quiz" : hasVideo ? "Watch the full video to retry" : "Confirm review to retry"}
      </button>
    </div>
  );
}

function QuizResultPanel({
  result,
  moduleTopic,
  onNavigate
}: {
  result: QuizResult;
  moduleTopic: string | null;
  onNavigate: (path: string) => void;
}) {
  const missedQuestions = result.questions.filter((question) => !question.isCorrect);
  const microLessons = missedQuestions.reduce<Array<NonNullable<QuizResult["questions"][number]["microLesson"]> & { key: string; riskTag: string }>>(
    (lessons, question) => {
      if (!question.microLesson) return lessons;
      const key = `${question.riskTag}:${question.microLesson.title}`;
      if (lessons.some((lesson) => lesson.key === key)) return lessons;
      return [...lessons, { ...question.microLesson, key, riskTag: question.riskTag }];
    },
    []
  );

  return (
    <section className={result.passed ? "glass-panel result-panel passed" : "glass-panel result-panel failed"}>
      <div className="panel-heading">
        <div>
          <span className="kicker">{result.passed ? "Passed" : "More Practice Needed"}</span>
          <h2>{result.score}% score</h2>
        </div>
        {result.passed ? <CheckCircle2 size={24} /> : <AlertTriangle size={24} />}
      </div>

      {result.weakTopics.length ? (
        <p className="panel-copy">Adaptive signals captured: {result.weakTopics.join(", ")}.</p>
      ) : (
        <p className="panel-copy">No weak topic signals were captured in this attempt.</p>
      )}

      {!result.passed ? (
        <ReviewTopicLinks
          heading="Review the lessons first"
          onNavigate={onNavigate}
          topics={[moduleTopic, ...result.weakTopics]}
        />
      ) : null}

      <div className="quiz-feedback-list">
        {result.questions.map((question) => (
          <article className="quiz-feedback" key={question.id}>
            {question.isCorrect ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
            <div>
              <strong>{question.prompt}</strong>
              <div className="quiz-answer-comparison">
                <span>Your answer: {question.selectedOptionText || "No answer selected"}</span>
                {!question.isCorrect ? <span>Correct answer: {question.correctOptionText}</span> : null}
              </div>
              <p>{question.explanation}</p>
            </div>
          </article>
        ))}
      </div>

      {microLessons.length ? (
        <div className="quiz-remediation-grid">
          {microLessons.map((lesson) => (
              <article className="quiz-remediation-card" key={lesson.key}>
                <span>{lesson.riskTag}</span>
                <strong>{lesson.title}</strong>
                <p>{lesson.missedSignal}</p>
                <div>
                  {lesson.watchFor.map((signal) => (
                    <small key={signal}>{signal}</small>
                  ))}
                </div>
                <b>{lesson.safeAction}</b>
                <em>{lesson.nextPractice}</em>
              </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function getQuizOptionState({
  optionId,
  selectedOptionId,
  gradedQuestion
}: {
  optionId: string;
  selectedOptionId: string | undefined;
  gradedQuestion: QuizResult["questions"][number] | undefined;
}) {
  if (!gradedQuestion) return selectedOptionId === optionId ? "is-selected" : "";
  if (gradedQuestion.correctOptionId === optionId) return "is-correct";
  if (gradedQuestion.selectedOptionId === optionId && !gradedQuestion.isCorrect) return "is-incorrect";
  if (selectedOptionId === optionId) return "is-selected";
  return "";
}
