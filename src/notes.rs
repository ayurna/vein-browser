use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NoteEntry {
    pub id: String,
    pub title: String,
    pub body: String,
    pub updated_at: u64,
}

fn notes_path(root: &Path) -> PathBuf {
    root.join("data").join("notes.json")
}

fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

pub fn load_notes(root: &Path) -> Vec<NoteEntry> {
    let path = notes_path(root);
    if let Ok(raw) = fs::read_to_string(&path) {
        if let Ok(parsed) = serde_json::from_str::<Vec<NoteEntry>>(&raw) {
            return parsed;
        }
    }
    vec![NoteEntry {
        id: format!("note-{}", now_secs()),
        title: "Scratchpad".to_string(),
        body: "Quick developer notes saved locally inside Vein.\n".to_string(),
        updated_at: now_secs(),
    }]
}

pub fn save_notes(root: &Path, notes: &[NoteEntry]) -> std::io::Result<()> {
    let dir = root.join("data");
    fs::create_dir_all(&dir)?;
    let path = notes_path(root);
    let tmp = dir.join("notes.json.tmp");
    let json = serde_json::to_string_pretty(notes)
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e))?;
    fs::write(&tmp, json)?;
    fs::rename(&tmp, &path)?;
    Ok(())
}
