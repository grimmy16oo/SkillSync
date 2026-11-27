import { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  Layers3,
  Plus,
  Star,
  TrendingUp,
  UsersRound,
  Hourglass,
  X,
} from "lucide-react";
import { getUserInitials } from "../app/userProfile.js";
import { supabase } from "../lib/supabase.js";
function MyTeachingPage({
  onBack,
  onDiscover,
  onLearning,
  onOffer,
  onRequests,
  onUpdateRequest,
  courses,
  setCourses,
  userName,
  onProfile,
  onCreateCoursePost,
  onEditCoursePost,
  user,
}) {
  const [notice, setNotice] = useState("");
  const [manageCourse, setManageCourse] = useState(null);
  const [coursePosts, setCoursePosts] = useState([]);
  const [postAttachments, setPostAttachments] = useState([]);
  const [postsLoading, setPostsLoading] = useState(true);
  const [postsError, setPostsError] = useState("");
  useEffect(() => {
    let active = true;
    async function loadCoursePosts() {
      if (!user || !supabase) { setCoursePosts([]); setPostsLoading(false); return; }
      const { data, error } = await supabase.from("posts").select("post_id,course_title,description,certification,status,created_at")
        .eq("user_id", user.id).eq("posting_role", "instructor").eq("status", "published").order("created_at", { ascending: false });
      if (!active) return;
      if (error) setPostsError(`Couldn't load your course posts: ${error.message}`);
      const posts = data || [];
      setCoursePosts(posts);
      const postIds = posts.map(post => post.post_id);
      if (postIds.length) {
        const { data: attachmentRows, error: attachmentError } = await supabase.from("attachments").select("attachment_id,post_id,original_name,kind,url").in("post_id", postIds);
        if (!active) return;
        if (attachmentError) setPostsError(`Posts loaded, but attachments couldn't be listed: ${attachmentError.message}`);
        setPostAttachments(attachmentRows || []);
      } else setPostAttachments([]);
      setPostsLoading(false);
    }
    loadCoursePosts();
    return () => { active = false; };
  }, [user]);
  const pendingCount = courses.reduce(
    (total, course) => total + course.pending,
    0,
  );
  const handleRequest = (courseTitle, request, accepted) => {
    onUpdateRequest({ ...request, course: courseTitle }, accepted);
    setNotice(
      accepted
        ? `${request.name} was added to ${courseTitle}.`
        : `${request.name}'s request was declined.`,
    );
  };
  const saveCourseDetails = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setCourses((current) =>
      current.map((course) =>
        course.title === manageCourse.title
          ? {
              ...course,
              title: String(form.get("title")).trim(),
              category: String(form.get("category")),
            }
          : course,
      ),
    );
    setManageCourse(null);
    setNotice("Course details were updated for this session.");
  };
  return (
    <main className="teaching-page">
      <header className="discover-top">
        <button className="discover-brand" onClick={onBack}>
          <span className="brand-mark">
            <Layers3 size={21} />
          </span>
          <span>SkillSync</span>
        </button>
        <nav className="discover-nav" aria-label="Main navigation">
          <button onClick={onBack}>Home</button>
          <button onClick={onDiscover}>Discover</button>
          <button onClick={onLearning}>My Learning</button>
          <a className="current" href="#teaching-title" aria-current="page">
            My Teaching
          </a>
          <button onClick={onRequests}>Requests</button>
        </nav>
        <div className="discover-nav-actions">
          <button className="offer-top" onClick={onOffer}>
            <Plus size={17} /> Offer a Skill
          </button>
          <button className="nav-avatar" aria-label={`Open ${userName}'s profile`} onClick={onProfile}>
            {getUserInitials(userName)}
          </button>
        </div>
      </header>
      <div className="teaching-content">
        <div className="teaching-heading">
          <div>
            <p>INSTRUCTOR SPACE</p>
            <h1 id="teaching-title">My Teaching</h1>
          </div>
          <button onClick={onCreateCoursePost}>
            <Plus size={21} /> Create a Course Post
          </button>
        </div>
        {notice && (
          <p className="teaching-notice" role="status">
            {notice}
            <button
              onClick={() => setNotice("")}
              aria-label="Dismiss notification"
            >
              <X size={15} />
            </button>
          </p>
        )}
        {postsError && <p className="posts-error" role="alert">{postsError}</p>}
        <h2 className="your-courses-title">
          Your course posts{!postsLoading && ` (${coursePosts.length})`}
        </h2>
        {postsLoading ? <p className="posts-empty">Loading your posts…</p> : coursePosts.length === 0 ? (
          <section className="posts-empty"><BookOpen size={27} /><h2>No course posts yet</h2><p>Create a course post to publish it in Discover and manage it here.</p></section>
        ) : (
          <section className="posts-list" aria-label="Your course posts">
            {coursePosts.map(post => {
              const files = postAttachments.filter(file => file.post_id === post.post_id);
              return (
                <article className="skill-post-card" key={post.post_id}>
                  <header>
                    <div>
                      <strong>{post.course_title || "Instructor post"}</strong>
                      <span>Created {new Date(post.created_at).toLocaleDateString()}</span>
                    </div>
                    <div className="posts-meta">
                      <span>Instructor</span>
                      <span className={`post-status status-${post.status}`}>{post.status}</span>
                    </div>
                  </header>
                  <p className="skill-post-description">{post.description}</p>
                  {post.certification && (
                    <p className="skill-post-description"><strong>Certification or content:</strong> {post.certification}</p>
                  )}
                  {files.length > 0 && (
                    <ul className="post-attachments">
                      {files.map(file => (
                        <li key={file.attachment_id}>
                          <span>{file.kind === "link" ? file.url : file.original_name}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <footer><button onClick={() => onEditCoursePost(post.post_id)}>Edit post</button></footer>
                </article>
              );
            })}
          </section>
        )}
        <section className="teaching-stats">
          <article>
            <span>ACTIVE COURSES</span>
            <strong>
              {courses.filter((course) => !course.draftOnly).length}
            </strong>
            <small>
              {
                courses.filter((course) => course.draftOnly || course.draft)
                  .length
              }{" "}
              draft in progress
            </small>
          </article>
          <article>
            <span>TOTAL LEARNERS</span>
            <strong>{courses.reduce((n, c) => n + c.learners, 0)}</strong>
            <small>
              <TrendingUp size={16} /> +3 this week
            </small>
          </article>
          <article>
            <span>PENDING REQUESTS</span>
            <strong>{pendingCount}</strong>
            <small>Oldest: 2 days ago</small>
          </article>
          <article>
            <span>AVERAGE RATING</span>
            <strong>4.8</strong>
            <small>
              <Star size={16} fill="currentColor" /> from 31 reviews
            </small>
          </article>
        </section>
        <h2 className="your-courses-title">Your courses</h2>
        <section className="teaching-course-grid">
          {courses.map((course) => {
            const Icon = course.icon;
            return (
              <article
                className={`teaching-course tone-${course.tone}`}
                key={course.title}
              >
                <div className="teaching-course-heading">
                  <span className="teaching-course-icon">
                    <Icon size={24} />
                  </span>
                  <div>
                    <h3>{course.title}</h3>
                    <p>
                      {course.category} · {course.week}
                    </p>
                  </div>
                  {course.draftOnly ? (
                    <span className="active-pill draft-pill">● Draft</span>
                  ) : (
                    <span className="active-pill">● Active</span>
                  )}
                </div>
                <div className="teaching-course-stats">
                  <span>
                    <UsersRound size={20} />
                    {course.learners} learners
                  </span>
                  <span>
                    <Hourglass size={19} />
                    {course.pending} pending
                  </span>
                  <span>
                    <Star size={20} fill="currentColor" />
                    {course.rating}
                  </span>
                </div>
                {course.requests.map((request) => (
                  <div className="learner-request" key={request.name}>
                    <span className="request-avatar">{request.initials}</span>
                    <span className="request-person">
                      <strong>{request.name}</strong>
                      <small>{request.meta}</small>
                    </span>
                    <button
                      className="accept-request"
                      aria-label={`Accept ${request.name}'s request`}
                      onClick={() => handleRequest(course.title, request, true)}
                    >
                      <Check size={20} />
                    </button>
                    <button
                      className="decline-request"
                      aria-label={`Decline ${request.name}'s request`}
                      onClick={() =>
                        handleRequest(course.title, request, false)
                      }
                    >
                      <X size={19} />
                    </button>
                  </div>
                ))}
                {course.draft && (
                  <div className="draft-row">
                    <span>
                      <BookOpen size={18} />
                    </span>
                    <strong>{course.draft}</strong>
                    <small>Draft</small>
                  </div>
                )}
                <div className="teaching-course-actions">
                  <button
                    className="manage-course"
                    onClick={() => setManageCourse(course)}
                  >
                    Manage
                    <ArrowRight size={18} />
                  </button>
                  <button className="all-requests" onClick={onRequests}>
                    View all requests
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      </div>
      {manageCourse && (
        <div
          className="create-course-backdrop"
          onClick={() => setManageCourse(null)}
        >
          <section
            className="create-course-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="manage-course-title"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setManageCourse(null)}
              aria-label="Close"
            >
              ×
            </button>
            <p className="learner-eyebrow">COURSE SETTINGS</p>
            <h2 id="manage-course-title">Manage course</h2>
            <form onSubmit={saveCourseDetails}>
              <label>
                Course name
                <input
                  name="title"
                  defaultValue={manageCourse.title}
                  required
                />
              </label>
              <label>
                Category
                <select name="category" defaultValue={manageCourse.category}>
                  <option>Programming</option>
                  <option>Web Development</option>
                  <option>Data &amp; Databases</option>
                  <option>AI / ML</option>
                  <option>Design</option>
                </select>
              </label>
              <button className="create-submit" type="submit">
                Save changes
                <Check size={17} />
              </button>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}

export default MyTeachingPage;