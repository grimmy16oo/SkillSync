import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Building2,
  Check,
  Code2,
  Pencil,
  RefreshCw,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";

const roleLabel = (role) => (role === "instructor" ? "Instructor" : "Learner");

function ProfilePage({
  user,
  profileData,
  profileLoadError,
  skillCatalog = [],
  profileSkills = [],
  skillRoles = [],
  skillLoadError,
  onChangeSkill,
  onCreateSkill,
  onAddRole,
  onRemoveRole,
  onSaveProfile,
  onBack,
  onOffer,
  onRequests,
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [profileOverride, setProfileOverride] = useState(null);
  const metadata = user?.user_metadata ?? {};

  // FIX 1: drop the local override whenever the parent supplies fresh data,
  // so a refetch (or change from another device) is not hidden by stale state.
  // Depends on the primitive fields, not the object, so a new object identity
  // on every parent render does not clear the override.
  useEffect(() => {
    setProfileOverride(null);
  }, [profileData?.full_name, profileData?.institution, profileData?.bio]);

  const profile = profileOverride || {
    name: profileData?.full_name || metadata.full_name || metadata.name || user?.email?.split("@")[0] || "Student",
    institution: profileData?.institution || metadata.institution || "",
    bio: profileData?.bio || metadata.bio || "",
  };

  // FIX 6: closing with unsaved text asks first instead of silently discarding.
  const closeModal = () => {
    if (dirty && !window.confirm("Discard your unsaved changes?")) return;
    setDirty(false);
    setEditOpen(false);
  };

  // Escape closes the dialog.
  useEffect(() => {
    if (!editOpen) return;
    const onKeyDown = (event) => {
      if (event.key === "Escape") closeModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const submitProfile = async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name")).trim();
    if (!name) {
      setSaveError("Name can't be empty.");
      return;
    }
    const updatedProfile = {
      ...profile,
      name,
      institution: String(form.get("institution")).trim(),
      bio: String(form.get("bio")).trim(),
    };
    // FIX 7: clear stale banners when a new save starts.
    setSaved(false);
    setSaveError("");
    setSaving(true);
    try {
      await onSaveProfile(updatedProfile);
      setProfileOverride(updatedProfile);
      setDirty(false);
      setEditOpen(false);
      setSaved(true);
    } catch (error) {
      setSaveError(error.message || "Unable to save profile changes.");
    } finally {
      setSaving(false);
    }
  };

  const learningSkills = profileSkills.filter((skill) => skill.skill_type === "learning");
  const offeringSkills = profileSkills.filter((skill) => skill.skill_type === "offering");

  return (
    <main className="profile-page">
      <button className="profile-back" onClick={onBack}>
        <ArrowLeft size={17} /> Back to app
      </button>
      {saved && (
        <div className="profile-saved" role="status">
          Profile changes saved.
          <button onClick={() => setSaved(false)} aria-label="Dismiss">
            <X size={15} />
          </button>
        </div>
      )}
      {/* FIX: errors get their own class so they can be styled differently from success */}
      {saveError && <div className="profile-saved profile-error" role="alert">{saveError}</div>}
      {profileLoadError && (
        <div className="profile-saved profile-error" role="alert">
          Profile data could not be loaded: {profileLoadError}
        </div>
      )}
      <section className="profile-hero">
        <div className="profile-cover" />
        <div className="profile-identity">
          <div className="profile-photo">
            {metadata.avatar_url
              ? <img src={metadata.avatar_url} alt={`Profile photo of ${profile.name}`} />
              : <UserRound size={58} />}
          </div>
          <div className="profile-copy">
            <div className="profile-name-line">
              <h1>{profile.name}</h1>
              <span>
                <RefreshCw size={13} />
                {skillRoles.map(roleLabel).join(" & ") || "Member"}
              </span>
              <button type="button" className="profile-requests-tag" onClick={onRequests}>Requests</button>
            </div>
            <p className="profile-school"><Building2 size={17} /> {profile.institution || "Institution not added"}</p>
            <p className="profile-school">{user?.email}</p>
            <p className="profile-bio">{profile.bio || "Add a short introduction about yourself."}</p>
          </div>
          <div className="profile-actions">
            <button className="edit-profile-button" onClick={() => setEditOpen(true)}>
              <Pencil size={16} /> Edit profile
            </button>
            <button className="profile-offer-button" onClick={onOffer}>
              Offer a Skill
            </button>
          </div>
        </div>
      </section>
      <section className="profile-skills">
        <article className="profile-skill-panel learning-skills">
          <h2>
            LEARNER · SKILLS I'M LEARNING{" "}
            <span aria-label={`${learningSkills.length} skills`}>{learningSkills.length}</span>
          </h2>
          <div className="profile-skill-list">
            {learningSkills.map((skill) => (
              <span key={skill.skill_id}><Code2 size={17} />{skill.skill_name}</span>
            ))}
            {!learningSkills.length && <small>No learner skills selected.</small>}
          </div>
        </article>
        <article className="profile-skill-panel offering-skills">
          <h2>
            INSTRUCTOR · SKILLS I OFFER{" "}
            <span aria-label={`${offeringSkills.length} skills`}>{offeringSkills.length}</span>
          </h2>
          <div className="profile-skill-list">
            {offeringSkills.map((skill) => (
              <span key={skill.skill_id}><Sparkles size={17} />{skill.skill_name}</span>
            ))}
            {!offeringSkills.length && <small>No instructor skills selected.</small>}
          </div>
        </article>
      </section>

      {editOpen && (
        <div className="profile-modal-backdrop" onClick={closeModal}>
          <section
            className="profile-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-profile-title"
            onClick={(event) => event.stopPropagation()}
          >
            <button className="modal-close" onClick={closeModal} aria-label="Close">
              ×
            </button>
            <h2 id="edit-profile-title">Edit profile</h2>
            <p>
              <small>
                Roles and skills save as soon as you change them. Name, institution and
                about me save when you press “Save changes”.
              </small>
            </p>
            <form onSubmit={submitProfile} onChange={() => setDirty(true)}>
              <label>
                Name
                <input name="name" defaultValue={profile.name} required autoFocus />
              </label>
              <label>
                Institution
                <input name="institution" defaultValue={profile.institution} />
              </label>
              {skillLoadError && <p className="posts-error" role="alert">{skillLoadError}</p>}
              <RoleSelection roles={skillRoles} onAddRole={onAddRole} onRemoveRole={onRemoveRole} />
              <SkillSelection
                title="Instructor · Skills I can offer"
                role="instructor"
                catalog={skillCatalog}
                selected={offeringSkills}
                enabled={skillRoles.includes("instructor")}
                onChange={onChangeSkill}
                onCreateSkill={onCreateSkill}
              />
              <SkillSelection
                title="Learner · Skills I want to learn"
                role="learner"
                catalog={skillCatalog}
                selected={learningSkills}
                enabled={skillRoles.includes("learner")}
                onChange={onChangeSkill}
                onCreateSkill={onCreateSkill}
              />
              <label>
                About me
                <textarea name="bio" defaultValue={profile.bio} rows={4} maxLength={500} />
              </label>
              <button className="profile-save-button" type="submit" disabled={saving}>
                {saving ? "Saving…" : "Save changes"}
                <Check size={17} />
              </button>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}

function RoleSelection({ roles, onAddRole, onRemoveRole }) {
  const [status, setStatus] = useState({ text: "", error: false });
  // FIX 2: track which role is busy, not just a single boolean.
  const [busyRole, setBusyRole] = useState(null);
  const availableRoles = ["learner", "instructor"].filter((item) => !roles.includes(item));

  const updateRole = async (role, action) => {
    if (busyRole) return;
    setBusyRole(role);
    setStatus({ text: `${action === "add" ? "Adding" : "Removing"} ${roleLabel(role)} role…`, error: false });
    try {
      if (action === "add") await onAddRole(role);
      else await onRemoveRole(role);
      setStatus({ text: `${roleLabel(role)} role ${action === "add" ? "added" : "removed"}.`, error: false });
    } catch (error) {
      setStatus({ text: error.message || `Unable to ${action} role.`, error: true });
    } finally {
      setBusyRole(null);
    }
  };

  return (
    <fieldset className="profile-skill-editor profile-role-editor">
      <legend>Your roles</legend>
      <div className="profile-skill-editor-list">
        {roles.map((item) => (
          <span className="profile-edit-skill" key={item}>
            {roleLabel(item)}
            <button
              type="button"
              aria-label={`Remove ${item} role`}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                updateRole(item, "remove");
              }}
              disabled={!!busyRole}
            >
              <X size={14} />
            </button>
          </span>
        ))}
        {!roles.length && <small>No roles assigned yet.</small>}
      </div>
      <small>Add or remove either role anytime. Instructor enables offering skills and course announcements.</small>
      {availableRoles.length > 0 ? (
        <div className="profile-role-actions">
          {availableRoles.map((item) => (
            <button type="button" key={item} onClick={() => updateRole(item, "add")} disabled={!!busyRole}>
              {busyRole === item ? "Adding…" : `Add ${roleLabel(item)}`}
            </button>
          ))}
        </div>
      ) : (
        <small>Both roles are active.</small>
      )}
      {status.text && <small role={status.error ? "alert" : "status"}>{status.text}</small>}
    </fieldset>
  );
}

function SkillSelection({ title, role, catalog = [], selected = [], enabled, onChange, onCreateSkill }) {
  const [skillId, setSkillId] = useState("");
  const [newSkillName, setNewSkillName] = useState("");
  const [status, setStatus] = useState({ text: "", error: false });
  // FIX 3: separate flags so "Add" and "Create skill" don't affect each other.
  const [adding, setAdding] = useState(false);
  const [creating, setCreating] = useState(false);
  const busy = adding || creating;
  const selectedIds = new Set(selected.map((skill) => skill.skill_id));

  const addSkill = async () => {
    if (!skillId || !enabled || busy) return;
    setAdding(true);
    setStatus({ text: "", error: false });
    try {
      await onChange(skillId, role, "add");
      setSkillId("");
    } catch (error) {
      setStatus({ text: error.message || "Unable to add skill.", error: true });
    } finally {
      setAdding(false);
    }
  };

  const removeSkill = async (skill) => {
    setStatus({ text: "", error: false });
    try {
      await onChange(skill.skill_id, role, "remove");
    } catch (error) {
      setStatus({ text: error.message || "Unable to remove skill.", error: true });
    }
  };

  const createAndAddSkill = async () => {
    if (!newSkillName.trim() || !enabled || busy) return;
    setCreating(true);
    setStatus({ text: "", error: false });
    try {
      const skill = await onCreateSkill(newSkillName);
      setNewSkillName("");
      try {
        await onChange(skill.skill_id, role, "add");
      } catch (error) {
        setStatus({
          text: `“${skill.skill_name}” was saved to the catalogue, but couldn't be added to your profile: ${error.message}`,
          error: true,
        });
      }
    } catch (error) {
      setStatus({ text: error.message || "Unable to save this skill to the catalogue.", error: true });
    } finally {
      setCreating(false);
    }
  };

  return (
    <fieldset className="profile-skill-editor">
      <legend>{title}</legend>
      <div className="profile-skill-editor-list">
        {selected.map((skill) => (
          <span className="profile-edit-skill" key={skill.skill_id}>
            {skill.skill_name}
            <button type="button" aria-label={`Remove ${skill.skill_name}`} onClick={() => removeSkill(skill)}>
              <X size={14} />
            </button>
          </span>
        ))}
        {!selected.length && <small>No skills selected yet.</small>}
      </div>
      <div className="profile-add-skill-row">
        <select
          value={skillId}
          onChange={(event) => setSkillId(event.target.value)}
          aria-label={`Choose ${role} skill`}
          disabled={!enabled}
        >
          {/* FIX 4: name the specific role that's required */}
          <option value="">
            {enabled ? "Choose from the skill catalogue" : `${roleLabel(role)} role required`}
          </option>
          {catalog
            .filter((skill) => !selectedIds.has(skill.skill_id))
            .map((skill) => (
              <option value={skill.skill_id} key={skill.skill_id}>{skill.skill_name}</option>
            ))}
        </select>
        <button type="button" onClick={addSkill} disabled={!enabled || !skillId || busy}>
          {adding ? "Adding…" : "Add"}
        </button>
      </div>
      <div className="profile-add-skill-row profile-custom-skill-row">
        <input
          value={newSkillName}
          onChange={(event) => setNewSkillName(event.target.value)}
          maxLength={60}
          placeholder="Add a new skill"
          aria-label={`New ${role} skill`}
          disabled={!enabled || busy}
        />
        <button
          type="button"
          onClick={createAndAddSkill}
          disabled={!enabled || newSkillName.trim().length < 2 || busy}
        >
          {creating ? "Saving…" : "Create skill"}
        </button>
      </div>
      {status.text && <small role={status.error ? "alert" : "status"}>{status.text}</small>}
    </fieldset>
  );
}

export default ProfilePage;