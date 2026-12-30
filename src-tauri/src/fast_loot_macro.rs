use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::thread;
use std::time::Duration;

use crate::edit_macro::{parse_input_code, send_input_event, InputCode};

#[derive(Clone, Copy)]
struct FastLootConfig {
  enabled: bool,
  trigger_code: Option<InputCode>,
  loot_code: Option<InputCode>,
  delay_ms: u64,
}

impl Default for FastLootConfig {
  fn default() -> Self {
    Self {
      enabled: false,
      trigger_code: Some(InputCode::Key(0x45)), // 'E'
      loot_code: Some(InputCode::Key(0x45)),    // 'E'
      delay_ms: 20,
    }
  }
}

static CONFIG: OnceLock<Mutex<FastLootConfig>> = OnceLock::new();
static IS_HOLDING: AtomicBool = AtomicBool::new(false);

fn config_lock() -> &'static Mutex<FastLootConfig> {
  CONFIG.get_or_init(|| Mutex::new(FastLootConfig::default()))
}

pub fn update_config(enabled: bool, trigger_key: &str, loot_key: &str, delay_ms: u64) {
  if !enabled {
    IS_HOLDING.store(false, Ordering::SeqCst);
  }
  if let Ok(mut guard) = config_lock().lock() {
    guard.enabled = enabled;
    guard.trigger_code = parse_input_code(trigger_key);
    guard.loot_code = parse_input_code(loot_key);
    guard.delay_ms = delay_ms;
  }
  crate::discord_rpc::refresh();
}

pub fn is_enabled() -> bool {
  config_lock().lock().map(|g| g.enabled).unwrap_or(false)
}

pub fn stop() {
  IS_HOLDING.store(false, Ordering::SeqCst);
}

fn sleep_interruptible(ms: u64) -> bool {
  let mut remaining = ms;
  while remaining > 0 {
    if !IS_HOLDING.load(Ordering::SeqCst) {
      return false;
    }
    let step = remaining.min(10);
    thread::sleep(Duration::from_millis(step));
    remaining -= step;
  }
  IS_HOLDING.load(Ordering::SeqCst)
}

pub fn handle_input_event(code: InputCode, is_down: bool) -> bool {
  let cfg = match config_lock().lock() {
    Ok(guard) => *guard,
    Err(_) => return false,
  };

  if !cfg.enabled {
    return false;
  }

  let (Some(trigger_code), Some(loot_code)) = (cfg.trigger_code, cfg.loot_code) else {
    return false;
  };

  if code != trigger_code {
    return false;
  }

  if is_down {
    if !IS_HOLDING.swap(true, Ordering::SeqCst) {
      let delay_ms = cfg.delay_ms;
      thread::spawn(move || {
        while IS_HOLDING.load(Ordering::SeqCst) {
          send_input_event(loot_code, true);
          thread::sleep(Duration::from_millis(5));
          send_input_event(loot_code, false);
          if !sleep_interruptible(delay_ms.max(1)) {
            break;
          }
        }
      });
    }
    return true;
  }

  IS_HOLDING.swap(false, Ordering::SeqCst)
}
