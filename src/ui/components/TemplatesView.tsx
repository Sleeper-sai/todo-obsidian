import React, { useEffect, useState } from "react";
import { FilePlus2, FolderPlus, LayoutTemplate } from "lucide-react";
import { Notice, TFile } from "obsidian";
import { getTodayStr } from "../../core/dateUtils";
import { parseTemplateTasks } from "../../core/templates";
import { ProjectInfo, TaskItem } from "../../types";

interface TemplatesViewProps {
  templatesFolder: string;
  projects: ProjectInfo[];
  inboxPath: string;
  listTemplates: () => TFile[];
  readTemplate: (file: TFile) => Promise<string>;
  onInstantiateTasks: (
    file: TFile,
    targetFilePath: string,
    targetSection: string | null,
    dayOffset: number
  ) => Promise<number>;
  onInstantiateProject: (
    file: TFile,
    projectName: string,
    dayOffset: number
  ) => Promise<ProjectInfo | null>;
  onOpenProject: (filePath: string) => void;
}

export const TemplatesView: React.FC<TemplatesViewProps> = ({
  templatesFolder,
  projects,
  inboxPath,
  listTemplates,
  readTemplate,
  onInstantiateTasks,
  onInstantiateProject,
  onOpenProject,
}) => {
  const files = listTemplates();
  const [selectedPath, setSelectedPath] = useState<string>(
    files[0]?.path ?? ""
  );
  const [rawContent, setRawContent] = useState("");
  const [dayOffset, setDayOffset] = useState(0);
  const [targetFile, setTargetFile] = useState(inboxPath);
  const [newProjectName, setNewProjectName] = useState("");
  const today = getTodayStr();

  const selectedFile = files.find((f) => f.path === selectedPath) ?? files[0];

  useEffect(() => {
    if (!selectedFile) {
      setRawContent("");
      return;
    }
    let cancelled = false;
    void readTemplate(selectedFile).then((content) => {
      if (!cancelled) {
        setRawContent(content);
        setNewProjectName(selectedFile.basename);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedFile, readTemplate]);

  const previewTasks: TaskItem[] =
    selectedFile && rawContent
      ? parseTemplateTasks(selectedFile.path, rawContent, {
          baseDate: today,
          dayOffset,
          projectTitle: newProjectName || selectedFile.basename,
        }).tasks
      : [];

  return (
    <div className="tf-templates-view">
      <div className="tf-templates-help">
        Place Markdown template files inside <code>{templatesFolder}/</code>.
        Use placeholders like <code>{"{{today}}"}</code>,{" "}
        <code>{"{{today+3d}}"}</code>, or literal <code>📅 YYYY-MM-DD</code>{" "}
        dates with an offset below.
      </div>

      {files.length === 0 ? (
        <div className="tf-empty-state">
          <LayoutTemplate size={32} className="tf-empty-icon" />
          <p>No templates found in {templatesFolder}/ yet.</p>
        </div>
      ) : (
        <div className="tf-templates-layout">
          <div className="tf-templates-list">
            {files.map((f) => (
              <button
                key={f.path}
                type="button"
                className={`tf-nav-item ${
                  selectedFile?.path === f.path ? "is-active" : ""
                }`}
                onClick={() => setSelectedPath(f.path)}
              >
                <LayoutTemplate size={14} />
                <span className="tf-nav-label">{f.basename}</span>
              </button>
            ))}
          </div>

          {selectedFile && (
            <div className="tf-template-detail">
              <h3 className="tf-section-title">{selectedFile.basename}</h3>

              <div className="tf-template-controls">
                <label className="tf-edit-field">
                  <span>Date offset (days from today)</span>
                  <input
                    type="number"
                    value={dayOffset}
                    onChange={(e) =>
                      setDayOffset(parseInt(e.target.value || "0", 10) || 0)
                    }
                    className="tf-detail-input"
                  />
                </label>
              </div>

              <div className="tf-template-preview">
                <div className="tf-detail-field-label">
                  Preview ({previewTasks.length} tasks)
                </div>
                {previewTasks.length === 0 ? (
                  <p className="tf-muted-note">No `- [ ]` tasks found in this template.</p>
                ) : (
                  <ul className="tf-template-task-preview">
                    {previewTasks.map((t) => (
                      <li key={t.id}>
                        <span>{t.title}</span>
                        {t.dueDate && (
                          <span className="tf-meta-date">📅 {t.dueDate}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="tf-template-actions-grid">
                <div className="tf-template-action-box">
                  <div className="tf-detail-field-label">
                    Add Tasks to Existing Project / Inbox
                  </div>
                  <div className="tf-label-panel-row">
                    <select
                      className="tf-detail-select"
                      value={targetFile}
                      onChange={(e) => setTargetFile(e.target.value)}
                    >
                      <option value={inboxPath}>Inbox</option>
                      {projects.map((p) => (
                        <option key={p.filePath} value={p.filePath}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="tf-btn-primary tf-btn-sm"
                      onClick={() => {
                        void onInstantiateTasks(
                          selectedFile,
                          targetFile,
                          null,
                          dayOffset
                        ).then((n) => {
                          new Notice(`Added ${n} task(s) from template.`);
                        });
                      }}
                    >
                      <FilePlus2 size={13} /> Insert Tasks
                    </button>
                  </div>
                </div>

                <div className="tf-template-action-box">
                  <div className="tf-detail-field-label">
                    Create New Project from Template
                  </div>
                  <div className="tf-label-panel-row">
                    <input
                      type="text"
                      className="tf-detail-input"
                      value={newProjectName}
                      onChange={(e) => setNewProjectName(e.target.value)}
                      placeholder="New project name"
                    />
                    <button
                      type="button"
                      className="tf-btn-secondary tf-btn-sm"
                      onClick={() => {
                        void onInstantiateProject(
                          selectedFile,
                          newProjectName || selectedFile.basename,
                          dayOffset
                        ).then((proj) => {
                          if (proj) {
                            new Notice(`Created project "${proj.name}"`);
                            onOpenProject(proj.filePath);
                          }
                        });
                      }}
                    >
                      <FolderPlus size={13} /> Create Project
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
