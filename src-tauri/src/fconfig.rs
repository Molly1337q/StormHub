use serde::{Deserialize, Serialize};
use std::fs;
#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

const CREATE_NO_WINDOW: u32 = 0x0800_0000;

fn hidden_cmd(program: &str) -> Command {
    let mut cmd = Command::new(program);
    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);
    cmd
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ConfigInfo {
    pub path: String,
    pub exists: bool,
    pub read_only: bool,
    pub resolution_x: Option<u32>,
    pub resolution_y: Option<u32>,
    pub fullscreen_mode: Option<u32>,
    pub frame_rate_limit: Option<f32>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct ExtraSettings {
    #[serde(default)]
    pub render_mode: Option<String>, // "dx11" | "dx12" | "perf"
    #[serde(default)]
    pub view_distance: Option<u32>,
    #[serde(default)]
    pub shadows: Option<u32>,
    #[serde(default)]
    pub global_illumination: Option<u32>,
    #[serde(default)]
    pub reflections: Option<u32>,
    #[serde(default)]
    pub anti_aliasing: Option<u32>,
    #[serde(default)]
    pub aa_method: Option<String>,
    #[serde(default)]
    pub textures: Option<u32>,
    #[serde(default)]
    pub effects: Option<u32>,
    #[serde(default)]
    pub post_process: Option<u32>,
    #[serde(default)]
    pub foliage: Option<u32>,
    #[serde(default)]
    pub vsync: Option<bool>,
    #[serde(default)]
    pub show_fps: Option<bool>,
    #[serde(default)]
    pub motion_blur: Option<bool>,
    #[serde(default)]
    pub record_replays: Option<bool>,
    #[serde(default)]
    pub reflex_mode: Option<u32>, // 0 = off, 1 = on, 2 = on+boost
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ConfigPreset {
    pub id: String,
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub fullscreen_mode: u32,
    pub fps_limit: f32,
    #[serde(default)]
    pub resolution_quality: Option<f32>,
    pub read_only: bool,
    pub description: String,
    pub raw_ini: Option<String>,
    #[serde(default)]
    pub extra: ExtraSettings,
    pub created_at: u64,
}

fn resolve_config_path(custom_path: Option<String>) -> Result<PathBuf, String> {
    if let Some(p) = custom_path {
        let trimmed = p.trim();
        if !trimmed.is_empty() {
            return Ok(PathBuf::from(trimmed));
        }
    }
    let local_app_data = std::env::var("LOCALAPPDATA")
        .map_err(|_| "Не удалось определить переменную окружения LOCALAPPDATA".to_string())?;
    Ok(PathBuf::from(local_app_data)
        .join("FortniteGame")
        .join("Saved")
        .join("Config")
        .join("WindowsClient")
        .join("GameUserSettings.ini"))
}

fn parse_ini_value(content: &str, key: &str) -> Option<String> {
    let prefix = format!("{}=", key);
    for line in content.lines() {
        let trimmed = line.trim();
        if let Some(val) = trimmed.strip_prefix(&prefix) {
            return Some(val.trim().to_string());
        }
    }
    None
}

fn set_ini_key_in_section(content: &str, section: &str, key: &str, value: &str) -> String {
    let prefix = format!("{}=", key);
    let section_header = format!("[{}]", section);
    let mut lines: Vec<String> = Vec::new();

    let mut in_target = false;
    let mut section_idx: Option<usize> = None;
    let mut replaced = false;

    for raw_line in content.lines() {
        let trimmed = raw_line.trim();
        if trimmed.starts_with('[') && trimmed.ends_with(']') {
            in_target = trimmed.eq_ignore_ascii_case(&section_header);
            if in_target {
                section_idx = Some(lines.len());
            }
            lines.push(raw_line.to_string());
            continue;
        }
        if trimmed.starts_with(&prefix) {
            if in_target {
                if !replaced {
                    lines.push(format!("{}={}", key, value));
                    replaced = true;
                }
            }
            // Drop duplicate/misplaced copies from other sections
            continue;
        }
        lines.push(raw_line.to_string());
    }

    if !replaced {
        if let Some(idx) = section_idx {
            lines.insert(idx + 1, format!("{}={}", key, value));
        } else {
            lines.push(String::new());
            lines.push(section_header);
            lines.push(format!("{}={}", key, value));
        }
    }

    let mut result = lines.join("\r\n");
    if content.ends_with('\n') && !result.ends_with('\n') {
        result.push_str("\r\n");
    }
    result
}

fn set_ini_key(content: &str, key: &str, value: &str) -> String {
    let prefix = format!("{}=", key);
    let mut found = false;
    let mut lines: Vec<String> = content
        .lines()
        .map(|line| {
            if line.trim_start().starts_with(&prefix) {
                found = true;
                format!("{}={}", key, value)
            } else {
                line.to_string()
            }
        })
        .collect();

    if !found {
        lines.push(format!("{}={}", key, value));
    }

    let mut result = lines.join("\r\n");
    if content.ends_with('\n') && !result.ends_with('\n') {
        result.push_str("\r\n");
    }
    result
}

fn build_config_info(path: &Path) -> Result<ConfigInfo, String> {
    if !path.exists() {
        return Ok(ConfigInfo {
            path: path.to_string_lossy().to_string(),
            exists: false,
            read_only: false,
            resolution_x: None,
            resolution_y: None,
            fullscreen_mode: None,
            frame_rate_limit: None,
        });
    }

    let metadata = fs::metadata(path).map_err(|e| format!("Ошибка чтения метаданных: {}", e))?;
    let read_only = metadata.permissions().readonly();
    let content = fs::read_to_string(path).map_err(|e| format!("Ошибка чтения файла: {}", e))?;

    let resolution_x = parse_ini_value(&content, "ResolutionSizeX").and_then(|v| v.parse().ok());
    let resolution_y = parse_ini_value(&content, "ResolutionSizeY").and_then(|v| v.parse().ok());
    let fullscreen_mode = parse_ini_value(&content, "FullscreenMode").and_then(|v| v.parse().ok());
    let frame_rate_limit =
        parse_ini_value(&content, "FrameRateLimit").and_then(|v| v.parse().ok());

    Ok(ConfigInfo {
        path: path.to_string_lossy().to_string(),
        exists: true,
        read_only,
        resolution_x,
        resolution_y,
        fullscreen_mode,
        frame_rate_limit,
    })
}

fn set_file_readonly(path: &Path, readonly: bool) -> Result<(), String> {
    let mut perms = fs::metadata(path)
        .map_err(|e| format!("Ошибка чтения прав файла: {}", e))?
        .permissions();
    perms.set_readonly(readonly);
    fs::set_permissions(path, perms).map_err(|e| format!("Ошибка изменения прав файла: {}", e))
}

#[tauri::command]
pub fn get_default_config_path() -> Result<String, String> {
    let path = resolve_config_path(None)?;
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn read_config_info(path: Option<String>) -> Result<ConfigInfo, String> {
    let resolved = resolve_config_path(path)?;
    build_config_info(&resolved)
}

#[tauri::command]
pub fn apply_resolution(
    path: Option<String>,
    width: u32,
    height: u32,
    fullscreen_mode: Option<u32>,
    fps_limit: Option<f32>,
    set_read_only: Option<bool>,
) -> Result<ConfigInfo, String> {
    let resolved = resolve_config_path(path)?;
    if !resolved.exists() {
        return Err(format!(
            "Файл конфига не найден: {}",
            resolved.to_string_lossy()
        ));
    }

    let was_readonly = fs::metadata(&resolved)
        .map_err(|e| format!("Ошибка чтения метаданных: {}", e))?
        .permissions()
        .readonly();

    if was_readonly {
        set_file_readonly(&resolved, false)?;
    }

    let mut content =
        fs::read_to_string(&resolved).map_err(|e| format!("Ошибка чтения конфига: {}", e))?;

    let w_str = width.to_string();
    let h_str = height.to_string();
    let gus = "/Script/FortniteGame.FortGameUserSettings";
    content = set_ini_key_in_section(&content, gus, "ResolutionSizeX", &w_str);
    content = set_ini_key_in_section(&content, gus, "ResolutionSizeY", &h_str);
    content = set_ini_key_in_section(&content, gus, "LastUserConfirmedResolutionSizeX", &w_str);
    content = set_ini_key_in_section(&content, gus, "LastUserConfirmedResolutionSizeY", &h_str);
    content = set_ini_key_in_section(&content, gus, "DesiredScreenWidth", &w_str);
    content = set_ini_key_in_section(&content, gus, "DesiredScreenHeight", &h_str);
    content = set_ini_key_in_section(&content, gus, "LastUserConfirmedDesiredScreenWidth", &w_str);
    content = set_ini_key_in_section(&content, gus, "LastUserConfirmedDesiredScreenHeight", &h_str);

    if let Some(mode) = fullscreen_mode {
        let mode_str = mode.to_string();
        content = set_ini_key_in_section(&content, gus, "FullscreenMode", &mode_str);
        content = set_ini_key_in_section(&content, gus, "LastConfirmedFullscreenMode", &mode_str);
        content = set_ini_key_in_section(&content, gus, "PreferredFullscreenMode", &mode_str);
    }

    if let Some(fps) = fps_limit {
        let fps_str = format!("{:.6}", fps);
        content = set_ini_key_in_section(&content, gus, "FrameRateLimit", &fps_str);
    }

    fs::write(&resolved, content).map_err(|e| format!("Ошибка записи конфига: {}", e))?;

    let final_ro = set_read_only.unwrap_or(was_readonly);
    set_file_readonly(&resolved, final_ro)?;

    build_config_info(&resolved)
}

#[tauri::command]
pub fn set_read_only(path: Option<String>, read_only: bool) -> Result<bool, String> {
    let resolved = resolve_config_path(path)?;
    if !resolved.exists() {
        return Err("Файл конфига не найден".to_string());
    }
    set_file_readonly(&resolved, read_only)?;
    Ok(read_only)
}

#[tauri::command]
pub fn create_backup(path: Option<String>) -> Result<String, String> {
    let resolved = resolve_config_path(path)?;
    if !resolved.exists() {
        return Err("Файл конфига не найден для создания резервной копии".to_string());
    }
    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let backup_name = format!("GameUserSettings.ini.bak.{}", ts);
    let backup_path = resolved
        .parent()
        .unwrap_or_else(|| Path::new("."))
        .join(backup_name);
    fs::copy(&resolved, &backup_path).map_err(|e| format!("Ошибка создания бэкапа: {}", e))?;
    Ok(backup_path.to_string_lossy().to_string())
}

#[cfg(target_os = "windows")]
mod win_proc {
    use std::ffi::c_void;

    const TH32CS_SNAPPROCESS: u32 = 0x0000_0002;
    const INVALID_HANDLE_VALUE: *mut c_void = -1isize as *mut c_void;

    #[repr(C)]
    struct ProcessEntry32W {
        dw_size: u32,
        cnt_usage: u32,
        th32_process_id: u32,
        th32_default_heap_id: usize,
        th32_module_id: u32,
        cnt_threads: u32,
        th32_parent_process_id: u32,
        pc_pri_class_base: i32,
        dw_flags: u32,
        sz_exe_file: [u16; 260],
    }

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn CreateToolhelp32Snapshot(dw_flags: u32, th32_process_id: u32) -> *mut c_void;
        fn Process32FirstW(h_snapshot: *mut c_void, lppe: *mut ProcessEntry32W) -> i32;
        fn Process32NextW(h_snapshot: *mut c_void, lppe: *mut ProcessEntry32W) -> i32;
        fn CloseHandle(h_object: *mut c_void) -> i32;
    }

    pub fn is_process_running(target_name: &str) -> bool {
        let target = target_name.to_lowercase();
        unsafe {
            let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
            if snap == INVALID_HANDLE_VALUE || snap.is_null() {
                return false;
            }

            let mut entry = ProcessEntry32W {
                dw_size: std::mem::size_of::<ProcessEntry32W>() as u32,
                cnt_usage: 0,
                th32_process_id: 0,
                th32_default_heap_id: 0,
                th32_module_id: 0,
                cnt_threads: 0,
                th32_parent_process_id: 0,
                pc_pri_class_base: 0,
                dw_flags: 0,
                sz_exe_file: [0u16; 260],
            };

            let mut found = false;
            if Process32FirstW(snap, &mut entry) != 0 {
                loop {
                    let len = entry
                        .sz_exe_file
                        .iter()
                        .position(|&c| c == 0)
                        .unwrap_or(entry.sz_exe_file.len());
                    let name = String::from_utf16_lossy(&entry.sz_exe_file[..len]).to_lowercase();
                    if name == target {
                        found = true;
                        break;
                    }
                    if Process32NextW(snap, &mut entry) == 0 {
                        break;
                    }
                }
            }

            CloseHandle(snap);
            found
        }
    }
}

#[tauri::command]
pub fn is_fortnite_running() -> bool {
    #[cfg(target_os = "windows")]
    {
        win_proc::is_process_running("FortniteClient-Win64-Shipping.exe")
    }
    #[cfg(not(target_os = "windows"))]
    {
        false
    }
}

#[tauri::command]
pub fn launch_fortnite() -> Result<(), String> {
    hidden_cmd("cmd")
        .args([
            "/C",
            "start",
            "",
            "com.epicgames.launcher://apps/fn%3A4fe75bbc5a674f4f9b356b5c90567da5%3AFortnite?action=launch&silent=true",
        ])
        .spawn()
        .map_err(|e| format!("Не удалось запустить Fortnite: {}", e))?;
    Ok(())
}

#[tauri::command]
pub fn restart_fortnite() -> Result<(), String> {
    std::thread::spawn(|| {
        let _ = hidden_cmd("taskkill")
            .args(["/IM", "FortniteClient-Win64-Shipping.exe"])
            .output();
        for _ in 0..10 {
            std::thread::sleep(std::time::Duration::from_millis(400));
            if !is_fortnite_running() {
                break;
            }
        }
        if is_fortnite_running() {
            let _ = hidden_cmd("taskkill")
                .args(["/F", "/IM", "FortniteClient-Win64-Shipping.exe", "/T"])
                .output();
            std::thread::sleep(std::time::Duration::from_millis(1200));
        }
        let _ = launch_fortnite();
    });
    Ok(())
}

#[tauri::command]
pub fn open_config_file(path: Option<String>) -> Result<(), String> {
    let resolved = resolve_config_path(path)?;
    if !resolved.exists() {
        return Err(format!(
            "Файл конфига не найден: {}",
            resolved.to_string_lossy()
        ));
    }
    hidden_cmd("cmd")
        .args(["/C", "start", ""])
        .arg(&resolved)
        .spawn()
        .map_err(|e| format!("Не удалось открыть файл: {}", e))?;
    Ok(())
}

#[tauri::command]
pub fn open_config_folder(path: Option<String>) -> Result<(), String> {
    let resolved = resolve_config_path(path)?;
    if resolved.exists() {
        Command::new("explorer")
            .arg("/select,")
            .arg(&resolved)
            .spawn()
            .map_err(|e| format!("Не удалось открыть Проводник: {}", e))?;
    } else if let Some(parent) = resolved.parent() {
        if parent.exists() {
            Command::new("explorer")
                .arg(parent)
                .spawn()
                .map_err(|e| format!("Не удалось открыть папку: {}", e))?;
        } else {
            return Err("Папка конфига не существует".to_string());
        }
    }
    Ok(())
}

fn presets_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Не удалось получить app_data_dir: {}", e))?;
    if !dir.exists() {
        fs::create_dir_all(&dir).map_err(|e| format!("Не удалось создать папку данных: {}", e))?;
    }
    Ok(dir.join("fconfig_presets.json"))
}

fn load_presets_from_disk(app: &AppHandle) -> Result<Vec<ConfigPreset>, String> {
    let path = presets_file_path(app)?;
    if !path.exists() {
        return Ok(Vec::new());
    }
    let data = fs::read_to_string(&path).map_err(|e| format!("Ошибка чтения пресетов: {}", e))?;
    serde_json::from_str(&data).map_err(|e| format!("Ошибка парсинга пресетов: {}", e))
}

fn save_presets_to_disk(app: &AppHandle, presets: &[ConfigPreset]) -> Result<(), String> {
    let path = presets_file_path(app)?;
    let data = serde_json::to_string_pretty(presets)
        .map_err(|e| format!("Ошибка сериализации пресетов: {}", e))?;
    fs::write(&path, data).map_err(|e| format!("Ошибка сохранения пресетов: {}", e))
}

#[tauri::command]
pub fn list_presets(app: AppHandle) -> Result<Vec<ConfigPreset>, String> {
    load_presets_from_disk(&app)
}

fn parse_bool_ini(content: &str, key: &str) -> Option<bool> {
    parse_ini_value(content, key).and_then(|v| match v.to_lowercase().as_str() {
        "true" | "1" => Some(true),
        "false" | "0" => Some(false),
        _ => None,
    })
}

fn extract_extra_from_ini(content: &str) -> ExtraSettings {
    let feature_level = parse_ini_value(content, "PreferredFeatureLevel").map(|v| v.to_lowercase());
    let prefer_dx12 = parse_bool_ini(content, "bPreferD3D12InGame");
    let preferred_rhi = parse_ini_value(content, "PreferredRHI").map(|v| v.to_lowercase());
    let render_mode = match (feature_level.as_deref(), preferred_rhi.as_deref(), prefer_dx12) {
        (Some("es31"), _, _) | (Some("1"), _, _) => Some("perf".to_string()),
        (Some("sm6"), _, _) | (Some("2"), _, _) | (_, Some("dx12"), _) | (_, _, Some(true)) => {
            Some("dx12".to_string())
        }
        (Some("d3d11"), _, _)
        | (Some("sm5"), _, _)
        | (Some("0"), _, _)
        | (_, Some("dx11"), _)
        | (_, _, Some(false)) => Some("dx11".to_string()),
        _ => None,
    };

    ExtraSettings {
        render_mode,
        view_distance: parse_ini_value(content, "sg.ViewDistanceQuality")
            .and_then(|v| v.parse().ok()),
        shadows: parse_ini_value(content, "sg.ShadowQuality").and_then(|v| v.parse().ok()),
        global_illumination: parse_ini_value(content, "sg.GlobalIlluminationQuality")
            .and_then(|v| v.parse().ok()),
        reflections: parse_ini_value(content, "sg.ReflectionQuality").and_then(|v| v.parse().ok()),
        anti_aliasing: parse_ini_value(content, "sg.AntiAliasingQuality")
            .and_then(|v| v.parse().ok()),
        aa_method: parse_ini_value(content, "FortAntiAliasingMethod"),
        textures: parse_ini_value(content, "sg.TextureQuality").and_then(|v| v.parse().ok()),
        effects: parse_ini_value(content, "sg.EffectsQuality").and_then(|v| v.parse().ok()),
        post_process: parse_ini_value(content, "sg.PostProcessQuality")
            .and_then(|v| v.parse().ok()),
        foliage: parse_ini_value(content, "sg.FoliageQuality").and_then(|v| v.parse().ok()),
        vsync: parse_bool_ini(content, "bUseVSync"),
        show_fps: parse_bool_ini(content, "bShowFPS"),
        motion_blur: parse_bool_ini(content, "bMotionBlur"),
        record_replays: parse_bool_ini(content, "bRecordReplays"),
        reflex_mode: parse_ini_value(content, "LatencyTweak2").and_then(|v| v.parse().ok()),
    }
}

#[tauri::command]
pub fn save_preset(
    app: AppHandle,
    name: String,
    width: u32,
    height: u32,
    fullscreen_mode: u32,
    fps_limit: f32,
    resolution_quality: Option<f32>,
    read_only: bool,
    description: Option<String>,
    capture_current_ini: Option<bool>,
    config_path: Option<String>,
    raw_ini_override: Option<String>,
) -> Result<Vec<ConfigPreset>, String> {
    let mut presets = load_presets_from_disk(&app)?;
    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);

    let raw_ini = if let Some(override_ini) = raw_ini_override {
        Some(override_ini)
    } else if capture_current_ini.unwrap_or(true) {
        let resolved = resolve_config_path(config_path)?;
        if resolved.exists() {
            fs::read_to_string(&resolved).ok()
        } else {
            None
        }
    } else {
        None
    };

    let extra = raw_ini
        .as_deref()
        .map(extract_extra_from_ini)
        .unwrap_or_default();

    let rq = resolution_quality.or_else(|| {
        raw_ini
            .as_deref()
            .and_then(|c| parse_ini_value(c, "sg.ResolutionQuality"))
            .and_then(|v| v.parse().ok())
    });

    let preset = ConfigPreset {
        id: format!("preset_{}", ts),
        name,
        width,
        height,
        fullscreen_mode,
        fps_limit,
        resolution_quality: rq,
        read_only,
        description: description.unwrap_or_default(),
        raw_ini,
        extra,
        created_at: ts,
    };

    presets.push(preset);
    save_presets_to_disk(&app, &presets)?;
    Ok(presets)
}

#[tauri::command]
pub fn update_preset(
    app: AppHandle,
    id: String,
    name: String,
    width: u32,
    height: u32,
    fullscreen_mode: u32,
    fps_limit: f32,
    resolution_quality: Option<f32>,
    read_only: bool,
    extra: Option<ExtraSettings>,
    recapture_ini: Option<bool>,
    config_path: Option<String>,
) -> Result<Vec<ConfigPreset>, String> {
    let mut presets = load_presets_from_disk(&app)?;
    let preset = presets
        .iter_mut()
        .find(|p| p.id == id)
        .ok_or_else(|| "Пресет не найден".to_string())?;

    preset.name = name;
    preset.width = width;
    preset.height = height;
    preset.fullscreen_mode = fullscreen_mode;
    preset.fps_limit = fps_limit;
    preset.resolution_quality = resolution_quality;
    preset.read_only = read_only;
    if let Some(ex) = extra {
        preset.extra = ex;
    }

    if recapture_ini.unwrap_or(false) {
        let resolved = resolve_config_path(config_path)?;
        if resolved.exists() {
            if let Ok(content) = fs::read_to_string(&resolved) {
                preset.extra = extract_extra_from_ini(&content);
                preset.raw_ini = Some(content);
            }
        }
    }

    save_presets_to_disk(&app, &presets)?;
    Ok(presets)
}

#[tauri::command]
pub fn delete_preset(app: AppHandle, id: String) -> Result<Vec<ConfigPreset>, String> {
    let mut presets = load_presets_from_disk(&app)?;
    presets.retain(|p| p.id != id);
    save_presets_to_disk(&app, &presets)?;
    Ok(presets)
}

fn preserve_game_mode_keys(current: &str, incoming: &str) -> String {
    let single_keys = [
        "SubGameLastSelectedTime_Athena",
        "SubGameLastSelectedTime_Campaign",
        "LastSelectedIsland",
        "LastPlayedIsland",
        "LastSelectedPlaylist",
        "LastSelectedFillOption",
        "bLastSelectedPrivateMatchOption",
        "LastSelectedChildActivityMap",
    ];

    let mut result = incoming.to_string();
    for key in single_keys {
        if let Some(val) = parse_ini_value(current, key) {
            result = set_ini_key(&result, key, &val);
        }
    }

    let current_recent: Vec<&str> = current
        .lines()
        .filter(|l| l.trim_start().starts_with("RecentSelections="))
        .collect();
    if !current_recent.is_empty() {
        let mut lines: Vec<String> = result
            .lines()
            .filter(|l| !l.trim_start().starts_with("RecentSelections="))
            .map(|l| l.to_string())
            .collect();
        for r in current_recent {
            lines.push(r.to_string());
        }
        result = lines.join("\r\n");
        if incoming.ends_with('\n') && !result.ends_with('\n') {
            result.push_str("\r\n");
        }
    }

    result
}

#[tauri::command]
pub fn apply_preset(
    app: AppHandle,
    id: String,
    path: Option<String>,
) -> Result<ConfigInfo, String> {
    let presets = load_presets_from_disk(&app)?;
    let preset = presets
        .into_iter()
        .find(|p| p.id == id)
        .ok_or_else(|| "Пресет не найден".to_string())?;

    let resolved = resolve_config_path(path.clone())?;
    let initial_ro = if resolved.exists() {
        fs::metadata(&resolved)
            .map_err(|e| format!("Ошибка метаданных: {}", e))?
            .permissions()
            .readonly()
    } else {
        false
    };

    if let Some(raw) = preset.raw_ini {
        let mut final_raw = raw;
        if resolved.exists() {
            if initial_ro {
                set_file_readonly(&resolved, false)?;
            }
            if let Ok(current_content) = fs::read_to_string(&resolved) {
                final_raw = preserve_game_mode_keys(&current_content, &final_raw);
            }
            let _ = create_backup(path.clone());
        } else if let Some(parent) = resolved.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("Ошибка создания папки: {}", e))?;
        }
        fs::write(&resolved, final_raw).map_err(|e| format!("Ошибка записи пресета: {}", e))?;
        set_file_readonly(&resolved, initial_ro)?;
    }

    if resolved.exists() {
        let was_ro = fs::metadata(&resolved)
            .map_err(|e| format!("Ошибка метаданных: {}", e))?
            .permissions()
            .readonly();
        if was_ro {
            set_file_readonly(&resolved, false)?;
        }
        let mut content = fs::read_to_string(&resolved)
            .map_err(|e| format!("Ошибка чтения конфига: {}", e))?;

        let gus = "/Script/FortniteGame.FortGameUserSettings";
        let sg = "ScalabilityGroups";
        let d3d = "D3DRHIPreference";

        if let Some(rq) = preset.resolution_quality {
            content = set_ini_key_in_section(&content, sg, "sg.ResolutionQuality", &format!("{:.6}", rq));
        }

        let ex = &preset.extra;
        if let Some(ref rm) = ex.render_mode {
            match rm.as_str() {
                "dx12" => {
                    content = set_ini_key_in_section(&content, d3d, "bPreferD3D12InGame", "True");
                    content = set_ini_key_in_section(&content, d3d, "PreferredRHI", "dx12");
                    content = set_ini_key_in_section(&content, d3d, "PreferredFeatureLevel", "sm6");
                }
                "perf" => {
                    content = set_ini_key_in_section(&content, d3d, "bPreferD3D12InGame", "False");
                    content = set_ini_key_in_section(&content, d3d, "PreferredRHI", "dx11");
                    content = set_ini_key_in_section(&content, d3d, "PreferredFeatureLevel", "es31");
                }
                _ => {
                    content = set_ini_key_in_section(&content, d3d, "bPreferD3D12InGame", "False");
                    content = set_ini_key_in_section(&content, d3d, "PreferredRHI", "dx11");
                    content = set_ini_key_in_section(&content, d3d, "PreferredFeatureLevel", "d3d11");
                }
            }
        }
        if let Some(v) = ex.view_distance {
            content = set_ini_key_in_section(&content, sg, "sg.ViewDistanceQuality", &v.to_string());
        }
        if let Some(v) = ex.shadows {
            content = set_ini_key_in_section(&content, sg, "sg.ShadowQuality", &v.to_string());
        }
        if let Some(v) = ex.global_illumination {
            content = set_ini_key_in_section(&content, sg, "sg.GlobalIlluminationQuality", &v.to_string());
        }
        if let Some(v) = ex.reflections {
            content = set_ini_key_in_section(&content, sg, "sg.ReflectionQuality", &v.to_string());
        }
        if let Some(v) = ex.anti_aliasing {
            content = set_ini_key_in_section(&content, sg, "sg.AntiAliasingQuality", &v.to_string());
        }
        if let Some(v) = ex.textures {
            content = set_ini_key_in_section(&content, sg, "sg.TextureQuality", &v.to_string());
        }
        if let Some(v) = ex.effects {
            content = set_ini_key_in_section(&content, sg, "sg.EffectsQuality", &v.to_string());
        }
        if let Some(v) = ex.post_process {
            content = set_ini_key_in_section(&content, sg, "sg.PostProcessQuality", &v.to_string());
        }
        if let Some(v) = ex.foliage {
            content = set_ini_key_in_section(&content, sg, "sg.FoliageQuality", &v.to_string());
        }
        if let Some(v) = ex.vsync {
            content = set_ini_key_in_section(&content, gus, "bUseVSync", if v { "True" } else { "False" });
        }
        if let Some(v) = ex.show_fps {
            content = set_ini_key_in_section(&content, gus, "bShowFPS", if v { "True" } else { "False" });
        }
        if let Some(v) = ex.motion_blur {
            content = set_ini_key_in_section(&content, gus, "bMotionBlur", if v { "True" } else { "False" });
        }
        if let Some(v) = ex.record_replays {
            content = set_ini_key_in_section(&content, gus, "bRecordReplays", if v { "True" } else { "False" });
        }
        if let Some(v) = ex.reflex_mode {
            content = set_ini_key_in_section(&content, gus, "LatencyTweak2", &v.to_string());
        }

        fs::write(&resolved, content).map_err(|e| format!("Ошибка записи конфига: {}", e))?;
        set_file_readonly(&resolved, was_ro)?;
    }

    apply_resolution(
        path,
        preset.width,
        preset.height,
        Some(preset.fullscreen_mode),
        Some(preset.fps_limit),
        None,
    )
}
