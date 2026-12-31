use std::sync::{mpsc, OnceLock};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use discord_rich_presence::{activity, DiscordIpc, DiscordIpcClient};

pub const CLIENT_ID: &str = "1587433103138234370";
const GITHUB_URL: &str = "https://github.com/Molly1337q/StormHub";

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RpcOptions {
  pub enabled: bool,
  pub details: String,
  pub is_en: bool,
  pub show_macros: bool,
  pub show_crosshair: bool,
  pub show_zapret: bool,
  pub show_button: bool,
}

enum RpcCmd {
  Update(RpcOptions),
  SetWindowHidden(bool),
  Refresh,
}

static RPC_TX: OnceLock<mpsc::Sender<RpcCmd>> = OnceLock::new();

pub fn init() {
  if RPC_TX.get().is_some() {
    return;
  }
  let (tx, rx) = mpsc::channel::<RpcCmd>();
  let _ = RPC_TX.set(tx);

  thread::spawn(move || {
    let start_ts = SystemTime::now()
      .duration_since(UNIX_EPOCH)
      .map(|d| d.as_secs() as i64)
      .unwrap_or(0);

    let mut client: Option<DiscordIpcClient> = None;
    let mut opts = RpcOptions {
      enabled: false,
      details: String::from("In StormHub"),
      is_en: true,
      show_macros: true,
      show_crosshair: true,
      show_zapret: true,
      show_button: true,
    };
    let mut is_window_hidden = false;
    let mut last_sent_key: Option<(String, bool)> = None;
    let mut dirty = false;

    loop {
      let mut process_cmd = |cmd: RpcCmd| match cmd {
        RpcCmd::Update(next) => {
          opts = next;
          dirty = true;
        }
        RpcCmd::SetWindowHidden(hidden) => {
          if is_window_hidden != hidden {
            is_window_hidden = hidden;
            if hidden && opts.show_zapret {
              crate::zapret::refresh_active_cache();
            }
            dirty = true;
          }
        }
        RpcCmd::Refresh => {
          if is_window_hidden && opts.show_zapret {
            crate::zapret::refresh_active_cache();
          }
          dirty = true;
        }
      };

      match rx.recv_timeout(Duration::from_secs(10)) {
        Ok(cmd) => {
          process_cmd(cmd);
          while let Ok(next) = rx.try_recv() {
            process_cmd(next);
          }
        }
        Err(mpsc::RecvTimeoutError::Timeout) => {}
        Err(mpsc::RecvTimeoutError::Disconnected) => break,
      }

      if !opts.enabled || CLIENT_ID.trim().is_empty() {
        if let Some(mut c) = client.take() {
          let _ = c.clear_activity();
          let _ = c.close();
        }
        last_sent_key = None;
        dirty = false;
        continue;
      }

      if client.is_none() {
        if let Ok(mut c) = DiscordIpcClient::new(CLIENT_ID.trim()) {
          if c.connect().is_ok() {
            client = Some(c);
            dirty = true;
            last_sent_key = None;
          }
        }
      }

      let effective: String = if is_window_hidden {
        let master = crate::edit_macro::is_master_enabled();
        let macros_active = opts.show_macros
          && master
          && (crate::edit_macro::is_enabled()
            || crate::fast_loot_macro::is_enabled()
            || crate::custom_macros::has_enabled_macros());
        let crosshair_active = opts.show_crosshair && crate::crosshair::is_enabled();
        let zapret_active = opts.show_zapret && crate::zapret::is_active_cached();

        let mut parts: Vec<&str> = Vec::new();
        if macros_active {
          parts.push(if opts.is_en { "macros" } else { "макросы" });
        }
        if crosshair_active {
          parts.push(if opts.is_en { "crosshair" } else { "прицел" });
        }
        if zapret_active {
          parts.push("Zapret");
        }

        match parts.as_slice() {
          [] => {
            if opts.is_en { "Idle".to_string() } else { "Ожидание".to_string() }
          }
          [only] => {
            if opts.is_en {
              format!("Using {only}")
            } else {
              format!("Использует {only}")
            }
          }
          [a, b] => {
            if opts.is_en {
              format!("Using {a} & {b}")
            } else {
              format!("{a} и {b}")
            }
          }
          [a, b, c] => {
            if opts.is_en {
              format!("Using {a}, {b} & {c}")
            } else {
              format!("{a}, {b} и {c}")
            }
          }
          _ => {
            if opts.is_en { "In StormHub".to_string() } else { "В StormHub".to_string() }
          }
        }
      } else {
        opts.details.clone()
      };

      let send_key = (effective.clone(), opts.show_button);
      if dirty && client.is_some() && last_sent_key.as_ref() != Some(&send_key) {
        if let Some(c) = client.as_mut() {
          let mut payload = activity::Activity::new()
            .details(&effective)
            .timestamps(activity::Timestamps::new().start(start_ts))
            .assets(
              activity::Assets::new()
                .large_image("logo")
                .large_text("StormHub"),
            );
          if opts.show_button {
            payload = payload.buttons(vec![activity::Button::new("GitHub", GITHUB_URL)]);
          }

          if c.set_activity(payload).is_err() {
            let _ = c.close();
            client = None;
            last_sent_key = None;
          } else {
            last_sent_key = Some(send_key);
            dirty = false;
          }
        }
      }
    }

    if let Some(mut c) = client.take() {
      let _ = c.clear_activity();
      let _ = c.close();
    }
  });
}

pub fn update(opts: RpcOptions) {
  init();
  if let Some(tx) = RPC_TX.get() {
    let _ = tx.send(RpcCmd::Update(opts));
  }
}

pub fn set_window_hidden(hidden: bool) {
  init();
  if let Some(tx) = RPC_TX.get() {
    let _ = tx.send(RpcCmd::SetWindowHidden(hidden));
  }
}

pub fn refresh() {
  init();
  if let Some(tx) = RPC_TX.get() {
    let _ = tx.send(RpcCmd::Refresh);
  }
}
