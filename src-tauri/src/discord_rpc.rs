use std::sync::{mpsc, OnceLock};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use discord_rich_presence::{activity, DiscordIpc, DiscordIpcClient};

/// Discord Application (Client) ID from https://discord.com/developers/applications
pub const CLIENT_ID: &str = "1587433103138234370";
const GITHUB_URL: &str = "https://github.com/Molly1337q/StormHub";

enum RpcCmd {
  Update {
    enabled: bool,
    details: String,
    is_en: bool,
  },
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
    let mut enabled = false;
    let mut details = String::from("In StormHub");
    let mut is_en = true;
    let mut is_window_hidden = false;
    let mut last_sent_details = String::new();
    let mut dirty = false;

    loop {
      let mut process_cmd = |cmd: RpcCmd| match cmd {
        RpcCmd::Update {
          enabled: en,
          details: d,
          is_en: en_lang,
        } => {
          enabled = en;
          details = d;
          is_en = en_lang;
          dirty = true;
        }
        RpcCmd::SetWindowHidden(hidden) => {
          if is_window_hidden != hidden {
            is_window_hidden = hidden;
            dirty = true;
          }
        }
        RpcCmd::Refresh => {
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

      if !enabled || CLIENT_ID.trim().is_empty() {
        if let Some(mut c) = client.take() {
          let _ = c.clear_activity();
          let _ = c.close();
        }
        last_sent_details.clear();
        dirty = false;
        continue;
      }

      if client.is_none() {
        if let Ok(mut c) = DiscordIpcClient::new(CLIENT_ID.trim()) {
          if c.connect().is_ok() {
            client = Some(c);
            dirty = true;
            last_sent_details.clear();
          }
        }
      }

      let effective: String = if is_window_hidden {
        let master = crate::edit_macro::is_master_enabled();
        let macros_active = master
          && (crate::edit_macro::is_enabled()
            || crate::fast_loot_macro::is_enabled()
            || crate::custom_macros::has_enabled_macros());
        let crosshair_active = crate::crosshair::is_enabled();
        match (macros_active, crosshair_active) {
          (true, true) => {
            if is_en { "Using macros & crosshair" } else { "Макросы и прицел" }
          }
          (true, false) => {
            if is_en { "Using macros" } else { "Использует макросы" }
          }
          (false, true) => {
            if is_en { "Using crosshair" } else { "Использует прицел" }
          }
          (false, false) => {
            if is_en { "Idle" } else { "Ожидание" }
          }
        }
        .to_string()
      } else {
        details.clone()
      };

      if dirty && client.is_some() && effective != last_sent_details {
        if let Some(c) = client.as_mut() {
          let payload = activity::Activity::new()
            .details(&effective)
            .timestamps(activity::Timestamps::new().start(start_ts))
            .assets(
              activity::Assets::new()
                .large_image("logo")
                .large_text("StormHub"),
            )
            .buttons(vec![activity::Button::new("GitHub", GITHUB_URL)]);

          if c.set_activity(payload).is_err() {
            let _ = c.close();
            client = None;
            last_sent_details.clear();
          } else {
            last_sent_details = effective;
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

pub fn update(enabled: bool, details: String, is_en: bool) {
  init();
  if let Some(tx) = RPC_TX.get() {
    let _ = tx.send(RpcCmd::Update {
      enabled,
      details,
      is_en,
    });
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
