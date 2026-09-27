import { type FormEvent, useEffect, useMemo, useState } from "react";
import { Bug, HelpCircle, Lightbulb, MessageSquareWarning, Search, Send, ShieldQuestion } from "lucide-react";
import { type FaqEntry, getFaqs, submitFeedback } from "../../lib/api";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";

export function FaqFeedbackPage({ token }: { token: string }) {
  const [faqs, setFaqs] = useState<FaqEntry[]>([]);
  const [query, setQuery] = useState("");
  const [activeTopic, setActiveTopic] = useState("all");
  const [form, setForm] = useState({
    category: "CONTENT_FEEDBACK",
    subject: "",
    message: ""
  });
  const [notice, setNotice] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    getFaqs(token)
      .then((response) => setFaqs(response.faqs))
      .catch((error: Error) => setNotice(error.message));
  }, [token]);

  const topics = useMemo(
    () => Array.from(new Set(faqs.map((faq) => faq.topic ?? "General"))),
    [faqs]
  );
  const filteredFaqs = useMemo(
    () =>
      faqs.filter((faq) => {
        const matchesTopic = activeTopic === "all" || (faq.topic ?? "General") === activeTopic;
        const haystack = `${faq.question} ${faq.answer} ${faq.topic ?? ""}`.toLowerCase();
        return matchesTopic && haystack.includes(query.trim().toLowerCase());
      }),
    [activeTopic, faqs, query]
  );
  const messageLength = form.message.trim().length;
  const canSubmit = form.subject.trim().length >= 3 && messageLength >= 10;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit) {
      setNotice("Add a subject and a clearer message before submitting.");
      return;
    }

    setNotice("");
    setIsSubmitting(true);

    try {
      await submitFeedback(token, form);
      setForm({ category: "CONTENT_FEEDBACK", subject: "", message: "" });
      setNotice("Feedback submitted. Your workspace team can review it in the support queue.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to submit this feedback right now.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="FAQ and Feedback"
        title="Get help and improve CyberAw3h"
        description="Find answers, report confusing content, submit support issues, and suggest new cyber topics."
      />
      {notice ? <div className="notice">{notice}</div> : null}

      <section className="metric-grid">
        <MetricCard label="FAQ Articles" value={faqs.length.toString()} icon={HelpCircle} tone="cyan" />
        <MetricCard label="Topics" value={topics.length.toString()} icon={ShieldQuestion} tone="green" />
        <MetricCard label="Support Type" value={formatCategoryLabel(form.category)} icon={MessageSquareWarning} tone="violet" />
        <MetricCard label="Message" value={`${messageLength}`} icon={Send} tone="blue" />
      </section>

      <section className="content-grid">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Frequently Asked</span>
              <h2>Knowledge base</h2>
            </div>
            <HelpCircle size={22} />
          </div>
          <div className="faq-search-row">
            <Search size={18} />
            <input
              placeholder="Search help articles"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div className="section-toolbar">
            <button
              className={activeTopic === "all" ? "is-active" : ""}
              onClick={() => setActiveTopic("all")}
              type="button"
            >
              All
            </button>
            {topics.map((topic) => (
              <button
                className={activeTopic === topic ? "is-active" : ""}
                key={topic}
                onClick={() => setActiveTopic(topic)}
                type="button"
              >
                {topic}
              </button>
            ))}
          </div>
          <div className="task-list">
            {filteredFaqs.map((faq) => (
              <div className="task-row" key={faq.id}>
                <Search size={18} />
                <div>
                  <strong>{faq.question}</strong>
                  <span>{faq.answer}</span>
                </div>
              </div>
            ))}
            {filteredFaqs.length === 0 ? (
              <div className="empty-state">
                <HelpCircle size={24} />
                <strong>No matching articles</strong>
                <span>Send the support note and the workspace team can turn it into a future FAQ.</span>
              </div>
            ) : null}
          </div>
        </article>

        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Feedback</span>
              <h2>Send a note</h2>
            </div>
            <Send size={22} />
          </div>
          <form className="form-stack" onSubmit={submit}>
            <select
              value={form.category}
              onChange={(event) => setForm({ ...form, category: event.target.value })}
            >
              <option value="CONTENT_FEEDBACK">Content feedback</option>
              <option value="SUPPORT">Support request</option>
              <option value="TOPIC_SUGGESTION">Topic suggestion</option>
              <option value="BUG_REPORT">Bug report</option>
            </select>
            <input
              placeholder="Subject"
              value={form.subject}
              onChange={(event) => setForm({ ...form, subject: event.target.value })}
            />
            <textarea
              placeholder="Describe what you need help with or what should improve."
              value={form.message}
              onChange={(event) => setForm({ ...form, message: event.target.value })}
            />
            <div className="form-assist-row">
              <span>{messageLength} characters</span>
              <span>{canSubmit ? "Ready" : "Needs more detail"}</span>
            </div>
            <button
              aria-busy={isSubmitting}
              className="gradient-button"
              disabled={!canSubmit || isSubmitting}
              type="submit"
            >
              {isSubmitting ? "Submitting Feedback..." : "Submit Feedback"}
            </button>
          </form>
        </article>
      </section>

      <section className="content-grid stack-section">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Support Triage</span>
              <h2>What your message becomes</h2>
            </div>
            <MessageSquareWarning size={22} />
          </div>
          <div className="timeline-list horizontal">
            <div className="timeline-item">
              <Bug size={16} />
              <strong>Bug reports</strong>
              <span>Routed as product defects with reproduction context.</span>
            </div>
            <div className="timeline-item">
              <Lightbulb size={16} />
              <strong>Topic suggestions</strong>
              <span>Reviewed as future module and simulation ideas.</span>
            </div>
            <div className="timeline-item">
              <HelpCircle size={16} />
              <strong>Support requests</strong>
              <span>Used by workspace teams to spot repeated learner friction.</span>
            </div>
          </div>
        </article>
      </section>
    </>
  );
}

function formatCategoryLabel(category: string) {
  return category
    .split("_")
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(" ");
}
