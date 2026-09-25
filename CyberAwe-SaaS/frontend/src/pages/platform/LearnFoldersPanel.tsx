import { type ChangeEvent, type FormEvent, useEffect, useState } from "react";
import { ExternalLink, FileText, FolderOpen, FolderPlus, Pencil, Presentation, Trash2, UploadCloud } from "lucide-react";
import {
  LEARN_RESOURCE_EXTENSIONS,
  LEARN_RESOURCE_MAX_BYTES,
  MODULE_VIDEO_ACCEPTED_TYPES,
  MODULE_VIDEO_MAX_BYTES,
  type LearnFolderAdmin,
  type LearnFolderVideo,
  type LearnResource,
  addFileToLearnFolder,
  addLinkToLearnFolder,
  addVideoToLearnFolder,
  createLearnFolder,
  deleteLearnFolder,
  deleteLearnResource,
  getLearnFoldersAdmin,
  moveModuleToLearnFolder,
  removePlatformModuleVideo,
  updateLearnFolder
} from "../../lib/api";

// Platform owner: create folders for related lesson videos (Phishing, Password
// Security, ...) and upload videos straight into them. Learners see these as
// folders on the Learn page.
export function LearnFoldersPanel({ token }: { token: string }) {
  const [folders, setFolders] = useState<LearnFolderAdmin[]>([]);
  const [unfiled, setUnfiled] = useState<LearnFolderVideo[]>([]);
  const [notice, setNotice] = useState("");
  const [newFolder, setNewFolder] = useState({ name: "", description: "" });
  const [isCreating, setIsCreating] = useState(false);

  async function refresh() {
    const response = await getLearnFoldersAdmin(token);
    setFolders(response.folders);
    setUnfiled(response.unfiled);
  }

  useEffect(() => {
    refresh().catch((error: Error) => setNotice(error.message));
  }, [token]);

  async function submitFolder(event: FormEvent) {
    event.preventDefault();
    setNotice("");
    setIsCreating(true);

    try {
      await createLearnFolder(token, { name: newFolder.name, description: newFolder.description });
      setNewFolder({ name: "", description: "" });
      await refresh();
      setNotice("Folder created. Upload its first video below.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to create this folder right now.");
    } finally {
      setIsCreating(false);
    }
  }

  async function runAndRefresh(action: () => Promise<unknown>, successMessage: string) {
    setNotice("");
    try {
      await action();
      await refresh();
      setNotice(successMessage);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "That didn't work. Please try again.");
    }
  }

  return (
    <article className="glass-panel wide-panel learn-admin-panel">
      <div className="panel-heading">
        <div>
          <span className="kicker">Learn library</span>
          <h2>Video folders</h2>
        </div>
        <FolderOpen size={22} />
      </div>
      <p className="panel-copy">
        Group related lesson videos, PDFs, slide decks and links into folders. Every learner sees these on their
        Learn page (workspace admins do not). A video only appears once its module is published.
      </p>

      {notice ? <div className="notice">{notice}</div> : null}

      <form className="learn-admin-newfolder" onSubmit={submitFolder}>
        <input
          aria-label="Folder name"
          placeholder="New folder name, e.g. Phishing"
          value={newFolder.name}
          onChange={(event) => setNewFolder({ ...newFolder, name: event.target.value })}
        />
        <input
          aria-label="Folder description"
          placeholder="Short description (optional)"
          value={newFolder.description}
          onChange={(event) => setNewFolder({ ...newFolder, description: event.target.value })}
        />
        <button
          className="gradient-button"
          disabled={isCreating || newFolder.name.trim().length < 2}
          type="submit"
        >
          <FolderPlus size={16} /> {isCreating ? "Creating..." : "Create folder"}
        </button>
      </form>

      {folders.length === 0 ? (
        <p className="panel-copy">No folders yet. Create your first one above.</p>
      ) : (
        <div className="learn-admin-folders">
          {folders.map((folder) => (
            <FolderCard
              key={folder.id}
              folder={folder}
              allFolders={folders}
              token={token}
              runAndRefresh={runAndRefresh}
              onNotice={setNotice}
              refresh={refresh}
            />
          ))}
        </div>
      )}

      {unfiled.length > 0 ? (
        <div className="learn-admin-unfiled">
          <span className="kicker">Videos not in a folder</span>
          <p className="panel-copy">
            These already have a video but aren't filed. Learners see them under "Other videos" until you move them.
          </p>
          {unfiled.map((video) => (
            <VideoRow
              key={video.id}
              video={video}
              currentFolderId={null}
              allFolders={folders}
              token={token}
              runAndRefresh={runAndRefresh}
            />
          ))}
        </div>
      ) : null}
    </article>
  );
}

type RunAndRefresh = (action: () => Promise<unknown>, successMessage: string) => Promise<void>;

function FolderCard({
  folder,
  allFolders,
  token,
  runAndRefresh,
  onNotice,
  refresh
}: {
  folder: LearnFolderAdmin;
  allFolders: LearnFolderAdmin[];
  token: string;
  runAndRefresh: RunAndRefresh;
  onNotice: (message: string) => void;
  refresh: () => Promise<void>;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [edit, setEdit] = useState({ name: folder.name, description: folder.description ?? "" });
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [addForm, setAddForm] = useState({ title: "", topic: "", summary: "" });
  const [file, setFile] = useState<File | null>(null);
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const isUploading = uploadPercent !== null;
  const videos = folder.modules.filter((module) => module.videoUrl);

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;
    if (!selected) {
      setFile(null);
      return;
    }

    // Validate before sending - a rejected 200MB upload wastes minutes.
    if (!MODULE_VIDEO_ACCEPTED_TYPES.includes(selected.type)) {
      onNotice("Unsupported file type. Upload an MP4 or WebM video.");
      event.target.value = "";
      setFile(null);
      return;
    }
    if (selected.size > MODULE_VIDEO_MAX_BYTES) {
      onNotice(`That video is ${(selected.size / 1024 / 1024).toFixed(0)}MB. The limit is 200MB.`);
      event.target.value = "";
      setFile(null);
      return;
    }

    setFile(selected);
  }

  async function submitVideo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;

    const form = event.currentTarget;
    setUploadPercent(0);
    onNotice("");

    try {
      await addVideoToLearnFolder(
        token,
        folder.id,
        { title: addForm.title, topic: addForm.topic, summary: addForm.summary },
        file,
        setUploadPercent
      );
      setAddForm({ title: "", topic: "", summary: "" });
      setFile(null);
      form.reset();
      await refresh();
      onNotice(`Video added to ${folder.name}. Learners can see it now.`);
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Unable to upload this video right now.");
    } finally {
      setUploadPercent(null);
    }
  }

  function saveEdit(event: FormEvent) {
    event.preventDefault();
    void runAndRefresh(async () => {
      await updateLearnFolder(token, folder.id, { name: edit.name, description: edit.description });
      setIsEditing(false);
    }, "Folder updated.");
  }

  return (
    <section className="learn-admin-folder">
      <header className="learn-admin-folder-header">
        {isEditing ? (
          <form className="learn-admin-edit" onSubmit={saveEdit}>
            <input
              aria-label="Folder name"
              value={edit.name}
              onChange={(event) => setEdit({ ...edit, name: event.target.value })}
            />
            <input
              aria-label="Folder description"
              placeholder="Short description (optional)"
              value={edit.description}
              onChange={(event) => setEdit({ ...edit, description: event.target.value })}
            />
            <button className="gradient-button" disabled={edit.name.trim().length < 2} type="submit">
              Save
            </button>
            <button className="secondary-action" onClick={() => setIsEditing(false)} type="button">
              Cancel
            </button>
          </form>
        ) : (
          <>
            <div>
              <strong>{folder.name}</strong>
              <span className="learn-admin-count">
                {videos.length} video{videos.length === 1 ? "" : "s"}
              </span>
              {folder.description ? <p className="panel-copy">{folder.description}</p> : null}
            </div>
            <div className="learn-admin-folder-actions">
              <button
                className="secondary-action compact-action"
                onClick={() => {
                  setEdit({ name: folder.name, description: folder.description ?? "" });
                  setIsEditing(true);
                }}
                type="button"
              >
                <Pencil size={13} /> Rename
              </button>
              {confirmingDelete ? (
                <span className="learn-admin-confirm">
                  Delete this folder? Its videos are kept and become unfiled; its PDFs, slides and links are deleted.
                  <button
                    className="danger-action"
                    onClick={() =>
                      void runAndRefresh(() => deleteLearnFolder(token, folder.id), `${folder.name} folder deleted.`)
                    }
                    type="button"
                  >
                    Delete folder
                  </button>
                  <button className="secondary-action" onClick={() => setConfirmingDelete(false)} type="button">
                    Cancel
                  </button>
                </span>
              ) : (
                <button className="danger-action" onClick={() => setConfirmingDelete(true)} type="button">
                  <Trash2 size={13} /> Delete
                </button>
              )}
            </div>
          </>
        )}
      </header>

      {videos.map((video) => (
        <VideoRow
          key={video.id}
          video={video}
          currentFolderId={folder.id}
          allFolders={allFolders}
          token={token}
          runAndRefresh={runAndRefresh}
        />
      ))}

      <MaterialsSection folder={folder} token={token} onNotice={onNotice} refresh={refresh} />

      <form className="learn-admin-addvideo" onSubmit={submitVideo}>
        <span className="kicker">
          <UploadCloud size={12} /> Add a video to {folder.name}
        </span>
        <input
          aria-label="Video title"
          placeholder="Video title, e.g. How to spot a phishing email"
          value={addForm.title}
          onChange={(event) => setAddForm({ ...addForm, title: event.target.value })}
        />
        <input
          aria-label="Topic"
          placeholder={`Topic (defaults to "${folder.name}")`}
          value={addForm.topic}
          onChange={(event) => setAddForm({ ...addForm, topic: event.target.value })}
        />
        <input
          aria-label="Description"
          placeholder="Short description (optional)"
          value={addForm.summary}
          onChange={(event) => setAddForm({ ...addForm, summary: event.target.value })}
        />
        <input
          accept="video/mp4,video/webm"
          aria-label="Video file"
          disabled={isUploading}
          id={`folder-video-${folder.id}`}
          onChange={handleFile}
          type="file"
        />
        <span className="field-hint">MP4 or WebM, up to 200MB.</span>
        <button
          className="gradient-button"
          disabled={isUploading || !file || addForm.title.trim().length < 3}
          type="submit"
        >
          {isUploading ? `Uploading... ${uploadPercent}%` : "Upload video"}
        </button>
        {isUploading ? (
          <div className="module-video-progress" role="progressbar" aria-valuenow={uploadPercent ?? 0}>
            <div className="module-video-progress-fill" style={{ width: `${uploadPercent}%` }} />
          </div>
        ) : null}
      </form>
    </section>
  );
}

function VideoRow({
  video,
  currentFolderId,
  allFolders,
  token,
  runAndRefresh
}: {
  video: LearnFolderVideo;
  currentFolderId: string | null;
  allFolders: LearnFolderAdmin[];
  token: string;
  runAndRefresh: RunAndRefresh;
}) {
  return (
    <div className="learn-admin-video">
      {video.videoUrl ? <video className="learn-admin-video-preview" controls preload="metadata" src={video.videoUrl} /> : null}
      <div className="learn-admin-video-info">
        <strong>{video.title}</strong>
        <span>
          {video.topic}
          {video.status !== "PUBLISHED" ? ` · ${video.status} (hidden from learners until published)` : ""}
        </span>
      </div>
      <div className="learn-admin-video-actions">
        <select
          aria-label={`Move ${video.title} to a folder`}
          value=""
          onChange={(event) => {
            const target = event.target.value;
            if (!target) return;
            void runAndRefresh(
              () => moveModuleToLearnFolder(token, video.id, target === "__none__" ? null : target),
              target === "__none__" ? "Video removed from its folder." : "Video moved."
            );
          }}
        >
          <option value="">Move to...</option>
          {allFolders
            .filter((folder) => folder.id !== currentFolderId)
            .map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.name}
              </option>
            ))}
          {currentFolderId ? <option value="__none__">No folder</option> : null}
        </select>
        <button
          className="danger-action"
          onClick={() => void runAndRefresh(() => removePlatformModuleVideo(token, video.id), "Video removed.")}
          type="button"
        >
          <Trash2 size={13} /> Remove video
        </button>
      </div>
    </div>
  );
}

function formatBytes(bytes: number | null) {
  if (!bytes) return "";
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function resourceLabel(resource: LearnResource) {
  if (resource.kind === "LINK") return resource.url;
  return `${resource.kind === "PDF" ? "PDF" : "Slides"}${resource.fileSize ? ` · ${formatBytes(resource.fileSize)}` : ""}${resource.fileName ? ` · ${resource.fileName}` : ""}`;
}

// PDFs, slide decks and external links that sit alongside a folder's videos.
function MaterialsSection({
  folder,
  token,
  onNotice,
  refresh
}: {
  folder: LearnFolderAdmin;
  token: string;
  onNotice: (message: string) => void;
  refresh: () => Promise<void>;
}) {
  const [mode, setMode] = useState<"file" | "link">("file");
  const [form, setForm] = useState({ title: "", description: "", url: "" });
  const [file, setFile] = useState<File | null>(null);
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const isBusy = uploadPercent !== null || isSaving;
  const validUrl = /^https?:\/\//i.test(form.url.trim());
  const canSubmit =
    !isBusy && form.title.trim().length >= 3 && (mode === "file" ? Boolean(file) : validUrl);

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;
    if (!selected) {
      setFile(null);
      return;
    }

    const extension = selected.name.slice(selected.name.lastIndexOf(".")).toLowerCase();
    if (!LEARN_RESOURCE_EXTENSIONS.includes(extension)) {
      onNotice("Unsupported file. Upload a PDF, PPT or PPTX file.");
      event.target.value = "";
      setFile(null);
      return;
    }
    if (selected.size > LEARN_RESOURCE_MAX_BYTES) {
      onNotice(`That file is ${(selected.size / 1024 / 1024).toFixed(0)}MB. The limit is 50MB.`);
      event.target.value = "";
      setFile(null);
      return;
    }

    setFile(selected);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    onNotice("");

    try {
      if (mode === "file" && file) {
        setUploadPercent(0);
        await addFileToLearnFolder(
          token,
          folder.id,
          { title: form.title, description: form.description },
          file,
          setUploadPercent
        );
      } else {
        setIsSaving(true);
        await addLinkToLearnFolder(token, folder.id, {
          title: form.title,
          url: form.url.trim(),
          description: form.description
        });
      }

      setForm({ title: "", description: "", url: "" });
      setFile(null);
      formElement.reset();
      await refresh();
      onNotice(`Added to ${folder.name}. Learners can see it now.`);
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Unable to add this right now.");
    } finally {
      setUploadPercent(null);
      setIsSaving(false);
    }
  }

  async function remove(resource: LearnResource) {
    onNotice("");
    try {
      await deleteLearnResource(token, folder.id, resource.id);
      await refresh();
      onNotice(`"${resource.title}" removed.`);
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Unable to remove this right now.");
    }
  }

  return (
    <div className="learn-admin-materials">
      <span className="kicker">Guides &amp; links ({folder.resources.length})</span>

      {folder.resources.map((resource) => {
        const Icon = resource.kind === "LINK" ? ExternalLink : resource.kind === "SLIDES" ? Presentation : FileText;
        return (
          <div className="learn-admin-resource" key={resource.id}>
            <Icon size={16} />
            <div className="learn-admin-video-info">
              <strong>{resource.title}</strong>
              <span>{resourceLabel(resource)}</span>
            </div>
            <button className="danger-action" onClick={() => void remove(resource)} type="button">
              <Trash2 size={13} /> Remove
            </button>
          </div>
        );
      })}

      <form className="learn-admin-addvideo" onSubmit={submit}>
        <span className="kicker">
          <UploadCloud size={12} /> Add a guide or link to {folder.name}
        </span>
        <select
          aria-label="What are you adding"
          disabled={isBusy}
          onChange={(event) => setMode(event.target.value as "file" | "link")}
          value={mode}
        >
          <option value="file">PDF or slide deck (upload a file)</option>
          <option value="link">Link to a website or article</option>
        </select>
        <input
          aria-label="Title"
          placeholder="Title, e.g. Phishing red flags checklist"
          value={form.title}
          onChange={(event) => setForm({ ...form, title: event.target.value })}
        />
        <input
          aria-label="Description"
          placeholder="Short description (optional)"
          value={form.description}
          onChange={(event) => setForm({ ...form, description: event.target.value })}
        />
        {mode === "file" ? (
          <>
            <input
              accept=".pdf,.ppt,.pptx"
              aria-label="PDF or slide file"
              disabled={isBusy}
              id={`folder-resource-${folder.id}`}
              onChange={handleFile}
              type="file"
            />
            <span className="field-hint">PDF, PPT or PPTX, up to 50MB.</span>
          </>
        ) : (
          <>
            <input
              aria-label="Link"
              inputMode="url"
              placeholder="https://..."
              value={form.url}
              onChange={(event) => setForm({ ...form, url: event.target.value })}
            />
            {form.url.trim() && !validUrl ? (
              <span className="field-hint">The link has to start with http:// or https://</span>
            ) : null}
          </>
        )}
        <button className="gradient-button" disabled={!canSubmit} type="submit">
          {uploadPercent !== null ? `Uploading... ${uploadPercent}%` : isSaving ? "Saving..." : "Add to folder"}
        </button>
        {uploadPercent !== null ? (
          <div className="module-video-progress" role="progressbar" aria-valuenow={uploadPercent}>
            <div className="module-video-progress-fill" style={{ width: `${uploadPercent}%` }} />
          </div>
        ) : null}
      </form>
    </div>
  );
}
