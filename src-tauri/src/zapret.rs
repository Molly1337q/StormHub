use serde::{Deserialize, Serialize};
use std::fs;
#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Instant, SystemTime, UNIX_EPOCH};
use tauri::Emitter;

static BENCH_CANCEL: AtomicBool = AtomicBool::new(false);
static ZAPRET_ACTIVE_CACHE: AtomicBool = AtomicBool::new(false);

pub fn is_active_cached() -> bool {
    ZAPRET_ACTIVE_CACHE.load(Ordering::Relaxed)
}

pub fn refresh_active_cache() -> bool {
    let active = query_service_state("zapret") == "RUNNING"
        || is_process_running("winws2.exe")
        || is_process_running("winws.exe");
    ZAPRET_ACTIVE_CACHE.store(active, Ordering::Relaxed);
    active
}

const CREATE_NO_WINDOW: u32 = 0x0800_0000;
const DEFAULT_PORT_RANGE: &str = "1024-65535";
const GITHUB_VERSION_URL: &str =
    "https://raw.githubusercontent.com/Flowseal/zapret-discord-youtube/main/.service/version.txt";
const GITHUB_IPSET_URL: &str =
    "https://raw.githubusercontent.com/Flowseal/zapret-discord-youtube/refs/heads/main/.service/ipset-service.txt";
const GITHUB_HOSTS_URL: &str =
    "https://raw.githubusercontent.com/Flowseal/zapret-discord-youtube/refs/heads/main/.service/hosts";
const GITHUB_RELEASE_URL: &str =
    "https://github.com/Flowseal/zapret-discord-youtube/releases/latest";

static LAST_STRATEGY: Mutex<Option<String>> = Mutex::new(None);
static IS_ADMIN_CACHE: OnceLock<bool> = OnceLock::new();

fn hidden_cmd(program: &str) -> Command {
    let mut cmd = Command::new(program);
    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);
    cmd
}

fn decode_cmd_output(bytes: &[u8]) -> String {
    String::from_utf8_lossy(bytes).trim().to_string()
}

fn is_admin() -> bool {
    *IS_ADMIN_CACHE.get_or_init(|| {
        let out = hidden_cmd("net").args(["session"]).output();
        matches!(out, Ok(o) if o.status.success())
    })
}

fn run_elevated_cmd(script_body: &str, prefix: &str) -> Result<(), String> {
    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let tmp_path = std::env::temp_dir().join(format!("stormhub_{prefix}_{ts}.cmd"));
    let done_path = std::env::temp_dir().join(format!("stormhub_{prefix}_{ts}.done"));
    let _ = fs::remove_file(&done_path);

    // Strip trailing `exit /b 0` lines so our done marker always runs.
    let cleaned_lines: Vec<&str> = script_body
        .lines()
        .filter(|l| !l.trim().eq_ignore_ascii_case("exit /b 0"))
        .collect();
    let cleaned_body = cleaned_lines.join("\r\n");

    let content = format!(
        "@echo off\r\nchcp 65001 >nul\r\n{cleaned_body}\r\necho OK>\"{done}\"\r\n",
        done = done_path.to_string_lossy()
    );
    fs::write(&tmp_path, content)
        .map_err(|e| format!("Не удалось создать временный скрипт: {e}"))?;

    let result = if is_admin() {
        let _ = hidden_cmd("cmd")
            .args(["/c", &tmp_path.to_string_lossy()])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|e| format!("Ошибка запуска cmd: {e}"))?;

        wait_for_done_file(&done_path, 20)
    } else {
        // Do NOT pass -Wait to Start-Process -Verb RunAs: on Windows PowerShell 5.1 it waits
        // for the entire spawned process tree (including long-running winws2.exe!) forever.
        let tmp_str = tmp_path.to_string_lossy().to_string();
        let ps_cmd = format!(
            "Start-Process -FilePath 'cmd.exe' -ArgumentList '/c','{}' -Verb RunAs -WindowStyle Hidden",
            tmp_str.replace('\'', "''")
        );
        let status = hidden_cmd("powershell")
            .args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", &ps_cmd])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .map_err(|e| format!("Ошибка запроса прав администратора: {e}"))?;
        if !status.success() {
            let _ = fs::remove_file(&tmp_path);
            let _ = fs::remove_file(&done_path);
            return Err("Операция отменена или не удалось получить права администратора".to_string());
        }

        wait_for_done_file(&done_path, 20)
    };

    let _ = fs::remove_file(&done_path);
    // Keep tmp_path around briefly only if still executing; safe to remove once done_path exists.
    let _ = fs::remove_file(&tmp_path);
    result
}

fn wait_for_done_file(done_path: &Path, timeout_secs: u64) -> Result<(), String> {
    let deadline = Instant::now() + std::time::Duration::from_secs(timeout_secs);
    while Instant::now() < deadline {
        if done_path.is_file() {
            return Ok(());
        }
        std::thread::sleep(std::time::Duration::from_millis(120));
    }
    Err("Превышено время ожидания выполнения команды".to_string())
}

fn validate_zapret_dir(dir: &str) -> Result<PathBuf, String> {
    let trimmed = dir.trim();
    if trimmed.is_empty() {
        return Err("Путь к папке zapret не задан".to_string());
    }
    let path = PathBuf::from(trimmed);
    if !path.is_dir() {
        return Err(format!("Папка не найдена: {trimmed}"));
    }
    let bin = path.join("bin");
    if !bin.join("winws2.exe").is_file() && !bin.join("winws.exe").is_file() {
        return Err("В выбранной папке не найден bin\\winws2.exe (или winws.exe)".to_string());
    }
    Ok(path)
}

fn winws_exe_name(root: &Path) -> &'static str {
    if root.join("bin").join("winws2.exe").is_file() {
        "winws2.exe"
    } else {
        "winws.exe"
    }
}

fn natural_key(name: &str) -> String {
    let mut out = String::with_capacity(name.len() + 16);
    let mut chars = name.chars().peekable();
    while let Some(c) = chars.next() {
        if c.is_ascii_digit() {
            let mut num = String::new();
            num.push(c);
            while let Some(&next) = chars.peek() {
                if next.is_ascii_digit() {
                    num.push(next);
                    chars.next();
                } else {
                    break;
                }
            }
            out.push_str(&format!("{num:0>8}"));
        } else {
            for lc in c.to_lowercase() {
                out.push(lc);
            }
        }
    }
    out
}

fn query_service_state(name: &str) -> String {
    let Ok(out) = hidden_cmd("sc.exe").args(["query", name]).output() else {
        return "UNKNOWN".to_string();
    };
    if !out.status.success() {
        return "NOT_INSTALLED".to_string();
    }
    let upper = String::from_utf8_lossy(&out.stdout).to_uppercase();
    if upper.contains("STOP_PENDING") {
        "STOP_PENDING".to_string()
    } else if upper.contains("START_PENDING") {
        "START_PENDING".to_string()
    } else if upper.contains("RUNNING") {
        "RUNNING".to_string()
    } else if upper.contains("STOPPED") {
        "STOPPED".to_string()
    } else if upper.contains(": 4 ") {
        "RUNNING".to_string()
    } else if upper.contains(": 1 ") {
        "STOPPED".to_string()
    } else if upper.contains(": 2 ") {
        "START_PENDING".to_string()
    } else if upper.contains(": 3 ") {
        "STOP_PENDING".to_string()
    } else {
        "UNKNOWN".to_string()
    }
}

fn last_strategy_file() -> PathBuf {
    std::env::temp_dir().join("stormhub_zapret_last.txt")
}

fn read_last_strategy(process_running: bool) -> Option<String> {
    if !process_running {
        if let Ok(mut g) = LAST_STRATEGY.lock() {
            *g = None;
        }
        let _ = fs::remove_file(last_strategy_file());
        return None;
    }
    if let Ok(g) = LAST_STRATEGY.lock() {
        if let Some(ref s) = *g {
            return Some(s.clone());
        }
    }
    if let Ok(text) = fs::read_to_string(last_strategy_file()) {
        let trimmed = text.trim();
        if !trimmed.is_empty() {
            if let Ok(mut g) = LAST_STRATEGY.lock() {
                *g = Some(trimmed.to_string());
            }
            return Some(trimmed.to_string());
        }
    }
    None
}

fn save_last_strategy(name: Option<&str>) {
    if let Ok(mut g) = LAST_STRATEGY.lock() {
        *g = name.map(|s| s.to_string());
    }
    match name {
        Some(n) => {
            let _ = fs::write(last_strategy_file(), n);
        }
        None => {
            let _ = fs::remove_file(last_strategy_file());
        }
    }
}

fn query_service_strategy() -> Option<String> {
    let out = hidden_cmd("reg.exe")
        .args([
            "query",
            r"HKLM\System\CurrentControlSet\Services\zapret",
            "/v",
            "zapret-discord-youtube",
        ])
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let text = decode_cmd_output(&out.stdout);
    for line in text.lines() {
        if line.contains("zapret-discord-youtube") {
            if let Some(pos) = line.find("REG_SZ") {
                let val = line[pos + 6..].trim();
                if !val.is_empty() {
                    return Some(val.to_string());
                }
            }
        }
    }
    None
}

fn is_process_running(exe_name: &str) -> bool {
    let Ok(out) = hidden_cmd("tasklist")
        .args(["/FI", &format!("IMAGENAME eq {exe_name}"), "/FO", "CSV", "/NH"])
        .output()
    else {
        return false;
    };
    let text = decode_cmd_output(&out.stdout).to_lowercase();
    text.contains(&exe_name.to_lowercase())
}

fn read_local_version(root: &Path) -> Option<String> {
    let content = fs::read_to_string(root.join("service.bat")).ok()?;
    for line in content.lines() {
        let t = line.trim();
        if let Some(rest) = t.strip_prefix("set \"LOCAL_VERSION=") {
            if let Some(v) = rest.strip_suffix('"') {
                return Some(v.to_string());
            }
        }
    }
    None
}

fn list_strategies(root: &Path) -> Vec<String> {
    let Ok(entries) = fs::read_dir(root) else {
        return Vec::new();
    };
    let mut items: Vec<String> = entries
        .flatten()
        .filter_map(|e| {
            let p = e.path();
            if !p.is_file() {
                return None;
            }
            let name = p.file_name()?.to_string_lossy().to_string();
            let lower = name.to_lowercase();
            if lower.ends_with(".bat") && !lower.starts_with("service") {
                Some(name)
            } else {
                None
            }
        })
        .collect();
    items.sort_by_key(|a| natural_key(a));
    items
}

fn ensure_user_lists(root: &Path) {
    let lists = root.join("lists");
    let _ = fs::create_dir_all(&lists);

    let ipset_excl = lists.join("ipset-exclude-user.txt");
    if !ipset_excl.exists() {
        let _ = fs::write(ipset_excl, "203.0.113.113/32\r\n");
    }
    let general_user = lists.join("list-general-user.txt");
    if !general_user.exists() {
        let _ = fs::write(
            general_user,
            "# Never leave this file empty\r\ndomain.example.abc\r\n",
        );
    }
    let excl_user = lists.join("list-exclude-user.txt");
    if !excl_user.exists() {
        let _ = fs::write(excl_user, "domain.example.abc\r\n");
    }
}

fn validate_port_range(range: &str) -> Result<String, String> {
    let clean: String = range.chars().filter(|c| !c.is_whitespace()).collect();
    if clean.is_empty() {
        return Err("Диапазон портов не может быть пустым".to_string());
    }
    for part in clean.split(',') {
        if part.is_empty() {
            return Err(format!("Некорректный формат портов: {range}"));
        }
        let mut iter = part.split('-');
        let start_s = iter.next().unwrap_or("");
        let end_s = iter.next();
        if iter.next().is_some() {
            return Err(format!("Некорректный диапазон: {part}"));
        }
        let start: u32 = start_s
            .parse()
            .map_err(|_| format!("Некорректный порт: {start_s}"))?;
        if start == 0 || start > 65535 {
            return Err(format!("Порт вне диапазона 1-65535: {start}"));
        }
        if let Some(es) = end_s {
            let end: u32 = es
                .parse()
                .map_err(|_| format!("Некорректный порт: {es}"))?;
            if end == 0 || end > 65535 || start > end {
                return Err(format!("Некорректный диапазон портов: {part}"));
            }
        }
    }
    Ok(clean)
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GameFilterSettings {
    pub mode: String, // disabled | all | tcp | udp
    pub tcp_range: String,
    pub udp_range: String,
}

fn read_game_filter(root: &Path) -> GameFilterSettings {
    let file = root.join("utils").join("game_filter.enabled");
    let mut mode = "disabled".to_string();
    let mut tcp_range = DEFAULT_PORT_RANGE.to_string();
    let mut udp_range = DEFAULT_PORT_RANGE.to_string();

    if let Ok(content) = fs::read_to_string(file) {
        for line in content.lines() {
            let t = line.trim();
            if let Some((k, v)) = t.split_once('=') {
                let kl = k.trim().to_lowercase();
                let vt = v.trim();
                match kl.as_str() {
                    "mode" => {
                        let vl = vt.to_lowercase();
                        if matches!(vl.as_str(), "disabled" | "all" | "tcp" | "udp") {
                            mode = vl;
                        }
                    }
                    "tcp" => {
                        if vt.is_empty() {
                            mode = "tcp".to_string();
                        } else if let Ok(valid) = validate_port_range(vt) {
                            tcp_range = valid;
                        }
                    }
                    "udp" => {
                        if vt.is_empty() {
                            mode = "udp".to_string();
                        } else if let Ok(valid) = validate_port_range(vt) {
                            udp_range = valid;
                        }
                    }
                    "all" => mode = "all".to_string(),
                    _ => {}
                }
            } else {
                let tl = t.to_lowercase();
                if matches!(tl.as_str(), "all" | "tcp" | "udp") {
                    mode = tl;
                }
            }
        }
    }

    GameFilterSettings {
        mode,
        tcp_range,
        udp_range,
    }
}

fn game_filter_vars(gf: &GameFilterSettings) -> (String, String, String) {
    match gf.mode.as_str() {
        "all" => (gf.tcp_range.clone(), gf.tcp_range.clone(), gf.udp_range.clone()),
        "tcp" => (gf.tcp_range.clone(), gf.tcp_range.clone(), "12".to_string()),
        "udp" => (gf.udp_range.clone(), "12".to_string(), gf.udp_range.clone()),
        _ => ("12".to_string(), "12".to_string(), "12".to_string()),
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct IpsetStatus {
    pub mode: String, // loaded | none | any
    pub has_backup: bool,
    pub line_count: usize,
}

fn read_ipset_status(root: &Path) -> IpsetStatus {
    let list_file = root.join("lists").join("ipset-all.txt");
    let backup_file = root.join("lists").join("ipset-all.txt.backup");
    let content = fs::read_to_string(&list_file).unwrap_or_default();
    let lines: Vec<&str> = content.lines().filter(|l| !l.trim().is_empty()).collect();
    let line_count = lines.len();
    let mode = if line_count == 0 {
        "any"
    } else if content.contains("203.0.113.113/32") && line_count <= 2 {
        "none"
    } else {
        "loaded"
    }
    .to_string();

    IpsetStatus {
        mode,
        has_backup: backup_file.is_file(),
        line_count,
    }
}

fn read_youtube_ws_mode(root: &Path) -> String {
    let file = root.join("utils").join("youtube_ws.enabled");
    if let Ok(content) = fs::read_to_string(file) {
        for line in content.lines() {
            let t = line.trim();
            if let Some(rest) = t.strip_prefix("mode=") {
                let m = rest.trim().to_lowercase();
                if matches!(m.as_str(), "disabled" | "ws-fake" | "ws-disorder" | "ws-disorder2") {
                    return m;
                }
            }
        }
    }
    "ws-disorder".to_string()
}

fn youtube_ws_vars(mode: &str) -> (String, String) {
    let (actions, extra) = match mode {
        "ws-fake" => (
            "--lua-desync=fake:blob=gz:tcp_seq=-10000:tcp_ack=-66000:ip_id=zero:repeats=5 --lua-desync=multidisorder:pos=1,midsld:ip_id=zero",
            "--blob=gz:0x00000000",
        ),
        "ws-disorder" => (
            "--lua-desync=multidisorder:pos=1,midsld-1:ip_id=zero",
            "",
        ),
        "ws-disorder2" => (
            "--lua-desync=multidisorder:pos=1,sld+2,midsld+2,endhost-3:ip_id=zero",
            "",
        ),
        _ => return (String::new(), String::new()),
    };

    let mut options = String::from(
        "--wf-tcp-empty=1 --ipcache-hostname=1 --lua-init=@\"..\\lua\\wssize-compensate.lua\" --lua-init=@\"..\\lua\\wssize-retry.lua\"",
    );
    if !extra.is_empty() {
        options.push(' ');
        options.push_str(extra);
    }
    let profile = format!(
        "--name=GooglevideoWS --filter-tcp=443 --hostlist-domains=googlevideo.com --payload=all --in-range=-s1 --lua-desync=wssize_first_retry --lua-desync=wssize_compensate --in-range=x --lua-desync=wssize:wsize=1:scale=1 --payload=tls_client_hello {actions} --new"
    );
    (options, profile)
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FakesStatus {
    pub discord_current: String,
    pub game_current: String,
    pub available: Vec<String>,
}

fn read_fakes_status(root: &Path) -> FakesStatus {
    let bin = root.join("bin");
    let discord_bytes = fs::read(bin.join("ACTIVE_DISCORD_UDP.bin")).ok();
    let game_bytes = fs::read(bin.join("ACTIVE_GAME_UDP.bin")).ok();
    let mut discord_current = "(не найден)".to_string();
    let mut game_current = "(не найден)".to_string();
    let mut available: Vec<String> = Vec::new();

    if let Ok(entries) = fs::read_dir(&bin) {
        for entry in entries.flatten() {
            let p = entry.path();
            if !p.is_file() {
                continue;
            }
            let Some(name) = p.file_name().map(|n| n.to_string_lossy().to_string()) else {
                continue;
            };
            if !name.to_lowercase().ends_with(".bin") || name.to_uppercase().starts_with("ACTIVE_") {
                continue;
            }
            let base = name.trim_end_matches(".bin").to_string();
            if let Ok(bytes) = fs::read(&p) {
                if discord_bytes.as_deref() == Some(bytes.as_slice()) {
                    discord_current = base.clone();
                }
                if game_bytes.as_deref() == Some(bytes.as_slice()) {
                    game_current = base.clone();
                }
            }
            available.push(base);
        }
    }
    available.sort_by_key(|a| natural_key(a));
    FakesStatus {
        discord_current,
        game_current,
        available,
    }
}

fn parse_strategy_args(
    root: &Path,
    strategy_file: &str,
    for_service: bool,
) -> Result<String, String> {
    if strategy_file.contains('/') || strategy_file.contains('\\') || strategy_file.contains("..") {
        return Err("Недопустимое имя файла стратегии".to_string());
    }
    let path = root.join(strategy_file);
    let content = fs::read_to_string(&path)
        .map_err(|e| format!("Не удалось прочитать {strategy_file}: {e}"))?;

    let gf = read_game_filter(root);
    let (gf_all, gf_tcp, gf_udp) = game_filter_vars(&gf);
    let yt_mode = read_youtube_ws_mode(root);
    let (yt_opts, yt_profile) = youtube_ws_vars(&yt_mode);

    let bin_sub = if for_service {
        ".\\".to_string()
    } else {
        let mut s = root.join("bin").to_string_lossy().to_string();
        if !s.ends_with('\\') {
            s.push('\\');
        }
        s
    };
    let lists_sub = if for_service {
        "..\\lists\\".to_string()
    } else {
        let mut s = root.join("lists").to_string_lossy().to_string();
        if !s.ends_with('\\') {
            s.push('\\');
        }
        s
    };
    let lua_sub = if for_service {
        "..\\lua\\".to_string()
    } else {
        let mut s = root.join("lua").to_string_lossy().to_string();
        if !s.ends_with('\\') {
            s.push('\\');
        }
        s
    };

    let exe_name = winws_exe_name(root);
    let mut capture = 0u8;
    let mut args = if for_service {
        String::from("--chdir")
    } else {
        String::new()
    };

    for raw_line in content.lines() {
        let mut line = raw_line.trim().to_string();
        if line.is_empty() {
            continue;
        }
        if capture == 0 {
            let lower = line.to_lowercase();
            if lower.starts_with("start ") {
                if let Some(idx) = lower.find(&exe_name.to_lowercase()) {
                    let mut rest = line[idx + exe_name.len()..].to_string();
                    if rest.starts_with('"') {
                        rest = rest[1..].to_string();
                    }
                    line = rest.trim().to_string();
                    capture = 1;
                }
            }
        }
        if capture == 1 {
            if let Some(stripped) = line.strip_suffix('^') {
                line = stripped.trim().to_string();
            } else {
                capture = 2;
            }
            if line.is_empty() {
                continue;
            }
            let replaced = line
                .replace("%BIN%", &bin_sub)
                .replace("%LISTS%", &lists_sub)
                .replace("%LUA%", &lua_sub)
                .replace("%GameFilterTCP%", &gf_tcp)
                .replace("%GameFilterUDP%", &gf_udp)
                .replace("%GameFilter%", &gf_all)
                .replace("%YoutubeWSOptions%", &yt_opts)
                .replace("%YoutubeWSProfile%", &yt_profile);

            if !replaced.trim().is_empty() {
                if !args.is_empty() {
                    args.push(' ');
                }
                args.push_str(replaced.trim());
            }
        }
        if capture == 2 {
            break;
        }
    }

    if capture != 2 {
        return Err(format!("Не удалось разобрать команду {exe_name} в {strategy_file}"));
    }

    Ok(args)
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ZapretStatus {
    pub valid: bool,
    pub path: String,
    pub error: Option<String>,
    pub version: String,
    pub is_admin: bool,
    pub process_running: bool,
    pub winws_exe: String,
    pub zapret_service_state: String,
    pub windivert_service_state: String,
    pub windivert_sys_exists: bool,
    pub service_strategy: Option<String>,
    pub last_strategy: Option<String>,
    pub strategies: Vec<String>,
    pub game_filter: GameFilterSettings,
    pub ipset: IpsetStatus,
    pub youtube_ws_mode: String,
    pub check_updates_enabled: bool,
    pub fakes: FakesStatus,
}

#[tauri::command]
pub fn zapret_detect_default_path() -> String {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(profile) = std::env::var("USERPROFILE") {
        let dl = PathBuf::from(&profile).join("Downloads");
        candidates.push(dl.join("zapret-discord-youtube-2.0.0"));
        if let Ok(entries) = fs::read_dir(&dl) {
            for e in entries.flatten() {
                let name = e.file_name().to_string_lossy().to_lowercase();
                if name.starts_with("zapret") && e.path().is_dir() {
                    candidates.push(e.path());
                }
            }
        }
    }
    candidates.push(PathBuf::from(r"C:\zapret"));
    candidates.push(PathBuf::from(r"C:\zapret-discord-youtube"));

    for c in candidates {
        if c.join("bin").join("winws2.exe").is_file() || c.join("bin").join("winws.exe").is_file() {
            return c.to_string_lossy().to_string();
        }
    }
    String::new()
}

#[tauri::command]
pub async fn zapret_get_status(dir: String) -> Result<ZapretStatus, String> {
    tauri::async_runtime::spawn_blocking(move || get_status_sync(dir))
        .await
        .map_err(|e| e.to_string())
}

fn get_status_sync(dir: String) -> ZapretStatus {
    let admin = is_admin();
    let root = match validate_zapret_dir(&dir) {
        Ok(p) => p,
        Err(err) => {
            return ZapretStatus {
                valid: false,
                path: dir,
                error: Some(err),
                version: String::new(),
                is_admin: admin,
                process_running: is_process_running("winws2.exe") || is_process_running("winws.exe"),
                winws_exe: "winws2.exe".to_string(),
                zapret_service_state: query_service_state("zapret"),
                windivert_service_state: query_service_state("WinDivert"),
                windivert_sys_exists: false,
                service_strategy: query_service_strategy(),
                last_strategy: LAST_STRATEGY.lock().ok().and_then(|g| g.clone()),
                strategies: Vec::new(),
                game_filter: GameFilterSettings {
                    mode: "disabled".to_string(),
                    tcp_range: DEFAULT_PORT_RANGE.to_string(),
                    udp_range: DEFAULT_PORT_RANGE.to_string(),
                },
                ipset: IpsetStatus {
                    mode: "none".to_string(),
                    has_backup: false,
                    line_count: 0,
                },
                youtube_ws_mode: "disabled".to_string(),
                check_updates_enabled: false,
                fakes: FakesStatus {
                    discord_current: "(не найден)".to_string(),
                    game_current: "(не найден)".to_string(),
                    available: Vec::new(),
                },
            };
        }
    };

    let exe = winws_exe_name(&root);
    let process_running = is_process_running("winws2.exe") || is_process_running("winws.exe");
    let zapret_service_state = query_service_state("zapret");
    let windivert_service_state = query_service_state("WinDivert");
    let windivert_sys_exists = root.join("bin").join("WinDivert64.sys").is_file();
    let service_strategy = query_service_strategy();
    let last_strategy = read_last_strategy(process_running);
    ZAPRET_ACTIVE_CACHE.store(
        process_running || zapret_service_state == "RUNNING",
        Ordering::Relaxed,
    );

    ZapretStatus {
        valid: true,
        path: root.to_string_lossy().to_string(),
        error: None,
        version: read_local_version(&root).unwrap_or_else(|| "2.x".to_string()),
        is_admin: admin,
        process_running,
        winws_exe: exe.to_string(),
        zapret_service_state,
        windivert_service_state,
        windivert_sys_exists,
        service_strategy,
        last_strategy,
        strategies: list_strategies(&root),
        game_filter: read_game_filter(&root),
        ipset: read_ipset_status(&root),
        youtube_ws_mode: read_youtube_ws_mode(&root),
        check_updates_enabled: root.join("utils").join("check_updates.enabled").is_file(),
        fakes: read_fakes_status(&root),
    }
}

#[tauri::command]
pub async fn zapret_start_strategy(
    dir: String,
    strategy_file: String,
    remove_service_first: Option<bool>,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        start_strategy_sync(dir, strategy_file, remove_service_first.unwrap_or(false))
    })
    .await
    .map_err(|e| e.to_string())?
}

fn start_strategy_sync(
    dir: String,
    strategy_file: String,
    remove_service_first: bool,
) -> Result<String, String> {
    let root = validate_zapret_dir(&dir)?;
    ensure_user_lists(&root);

    let svc = query_service_state("zapret");
    if svc == "RUNNING" && !remove_service_first {
        return Err(
            "Служба zapret уже запущена. Выключите режим службы или удалите её перед ручным запуском."
                .to_string(),
        );
    }

    let args = parse_strategy_args(&root, &strategy_file, false)?;
    let exe_name = winws_exe_name(&root);
    let bin_dir = root.join("bin");
    let exe_path = bin_dir.join(exe_name);

    let svc_cleanup = if remove_service_first {
        // Stop the service to avoid WinDivert conflicts without deleting the installed service.
        "net stop zapret >nul 2>&1\r\n"
    } else {
        ""
    };

    // Launch winws2.exe with WindowStyle Hidden via a PowerShell helper so Windows Terminal
    // never opens a visible console window for it.
    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let ps_path = std::env::temp_dir().join(format!("stormhub_zapret_launch_{ts}.ps1"));
    let exe_ps = exe_path.to_string_lossy().replace('\'', "''");
    let bin_ps = bin_dir.to_string_lossy().replace('\'', "''");
    let args_ps = args.replace('\'', "''");
    let ps_content = format!(
        "Start-Process -FilePath '{exe_ps}' -ArgumentList '{args_ps}' -WorkingDirectory '{bin_ps}' -WindowStyle Hidden\r\n"
    );
    fs::write(&ps_path, ps_content)
        .map_err(|e| format!("Не удалось создать скрипт запуска: {e}"))?;

    let script = format!(
        "{svc_cleanup}netsh interface tcp set global timestamps=enabled >nul 2>&1\r\ntaskkill /IM winws.exe /IM winws2.exe /F >nul 2>&1\r\npowershell -NoProfile -ExecutionPolicy Bypass -File \"{ps}\"",
        ps = ps_path.to_string_lossy()
    );

    let res = run_elevated_cmd(&script, "zapret_start");
    let _ = fs::remove_file(&ps_path);
    res?;

    // Wait briefly until winws2.exe / winws.exe shows up in the process list.
    for _ in 0..8 {
        if is_process_running("winws2.exe") || is_process_running("winws.exe") {
            break;
        }
        std::thread::sleep(std::time::Duration::from_millis(120));
    }

    let label = strategy_file.trim_end_matches(".bat").to_string();
    save_last_strategy(Some(&label));
    ZAPRET_ACTIVE_CACHE.store(true, Ordering::Relaxed);
    crate::discord_rpc::refresh();
    Ok(label)
}

#[tauri::command]
pub async fn zapret_start_service() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(|| {
        let state = query_service_state("zapret");
        if state == "NOT_INSTALLED" || state == "UNKNOWN" {
            return Err("Служба zapret не установлена".to_string());
        }
        let script = "netsh interface tcp set global timestamps=enabled >nul 2>&1\r\ntaskkill /IM winws.exe /IM winws2.exe /F >nul 2>&1\r\nsc.exe start zapret >nul 2>&1";
        run_elevated_cmd(script, "zapret_svc_start")?;
        for _ in 0..10 {
            if query_service_state("zapret") == "RUNNING" {
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(150));
        }
        save_last_strategy(None);
        ZAPRET_ACTIVE_CACHE.store(true, Ordering::Relaxed);
        crate::discord_rpc::refresh();
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn zapret_stop() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(|| {
        let script = "net stop zapret >nul 2>&1\r\ntaskkill /IM winws.exe /IM winws2.exe /F >nul 2>&1";
        run_elevated_cmd(script, "zapret_stop")?;
        save_last_strategy(None);
        ZAPRET_ACTIVE_CACHE.store(false, Ordering::Relaxed);
        crate::discord_rpc::refresh();
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn zapret_install_service(dir: String, strategy_file: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || install_service_sync(dir, strategy_file))
        .await
        .map_err(|e| e.to_string())?
}

fn install_service_sync(dir: String, strategy_file: String) -> Result<String, String> {
    let root = validate_zapret_dir(&dir)?;
    ensure_user_lists(&root);

    let raw_args = parse_strategy_args(&root, &strategy_file, true)?;
    let escaped_args = raw_args.replace('"', "\\\"");
    let exe_name = winws_exe_name(&root);
    let exe_path = root.join("bin").join(exe_name);
    let strategy_name = strategy_file.trim_end_matches(".bat");

    // Set registry key BEFORE `sc start` so status polls immediately know which strategy it is,
    // and wait briefly after `sc delete` to avoid SCM error 1072 ("marked for deletion").
    let script = format!(
        "netsh interface tcp set global timestamps=enabled >nul 2>&1\r\n\
         net stop zapret >nul 2>&1\r\n\
         sc.exe delete zapret >nul 2>&1\r\n\
         taskkill /IM winws.exe /IM winws2.exe /F >nul 2>&1\r\n\
         ping -n 2 127.0.0.1 >nul\r\n\
         sc.exe create zapret binPath= \"\\\"{exe}\\\" {args}\" DisplayName= \"zapret\" start= auto >nul\r\n\
         sc.exe description zapret \"Zapret DPI bypass software\" >nul 2>&1\r\n\
         reg.exe add \"HKLM\\System\\CurrentControlSet\\Services\\zapret\" /v zapret-discord-youtube /t REG_SZ /d \"{name}\" /f >nul 2>&1\r\n\
         sc.exe start zapret >nul 2>&1",
        exe = exe_path.to_string_lossy(),
        args = escaped_args,
        name = strategy_name
    );

    run_elevated_cmd(&script, "zapret_install")?;
    for _ in 0..10 {
        if query_service_state("zapret") == "RUNNING" {
            break;
        }
        std::thread::sleep(std::time::Duration::from_millis(150));
    }
    save_last_strategy(None);
    ZAPRET_ACTIVE_CACHE.store(true, Ordering::Relaxed);
    crate::discord_rpc::refresh();
    Ok(strategy_name.to_string())
}

#[tauri::command]
pub async fn zapret_remove_service() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(|| {
        let script = "\
            net stop zapret >nul 2>&1\r\n\
            sc.exe delete zapret >nul 2>&1\r\n\
            taskkill /IM winws.exe /IM winws2.exe /F >nul 2>&1\r\n\
            net stop WinDivert >nul 2>&1\r\n\
            sc.exe delete WinDivert >nul 2>&1\r\n\
            net stop WinDivert14 >nul 2>&1\r\n\
            sc.exe delete WinDivert14 >nul 2>&1";
        run_elevated_cmd(script, "zapret_remove")?;
        save_last_strategy(None);
        ZAPRET_ACTIVE_CACHE.store(false, Ordering::Relaxed);
        crate::discord_rpc::refresh();
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn zapret_set_game_filter(
    dir: String,
    mode: String,
    tcp_range: String,
    udp_range: String,
) -> Result<GameFilterSettings, String> {
    let root = validate_zapret_dir(&dir)?;
    let ml = mode.trim().to_lowercase();
    if !matches!(ml.as_str(), "disabled" | "all" | "tcp" | "udp") {
        return Err("Некорректный режим Game Filter".to_string());
    }
    let valid_tcp = validate_port_range(&tcp_range)?;
    let valid_udp = validate_port_range(&udp_range)?;

    let utils = root.join("utils");
    fs::create_dir_all(&utils).map_err(|e| format!("Ошибка создания папки utils: {e}"))?;
    let content = format!("mode={ml}\r\ntcp={valid_tcp}\r\nudp={valid_udp}\r\n");
    fs::write(utils.join("game_filter.enabled"), content)
        .map_err(|e| format!("Ошибка сохранения game_filter.enabled: {e}"))?;

    Ok(GameFilterSettings {
        mode: ml,
        tcp_range: valid_tcp,
        udp_range: valid_udp,
    })
}

#[tauri::command]
pub fn zapret_set_ipset_mode(dir: String, mode: String) -> Result<IpsetStatus, String> {
    let root = validate_zapret_dir(&dir)?;
    let lists = root.join("lists");
    fs::create_dir_all(&lists).map_err(|e| format!("Ошибка создания lists: {e}"))?;
    let list_file = lists.join("ipset-all.txt");
    let backup_file = lists.join("ipset-all.txt.backup");

    let current = read_ipset_status(&root);
    let target = mode.trim().to_lowercase();

    match target.as_str() {
        "none" => {
            if current.mode == "loaded" && list_file.is_file() {
                let _ = fs::copy(&list_file, &backup_file);
            }
            fs::write(&list_file, "203.0.113.113/32\r\n")
                .map_err(|e| format!("Ошибка записи ipset-all.txt: {e}"))?;
        }
        "any" => {
            if current.mode == "loaded" && list_file.is_file() {
                let _ = fs::copy(&list_file, &backup_file);
            }
            fs::write(&list_file, "")
                .map_err(|e| format!("Ошибка записи ipset-all.txt: {e}"))?;
        }
        "loaded" => {
            if backup_file.is_file() {
                fs::copy(&backup_file, &list_file)
                    .map_err(|e| format!("Ошибка восстановления backup: {e}"))?;
            } else {
                return Err(
                    "Резервная копия ipset-all.txt.backup не найдена. Сначала обновите IPSet список."
                        .to_string(),
                );
            }
        }
        _ => return Err("Некорректный режим IPSet".to_string()),
    }

    Ok(read_ipset_status(&root))
}

#[tauri::command]
pub fn zapret_set_youtube_ws(dir: String, mode: String) -> Result<String, String> {
    let root = validate_zapret_dir(&dir)?;
    let ml = mode.trim().to_lowercase();
    if !matches!(ml.as_str(), "disabled" | "ws-fake" | "ws-disorder" | "ws-disorder2") {
        return Err("Некорректный режим YouTube WS".to_string());
    }
    let utils = root.join("utils");
    fs::create_dir_all(&utils).map_err(|e| format!("Ошибка создания utils: {e}"))?;
    fs::write(utils.join("youtube_ws.enabled"), format!("mode={ml}\r\n"))
        .map_err(|e| format!("Ошибка записи youtube_ws.enabled: {e}"))?;
    Ok(ml)
}

#[tauri::command]
pub fn zapret_set_check_updates(dir: String, enabled: bool) -> Result<bool, String> {
    let root = validate_zapret_dir(&dir)?;
    let utils = root.join("utils");
    fs::create_dir_all(&utils).map_err(|e| format!("Ошибка создания utils: {e}"))?;
    let flag = utils.join("check_updates.enabled");
    if enabled {
        fs::write(flag, "ENABLED\r\n")
            .map_err(|e| format!("Ошибка включения автопроверки: {e}"))?;
    } else if flag.exists() {
        fs::remove_file(flag)
            .map_err(|e| format!("Ошибка отключения автопроверки: {e}"))?;
    }
    Ok(enabled)
}

#[tauri::command]
pub fn zapret_replace_active_fake(
    dir: String,
    target: String,
    source_name: String,
) -> Result<FakesStatus, String> {
    let root = validate_zapret_dir(&dir)?;
    if source_name.contains('/') || source_name.contains('\\') || source_name.contains("..") {
        return Err("Недопустимое имя файла fake".to_string());
    }
    let active_name = match target.as_str() {
        "discord" => "ACTIVE_DISCORD_UDP.bin",
        "game" => "ACTIVE_GAME_UDP.bin",
        _ => return Err("Некорректный тип fake (ожидается discord или game)".to_string()),
    };
    let bin = root.join("bin");
    let src_file = if source_name.to_lowercase().ends_with(".bin") {
        bin.join(&source_name)
    } else {
        bin.join(format!("{source_name}.bin"))
    };
    if !src_file.is_file() {
        return Err(format!("Файл не найден: {}", src_file.display()));
    }
    fs::copy(&src_file, bin.join(active_name))
        .map_err(|e| format!("Ошибка замены {active_name}: {e}"))?;
    Ok(read_fakes_status(&root))
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DiagItem {
    pub id: String,
    pub title: String,
    pub status: String, // "ok" | "warn" | "error"
    pub detail: String,
}

#[tauri::command]
pub async fn zapret_run_diagnostics(dir: String) -> Result<Vec<DiagItem>, String> {
    tauri::async_runtime::spawn_blocking(move || run_diagnostics_sync(dir))
        .await
        .map_err(|e| e.to_string())?
}

fn run_diagnostics_sync(dir: String) -> Result<Vec<DiagItem>, String> {
    let root = validate_zapret_dir(&dir)?;
    let mut items = Vec::new();
    let path_str = root.to_string_lossy().to_string();

    // 1. WinDivert64.sys
    let sys_ok = root.join("bin").join("WinDivert64.sys").is_file();
    items.push(DiagItem {
        id: "windivert_sys".to_string(),
        title: "WinDivert64.sys".to_string(),
        status: if sys_ok { "ok" } else { "error" }.to_string(),
        detail: if sys_ok {
            "Файл драйвера найден в bin\\".to_string()
        } else {
            "WinDivert64.sys отсутствует (возможно удалён антивирусом)".to_string()
        },
    });

    // 2. BFE
    let bfe = query_service_state("BFE");
    items.push(DiagItem {
        id: "bfe".to_string(),
        title: "Base Filtering Engine (BFE)".to_string(),
        status: if bfe == "RUNNING" { "ok" } else { "error" }.to_string(),
        detail: if bfe == "RUNNING" {
            "Служба работает".to_string()
        } else {
            format!("Статус: {bfe}. Эта служба обязательна для работы zapret")
        },
    });

    // 3. System proxy
    let proxy_out = hidden_cmd("reg")
        .args([
            "query",
            r"HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings",
            "/v",
            "ProxyEnable",
        ])
        .output()
        .ok()
        .map(|o| decode_cmd_output(&o.stdout))
        .unwrap_or_default();
    let proxy_on = proxy_out.contains("0x1");
    let proxy_server = if proxy_on {
        hidden_cmd("reg")
            .args([
                "query",
                r"HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings",
                "/v",
                "ProxyServer",
            ])
            .output()
            .ok()
            .map(|o| decode_cmd_output(&o.stdout))
            .and_then(|s| {
                s.lines()
                    .find(|l| l.contains("ProxyServer"))
                    .and_then(|l| l.split("REG_SZ").nth(1))
                    .map(|v| v.trim().to_string())
            })
            .unwrap_or_default()
    } else {
        String::new()
    };
    items.push(DiagItem {
        id: "proxy".to_string(),
        title: "Системный прокси".to_string(),
        status: if proxy_on { "warn" } else { "ok" }.to_string(),
        detail: if proxy_on {
            format!("Включён: {proxy_server}. Убедитесь, что он не мешает обходу")
        } else {
            "Отключён".to_string()
        },
    });

    // 4. TCP timestamps
    let tcp_out = hidden_cmd("netsh")
        .args(["interface", "tcp", "show", "global"])
        .output()
        .ok()
        .map(|o| decode_cmd_output(&o.stdout))
        .unwrap_or_default()
        .to_lowercase();
    let ts_ok = tcp_out.lines().any(|l| l.contains("timestamps") && l.contains("enabled"));
    items.push(DiagItem {
        id: "tcp_timestamps".to_string(),
        title: "TCP Timestamps".to_string(),
        status: if ts_ok { "ok" } else { "warn" }.to_string(),
        detail: if ts_ok {
            "Включены".to_string()
        } else {
            "Отключены — включатся автоматически при запуске стратегии".to_string()
        },
    });

    // 5. Adguard
    let adguard = is_process_running("AdguardSvc.exe");
    items.push(DiagItem {
        id: "adguard".to_string(),
        title: "AdGuard".to_string(),
        status: if adguard { "error" } else { "ok" }.to_string(),
        detail: if adguard {
            "Обнаружен AdguardSvc.exe — может мешать работе Discord".to_string()
        } else {
            "Конфликтующий процесс не обнаружен".to_string()
        },
    });

    // 6. All services scan (Killer, Intel, Check Point, SmartByte, VPN, Conflicting bypasses)
    let svc_out = hidden_cmd("sc")
        .args(["query", "type=", "service", "state=", "all"])
        .output()
        .ok()
        .map(|o| decode_cmd_output(&o.stdout))
        .unwrap_or_default();
    let svc_lower = svc_out.to_lowercase();

    let mut conflicts: Vec<&str> = Vec::new();
    for (needle, label) in [
        ("killer", "Killer Network"),
        ("tracsrvwrapper", "Check Point"),
        ("epwd", "Check Point EPWD"),
        ("smartbyte", "SmartByte"),
        ("goodbyedpi", "GoodbyeDPI"),
        ("discordfix_zapret", "discordfix_zapret"),
        ("winws1", "winws1"),
        ("winws2", "winws2"),
    ] {
        if svc_lower.contains(needle) {
            conflicts.push(label);
        }
    }
    if svc_lower.contains("intel") && svc_lower.contains("connectivity") && svc_lower.contains("network") {
        conflicts.push("Intel Connectivity");
    }
    items.push(DiagItem {
        id: "conflicts".to_string(),
        title: "Конфликтующие службы".to_string(),
        status: if conflicts.is_empty() { "ok" } else { "error" }.to_string(),
        detail: if conflicts.is_empty() {
            "Конфликтов не обнаружено".to_string()
        } else {
            format!("Найдены: {}", conflicts.join(", "))
        },
    });

    // 7. VPN services
    let mut vpn_names: Vec<String> = Vec::new();
    for line in svc_out.lines() {
        if line.trim_start().starts_with("SERVICE_NAME:") {
            let name = line.split(':').nth(1).unwrap_or("").trim();
            let nl = name.to_lowercase();
            if nl.contains("vpn") || nl.contains("happservice") {
                vpn_names.push(name.to_string());
            }
        }
    }
    items.push(DiagItem {
        id: "vpn".to_string(),
        title: "VPN-службы".to_string(),
        status: if vpn_names.is_empty() { "ok" } else { "warn" }.to_string(),
        detail: if vpn_names.is_empty() {
            "Не обнаружены".to_string()
        } else {
            format!("Найдены: {} (могут конфликтовать с zapret)", vpn_names.join(", "))
        },
    });

    // 8. Cyrillic path
    let has_cyrillic = path_str
        .chars()
        .any(|c| ('\u{0400}'..='\u{04FF}').contains(&c));
    items.push(DiagItem {
        id: "cyrillic".to_string(),
        title: "Путь без кириллицы".to_string(),
        status: if has_cyrillic { "warn" } else { "ok" }.to_string(),
        detail: if has_cyrillic {
            "В пути к zapret есть кириллица — при проблемах перенесите в C:\\zapret".to_string()
        } else {
            "OK".to_string()
        },
    });

    // 9. OneDrive path
    let in_onedrive = std::env::var("OneDrive")
        .ok()
        .filter(|od| !od.is_empty())
        .map(|od| path_str.to_lowercase().starts_with(&od.to_lowercase()))
        .unwrap_or(false);
    items.push(DiagItem {
        id: "onedrive".to_string(),
        title: "Папка OneDrive".to_string(),
        status: if in_onedrive { "error" } else { "ok" }.to_string(),
        detail: if in_onedrive {
            "Zapret находится в OneDrive — перенесите в C:\\zapret".to_string()
        } else {
            "OK".to_string()
        },
    });

    // 10. Hosts file
    let hosts_path = std::env::var("SystemRoot")
        .map(|sr| PathBuf::from(sr).join(r"System32\drivers\etc\hosts"))
        .unwrap_or_else(|_| PathBuf::from(r"C:\Windows\System32\drivers\etc\hosts"));
    let yt_in_hosts = fs::read_to_string(hosts_path)
        .map(|c| {
            let l = c.to_lowercase();
            l.lines().any(|line| {
                let t = line.trim();
                !t.starts_with('#') && (t.contains("youtube.com") || t.contains("youtu.be"))
            })
        })
        .unwrap_or(false);
    items.push(DiagItem {
        id: "hosts".to_string(),
        title: "Файл hosts".to_string(),
        status: if yt_in_hosts { "warn" } else { "ok" }.to_string(),
        detail: if yt_in_hosts {
            "Содержит записи youtube.com / youtu.be — может мешать доступу".to_string()
        } else {
            "Записей для YouTube нет".to_string()
        },
    });

    // 11. Orphaned WinDivert
    let winws_on = is_process_running("winws2.exe") || is_process_running("winws.exe");
    let wd_state = query_service_state("WinDivert");
    let orphan = !winws_on && (wd_state == "RUNNING" || wd_state == "STOP_PENDING");
    items.push(DiagItem {
        id: "windivert_orphan".to_string(),
        title: "Состояние WinDivert".to_string(),
        status: if orphan { "warn" } else { "ok" }.to_string(),
        detail: if orphan {
            format!("winws2.exe не запущен, но WinDivert: {wd_state}. Попробуйте «Удалить службу»")
        } else {
            format!("OK ({wd_state})")
        },
    });

    // 12. Secure DNS (DoH)
    let doh_out = hidden_cmd("powershell")
        .args([
            "-NoProfile",
            "-Command",
            "(Get-ChildItem -Recurse -Path 'HKLM:System\\CurrentControlSet\\Services\\Dnscache\\InterfaceSpecificParameters\\' -ErrorAction SilentlyContinue | Get-ItemProperty -ErrorAction SilentlyContinue | Where-Object { $_.DohFlags -gt 0 } | Measure-Object).Count",
        ])
        .output()
        .ok()
        .map(|o| decode_cmd_output(&o.stdout))
        .unwrap_or_default();
    let doh_count: u32 = doh_out.trim().parse().unwrap_or(0);
    items.push(DiagItem {
        id: "doh".to_string(),
        title: "Secure DNS (DoH)".to_string(),
        status: if doh_count > 0 { "ok" } else { "warn" }.to_string(),
        detail: if doh_count > 0 {
            format!("Настроен на {doh_count} интерфейсе(ах)")
        } else {
            "Не обнаружен в системе (рекомендуется включить DoH в браузере или Windows)".to_string()
        },
    });

    Ok(items)
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct TargetResult {
    pub key: String,
    pub group: String,
    pub target: String,
    pub kind: String, // "http" | "ping"
    pub ok: bool,
    pub status_code: Option<u16>,
    pub latency_ms: Option<u64>,
    pub error: Option<String>,
}

fn parse_targets_file(root: &Path) -> Vec<(String, String, String)> {
    let content = fs::read_to_string(root.join("utils").join("targets.txt")).unwrap_or_default();
    let mut current_group = "Общее".to_string();
    let mut list = Vec::new();
    for line in content.lines() {
        let t = line.trim();
        if t.is_empty() {
            continue;
        }
        if let Some(hdr) = t.strip_prefix("###") {
            let g = hdr.trim();
            if !g.is_empty() {
                current_group = g.to_string();
            }
            continue;
        }
        if t.starts_with('#') {
            continue;
        }
        if let Some((k, v)) = t.split_once('=') {
            let key = k.trim().to_string();
            let val = v.trim().trim_matches('"').to_string();
            if !key.is_empty() && !val.is_empty() {
                list.push((key, current_group.clone(), val));
            }
        }
    }
    list
}

fn parse_ping_ms(output: &str) -> Option<u64> {
    let lower = output.to_lowercase();
    for marker in ["time=", "time<", "время=", "время<"] {
        if let Some(pos) = lower.find(marker) {
            let rest = &lower[pos + marker.len()..];
            let digits: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
            if let Ok(ms) = digits.parse::<u64>() {
                return Some(ms);
            }
        }
    }
    None
}

fn check_single_target(key: String, group: String, target: String) -> TargetResult {
    if let Some(ip) = target.strip_prefix("PING:") {
        let ip = ip.trim();
        let start = Instant::now();
        let out = hidden_cmd("ping").args(["-n", "1", "-w", "1500", ip]).output();
        match out {
            Ok(o) => {
                let text = decode_cmd_output(&o.stdout);
                let ok = o.status.success();
                let latency_ms = parse_ping_ms(&text).or_else(|| {
                    if ok {
                        Some(start.elapsed().as_millis() as u64)
                    } else {
                        None
                    }
                });
                TargetResult {
                    key,
                    group,
                    target: ip.to_string(),
                    kind: "ping".to_string(),
                    ok,
                    status_code: None,
                    latency_ms,
                    error: if ok {
                        None
                    } else {
                        Some("Таймаут".to_string())
                    },
                }
            }
            Err(e) => TargetResult {
                key,
                group,
                target: ip.to_string(),
                kind: "ping".to_string(),
                ok: false,
                status_code: None,
                latency_ms: None,
                error: Some(e.to_string()),
            },
        }
    } else {
        let out = hidden_cmd("curl.exe")
            .args([
                "-s",
                "-o",
                "NUL",
                "-w",
                "%{http_code}|%{time_total}",
                "--connect-timeout",
                "3",
                "--max-time",
                "5",
                "-I",
                &target,
            ])
            .output();
        match out {
            Ok(o) => {
                let text = decode_cmd_output(&o.stdout);
                let (code_s, time_s) = text.split_once('|').unwrap_or(("0", "0"));
                let code: u16 = code_s.trim().parse().unwrap_or(0);
                let secs: f64 = time_s.trim().replace(',', ".").parse().unwrap_or(0.0);
                let latency_ms = if secs > 0.0 {
                    Some((secs * 1000.0).round() as u64)
                } else {
                    None
                };
                let ok = code > 0;
                TargetResult {
                    key,
                    group,
                    target,
                    kind: "http".to_string(),
                    ok,
                    status_code: if code > 0 { Some(code) } else { None },
                    latency_ms,
                    error: if ok {
                        None
                    } else {
                        let stderr = decode_cmd_output(&o.stderr);
                        Some(if !stderr.is_empty() {
                            stderr
                        } else {
                            "Нет ответа / сброшено".to_string()
                        })
                    },
                }
            }
            Err(e) => TargetResult {
                key,
                group,
                target,
                kind: "http".to_string(),
                ok: false,
                status_code: None,
                latency_ms: None,
                error: Some(e.to_string()),
            },
        }
    }
}

#[tauri::command]
pub async fn zapret_check_targets(dir: String) -> Result<Vec<TargetResult>, String> {
    tauri::async_runtime::spawn_blocking(move || check_targets_sync(dir))
        .await
        .map_err(|e| e.to_string())?
}

fn check_targets_sync(dir: String) -> Result<Vec<TargetResult>, String> {
    let root = validate_zapret_dir(&dir)?;
    let entries = parse_targets_file(&root);
    if entries.is_empty() {
        return Err("Файл utils\\targets.txt пуст или не найден".to_string());
    }
    let results: Vec<TargetResult> = std::thread::scope(|s| {
        let handles: Vec<_> = entries
            .into_iter()
            .map(|(k, g, t)| s.spawn(move || check_single_target(k, g, t)))
            .collect();
        handles
            .into_iter()
            .filter_map(|h| h.join().ok())
            .collect()
    });
    Ok(results)
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub release_url: String,
}

#[tauri::command]
pub async fn zapret_update_check(dir: String) -> Result<UpdateCheckResult, String> {
    tauri::async_runtime::spawn_blocking(move || update_check_sync(dir))
        .await
        .map_err(|e| e.to_string())?
}

fn update_check_sync(dir: String) -> Result<UpdateCheckResult, String> {
    let root = validate_zapret_dir(&dir)?;
    let current_version = read_local_version(&root).unwrap_or_else(|| "2.0.0".to_string());
    let out = hidden_cmd("curl.exe")
        .args([
            "-s",
            "-L",
            "--connect-timeout",
            "5",
            "--max-time",
            "8",
            "-H",
            "Cache-Control: no-cache",
            GITHUB_VERSION_URL,
        ])
        .output()
        .map_err(|e| format!("Ошибка curl: {e}"))?;
    if !out.status.success() {
        return Err("Не удалось получить информацию о версии с GitHub".to_string());
    }
    let latest_version = decode_cmd_output(&out.stdout);
    if latest_version.is_empty() || latest_version.len() > 32 {
        return Err("Получен некорректный ответ от GitHub".to_string());
    }
    let update_available = latest_version != current_version;
    Ok(UpdateCheckResult {
        current_version,
        latest_version,
        update_available,
        release_url: GITHUB_RELEASE_URL.to_string(),
    })
}

#[tauri::command]
pub async fn zapret_update_ipset(dir: String) -> Result<IpsetStatus, String> {
    tauri::async_runtime::spawn_blocking(move || update_ipset_sync(dir))
        .await
        .map_err(|e| e.to_string())?
}

fn update_ipset_sync(dir: String) -> Result<IpsetStatus, String> {
    let root = validate_zapret_dir(&dir)?;
    let lists = root.join("lists");
    fs::create_dir_all(&lists).map_err(|e| format!("Ошибка создания lists: {e}"))?;
    let list_file = lists.join("ipset-all.txt");
    let backup_file = lists.join("ipset-all.txt.backup");

    let out = hidden_cmd("curl.exe")
        .args([
            "-s",
            "-L",
            "--fail",
            "--connect-timeout",
            "6",
            "--max-time",
            "20",
            GITHUB_IPSET_URL,
        ])
        .output()
        .map_err(|e| format!("Ошибка curl: {e}"))?;
    if !out.status.success() || out.stdout.is_empty() {
        return Err("Не удалось скачать свежий ipset-service.txt с GitHub".to_string());
    }
    fs::write(&list_file, &out.stdout)
        .map_err(|e| format!("Ошибка записи ipset-all.txt: {e}"))?;
    let _ = fs::write(&backup_file, &out.stdout);
    Ok(read_ipset_status(&root))
}

#[tauri::command]
pub fn zapret_open_folder(dir: String, subfolder: Option<String>) -> Result<(), String> {
    let root = validate_zapret_dir(&dir)?;
    let target = match subfolder.as_deref().unwrap_or("") {
        "" | "root" => root,
        "lists" => root.join("lists"),
        "utils" => root.join("utils"),
        "bin" => root.join("bin"),
        "lua" => root.join("lua"),
        _ => return Err("Недопустимая подпапка".to_string()),
    };
    Command::new("explorer")
        .arg(&target)
        .spawn()
        .map_err(|e| format!("Не удалось открыть проводник: {e}"))?;
    Ok(())
}

const ALLOWED_LISTS: &[&str] = &[
    "list-general-user.txt",
    "list-exclude-user.txt",
    "ipset-exclude-user.txt",
    "list-general.txt",
    "list-exclude.txt",
    "ipset-exclude.txt",
];

#[tauri::command]
pub fn zapret_read_list(dir: String, name: String) -> Result<String, String> {
    let root = validate_zapret_dir(&dir)?;
    ensure_user_lists(&root);
    if !ALLOWED_LISTS.contains(&name.as_str()) {
        return Err("Недопустимое имя файла списка".to_string());
    }
    let path = root.join("lists").join(&name);
    fs::read_to_string(&path).map_err(|e| format!("Не удалось прочитать {name}: {e}"))
}

#[tauri::command]
pub fn zapret_save_list(dir: String, name: String, content: String) -> Result<usize, String> {
    let root = validate_zapret_dir(&dir)?;
    if !ALLOWED_LISTS.contains(&name.as_str()) {
        return Err("Недопустимое имя файла списка".to_string());
    }
    let lists = root.join("lists");
    fs::create_dir_all(&lists).map_err(|e| format!("Ошибка создания lists: {e}"))?;
    let path = lists.join(&name);
    fs::write(&path, &content).map_err(|e| format!("Не удалось сохранить {name}: {e}"))?;
    let count = content
        .lines()
        .filter(|l| {
            let t = l.trim();
            !t.is_empty() && !t.starts_with('#')
        })
        .count();
    Ok(count)
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct HostsUpdateResult {
    pub up_to_date: bool,
    pub message: String,
}

#[tauri::command]
pub async fn zapret_update_hosts() -> Result<HostsUpdateResult, String> {
    tauri::async_runtime::spawn_blocking(update_hosts_sync)
        .await
        .map_err(|e| e.to_string())?
}

fn update_hosts_sync() -> Result<HostsUpdateResult, String> {
    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let url = format!("{GITHUB_HOSTS_URL}?t={ts}");
    let out = hidden_cmd("curl.exe")
        .args(["-s", "-L", "--fail", "--connect-timeout", "5", "--max-time", "12", &url])
        .output()
        .map_err(|e| format!("Ошибка curl: {e}"))?;
    if !out.status.success() || out.stdout.is_empty() {
        return Err("Не удалось скачать файл hosts с GitHub".to_string());
    }
    let remote = String::from_utf8_lossy(&out.stdout).to_string();
    let remote_lines: Vec<&str> = remote
        .lines()
        .map(|l| l.trim())
        .filter(|l| !l.is_empty())
        .collect();
    let (Some(&first_line), Some(&last_line)) = (remote_lines.first(), remote_lines.last()) else {
        return Err("Скачанный файл hosts пуст".to_string());
    };

    let hosts_path = std::env::var("SystemRoot")
        .map(|sr| PathBuf::from(sr).join(r"System32\drivers\etc\hosts"))
        .unwrap_or_else(|_| PathBuf::from(r"C:\Windows\System32\drivers\etc\hosts"));
    let local = fs::read_to_string(&hosts_path).unwrap_or_default();

    let needs_update = !local.contains(first_line) || !local.contains(last_line);
    if !needs_update {
        return Ok(HostsUpdateResult {
            up_to_date: true,
            message: "Файл hosts уже актуален".to_string(),
        });
    }

    let tmp_hosts = std::env::temp_dir().join("zapret_hosts.txt");
    fs::write(&tmp_hosts, &remote)
        .map_err(|e| format!("Не удалось сохранить временный hosts: {e}"))?;
    let _ = Command::new("notepad").arg(&tmp_hosts).spawn();
    let _ = Command::new("explorer")
        .arg(format!("/select,{}", hosts_path.to_string_lossy()))
        .spawn();

    Ok(HostsUpdateResult {
        up_to_date: false,
        message: "Открыл новый hosts в Блокноте и папку System32\\drivers\\etc — скопируйте содержимое".to_string(),
    })
}

#[tauri::command]
pub async fn zapret_clear_discord_cache() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(clear_discord_cache_sync)
        .await
        .map_err(|e| e.to_string())?
}

fn clear_discord_cache_sync() -> Result<String, String> {
    let Ok(appdata) = std::env::var("APPDATA") else {
        return Err("Не удалось определить APPDATA".to_string());
    };
    let variants = [
        ("Discord.exe", "discord", "Discord"),
        ("DiscordPTB.exe", "discordptb", "Discord PTB"),
        ("DiscordCanary.exe", "discordcanary", "Discord Canary"),
        ("DiscordDevelopment.exe", "discorddevelopment", "Discord Dev"),
    ];
    let cache_dirs = ["Cache", "Code Cache", "GPUCache"];
    let mut cleared: Vec<&str> = Vec::new();

    for (exe, folder, label) in variants {
        let base = PathBuf::from(&appdata).join(folder);
        if !base.is_dir() {
            continue;
        }
        let _ = hidden_cmd("taskkill")
            .args(["/IM", exe, "/F"])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status();
        for sub in cache_dirs {
            let p = base.join(sub);
            if p.is_dir() {
                let _ = fs::remove_dir_all(&p);
            }
        }
        cleared.push(label);
    }

    if cleared.is_empty() {
        Ok("Папки Discord не найдены".to_string())
    } else {
        Ok(format!("Кэш очищен: {}", cleared.join(", ")))
    }
}

#[tauri::command]
pub async fn zapret_fix_conflicts() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let script = "\
            net stop GoodbyeDPI >nul 2>&1\r\n\
            sc delete GoodbyeDPI >nul 2>&1\r\n\
            net stop discordfix_zapret >nul 2>&1\r\n\
            sc delete discordfix_zapret >nul 2>&1\r\n\
            net stop winws1 >nul 2>&1\r\n\
            sc delete winws1 >nul 2>&1\r\n\
            net stop winws2 >nul 2>&1\r\n\
            sc delete winws2 >nul 2>&1\r\n\
            taskkill /IM winws.exe /IM winws2.exe /F >nul 2>&1\r\n\
            net stop WinDivert >nul 2>&1\r\n\
            sc delete WinDivert >nul 2>&1\r\n\
            net stop WinDivert14 >nul 2>&1\r\n\
            sc delete WinDivert14 >nul 2>&1\r\n\
            exit /b 0";
        run_elevated_cmd(script, "zapret_fix")?;
        Ok("Конфликтующие службы и зависший WinDivert очищены".to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn zapret_run_tests_script(dir: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root = validate_zapret_dir(&dir)?;
        let script = root.join("utils").join("test zapret.ps1");
        if !script.is_file() {
            return Err("Файл utils\\test zapret.ps1 не найден".to_string());
        }
        let script_ps = script.to_string_lossy().replace('\'', "''");
        let root_ps = root.to_string_lossy().replace('\'', "''");
        let ts = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let wrapper_path = std::env::temp_dir().join(format!("stormhub_run_test_ps1_{ts}.ps1"));
        let wrapper_content = format!(
            "sc.exe stop zapret | Out-Null\r\n\
             sc.exe delete zapret | Out-Null\r\n\
             taskkill /IM winws.exe /IM winws2.exe /F | Out-Null\r\n\
             Start-Sleep -Milliseconds 300\r\n\
             Set-Location -LiteralPath '{root_ps}'\r\n\
             & '{script_ps}'\r\n"
        );
        fs::write(&wrapper_path, wrapper_content)
            .map_err(|e| format!("Не удалось создать обёртку для теста: {e}"))?;

        let wrapper_ps = wrapper_path.to_string_lossy().replace('\'', "''");
        let ps_cmd = if is_admin() {
            format!(
                "Start-Process -FilePath 'powershell.exe' -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-NoExit','-File','{wrapper_ps}' -WorkingDirectory '{root_ps}'"
            )
        } else {
            format!(
                "Start-Process -FilePath 'powershell.exe' -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-NoExit','-File','{wrapper_ps}' -WorkingDirectory '{root_ps}' -Verb RunAs"
            )
        };
        let status = hidden_cmd("powershell")
            .args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", &ps_cmd])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .map_err(|e| format!("Не удалось запустить test zapret.ps1: {e}"))?;
        if !status.success() {
            return Err("Не удалось получить права администратора для запуска теста".to_string());
        }
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct BenchStrategySpec {
    pub file: String,
    pub name: String,
    pub args: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct BenchTargetDetail {
    pub key: String,
    pub url: String,
    pub code: u16,
    pub ms: Option<u64>,
    pub ok: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct BenchResultRow {
    pub file: String,
    pub name: String,
    pub ok: usize,
    pub total: usize,
    pub avg_ms: Option<u64>,
    pub discord_ok: bool,
    pub youtube_ok: bool,
    #[serde(default)]
    pub details: Vec<BenchTargetDetail>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct BenchProgressEvent {
    pub phase: String, // "running" | "done" | "cancelled" | "error"
    pub current: usize,
    pub total: usize,
    pub current_name: String,
    pub row: Option<BenchResultRow>,
    pub message: Option<String>,
}

#[tauri::command]
pub fn zapret_cancel_benchmark() {
    BENCH_CANCEL.store(true, Ordering::SeqCst);
}

#[tauri::command]
pub async fn zapret_run_full_benchmark(
    app: tauri::AppHandle,
    dir: String,
) -> Result<(), String> {
    BENCH_CANCEL.store(false, Ordering::SeqCst);
    tauri::async_runtime::spawn_blocking(move || run_full_benchmark_sync(app, dir))
        .await
        .map_err(|e| e.to_string())?
}

fn run_full_benchmark_sync(app: tauri::AppHandle, dir: String) -> Result<(), String> {
    let root = validate_zapret_dir(&dir)?;
    ensure_user_lists(&root);

    let strategies = list_strategies(&root);
    if strategies.is_empty() {
        return Err("В папке zapret не найдены файлы стратегий (.bat)".to_string());
    }

    let mut specs: Vec<BenchStrategySpec> = Vec::new();
    for file in &strategies {
        if let Ok(args) = parse_strategy_args(&root, file, false) {
            let name = file.trim_end_matches(".bat").to_string();
            specs.push(BenchStrategySpec {
                file: file.clone(),
                name,
                args,
            });
        }
    }
    if specs.is_empty() {
        return Err("Не удалось разобрать ни одной стратегии".to_string());
    }

    let targets_raw = parse_targets_file(&root);
    // Pick up to 8 HTTP targets (fast, covers Discord, YouTube, Google, Cloudflare)
    let mut http_targets: Vec<(String, String)> = targets_raw
        .into_iter()
        .filter(|(_, _, t)| t.starts_with("http"))
        .map(|(k, _, t)| (k, t))
        .collect();
    if http_targets.is_empty() {
        http_targets = vec![
            ("Discord".to_string(), "https://discord.com".to_string()),
            ("YouTube".to_string(), "https://www.youtube.com".to_string()),
            ("Google".to_string(), "https://www.google.com".to_string()),
            ("Cloudflare".to_string(), "https://www.cloudflare.com".to_string()),
        ];
    }

    let total = specs.len();
    let exe_name = winws_exe_name(&root);
    let bin_dir = root.join("bin");
    let exe_path = bin_dir.join(exe_name);
    let was_service_running = query_service_state("zapret") == "RUNNING";

    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let tmp_dir = std::env::temp_dir();
    let cfg_path = tmp_dir.join(format!("stormhub_bench_{ts}.json"));
    let out_path = tmp_dir.join(format!("stormhub_bench_{ts}.jsonl"));
    let cancel_path = tmp_dir.join(format!("stormhub_bench_{ts}.cancel"));
    let done_path = tmp_dir.join(format!("stormhub_bench_{ts}.done"));
    let ps_path = tmp_dir.join(format!("stormhub_bench_{ts}.ps1"));

    let _ = fs::remove_file(&out_path);
    let _ = fs::remove_file(&cancel_path);
    let _ = fs::remove_file(&done_path);

    let cfg_json = serde_json::json!({
        "exePath": exe_path.to_string_lossy(),
        "binDir": bin_dir.to_string_lossy(),
        "outPath": out_path.to_string_lossy(),
        "cancelPath": cancel_path.to_string_lossy(),
        "donePath": done_path.to_string_lossy(),
        "restartService": was_service_running,
        "specs": specs,
        "targets": http_targets.iter().map(|(k, u)| serde_json::json!({"key": k, "url": u})).collect::<Vec<_>>()
    });
    fs::write(&cfg_path, serde_json::to_string(&cfg_json).unwrap_or_default())
        .map_err(|e| format!("Не удалось записать конфиг теста: {e}"))?;

    let ps_script = format!(
        r#"$ErrorActionPreference = 'SilentlyContinue'
$cfg = Get-Content -LiteralPath '{cfg}' -Raw -Encoding UTF8 | ConvertFrom-Json
$outPath = $cfg.outPath
$cancelPath = $cfg.cancelPath
$donePath = $cfg.donePath

if ($cfg.restartService) {{
  sc.exe stop zapret | Out-Null
  Start-Sleep -Milliseconds 900
}}
taskkill /IM winws.exe /IM winws2.exe /F | Out-Null
Start-Sleep -Milliseconds 350
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

$idx = 0
foreach ($s in $cfg.specs) {{
  if (Test-Path -LiteralPath $cancelPath) {{ break }}
  $idx++
  $proc = Start-Process -FilePath $cfg.exePath -ArgumentList $s.args -WorkingDirectory $cfg.binDir -WindowStyle Hidden -PassThru
  Start-Sleep -Milliseconds 1100

  $ok = 0
  $total = $cfg.targets.Count
  $sumMs = 0
  $cntMs = 0
  $discordOk = $false
  $youtubeOk = $false
  $details = @()

  foreach ($t in $cfg.targets) {{
    if (Test-Path -LiteralPath $cancelPath) {{ break }}
    $res = & curl.exe -s -o NUL -w "%{{http_code}}|%{{time_total}}" --connect-timeout 2 --max-time 3 -I $t.url
    $code = 0
    $ms = $null
    $isOk = $false
    if ($res -match '^(\d+)\|([\d.,]+)$') {{
      $code = [int]$matches[1]
      $sec = [double]($matches[2] -replace ',', '.')
      if ($code -gt 0) {{
        $isOk = $true
        $ok++
        $ms = [int][Math]::Round($sec * 1000)
        $sumMs += $ms
        $cntMs++
        if ($t.key -match 'Discord') {{ $discordOk = $true }}
        if ($t.key -match 'YouTube') {{ $youtubeOk = $true }}
      }}
    }}
    $details += @{{
      key = $t.key
      url = $t.url
      code = $code
      ms = $ms
      ok = $isOk
    }}
  }}

  if ($proc -and !$proc.HasExited) {{
    Stop-Process -Id $proc.Id -Force | Out-Null
  }}
  taskkill /IM winws.exe /IM winws2.exe /F | Out-Null
  Start-Sleep -Milliseconds 180

  $avgMs = if ($cntMs -gt 0) {{ [int][Math]::Round($sumMs / $cntMs) }} else {{ $null }}
  $obj = @{{
    current = $idx
    file = $s.file
    name = $s.name
    ok = $ok
    total = $total
    avgMs = $avgMs
    discordOk = $discordOk
    youtubeOk = $youtubeOk
    details = $details
  }} | ConvertTo-Json -Depth 4 -Compress
  [System.IO.File]::AppendAllText($outPath, $obj + "`n", $utf8NoBom)
}}

if ($cfg.restartService) {{
  sc.exe start zapret | Out-Null
}}
Set-Content -LiteralPath $donePath -Value 'OK' -Encoding UTF8
"#,
        cfg = cfg_path.to_string_lossy().replace('\'', "''")
    );
    fs::write(&ps_path, ps_script)
        .map_err(|e| format!("Не удалось создать скрипт теста: {e}"))?;

    let _ = app.emit(
        "zapret-bench-progress",
        BenchProgressEvent {
            phase: "running".to_string(),
            current: 0,
            total,
            current_name: "Запуск (подтвердите UAC)...".to_string(),
            row: None,
            message: None,
        },
    );

    if is_admin() {
        hidden_cmd("powershell")
            .args([
                "-NoProfile",
                "-ExecutionPolicy",
                "Bypass",
                "-File",
                &ps_path.to_string_lossy(),
            ])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|e| format!("Ошибка запуска теста: {e}"))?;
    } else {
        let ps_str = ps_path.to_string_lossy().replace('\'', "''");
        let cmd = format!(
            "Start-Process -FilePath 'powershell.exe' -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-File','{ps_str}' -Verb RunAs -WindowStyle Hidden"
        );
        let status = hidden_cmd("powershell")
            .args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", &cmd])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .map_err(|e| format!("Ошибка запроса прав администратора: {e}"))?;
        if !status.success() {
            let _ = fs::remove_file(&cfg_path);
            let _ = fs::remove_file(&ps_path);
            let _ = app.emit(
                "zapret-bench-progress",
                BenchProgressEvent {
                    phase: "error".to_string(),
                    current: 0,
                    total,
                    current_name: String::new(),
                    row: None,
                    message: Some("Тест отменён (нужны права администратора)".to_string()),
                },
            );
            return Err("Тест отменён или не выданы права администратора".to_string());
        }
    }

    let mut emitted_lines = 0usize;
    let deadline = Instant::now() + std::time::Duration::from_secs(600);
    let mut cancelled = false;

    while Instant::now() < deadline {
        if BENCH_CANCEL.load(Ordering::SeqCst) && !cancelled {
            cancelled = true;
            let _ = fs::write(&cancel_path, "1");
        }

        if let Ok(text) = fs::read_to_string(&out_path) {
            let lines: Vec<&str> = text.lines().filter(|l| !l.trim().is_empty()).collect();
            while emitted_lines < lines.len() {
                let raw_line = lines[emitted_lines].trim_start_matches('\u{feff}').trim();
                if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw_line) {
                    let details = v["details"]
                        .as_array()
                        .map(|arr| {
                            arr.iter()
                                .map(|d| BenchTargetDetail {
                                    key: d["key"].as_str().unwrap_or("").to_string(),
                                    url: d["url"].as_str().unwrap_or("").to_string(),
                                    code: d["code"].as_u64().unwrap_or(0) as u16,
                                    ms: d["ms"].as_u64(),
                                    ok: d["ok"].as_bool().unwrap_or(false),
                                })
                                .collect()
                        })
                        .unwrap_or_default();
                    let row = BenchResultRow {
                        file: v["file"].as_str().unwrap_or("").to_string(),
                        name: v["name"].as_str().unwrap_or("").to_string(),
                        ok: v["ok"].as_u64().unwrap_or(0) as usize,
                        total: v["total"].as_u64().unwrap_or(0) as usize,
                        avg_ms: v["avgMs"].as_u64(),
                        discord_ok: v["discordOk"].as_bool().unwrap_or(false),
                        youtube_ok: v["youtubeOk"].as_bool().unwrap_or(false),
                        details,
                    };
                    let cur = v["current"].as_u64().unwrap_or((emitted_lines + 1) as u64) as usize;
                    let cur_name = row.name.clone();
                    let _ = app.emit(
                        "zapret-bench-progress",
                        BenchProgressEvent {
                            phase: "running".to_string(),
                            current: cur,
                            total,
                            current_name: cur_name,
                            row: Some(row),
                            message: None,
                        },
                    );
                }
                emitted_lines += 1;
            }
        }

        if done_path.is_file() {
            break;
        }
        std::thread::sleep(std::time::Duration::from_millis(280));
    }

    let _ = fs::remove_file(&cfg_path);
    let _ = fs::remove_file(&ps_path);
    let _ = fs::remove_file(&out_path);
    let _ = fs::remove_file(&cancel_path);
    let _ = fs::remove_file(&done_path);

    let _ = app.emit(
        "zapret-bench-progress",
        BenchProgressEvent {
            phase: if cancelled { "cancelled" } else { "done" }.to_string(),
            current: emitted_lines,
            total,
            current_name: String::new(),
            row: None,
            message: Some(if cancelled {
                "Тест остановлен пользователем".to_string()
            } else {
                format!("Готово! Протестировано стратегий: {emitted_lines}")
            }),
        },
    );

    Ok(())
}
