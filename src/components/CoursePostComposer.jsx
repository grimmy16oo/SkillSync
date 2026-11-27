import { useState } from "react";
import { Upload, X } from "lucide-react";
import { clearFailedPost, loadFailedPost, saveFailedPost, submitCoursePost } from "../app/coursePosts.js";

/**
 * Create (post = null) or edit (post = existing) a course post.
 * onSaved()  -> post is live in the Feed.
 * onFailed() -> submit failed; parent redirects to the Feed with "failed to submit" (FR18).
 */
function CoursePostComposer({ user, post = null, onClose, onSaved, onFailed }) {
  const failed = (() => {
    const saved = loadFailedPost();
    return saved && (saved.postId || null) === (post?.post_id || null) ? saved : null;
  })();
  const [title, setTitle] = useState(failed?.title ?? post?.course_title ?? "");
  const [details, setDetails] = useState(failed?.details ?? post?.description ?? "");
  const [certification, setCertification] = useState(failed?.certification ?? post?.certification ?? "");
  const [files, setFiles] = useState([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const existing = post?.attachments || [];

  const addFiles = event => {
    const chosen = [...event.target.files];
    setFiles(current => [...current, ...chosen.filter(file => !current.some(f => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified))]);
    event.target.value = "";
  };

  const submit = async event => {
    event.preventDefault();
    setError("");
    if (!title.trim() || !details.trim() || !certification.trim()) {
      setError("Fill in the course title, course details, and certification or content before submitting.");
      return;
    }
    setSaving(true);
    try {
      await submitCoursePost({ user, postId: post?.post_id || null, title, details, certification, files });
      clearFailedPost();
      setSaving(false);
      onSaved();
    } catch (err) {
      console.error("Post submit failed:", err?.message || err, err);
      saveFailedPost({ postId: post?.post_id || null, title, details, certification, fileNames: files.map(f => f.name) });
      setSaving(false);
      onFailed();
    }
  };

  return (
    <div className="posts-modal-backdrop" onClick={() => !saving && onClose()}>
      <section className="posts-modal" role="dialog" aria-modal="true" aria-labelledby="post-composer-title" onClick={event => event.stopPropagation()}>
        <button className="posts-modal-close" onClick={() => !saving && onClose()} aria-label="Close"><X size={19} /></button>
        <p>OFFER A SKILL</p>
        <h2 id="post-composer-title">{post ? "Edit course post" : "Create a course post"}</h2>
        <form onSubmit={submit} noValidate>
          {failed && <p className="posts-file-note">Your last submit failed. We restored what you typed{failed.fileNames?.length ? `; attach these files again: ${failed.fileNames.join(", ")}` : ""}.</p>}
          <label>Course title<input value={title} onChange={e => setTitle(e.target.value)} maxLength={100} /></label>
          <label>Course details<textarea value={details} onChange={e => setDetails(e.target.value)} rows={6} maxLength={10000} placeholder="Describe the skill, who it's for and what learners will do" /></label>
          <label>Certification or course content<textarea value={certification} onChange={e => setCertification(e.target.value)} rows={4} maxLength={10000} placeholder="Certification offered, syllabus or learning materials" /></label>
          <label className="posts-file-picker"><Upload size={18} /> Attach images, videos or files
            <input type="file" multiple onChange={addFiles} />
          </label>
          {(files.length > 0 || existing.length > 0) && (
            <ul className="posts-selected-files">
              {existing.map(a => <li key={a.attachment_id}>{a.original_name}</li>)}
              {files.map((f, i) => <li key={`${f.name}-${i}`}>{f.name} · {f.size.toLocaleString()} bytes<button type="button" onClick={() => setFiles(c => c.filter((_, j) => j !== i))} aria-label={`Remove ${f.name}`}><X size={14} /></button></li>)}
            </ul>
          )}
          <div className="posts-form-actions">
            <button type="submit" disabled={saving}>{saving ? "Submitting…" : post ? "Save changes" : "Submit post"}</button>
          </div>
          {error && <p className="posts-error" role="alert">{error}</p>}
        </form>
      </section>
    </div>
  );
}

export default CoursePostComposer;