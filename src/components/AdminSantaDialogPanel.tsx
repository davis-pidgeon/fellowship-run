import { useEffect, useState } from "react";
import { api } from "../api-client";
import {
  SANTA_CATEGORY_META,
  SANTA_DIALOG_CATEGORIES,
  SANTA_MAX_LINE_LENGTH,
  SANTA_MAX_LINES_PER_CATEGORY,
  cloneDefaultSantaDialog,
  validateSantaDialogPayload,
  type SantaDialogCategory,
  type SantaDialogMap,
} from "../../shared/santa-dialog.js";

export function AdminSantaDialogPanel() {
  const [draft, setDraft] = useState<SantaDialogMap>(() => cloneDefaultSantaDialog());
  const [newInputs, setNewInputs] = useState<Record<SantaDialogCategory, string>>({
    happy: "",
    polite: "",
    annoyed: "",
    done: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isCustom, setIsCustom] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    api
      .adminGetSantaDialog()
      .then((res) => {
        if (!alive) return;
        setDraft(res.categories);
        setIsCustom(res.isCustom);
        setUpdatedAt(res.updatedAt);
      })
      .catch((e) => {
        if (!alive) return;
        setError(e instanceof Error ? e.message : "Could not load Santa dialog.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const updateLine = (cat: SantaDialogCategory, idx: number, value: string) => {
    setStatusMsg(null);
    setError(null);
    setDraft((prev) => ({
      ...prev,
      [cat]: prev[cat].map((line, i) => (i === idx ? value : line)),
    }));
  };

  const removeLine = (cat: SantaDialogCategory, idx: number) => {
    setStatusMsg(null);
    setError(null);
    setDraft((prev) => {
      if (prev[cat].length <= 1) return prev;
      return {
        ...prev,
        [cat]: prev[cat].filter((_, i) => i !== idx),
      };
    });
  };

  const addLine = (cat: SantaDialogCategory) => {
    const trimmed = newInputs[cat].trim();
    if (!trimmed) return;
    if (draft[cat].length >= SANTA_MAX_LINES_PER_CATEGORY) {
      setError(`Maximum ${SANTA_MAX_LINES_PER_CATEGORY} sayings per category.`);
      return;
    }
    setStatusMsg(null);
    setError(null);
    setDraft((prev) => ({
      ...prev,
      [cat]: [...prev[cat], trimmed.slice(0, SANTA_MAX_LINE_LENGTH)],
    }));
    setNewInputs((prev) => ({ ...prev, [cat]: "" }));
  };

  const save = async () => {
    const validated = validateSantaDialogPayload(draft);
    if (!validated.ok) {
      setError(validated.error);
      return;
    }
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      const saved = await api.adminSaveSantaDialog(validated.categories);
      setDraft(saved.categories);
      setIsCustom(saved.isCustom);
      setUpdatedAt(saved.updatedAt);
      setStatusMsg("Saved! Santa's new sayings are live.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save Santa dialog.");
    } finally {
      setSaving(false);
    }
  };

  const resetDefaults = async () => {
    const ok = window.confirm("Reset all 4 Santa dialog categories back to built-in defaults?");
    if (!ok) return;
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await api.adminResetSantaDialog();
      setDraft(res.categories);
      setIsCustom(res.isCustom);
      setUpdatedAt(res.updatedAt);
      setStatusMsg("Reset to default Santa sayings.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to reset Santa dialog.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-panel" data-testid="admin-santa-dialog-panel">
      <h2>Santa Dialog</h2>
      <p className="admin-list-sub">
        Santa starts in <strong>Happy / Merry</strong> for 3 taps, escalates one category every 3 taps with random picks, and cools down 1 category every 15s of idle time.
      </p>
      {isCustom && updatedAt && (
        <p className="admin-list-sub">
          Custom sayings active · Last saved {new Date(updatedAt).toLocaleString()}
        </p>
      )}
      {loading && <p className="admin-list-sub">Loading Santa's naughty &amp; nice list…</p>}

      {!loading && (
        <div className="admin-santa-categories">
          {SANTA_DIALOG_CATEGORIES.map((cat) => {
            const meta = SANTA_CATEGORY_META[cat];
            const lines = draft[cat];
            return (
              <section
                key={cat}
                className="admin-santa-category"
                data-testid={`santa-category-${cat}`}
              >
                <div className="admin-santa-category-head">
                  <div>
                    <h3>{meta.label}</h3>
                    <p className="admin-list-sub">{meta.description}</p>
                  </div>
                  <span className="admin-santa-count">{lines.length} sayings</span>
                </div>

                <ul className="admin-santa-list">
                  {lines.map((line, idx) => (
                    <li key={`${cat}-${idx}`} className="admin-santa-row">
                      <input
                        type="text"
                        aria-label={`${meta.label} saying ${idx + 1}`}
                        maxLength={SANTA_MAX_LINE_LENGTH}
                        value={line}
                        onChange={(e) => updateLine(cat, idx, e.target.value)}
                      />
                      <button
                        type="button"
                        className="admin-btn-secondary"
                        onClick={() => removeLine(cat, idx)}
                        disabled={lines.length <= 1 || saving}
                        aria-label={`Remove ${meta.label} saying ${idx + 1}`}
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>

                <div className="admin-santa-add">
                  <input
                    type="text"
                    placeholder={`Add a ${meta.label.toLowerCase()} saying…`}
                    aria-label={`New ${meta.label} saying`}
                    maxLength={SANTA_MAX_LINE_LENGTH}
                    value={newInputs[cat]}
                    onChange={(e) =>
                      setNewInputs((prev) => ({ ...prev, [cat]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addLine(cat);
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => addLine(cat)}
                    disabled={!newInputs[cat].trim() || saving}
                  >
                    Add
                  </button>
                </div>
              </section>
            );
          })}

          <div className="admin-santa-actions">
            <button type="button" onClick={save} disabled={saving}>
              {saving ? "Saving…" : "Save Changes"}
            </button>
            <button
              type="button"
              className="admin-btn-secondary"
              onClick={resetDefaults}
              disabled={saving}
            >
              Reset to Defaults
            </button>
          </div>
        </div>
      )}

      {statusMsg && <p className="admin-success" role="status">{statusMsg}</p>}
      {error && <p className="admin-error" role="alert">{error}</p>}
    </div>
  );
}
