import { HelpCircle, Search, Send } from "lucide-react";
import { PageHeader } from "../shared/PageHeader";

export function FaqFeedbackPage() {
  return (
    <>
      <PageHeader
        eyebrow="FAQ and Feedback"
        title="Get help and improve CyberAw3h"
        description="Users can find answers, report confusing content, submit support issues, and suggest new cyber topics."
      />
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
            {[
              ["Why do I need to sign in?", "CyberAw3h records personal progress and risk signals, so institutional authentication protects your data."],
              ["What are Cyber Chips?", "Cyber Chips are the game life system used when attempting awareness stages."],
              ["Who sees my results?", "Authorized tenant roles can view the reporting level they are allowed to manage."]
            ].map(([question, answer]) => (
              <div className="task-row" key={question}>
                <Search size={18} />
                <div>
                  <strong>{question}</strong>
                  <span>{answer}</span>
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
          <form className="form-stack">
            <select defaultValue="CONTENT_FEEDBACK">
              <option value="CONTENT_FEEDBACK">Content feedback</option>
              <option value="SUPPORT">Support request</option>
              <option value="TOPIC_SUGGESTION">Topic suggestion</option>
            </select>
            <input placeholder="Subject" />
            <textarea placeholder="Describe what you need help with or what should improve." />
            <button className="gradient-button" type="button">
              Submit Feedback
            </button>
          </form>
        </article>
      </section>
    </>
  );
}
