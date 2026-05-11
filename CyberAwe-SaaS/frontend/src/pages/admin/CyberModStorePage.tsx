import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Download, Filter, Library, Search, Store } from "lucide-react";
import {
  type CyberModStoreModule,
  type PlatformContentModule,
  extractCyberModStoreModule,
  getCyberModStoreModules,
  getTenantContentModules
} from "../../lib/api";
import { PageHeader } from "../shared/PageHeader";

export function CyberModStorePage({ token }: { token: string }) {
  const [storeModules, setStoreModules] = useState<CyberModStoreModule[]>([]);
  const [tenantModules, setTenantModules] = useState<PlatformContentModule[]>([]);
  const [topicFilter, setTopicFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");

  const topics = useMemo(
    () => ["ALL", ...Array.from(new Set(storeModules.map((module) => module.topic))).sort()],
    [storeModules]
  );

  const filteredModules = useMemo(() => {
    const query = search.trim().toLowerCase();

    return storeModules.filter((module) => {
      const matchesTopic = topicFilter === "ALL" || module.topic === topicFilter;
      const matchesSearch =
        !query ||
        module.title.toLowerCase().includes(query) ||
        module.topic.toLowerCase().includes(query) ||
        module.riskTags.some((tag) => tag.toLowerCase().includes(query));

      return matchesTopic && matchesSearch;
    });
  }, [search, storeModules, topicFilter]);

  async function refresh() {
    const [storeResponse, tenantResponse] = await Promise.all([
      getCyberModStoreModules(token),
      getTenantContentModules(token)
    ]);

    setStoreModules(storeResponse.modules);
    setTenantModules(tenantResponse.modules);
  }

  useEffect(() => {
    refresh().catch((error: Error) => setNotice(error.message));
  }, [token]);

  async function extract(moduleId: string) {
    setNotice("");
    const result = await extractCyberModStoreModule(token, moduleId);
    await refresh();
    setNotice(
      result.alreadyExtracted
        ? "This module already exists in your tenant library."
        : "Module extracted into the tenant library as a draft."
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Tenant CyberModStore"
        title="Browse and extract approved content"
        description="Tenant admins can copy reviewed platform modules into their own tenant library before tailoring and assigning them."
      />

      <section className="metric-grid">
        <article className="metric-card cyan">
          <Store size={24} />
          <span>Available modules</span>
          <strong>{storeModules.length}</strong>
        </article>
        <article className="metric-card green">
          <Download size={24} />
          <span>Extracted</span>
          <strong>{storeModules.filter((module) => module.isExtracted).length}</strong>
        </article>
        <article className="metric-card violet">
          <Library size={24} />
          <span>Tenant library</span>
          <strong>{tenantModules.length}</strong>
        </article>
        <article className="metric-card blue">
          <Filter size={24} />
          <span>Topics</span>
          <strong>{topics.length - 1}</strong>
        </article>
      </section>

      {notice ? <div className="notice">{notice}</div> : null}

      <section className="content-grid">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Master Store</span>
              <h2>Approved modules</h2>
            </div>
            <Store size={22} />
          </div>
          <div className="toolbar-row">
            <label>
              <Search size={16} />
              <input
                placeholder="Search topic, title, or tag"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            <select value={topicFilter} onChange={(event) => setTopicFilter(event.target.value)}>
              {topics.map((topic) => (
                <option key={topic} value={topic}>
                  {topic === "ALL" ? "All topics" : topic}
                </option>
              ))}
            </select>
          </div>
          <div className="module-list">
            {filteredModules.length === 0 ? (
              <p className="panel-copy">No approved modules match this filter yet.</p>
            ) : (
              filteredModules.map((module) => (
                <StoreModuleRow key={module.id} module={module} onExtract={extract} />
              ))
            )}
          </div>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Tenant Library</span>
              <h2>Extracted drafts</h2>
            </div>
            <Library size={22} />
          </div>
          <div className="risk-list">
            {tenantModules.length === 0 ? (
              <p className="panel-copy">Extracted modules will appear here as tenant-owned drafts.</p>
            ) : (
              tenantModules.slice(0, 6).map((module) => (
                <div className="risk-item" key={module.id}>
                  <span>{module.title}</span>
                  <strong>{module.status}</strong>
                </div>
              ))
            )}
          </div>
        </article>
      </section>
    </>
  );
}

function StoreModuleRow({
  module,
  onExtract
}: {
  module: CyberModStoreModule;
  onExtract: (moduleId: string) => void;
}) {
  const sourceTag = module.riskTags.find((tag) => tag.startsWith("source:"));
  const source = sourceTag?.replace("source:", "") ?? "Reviewed source";

  return (
    <div className="content-module-row">
      <div>
        <strong>{module.title}</strong>
        <span>
          {module.topic} / {module.difficulty} / {source}
        </span>
        <p>{module.summary}</p>
      </div>
      <div className="content-module-meta">
        <span>{module.contentType.replace("_", " ")}</span>
        <span>{module.estimatedMinutes ?? "-"} min</span>
        <span>{module.targetCategories.map((category) => category.replace("_", " ")).join(", ")}</span>
        <button
          className={module.isExtracted ? "secondary-action is-complete" : "secondary-action"}
          disabled={module.isExtracted}
          onClick={() => onExtract(module.id)}
          type="button"
        >
          {module.isExtracted ? <CheckCircle2 size={16} /> : <Download size={16} />}
          {module.isExtracted ? "Extracted" : "Extract"}
        </button>
      </div>
    </div>
  );
}
