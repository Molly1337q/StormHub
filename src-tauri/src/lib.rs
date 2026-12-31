mod crosshair;
mod custom_macros;
mod discord_rpc;
mod edit_macro;
mod fast_loot_macro;
mod fconfig;
mod overlay;
mod zapret;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::OnceLock;

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{LogicalSize, Manager, RunEvent, Size, WebviewWindowBuilder, WindowEvent};

static SHOULD_EXIT: AtomicBool = AtomicBool::new(false);
static SHOW_ITEM: OnceLock<MenuItem<tauri::Wry>> = OnceLock::new();

fn update_tray_show_text(is_open: bool) {
  if let Some(item) = SHOW_ITEM.get() {
    let _ = item.set_text(if is_open { "Свернуть" } else { "Открыть" });
  }
}

fn apply_no_sysmenu(window: &tauri::WebviewWindow) {
  #[cfg(target_os = "windows")]
  if let Ok(hwnd) = window.hwnd() {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
      GetWindowLongW, SetWindowLongW, GWL_STYLE, WS_MAXIMIZEBOX, WS_MINIMIZEBOX, WS_SYSMENU,
    };
    unsafe {
      let hwnd = HWND(hwnd.0);
      let style = GetWindowLongW(hwnd, GWL_STYLE);
      let new_style = style & !((WS_SYSMENU.0 | WS_MAXIMIZEBOX.0 | WS_MINIMIZEBOX.0) as i32);
      SetWindowLongW(hwnd, GWL_STYLE, new_style);
    }
  }
}

fn show_or_recreate_main_window(app: &tauri::AppHandle) {
  if let Some(window) = app.get_webview_window("main") {
    let _ = window.close();
    update_tray_show_text(false);
    discord_rpc::set_window_hidden(true);
    return;
  }
  if let Some(cfg) = app.config().app.windows.first() {
    if let Ok(window) = WebviewWindowBuilder::from_config(app, cfg).and_then(|b| b.build()) {
      apply_no_sysmenu(&window);
      let _ = window.show();
      let _ = window.set_focus();
      update_tray_show_text(true);
      discord_rpc::set_window_hidden(false);
    }
  }
}

#[tauri::command]
fn update_edit_config(
  master_enabled: bool,
  enabled: bool,
  select_key: String,
  edit_key: String,
  toggle_key: String,
  delay_ms: u64,
  notifications_enabled: bool,
  overlay_position: String,
  lang: String,
  theme: String,
  accent: String,
) {
  edit_macro::update_config(
    master_enabled,
    enabled,
    &select_key,
    &edit_key,
    &toggle_key,
    delay_ms,
    notifications_enabled,
    &overlay_position,
    &lang,
    &theme,
    &accent,
  );
}

#[tauri::command]
fn trigger_overlay_toast(active: bool) {
  edit_macro::show_overlay(active);
}

#[tauri::command]
fn update_custom_macros(macros: Vec<custom_macros::CustomMacroDto>) {
  custom_macros::update_macros(macros);
}

#[tauri::command]
fn update_fast_loot_config(
  enabled: bool,
  trigger_key: String,
  loot_key: String,
  delay_ms: u64,
) {
  fast_loot_macro::update_config(enabled, &trigger_key, &loot_key, delay_ms);
}

#[tauri::command]
fn update_crosshair_config(state: crosshair::CrosshairStateDto) {
  crosshair::update_state(state);
}

#[tauri::command]
fn set_crosshair_center_guide(show: bool) {
  crosshair::set_center_guide(show);
}

#[tauri::command]
fn update_game_filter(enabled: bool, processes: Vec<String>) {
  edit_macro::update_game_filter(enabled, processes);
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct AutostartState {
  enabled: bool,
  start_minimized: bool,
}

#[cfg(target_os = "windows")]
const AUTOSTART_REG_KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
#[cfg(target_os = "windows")]
const AUTOSTART_REG_NAME: &str = "StormHub";

#[tauri::command]
fn get_autostart_state() -> AutostartState {
  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;
    let out = std::process::Command::new("reg.exe")
      .args(["query", AUTOSTART_REG_KEY, "/v", AUTOSTART_REG_NAME])
      .creation_flags(0x0800_0000)
      .output();
    if let Ok(o) = out {
      if o.status.success() {
        let text = String::from_utf8_lossy(&o.stdout);
        let minimized = text.to_lowercase().contains("--minimized");
        return AutostartState {
          enabled: true,
          start_minimized: minimized,
        };
      }
    }
  }
  AutostartState {
    enabled: false,
    start_minimized: false,
  }
}

#[tauri::command]
fn set_autostart(enabled: bool, start_minimized: bool) -> Result<AutostartState, String> {
  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;
    if enabled {
      let exe = std::env::current_exe()
        .map_err(|e| format!("Failed to get executable path: {e}"))?;
      let value = if start_minimized {
        format!("\"{}\" --minimized", exe.to_string_lossy())
      } else {
        format!("\"{}\"", exe.to_string_lossy())
      };
      let status = std::process::Command::new("reg.exe")
        .args([
          "add",
          AUTOSTART_REG_KEY,
          "/v",
          AUTOSTART_REG_NAME,
          "/t",
          "REG_SZ",
          "/d",
          &value,
          "/f",
        ])
        .creation_flags(0x0800_0000)
        .status()
        .map_err(|e| format!("Failed to update registry: {e}"))?;
      if !status.success() {
        return Err("Failed to enable autostart".to_string());
      }
      return Ok(AutostartState {
        enabled: true,
        start_minimized,
      });
    } else {
      let _ = std::process::Command::new("reg.exe")
        .args(["delete", AUTOSTART_REG_KEY, "/v", AUTOSTART_REG_NAME, "/f"])
        .creation_flags(0x0800_0000)
        .status();
      return Ok(AutostartState {
        enabled: false,
        start_minimized,
      });
    }
  }
  #[cfg(not(target_os = "windows"))]
  Ok(AutostartState {
    enabled: false,
    start_minimized,
  })
}

#[tauri::command]
fn update_discord_rpc(
  enabled: bool,
  details: String,
  is_en: bool,
  show_macros: Option<bool>,
  show_crosshair: Option<bool>,
  show_zapret: Option<bool>,
  show_button: Option<bool>,
) {
  discord_rpc::update(discord_rpc::RpcOptions {
    enabled,
    details,
    is_en,
    show_macros: show_macros.unwrap_or(true),
    show_crosshair: show_crosshair.unwrap_or(true),
    show_zapret: show_zapret.unwrap_or(true),
    show_button: show_button.unwrap_or(true),
  });
}

#[derive(serde::Deserialize, serde::Serialize)]
struct PackAssetDto {
  name: String,
  data_url: String,
}

#[derive(serde::Serialize)]
struct ImportedPackDto {
  folder: String,
  json: Option<String>,
  code: Option<String>,
  assets: Vec<PackAssetDto>,
}

fn pick_folder_dialog() -> Option<String> {
  let out = std::process::Command::new("powershell")
    .args([
      "-NoProfile",
      "-STA",
      "-Command",
      "Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.FolderBrowserDialog; if ($d.ShowDialog() -eq 'OK') { $d.SelectedPath }",
    ])
    .output()
    .ok()?;
  let path = String::from_utf8_lossy(&out.stdout).trim().to_string();
  if path.is_empty() { None } else { Some(path) }
}

#[tauri::command]
fn export_crosshair_pack(
  name: String,
  json: String,
  svg: String,
  code: String,
  assets: Vec<PackAssetDto>,
  folder: Option<String>,
) -> Result<Option<String>, String> {
  let base_dir = match folder.filter(|s| !s.trim().is_empty()) {
    Some(f) => f,
    None => match pick_folder_dialog() {
      Some(f) => f,
      None => return Ok(None),
    },
  };
  let safe: String = name
    .chars()
    .map(|c| if c.is_alphanumeric() || c == '-' || c == '_' { c } else { '_' })
    .collect();
  let folder_name = if safe.trim().is_empty() { "crosshair" } else { safe.trim() };
  let target = std::path::PathBuf::from(base_dir).join(folder_name);
  let assets_dir = target.join("assets");
  std::fs::create_dir_all(&assets_dir).map_err(|e| e.to_string())?;
  std::fs::write(target.join("crosshair.json"), json).map_err(|e| e.to_string())?;
  std::fs::write(target.join("preview.svg"), svg).map_err(|e| e.to_string())?;
  std::fs::write(target.join("code.txt"), code).map_err(|e| e.to_string())?;
  for asset in assets {
    if let Some((_, bytes)) = crosshair::decode_data_url_with_ext(&asset.data_url) {
      let file_name = std::path::Path::new(&asset.name)
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "asset.png".to_string());
      std::fs::write(assets_dir.join(file_name), bytes).map_err(|e| e.to_string())?;
    }
  }
  Ok(Some(target.to_string_lossy().to_string()))
}

#[tauri::command]
fn import_crosshair_pack(folder: Option<String>) -> Result<Option<ImportedPackDto>, String> {
  let dir = match folder.filter(|s| !s.trim().is_empty()) {
    Some(f) => f,
    None => match pick_folder_dialog() {
      Some(f) => f,
      None => return Ok(None),
    },
  };
  let raw_root = std::path::PathBuf::from(&dir);
  let root = if raw_root.is_file() {
    raw_root.parent().map(|p| p.to_path_buf()).unwrap_or(raw_root)
  } else {
    raw_root
  };
  let mut json = None;
  let mut code = None;
  let mut assets = Vec::new();

  let read_assets_from = |folder: &std::path::Path, prefix: &str, out: &mut Vec<PackAssetDto>| {
    if let Ok(entries) = std::fs::read_dir(folder) {
      for entry in entries.flatten() {
        let p = entry.path();
        if !p.is_file() {
          continue;
        }
        let fname = p
          .file_name()
          .and_then(|n| n.to_str())
          .unwrap_or("asset")
          .to_string();
        if prefix.is_empty() && fname.eq_ignore_ascii_case("preview.svg") {
          continue;
        }
        let ext = p
          .extension()
          .and_then(|e| e.to_str())
          .unwrap_or("")
          .to_ascii_lowercase();
        let mime = match ext.as_str() {
          "png" => "image/png",
          "jpg" | "jpeg" => "image/jpeg",
          "gif" => "image/gif",
          "svg" => "image/svg+xml",
          "webp" => "image/webp",
          _ => continue,
        };
        if let Ok(bytes) = std::fs::read(&p) {
          let data_url = format!("data:{};base64,{}", mime, crosshair::encode_base64(&bytes));
          out.push(PackAssetDto {
            name: format!("{}{}", prefix, fname),
            data_url,
          });
        }
      }
    }
  };

  let cj = root.join("crosshair.json");
  if cj.is_file() {
    json = std::fs::read_to_string(&cj).ok();
  } else if let Ok(entries) = std::fs::read_dir(&root) {
    for entry in entries.flatten() {
      let p = entry.path();
      if p.is_file()
        && p
          .extension()
          .and_then(|e| e.to_str())
          .map(|e| e.eq_ignore_ascii_case("json"))
          .unwrap_or(false)
      {
        json = std::fs::read_to_string(&p).ok();
        break;
      }
    }
  }

  let ct = root.join("code.txt");
  if ct.is_file() {
    code = std::fs::read_to_string(&ct).ok();
  }

  read_assets_from(&root.join("assets"), "assets/", &mut assets);
  read_assets_from(&root, "", &mut assets);

  Ok(Some(ImportedPackDto {
    folder: dir,
    json,
    code,
    assets,
  }))
}

#[tauri::command]
fn pick_exe_file() -> Option<String> {
  let out = std::process::Command::new("powershell")
    .args([
      "-NoProfile",
      "-STA",
      "-Command",
      "Add-Type -AssemblyName System.Windows.Forms; $f = New-Object System.Windows.Forms.OpenFileDialog; $f.Filter = 'Executable (*.exe)|*.exe'; if ($f.ShowDialog() -eq 'OK') { [System.IO.Path]::GetFileName($f.FileName) }",
    ])
    .output()
    .ok()?;
  let name = String::from_utf8_lossy(&out.stdout).trim().to_string();
  if name.is_empty() { None } else { Some(name) }
}

#[derive(serde::Serialize)]
struct FsEntryDto {
  name: String,
  path: String,
  is_dir: bool,
  size: u64,
  ext: String,
}

#[derive(serde::Serialize)]
struct FsListDto {
  current: String,
  parent: Option<String>,
  entries: Vec<FsEntryDto>,
}

#[derive(serde::Serialize)]
struct QuickPathsDto {
  desktop: String,
  downloads: String,
  documents: String,
  home: String,
  drives: Vec<String>,
}

#[tauri::command]
fn get_quick_paths() -> QuickPathsDto {
  let home = std::env::var("USERPROFILE").unwrap_or_else(|_| "C:\\".to_string());
  let home_path = std::path::PathBuf::from(&home);
  let desktop = home_path.join("Desktop").to_string_lossy().to_string();
  let downloads = home_path.join("Downloads").to_string_lossy().to_string();
  let documents = home_path.join("Documents").to_string_lossy().to_string();
  let mut drives = Vec::new();
  for b in b'A'..=b'Z' {
    let d = format!("{}:\\", b as char);
    if std::path::Path::new(&d).exists() {
      drives.push(d);
    }
  }
  QuickPathsDto {
    desktop,
    downloads,
    documents,
    home,
    drives,
  }
}

#[tauri::command]
fn list_fs_entries(dir: String) -> Result<FsListDto, String> {
  let target = if dir.trim().is_empty() {
    std::env::var("USERPROFILE").unwrap_or_else(|_| "C:\\".to_string())
  } else {
    dir.trim().to_string()
  };
  let path = std::path::PathBuf::from(&target);
  let read = std::fs::read_dir(&path).map_err(|e| e.to_string())?;
  let mut entries = Vec::new();
  for item in read.flatten() {
    let p = item.path();
    let name = item.file_name().to_string_lossy().to_string();
    let meta = item.metadata().ok();
    let is_dir = meta.as_ref().map(|m| m.is_dir()).unwrap_or(false);
    let size = if is_dir {
      0
    } else {
      meta.as_ref().map(|m| m.len()).unwrap_or(0)
    };
    let ext = if is_dir {
      String::new()
    } else {
      p.extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_lowercase())
        .unwrap_or_default()
    };
    entries.push(FsEntryDto {
      name,
      path: p.to_string_lossy().to_string(),
      is_dir,
      size,
      ext,
    });
  }
  entries.sort_by(|a, b| match (a.is_dir, b.is_dir) {
    (true, false) => std::cmp::Ordering::Less,
    (false, true) => std::cmp::Ordering::Greater,
    _ => a.name.to_lowercase().cmp(&b.name.to_lowercase()),
  });
  let current = path.to_string_lossy().to_string();
  let parent = path.parent().map(|p| p.to_string_lossy().to_string());
  Ok(FsListDto {
    current,
    parent,
    entries,
  })
}

#[tauri::command]
fn read_fs_file_text(path: String) -> Result<String, String> {
  std::fs::read_to_string(path.trim()).map_err(|e| e.to_string())
}

#[tauri::command]
fn write_fs_file_text(path: String, content: String) -> Result<(), String> {
  std::fs::write(path.trim(), content).map_err(|e| e.to_string())
}

#[tauri::command]
fn create_fs_dir(path: String) -> Result<(), String> {
  std::fs::create_dir_all(path.trim()).map_err(|e| e.to_string())
}

#[tauri::command]
fn read_fs_file_data_url(path: String) -> Result<String, String> {
  let p = std::path::PathBuf::from(path.trim());
  let bytes = std::fs::read(&p).map_err(|e| e.to_string())?;
  let ext = p
    .extension()
    .and_then(|s| s.to_str())
    .unwrap_or("")
    .to_ascii_lowercase();
  let mime = match ext.as_str() {
    "svg" => "image/svg+xml",
    "png" => "image/png",
    "jpg" | "jpeg" => "image/jpeg",
    "gif" => "image/gif",
    "webp" => "image/webp",
    _ => "application/octet-stream",
  };
  Ok(format!("data:{};base64,{}", mime, crosshair::encode_base64(&bytes)))
}

#[tauri::command]
fn set_window_size(window: tauri::WebviewWindow, width: f64, height: f64) {
  let _ = window.set_size(tauri::Size::Logical(tauri::LogicalSize {
    width: width.clamp(800.0, 2560.0),
    height: height.clamp(560.0, 1600.0),
  }));
  let _ = window.center();
}

#[tauri::command]
fn open_external_url(url: String) {
  if url.starts_with("https://") && !url.chars().any(|c| "&|<>^\"\r\n".contains(c)) {
    let _ = std::process::Command::new("cmd")
      .args(["/C", "start", "", &url])
      .spawn();
  }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
      if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
      }
    }))
    .plugin(tauri_plugin_store::Builder::new().build())
    .invoke_handler(tauri::generate_handler![
      update_edit_config,
      update_fast_loot_config,
      update_crosshair_config,
      set_crosshair_center_guide,
      export_crosshair_pack,
      import_crosshair_pack,
      trigger_overlay_toast,
      update_custom_macros,
      update_game_filter,
      update_discord_rpc,
      pick_exe_file,
      get_quick_paths,
      list_fs_entries,
      read_fs_file_text,
      write_fs_file_text,
      create_fs_dir,
      read_fs_file_data_url,
      set_window_size,
      open_external_url,
      fconfig::get_default_config_path,
      fconfig::read_config_info,
      fconfig::apply_resolution,
      fconfig::set_read_only,
      fconfig::create_backup,
      fconfig::is_fortnite_running,
      fconfig::launch_fortnite,
      fconfig::restart_fortnite,
      fconfig::open_config_file,
      fconfig::open_config_folder,
      fconfig::list_presets,
      fconfig::save_preset,
      fconfig::update_preset,
      fconfig::delete_preset,
      fconfig::apply_preset,
      zapret::zapret_detect_default_path,
      zapret::zapret_get_status,
      zapret::zapret_start_strategy,
      zapret::zapret_start_service,
      zapret::zapret_stop,
      zapret::zapret_install_service,
      zapret::zapret_remove_service,
      zapret::zapret_set_game_filter,
      zapret::zapret_set_ipset_mode,
      zapret::zapret_set_youtube_ws,
      zapret::zapret_set_check_updates,
      zapret::zapret_replace_active_fake,
      zapret::zapret_run_diagnostics,
      zapret::zapret_check_targets,
      zapret::zapret_update_check,
      zapret::zapret_update_ipset,
      zapret::zapret_open_folder,
      zapret::zapret_read_list,
      zapret::zapret_save_list,
      zapret::zapret_update_hosts,
      zapret::zapret_clear_discord_cache,
      zapret::zapret_fix_conflicts,
      zapret::zapret_run_tests_script,
      zapret::zapret_run_full_benchmark,
      zapret::zapret_cancel_benchmark,
      get_autostart_state,
      set_autostart
    ])
    .setup(|app| {
      edit_macro::init(app.handle().clone());
      crosshair::init(Some(app.handle().clone()));
      discord_rpc::init();
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }

      let start_minimized = std::env::args().any(|a| a == "--minimized");

      if let Some(window) = app.get_webview_window("main") {
        apply_no_sysmenu(&window);
        if let Ok(Some(monitor)) = window.current_monitor() {
          let scale = monitor.scale_factor();
          let monitor_size = monitor.size().to_logical::<f64>(scale);
          let max_w = (monitor_size.width * 0.9).floor();
          let max_h = (monitor_size.height * 0.9).floor();

          if max_w < 960.0 || max_h < 680.0 {
            let target_w = 960.0_f64.min(max_w);
            let target_h = 680.0_f64.min(max_h);
            let _ = window.set_size(Size::Logical(LogicalSize::new(target_w, target_h)));
            let _ = window.center();
          }
        }
        if start_minimized {
          let _ = window.hide();
          discord_rpc::set_window_hidden(true);
        } else {
          let _ = window.unminimize();
          let _ = window.show();
          let _ = window.set_focus();
        }
      }

      let show_item = MenuItem::with_id(
        app,
        "show",
        if start_minimized { "Открыть" } else { "Свернуть" },
        true,
        None::<&str>,
      )?;
      let _ = SHOW_ITEM.set(show_item.clone());
      let quit_item = MenuItem::with_id(app, "quit", "Выход", true, None::<&str>)?;
      let tray_menu = Menu::with_items(app, &[&show_item, &quit_item])?;

      let mut tray_builder = TrayIconBuilder::new()
        .menu(&tray_menu)
        .tooltip("StormHub")
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
          "show" => show_or_recreate_main_window(app),
          "quit" => {
            SHOULD_EXIT.store(true, Ordering::SeqCst);
            app.exit(0);
          }
          _ => {}
        })
        .on_tray_icon_event(|tray, event| {
          if let TrayIconEvent::Click {
            button: MouseButton::Left,
            button_state: MouseButtonState::Up,
            ..
          } = event
          {
            show_or_recreate_main_window(tray.app_handle());
          }
        });

      if let Some(icon) = app.default_window_icon().cloned() {
        tray_builder = tray_builder.icon(icon);
      }
      tray_builder.build(app)?;

      Ok(())
    })
    .build(tauri::generate_context!())
    .expect("error while building tauri application")
    .run(|app, event| {
      match event {
        RunEvent::ExitRequested { api, .. } => {
          if !SHOULD_EXIT.load(Ordering::SeqCst) {
            api.prevent_exit();
          }
        }
        RunEvent::WindowEvent {
          ref label,
          ref event,
          ..
        } if label == "main" => match event {
          WindowEvent::CloseRequested { .. } | WindowEvent::Destroyed => {
            discord_rpc::set_window_hidden(true);
            if matches!(event, WindowEvent::Destroyed) {
              update_tray_show_text(false);
            }
          }
          WindowEvent::Resized(_) | WindowEvent::Focused(_) => {
            if let Some(window) = app.get_webview_window("main") {
              let inactive = window.is_minimized().unwrap_or(false)
                || !window.is_visible().unwrap_or(true)
                || !window.is_focused().unwrap_or(false);
              discord_rpc::set_window_hidden(inactive);
            }
          }
          _ => {}
        },
        _ => {}
      }
    });
}
