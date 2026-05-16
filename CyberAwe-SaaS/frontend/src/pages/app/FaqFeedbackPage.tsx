import { type FormEvent, useEffect, useState } from "react";
import { HelpCircle, Search, Send } from "lucide-react";
import { type FaqEntry, getFaqs, submitFeedback } from "../../lib/api";
import { PageHeader } from "../shared/PageHeader";

export function FaqFeedbackPage({ token }: { token: string }) {
  const [faqs, setFaqs] = useState<FaqEntry[]>([]);
  const [form, setForm] = useState({
    category: "CONTENT_FEEDBACK",
    subject: "",
    message: ""
  });
  const [notice, setNotice] = useState("");

  useEffect(() => {
    getFaqs(token)
      .then((response) => setFaqs(response.faqs))
      .catch((error: Error) => setNotice(error.message));
  }, [token]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    await submitFeedback(token, form);
    setForm({ category: "CONTENT_FEEDBACK", subject: "", message: "" });
    setNotice("Feedback submitted. Your institution team can review it in the support queue.");
  }

  return (
    <>
      <PageHeader
        eyebrow="FAQ and Feedback"
        title="Get help and improve CyberAw3h"
        description="Find answers, report confusing content, submit support issues, and suggest new cyber topics."
      />
      {notice ? <div className="notice">{notice}</div> : null}
      <section className="content-grid">
        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Frequently Asked</span>
              <h2>Quick answers</h2>
            </div>
            <HelpCircle size={22} />
          </div>
          <div className="task-list">
            {faqs.map((faq) => (
              <div className="task-row" key={faq.id}>
                <Search size={18} />
                <div>
                  <strong>{faq.question}</strong>
                  <span>{faq.answer}</span>
                </div>
              </div>
            ))}
          </div>
        </article>
        <article className="glass-panel">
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
            <button className="gradient-button" type="submit">
              Submit Feedback
            </button>
          </form>
        </article>
      </section>
    </>
  );
}
